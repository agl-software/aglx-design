#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveProjectRoot } from "./project.js";
import { startDesignServer } from "./server.js";
import { DesignStore } from "./store.js";
import { runMcpServer } from "./mcp.js";
import { VERSION } from "./version.js";

function usage(): void {
  console.error(`aglx-design — agent-agnostic design harness

Usage:
  aglx-design mcp              Run MCP server on stdio (for agent harnesses)
  aglx-design serve [--open]   Run project canvas HTTP server in foreground
  aglx-design open [--artifact <id>] [--new]
                              Detached serve if needed; focus an open canvas tab,
                              or open one if none is connected (--new forces a tab)
  aglx-design status           Show project root, health, artifact counts
  aglx-design reset            Clear artifacts + judgments (keeps server token)

Env:
  AGLX_DESIGN_PROJECT_ROOT     Override project root
  AGLX_DESIGN_SESSION_ID       Stable agent session id (optional)
`);
  process.exit(2);
}

async function healthOk(projectRoot: string): Promise<string | null> {
  const meta = new DesignStore(projectRoot).readMeta();
  if (!meta?.port || !meta.token) return null;
  try {
    const res = await fetch(`http://127.0.0.1:${meta.port}/health`, {
      signal: AbortSignal.timeout(400),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { projectRoot?: string };
    if (body.projectRoot !== projectRoot) return null;
    return `http://127.0.0.1:${meta.port}/?token=${encodeURIComponent(meta.token)}`;
  } catch {
    return null;
  }
}

/** Open a URL in the default browser on macOS, Windows, or Linux. */
function openInBrowser(url: string): void {
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? // rundll32 avoids cmd.exe mangling `&` in the query string
          ["rundll32", ["url.dll,FileProtocolHandler", url]]
        : ["xdg-open", [url]];
  const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
  child.on("error", () => console.error(`Could not launch a browser; open ${url}`));
  child.unref();
}

function flagValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
}

/** Ask the running server to focus existing canvases; returns how many got it. */
async function focusOpenCanvas(projectRoot: string, artifactId?: string): Promise<number> {
  const meta = new DesignStore(projectRoot).readMeta();
  if (!meta?.port || !meta.token) return 0;
  try {
    const res = await fetch(`http://127.0.0.1:${meta.port}/api/focus`, {
      method: "POST",
      headers: { "x-aglx-design-token": meta.token, "content-type": "application/json" },
      body: JSON.stringify({ artifactId: artifactId ?? null }),
      signal: AbortSignal.timeout(400),
    });
    if (!res.ok) return 0; // older server without /api/focus → open a tab as before
    const body = (await res.json()) as { delivered?: number };
    return body.delivered ?? 0;
  } catch {
    return 0;
  }
}

function spawnDetachedServe(projectRoot: string): void {
  // Re-run this same entry point the way it was launched: dist/cli.js under
  // plain node when installed, src/cli.ts with tsx's loader (in execArgv) in dev.
  const cli = fileURLToPath(import.meta.url);
  const child = spawn(process.execPath, [...process.execArgv, cli, "serve"], {
    detached: true,
    stdio: "ignore",
    cwd: projectRoot,
    env: process.env,
  });
  child.unref();
}

async function waitForUrl(projectRoot: string, ms = 3000): Promise<string> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const url = await healthOk(projectRoot);
    if (url) return url;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Design server did not become healthy in time");
}

async function main(): Promise<void> {
  const cmd = process.argv[2];
  if (!cmd) {
    usage();
    return;
  }

  const projectRoot = resolveProjectRoot(
    process.cwd(),
    process.env.AGLX_DESIGN_PROJECT_ROOT,
  );

  if (cmd === "mcp") {
    await runMcpServer({ cwd: process.cwd(), projectRoot });
    return;
  }

  if (cmd === "serve") {
    const server = await startDesignServer(projectRoot);
    console.log(`AGLX Design canvas for ${projectRoot}`);
    console.log(server.url);
    if (process.argv.includes("--open")) {
      openInBrowser(server.url);
    }
    await new Promise(() => {
      /* run until signal */
    });
    return;
  }

  if (cmd === "open") {
    const artifactId = flagValue("--artifact");
    let url = await healthOk(projectRoot);
    if (!url) {
      spawnDetachedServe(projectRoot);
      url = await waitForUrl(projectRoot);
    } else if (!process.argv.includes("--new")) {
      // Reuse an open canvas tab rather than piling up new ones.
      const delivered = await focusOpenCanvas(projectRoot, artifactId);
      if (delivered > 0) {
        console.log(url);
        console.log(`Canvas already open (${delivered} tab${delivered === 1 ? "" : "s"}); sent focus.`);
        return;
      }
    }
    if (artifactId) url += `&focus=${encodeURIComponent(artifactId)}`;
    console.log(url);
    openInBrowser(url);
    return;
  }

  if (cmd === "status") {
    const store = new DesignStore(projectRoot);
    const artifacts = store.listArtifacts().map(({ html: _h, ...m }) => m);
    const bySet = new Map<string, number>();
    for (const a of artifacts) {
      const k = (a.set && a.set.trim()) || "Ungrouped";
      bySet.set(k, (bySet.get(k) ?? 0) + 1);
    }
    const healthyUrl = await healthOk(projectRoot);
    console.log(
      JSON.stringify(
        {
          projectRoot,
          version: VERSION,
          healthy: Boolean(healthyUrl),
          canvasUrl: healthyUrl,
          meta: store.readMeta() ?? null,
          artifactCount: artifacts.length,
          deliverables: Object.fromEntries(bySet),
          hasContextCss: existsSync(
            join(projectRoot, ".aglx-design", "context.css"),
          ),
          artifacts,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (cmd === "reset") {
    const store = new DesignStore(projectRoot);
    const result = store.resetDesignData();
    const meta = store.readMeta();
    if (meta?.port && meta.token) {
      try {
        await fetch(`http://127.0.0.1:${meta.port}/api/broadcast-refresh`, {
          method: "POST",
          headers: { "x-aglx-design-token": meta.token },
          signal: AbortSignal.timeout(400),
        });
      } catch {
        /* server may be down */
      }
    }
    console.log(
      JSON.stringify({ ok: true, projectRoot, ...result }, null, 2),
    );
    return;
  }

  usage();
  return;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
