import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { resolveProjectRoot } from "./project.js";
import { ensureDesignServer, type DesignServer } from "./server.js";
import { VERSION } from "./version.js";

/**
 * Sent to the agent on connect so the loop works even without the skill
 * installed. Keep in sync with skills/aglx-design/SKILL.md (the full guide).
 */
export const MCP_INSTRUCTIONS = `AGLX Design: show the builder disposable HTML design artifacts on a per-project browser canvas, wait for their judgment, then continue.

Loop:
1. Call use_design_project with your absolute working directory first. Every project gets its own canvas.
2. Write self-contained HTML (inline CSS, minimal JS, no build step). Make it intentional and distinctive, not a generic template.
3. For options, create 3-6 small comparable variants with create_design_artifact, all sharing one \`set\` name, each with a descriptive title ("Azure + ultraviolet", not "Option 1"). Change only the axis being compared.
4. Ask the builder to look: run \`aglx-design open\` (or \`npx -y @aglx/design open\`), with \`--artifact <id>\` to jump to one. It reuses an already-open canvas tab, so never open canvasUrl yourself and never pass --new unless asked.
5. Call await_judgment and act on the payload: choice is pick, approve, reject, or note (with text), or a custom payload sent from the artifact via window.aglx.judge(...).
6. Refine the chosen direction in a new set.

Deliverables and steps: each top-level set is a deliverable (e.g. "Sign-up"). If it is a multi-step flow or has several states, design each later step as its own set ("Profile", "Address") with parentArtifactId set to the variant picked in the previous step, and keep it visually consistent with that pick.

If the project has .aglx-design/context.css it is injected into every artifact; prefer its CSS variables. Multi-agent swarms: children share the parent's set and pass judgeSessionId (the parent's sessionId), author, and model; the parent calls await_design_set, then await_judgment.

For the full guide, install the skill: npx skills add agl-software/aglx-design -g`;

function text(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

/** Optional on every tool: bind this call (and later calls) to a project. */
const projectArgs = {
  cwd: z
    .string()
    .optional()
    .describe(
      "Absolute path the agent is working in (e.g. process cwd / repo path). Preferred for dynamic multi-project use with one global MCP.",
    ),
  projectRoot: z
    .string()
    .optional()
    .describe(
      "Explicit project root override (monorepo package, etc.). Wins over cwd discovery.",
    ),
};

export async function runMcpServer(opts: {
  cwd?: string;
  projectRoot?: string;
  sessionId?: string;
} = {}): Promise<void> {
  const sessionId =
    opts.sessionId ??
    process.env.AGLX_DESIGN_SESSION_ID ??
    randomUUID();

  /** Active project for this MCP connection; updated by use_design_project or per-call args. */
  let activeProjectRoot = resolveProjectRoot(
    opts.cwd ?? process.cwd(),
    opts.projectRoot ?? process.env.AGLX_DESIGN_PROJECT_ROOT,
  );

  const servers = new Map<string, DesignServer>();

  async function serverFor(projectRoot: string): Promise<DesignServer> {
    let s = servers.get(projectRoot);
    if (!s) {
      s = await ensureDesignServer(projectRoot);
      servers.set(projectRoot, s);
    } else {
      // Re-check health / reuse external
      s = await ensureDesignServer(projectRoot);
      servers.set(projectRoot, s);
    }
    return s;
  }

  function resolveActive(args: {
    cwd?: string;
    projectRoot?: string;
  }): string {
    if (args.projectRoot || args.cwd) {
      activeProjectRoot = resolveProjectRoot(
        args.cwd ?? activeProjectRoot,
        args.projectRoot,
      );
    }
    return activeProjectRoot;
  }

  async function refresh(projectRoot: string): Promise<DesignServer> {
    const server = await serverFor(projectRoot);
    server.broadcast("refresh", { at: new Date().toISOString() });
    try {
      await fetch(`http://127.0.0.1:${server.port}/api/broadcast-refresh`, {
        method: "POST",
        headers: { "x-aglx-design-token": server.token },
      });
    } catch {
      /* in-process broadcast may already have run */
    }
    return server;
  }

  const mcp = new McpServer(
    { name: "aglx-design", version: VERSION },
    { instructions: MCP_INSTRUCTIONS },
  );

  mcp.tool(
    "use_design_project",
    "Bind this MCP connection to a project canvas. Call once at the start of a design loop with the agent's working directory (or an explicit project root). One global Warp MCP server can serve every repo this way.",
    {
      cwd: z
        .string()
        .optional()
        .describe("Absolute working directory of the agent session / shell"),
      projectRoot: z
        .string()
        .optional()
        .describe("Explicit project root if different from git root of cwd"),
    },
    async (args) => {
      if (!args.cwd && !args.projectRoot) {
        return text({
          error: "cwd_or_projectRoot_required",
          hint: "Pass the absolute path of the repo you are working in.",
          activeProjectRoot,
          sessionId,
        });
      }
      const projectRoot = resolveActive(args);
      const server = await serverFor(projectRoot);
      return text({
        projectRoot: server.projectRoot,
        sessionId,
        canvasUrl: server.url,
        port: server.port,
        bound: true,
      });
    },
  );

  mcp.tool(
    "design_session_info",
    "Return the active project canvas URL and session ids. Optionally pass cwd/projectRoot to rebind first.",
    projectArgs,
    async (args) => {
      const projectRoot = resolveActive(args);
      const server = await serverFor(projectRoot);
      return text({
        projectRoot: server.projectRoot,
        sessionId,
        canvasUrl: server.url,
        port: server.port,
      });
    },
  );

  mcp.tool(
    "create_design_artifact",
    "Put a self-contained HTML design artifact on the (active) project canvas for builder judgment. For ideation, create several variants that share the same `set` so the canvas board groups them for side-by-side compare. Swarm children should pass the orchestrator's sessionId as `judgeSessionId` and set `author`/`model` for tile attribution.",
    {
      title: z.string().describe("Short title shown in the canvas sidebar / board tile"),
      html: z
        .string()
        .describe(
          "Full HTML document. Optional: call window.aglx.judge(payload) for in-artifact judgment controls.",
        ),
set: z
        .string()
        .optional()
        .describe(
          "Set name: variants sharing it are compared side by side. A top-level set is a deliverable (e.g. \"Sign-up\"); a set with parentArtifactId is a later step of it (e.g. \"Profile\").",
        ),
      parentArtifactId: z
        .string()
        .optional()
        .describe(
          "Makes this set a later step of a deliverable: the id of the variant picked in the previous step. The canvas shows steps along the picked path.",
        ),
      judgeSessionId: z
        .string()
        .optional()
        .describe(
          "Session that receives Pick/Approve/Reject for this artifact. Orchestrators pass their own sessionId so children publish variants but the parent awaits judgment.",
        ),
      author: z
        .string()
        .optional()
        .describe("Who produced this variant (agent name, role). Shown on the board tile."),
      model: z
        .string()
        .optional()
        .describe("Model id/label when comparing outputs across models."),
      ...projectArgs,
    },
async ({
      title,
      html,
      set,
      parentArtifactId,
      judgeSessionId,
      author,
      model,
      cwd,
      projectRoot: pr,
    }) => {
      const projectRoot = resolveActive({ cwd, projectRoot: pr });
      const server = await serverFor(projectRoot);
      const artifact = server.store.createArtifact({
        sessionId,
        title,
        html,
        set,
        parentArtifactId,
        judgeSessionId,
        author,
        model,
      });
      await refresh(projectRoot);
      return text({
        id: artifact.id,
        title: artifact.title,
        set: artifact.set ?? null,
        parentArtifactId: artifact.parentArtifactId ?? null,
        author: artifact.author ?? null,
        model: artifact.model ?? null,
        judgeSessionId: artifact.judgeSessionId ?? artifact.sessionId,
        sessionId,
        projectRoot,
        canvasUrl: server.url,
        viewUrl: `http://127.0.0.1:${server.port}/artifact/${artifact.id}/view`,
      });
    },
  );

  mcp.tool(
    "update_design_artifact",
    "Replace title, set, attribution, routing, and/or HTML of an existing design artifact on the project canvas.",
    {
      id: z.string(),
      title: z.string().optional(),
      html: z.string().optional(),
set: z
        .string()
        .nullable()
        .optional()
        .describe("Set name (deliverable or step); pass null to clear."),
      parentArtifactId: z
        .string()
        .nullable()
        .optional()
        .describe("Variant picked in the previous step, making this set a later step; pass null to clear."),
      judgeSessionId: z.string().nullable().optional(),
      author: z.string().nullable().optional(),
      model: z.string().nullable().optional(),
      ...projectArgs,
    },
    async ({
      id,
      title,
      html,
      set,
      parentArtifactId,
      judgeSessionId,
      author,
      model,
      cwd,
      projectRoot: pr,
    }) => {
      const projectRoot = resolveActive({ cwd, projectRoot: pr });
      const server = await serverFor(projectRoot);
      const updated = server.store.updateArtifact(id, {
        title,
        html,
        set,
        parentArtifactId,
        judgeSessionId,
        author,
        model,
      });
      if (!updated) {
        return text({ error: "not_found", id, projectRoot });
      }
      await refresh(projectRoot);
      return text({
        id: updated.id,
        title: updated.title,
        set: updated.set ?? null,
        parentArtifactId: updated.parentArtifactId ?? null,
        author: updated.author ?? null,
        model: updated.model ?? null,
        judgeSessionId: updated.judgeSessionId ?? updated.sessionId,
        sessionId: updated.sessionId,
        projectRoot,
        canvasUrl: server.url,
      });
    },
  );

  mcp.tool(
    "list_design_artifacts",
    "List design artifacts on the active project canvas (metadata only). Optionally filter by set.",
    {
      set: z
        .string()
        .optional()
        .describe("If set, only return artifacts in this board/set."),
      ...projectArgs,
    },
    async (args) => {
      const projectRoot = resolveActive(args);
      const server = await serverFor(projectRoot);
      let artifacts = server.store.listArtifacts().map(({ html: _h, ...m }) => m);
      if (args.set?.trim()) {
        const want = args.set.trim();
        artifacts = artifacts.filter((a) => (a.set ?? "").trim() === want);
      }
      return text({ projectRoot, sessionId, set: args.set ?? null, artifacts });
    },
  );

  mcp.tool(
    "await_design_set",
    "Block until a board/set has at least `count` artifacts (swarm fan-in), then return their metadata. Does not wait for builder judgment—call await_judgment after.",
    {
      set: z.string().describe("Board/set name children are publishing into"),
      count: z
        .number()
        .int()
        .positive()
        .max(32)
        .describe("Minimum number of artifacts expected in the set"),
      timeoutMs: z
        .number()
        .int()
        .positive()
        .max(600_000)
        .optional()
        .describe("Max wait in ms (default 300000)"),
      pollMs: z.number().int().positive().max(10_000).optional(),
      ...projectArgs,
    },
    async ({ set, count, timeoutMs, pollMs, cwd, projectRoot: pr }) => {
      const projectRoot = resolveActive({ cwd, projectRoot: pr });
      const timeout = timeoutMs ?? 300_000;
      const interval = pollMs ?? 500;
      const start = Date.now();
      for (;;) {
        const server = await serverFor(projectRoot);
        const artifacts = server.store
          .listArtifactsInSet(set)
          .map(({ html: _h, ...m }) => m);
        if (artifacts.length >= count) {
          return text({
            sessionId,
            projectRoot,
            set,
            count: artifacts.length,
            ready: true,
            waitedMs: Date.now() - start,
            artifacts,
            canvasUrl: server.url,
          });
        }
        if (Date.now() - start >= timeout) {
          return text({
            sessionId,
            projectRoot,
            set,
            count: artifacts.length,
            ready: false,
            timedOut: true,
            waitedMs: Date.now() - start,
            artifacts,
            canvasUrl: server.url,
          });
        }
        await new Promise((r) => setTimeout(r, interval));
      }
    },
  );

  mcp.tool(
    "remove_design_artifact",
    "Remove a design artifact from the project canvas and design store.",
    { id: z.string(), ...projectArgs },
    async ({ id, cwd, projectRoot: pr }) => {
      const projectRoot = resolveActive({ cwd, projectRoot: pr });
      const server = await serverFor(projectRoot);
      const ok = server.store.removeArtifact(id);
      await refresh(projectRoot);
      return text({ ok, id, projectRoot });
    },
  );

  mcp.tool(
    "get_judgments",
    "Drain pending builder judgments for this agent session (non-blocking).",
    projectArgs,
    async (args) => {
      const projectRoot = resolveActive(args);
      const server = await serverFor(projectRoot);
      const judgments = server.store.drainJudgments(sessionId);
      return text({ sessionId, projectRoot, judgments });
    },
  );

  mcp.tool(
    "await_judgment",
    "Block until at least one builder judgment arrives for this session, then drain them.",
    {
      timeoutMs: z
        .number()
        .int()
        .positive()
        .max(600_000)
        .optional()
        .describe("Max wait in ms (default 300000)"),
      pollMs: z.number().int().positive().max(10_000).optional(),
      ...projectArgs,
    },
    async ({ timeoutMs, pollMs, cwd, projectRoot: pr }) => {
      const projectRoot = resolveActive({ cwd, projectRoot: pr });
      let server = await serverFor(projectRoot);
      const timeout = timeoutMs ?? 300_000;
      const interval = pollMs ?? 500;
      const start = Date.now();
      for (;;) {
        server = await serverFor(projectRoot);
        const pending = server.store.peekJudgments(sessionId);
        if (pending.length) {
          const judgments = server.store.drainJudgments(sessionId);
          return text({
            sessionId,
            projectRoot,
            judgments,
            waitedMs: Date.now() - start,
          });
        }
        if (Date.now() - start >= timeout) {
          return text({
            sessionId,
            projectRoot,
            judgments: [],
            timedOut: true,
            waitedMs: Date.now() - start,
            canvasUrl: server.url,
          });
        }
        await new Promise((r) => setTimeout(r, interval));
      }
    },
  );

  const transport = new StdioServerTransport();
  await mcp.connect(transport);
}
