import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DesignStore, portForProject } from "./store.js";
import type { ServerMeta } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

type SseClient = ServerResponse;

export interface DesignServer {
  port: number;
  token: string;
  projectRoot: string;
  url: string;
  store: DesignStore;
  close: () => Promise<void>;
  broadcast: (event: string, data: unknown) => void;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}

function unauthorized(res: ServerResponse): void {
  sendJson(res, 401, { error: "unauthorized" });
}

function checkToken(req: IncomingMessage, token: string): boolean {
  const header = req.headers["x-aglx-design-token"];
  if (typeof header === "string" && header === token) return true;
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  return url.searchParams.get("token") === token;
}

/** Optional project design tokens/CSS shared into every artifact iframe. */
export function readDesignContextCss(projectRoot: string): string | null {
  const path = join(projectRoot, ".aglx-design", "context.css");
  if (!existsSync(path)) return null;
  try {
    const css = readFileSync(path, "utf8").trim();
    return css || null;
  } catch {
    return null;
  }
}

/**
 * Rewrite mock credential fields so browser password managers / autofill
 * extensions do not treat design previews as real login forms.
 */
function neutralizeCredentialFields(html: string): string {
  let out = html;

  // Forms: disable autocomplete at the form level when possible.
  out = out.replace(/<form\b([^>]*)>/gi, (_m, attrs: string) => {
    let a = String(attrs);
    if (!/\bautocomplete\s*=/i.test(a)) {
      a += ` autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other"`;
    }
    return `<form${a}>`;
  });

  // Password inputs: keep the look (type=password) but poison autofill heuristics.
  out = out.replace(/<input\b([^>]*)>/gi, (_m, attrs: string) => {
    let a = String(attrs);
    const isPassword = /\btype\s*=\s*["']?password["']?/i.test(a);
    const isEmail =
      /\btype\s*=\s*["']?email["']?/i.test(a) ||
      /\bname\s*=\s*["'][^"']*email/i.test(a) ||
      /\bid\s*=\s*["'][^"']*email/i.test(a) ||
      /\bautocomplete\s*=\s*["']username["']/i.test(a);
    const isUser =
      /\bname\s*=\s*["'][^"']*(user|login|username)/i.test(a) ||
      /\bid\s*=\s*["'][^"']*(user|login|username)/i.test(a);

    if (!isPassword && !isEmail && !isUser) return `<input${a}>`;

    // Remove autofill-friendly names/ids/autocomplete that extensions key off of.
    a = a.replace(/\sautocomplete\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    a = a.replace(/\sname\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
// Keep id for labels/CSS when possible, but prefix so managers don't match.
    a = a.replace(/\sid\s*=\s*(["'])([^"']*)\1/gi, (_im, q: string, id: string) => {
      if (/^aglx-mock-/i.test(id)) return ` id=${q}${id}${q}`;
      return ` id=${q}aglx-mock-${id}${q}`;
    });

    if (isPassword) {
      // text + CSS bullets: still looks like a password field, far less extension bait.
      a = a.replace(/\btype\s*=\s*["']?password["']?/i, 'type="text"');
      if (!/\bstyle\s*=/i.test(a)) {
        a += ` style="-webkit-text-security:disc;text-security:disc"`;
      } else {
        a = a.replace(
          /\bstyle\s*=\s*(["'])([^"']*)\1/i,
          (_sm, q: string, style: string) =>
            `style=${q}${style};-webkit-text-security:disc;text-security:disc${q}`,
        );
      }
      a += ` autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" spellcheck="false"`;
      a += ` name="aglx_mock_secret_${Math.random().toString(36).slice(2, 8)}"`;
      a += ` readonly onfocus="this.removeAttribute('readonly')"`;
    } else {
      a += ` autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other"`;
      a += ` name="aglx_mock_field_${Math.random().toString(36).slice(2, 8)}"`;
    }

return `<input${a}>`;
  });

  // Keep label[for] wired after id prefixing.
  out = out.replace(
    /\bfor\s*=\s*(["'])(?!aglx-mock-)([^"']+)\1/gi,
    (_m, q: string, id: string) => `for=${q}aglx-mock-${id}${q}`,
  );

  return out;
}

function injectHelper(
  html: string,
  artifactId: string,
  contextCss: string | null,
): string {
  const contextBlock = contextCss
    ? `\n<style data-aglx-context="1">\n/* aglx-design project context (.aglx-design/context.css) */\n${contextCss}\n</style>\n`
    : "";
  const helper = `
<script>
(function(){
  window.aglx = window.aglx || {};
  window.aglx.artifactId = ${JSON.stringify(artifactId)};
  window.aglx.judge = function(payload){
    parent.postMessage({ type: "aglx-judgment", artifactId: ${JSON.stringify(artifactId)}, payload: payload }, "*");
  };
  window.agl = window.aglx; // artifacts written before the AGLX rename
})();
</script>`;
let out = html;
  // Board tiles open many iframes; external font CDNs stall the tab. Prefer system fonts in-canvas.
  out = out.replace(
    /<link\b[^>]*fonts\.googleapis\.com[^>]*>/gi,
    "<!-- aglx-design: external font link omitted for canvas performance -->",
  );
  out = out.replace(
    /@import\s+url\([^)]*fonts\.googleapis\.com[^)]*\)\s*;?/gi,
    "/* aglx-design: external font import omitted */",
  );
  // Design previews are not real login forms. Password managers/extensions otherwise
  // attach overlays that stick across variant switches and block the canvas.
  out = neutralizeCredentialFields(out);
  if (contextBlock) {
    if (/<head[^>]*>/i.test(out)) {
      out = out.replace(/<head[^>]*>/i, (m) => `${m}${contextBlock}`);
    } else if (/<html[^>]*>/i.test(out)) {
      out = out.replace(/<html[^>]*>/i, (m) => `${m}<head>${contextBlock}</head>`);
    } else {
      out = contextBlock + out;
    }
  }
  if (/<\/body>/i.test(out)) {
    return out.replace(/<\/body>/i, `${helper}</body>`);
  }
  return out + helper;
}

export async function startDesignServer(
  projectRoot: string,
  opts: { port?: number; openBrowser?: boolean } = {},
): Promise<DesignServer> {
  const store = new DesignStore(projectRoot);
  const token = store.ensureToken();
  const preferred = opts.port ?? portForProject(projectRoot);
  const sseClients = new Set<SseClient>();

  const broadcast = (event: string, data: unknown) => {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  };

const canvasPath = join(__dirname, "canvas.html");

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1`);
    const path = url.pathname;

    // Public canvas shell (token via query for SSE/fetch from page).
    // Read on each request so UI fixes apply without a full process restart.
    if (req.method === "GET" && path === "/") {
      const canvasHtml = readFileSync(canvasPath, "utf8");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(canvasHtml);
      return;
    }

    if (req.method === "GET" && path === "/health") {
      sendJson(res, 200, { ok: true, projectRoot });
      return;
    }

    // Artifact HTML is framed; no token on iframe src to keep simple — localhost only.
    if (req.method === "GET" && path.startsWith("/artifact/") && path.endsWith("/view")) {
      const id = path.slice("/artifact/".length, -"/view".length);
      const html = store.readArtifactHtml(id);
      if (!html) {
        sendJson(res, 404, { error: "not_found" });
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
"Content-Security-Policy":
          "sandbox allow-scripts allow-forms allow-modals; default-src 'none'; style-src 'unsafe-inline'; img-src data: blob: https:; font-src data: ; script-src 'unsafe-inline'",
      });
      res.end(injectHelper(html, id, readDesignContextCss(projectRoot)));
      return;
    }

    if (!checkToken(req, token)) {
      unauthorized(res);
      return;
    }

    if (req.method === "GET" && path === "/api/state") {
      const artifacts = store.listArtifacts().map(({ html: _h, ...meta }) => meta);
      sendJson(res, 200, { projectRoot, artifacts });
      return;
    }

    if (req.method === "GET" && path === "/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write(`event: hello\ndata: ${JSON.stringify({ projectRoot })}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if (req.method === "POST" && path === "/api/judgment") {
      const raw = await readBody(req);
      let body: { sessionId?: string; artifactId?: string | null; payload?: unknown };
      try {
        body = JSON.parse(raw) as typeof body;
      } catch {
        sendJson(res, 400, { error: "invalid_json" });
        return;
      }
      // Prefer explicit sessionId (URL override / client). Else route to the
      // artifact's judgeSessionId so swarm parents receive the pick.
      const routed =
        (typeof body.sessionId === "string" && body.sessionId.trim()) ||
        store.judgmentTargetSession(body.artifactId) ||
        "";
      if (!routed) {
        sendJson(res, 400, { error: "sessionId_required" });
        return;
      }
      const judgment = store.addJudgment({
        sessionId: routed,
        artifactId: body.artifactId ?? null,
        payload: body.payload ?? null,
      });
      broadcast("judgment", judgment);
      // So open canvases refresh lastJudgment badges without a full reload dance
      broadcast("refresh", { at: new Date().toISOString(), reason: "judgment" });
      sendJson(res, 201, judgment);
      return;
    }

    if (req.method === "POST" && path === "/api/broadcast-refresh") {
      broadcast("refresh", { at: new Date().toISOString() });
      sendJson(res, 200, { ok: true });
      return;
    }

    // Lets `aglx-design open` reuse an already-open canvas tab instead of
    // spawning another one. `delivered` = number of live canvases notified.
    if (req.method === "POST" && path === "/api/focus") {
      let body: { artifactId?: string | null } = {};
      try {
        const raw = await readBody(req);
        if (raw.trim()) body = JSON.parse(raw) as typeof body;
      } catch {
        sendJson(res, 400, { error: "invalid_json" });
        return;
      }
      const delivered = sseClients.size;
      broadcast("focus", { artifactId: body.artifactId ?? null, at: new Date().toISOString() });
      sendJson(res, 200, { delivered });
      return;
    }

    sendJson(res, 404, { error: "not_found" });
  });

  const port = await new Promise<number>((resolve, reject) => {
    const tryListen = (p: number, attempts: number) => {
      const onError = (err: NodeJS.ErrnoException) => {
        server.off("error", onError);
        if (err.code === "EADDRINUSE" && attempts > 0) {
          tryListen(p + 1, attempts - 1);
        } else {
          reject(err);
        }
      };
      server.once("error", onError);
server.listen(p, "127.0.0.1", () => {
        server.off("error", onError);
        const addr = server.address();
        if (addr && typeof addr === "object") {
          resolve(addr.port);
        } else {
          resolve(p);
        }
      });
    };
    tryListen(preferred, 20);
  });

  const meta: ServerMeta = {
    token,
    port,
    projectRoot,
    startedAt: new Date().toISOString(),
  };
  store.writeMeta(meta);

  const url = `http://127.0.0.1:${port}/?token=${encodeURIComponent(token)}`;

  return {
    port,
    token,
    projectRoot,
    url,
    store,
    broadcast,
    close: () =>
      new Promise((resolve, reject) => {
        for (const c of sseClients) {
          try {
            c.end();
          } catch {
            /* ignore */
          }
        }
        sseClients.clear();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

/** Ensure a design server is running for this project; reuse healthy existing. */
export async function ensureDesignServer(
  projectRoot: string,
): Promise<DesignServer> {
  const store = new DesignStore(projectRoot);
  const meta = store.readMeta();
  if (meta?.port && meta.token) {
    try {
      const res = await fetch(`http://127.0.0.1:${meta.port}/health`, {
        signal: AbortSignal.timeout(500),
      });
      if (res.ok) {
        const body = (await res.json()) as { projectRoot?: string };
        if (body.projectRoot === projectRoot) {
          return {
            port: meta.port,
            token: meta.token,
            projectRoot,
            url: `http://127.0.0.1:${meta.port}/?token=${encodeURIComponent(meta.token)}`,
            store,
            broadcast: () => {
              void fetch(`http://127.0.0.1:${meta.port}/api/broadcast-refresh`, {
                method: "POST",
                headers: { "x-aglx-design-token": meta.token },
              }).catch(() => undefined);
            },
            close: async () => {
              /* external process owns the server */
            },
          };
        }
      }
    } catch {
      /* start fresh */
    }
  }
  return startDesignServer(projectRoot);
}
