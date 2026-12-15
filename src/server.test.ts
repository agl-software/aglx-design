import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { startDesignServer } from "./server.js";

const temps: string[] = [];
const servers: Array<{ close: () => Promise<void> }> = [];

function tempProject(): string {
  const dir = mkdtempSync(join(tmpdir(), "aglx-design-srv-"));
  temps.push(dir);
  return dir;
}

afterEach(async () => {
  while (servers.length) {
    await servers.pop()!.close();
  }
  while (temps.length) {
    rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

describe("design server", () => {
  it("serves health and accepts a judgment for a session", async () => {
    const projectRoot = tempProject();
    const server = await startDesignServer(projectRoot, { port: 0 });
    // port 0 may not work with our tryListen - use explicit high port
    servers.push(server);

    const health = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(health.status).toBe(200);
    const healthBody = (await health.json()) as { projectRoot: string };
    expect(healthBody.projectRoot).toBe(projectRoot);

    const art = server.store.createArtifact({
      sessionId: "agent-1",
      title: "Card",
      html: "<html><body><h1>Hi</h1></body></html>",
    });

    const view = await fetch(
      `http://127.0.0.1:${server.port}/artifact/${art.id}/view`,
    );
    expect(view.status).toBe(200);
    const html = await view.text();
    expect(html).toContain("Hi");
    expect(html).toContain("aglx.judge");
    expect(html).toContain("window.agl = window.aglx");

    const judged = await fetch(`http://127.0.0.1:${server.port}/api/judgment`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-aglx-design-token": server.token,
      },
      body: JSON.stringify({
        sessionId: "agent-1",
        artifactId: art.id,
        payload: { choice: "approve" },
      }),
    });
    expect(judged.status).toBe(201);

    const drained = server.store.drainJudgments("agent-1");
    expect(drained).toHaveLength(1);
    expect(drained[0]?.payload).toEqual({ choice: "approve" });
  });

  it("injects project context.css into artifact views", async () => {
    const projectRoot = tempProject();
    const { writeFileSync, mkdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    mkdirSync(join(projectRoot, ".aglx-design"), { recursive: true });
    writeFileSync(
      join(projectRoot, ".aglx-design", "context.css"),
      ":root { --brand: #112233; }",
      "utf8",
    );
    const server = await startDesignServer(projectRoot, { port: 0 });
    servers.push(server);
    const art = server.store.createArtifact({
      sessionId: "s",
      title: "T",
      html: "<!doctype html><html><head></head><body><p>hi</p></body></html>",
    });
    const view = await fetch(
      `http://127.0.0.1:${server.port}/artifact/${art.id}/view`,
    );
    const html = await view.text();
    expect(html).toContain("data-aglx-context");
    expect(html).toContain("--brand: #112233");
  });

  it("routes judgment to judgeSessionId when client omits sessionId", async () => {
    const projectRoot = tempProject();
    const server = await startDesignServer(projectRoot, { port: 0 });
    servers.push(server);

    const art = server.store.createArtifact({
      sessionId: "child-1",
      judgeSessionId: "parent-1",
      set: "board",
      author: "child-1",
      title: "Variant",
      html: "<html><body>V</body></html>",
    });

    const judged = await fetch(`http://127.0.0.1:${server.port}/api/judgment`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-aglx-design-token": server.token,
      },
      body: JSON.stringify({
        artifactId: art.id,
        payload: { choice: "pick" },
      }),
    });
    expect(judged.status).toBe(201);
    expect(server.store.drainJudgments("child-1")).toHaveLength(0);
    const parentGot = server.store.drainJudgments("parent-1");
    expect(parentGot).toHaveLength(1);
    expect(parentGot[0]?.payload).toEqual({ choice: "pick" });
  });

  it("focus reports zero delivered when no canvas is connected", async () => {
    const server = await startDesignServer(tempProject(), { port: 0 });
    servers.push(server);
    const res = await fetch(`http://127.0.0.1:${server.port}/api/focus`, {
      method: "POST",
      headers: { "x-aglx-design-token": server.token },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ delivered: 0 });
  });

  it("focus is delivered to a connected canvas over SSE", async () => {
    const server = await startDesignServer(tempProject(), { port: 0 });
    servers.push(server);
    const ctrl = new AbortController();
    const events = await fetch(
      `http://127.0.0.1:${server.port}/events?token=${server.token}`,
      { signal: ctrl.signal },
    );
    const reader = events.body!.getReader();
    const decoder = new TextDecoder();
    await reader.read(); // hello

    const res = await fetch(`http://127.0.0.1:${server.port}/api/focus`, {
      method: "POST",
      headers: { "x-aglx-design-token": server.token },
      body: JSON.stringify({ artifactId: "abc" }),
    });
    expect(await res.json()).toEqual({ delivered: 1 });

    const chunk = decoder.decode((await reader.read()).value);
    expect(chunk).toContain("event: focus");
    expect(chunk).toContain('"artifactId":"abc"');
    ctrl.abort();
  });

  it("focus requires the token", async () => {
    const server = await startDesignServer(tempProject(), { port: 0 });
    servers.push(server);
    const res = await fetch(`http://127.0.0.1:${server.port}/api/focus`, {
      method: "POST",
    });
    expect(res.status).toBe(401);
  });

  it("rejects judgment without token", async () => {
    const server = await startDesignServer(tempProject(), { port: 0 });
    servers.push(server);
    const res = await fetch(`http://127.0.0.1:${server.port}/api/judgment`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "x", payload: {} }),
    });
    expect(res.status).toBe(401);
  });
});
