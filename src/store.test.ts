import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DesignStore } from "./store.js";

const temps: string[] = [];

function tempProject(): string {
  const dir = mkdtempSync(join(tmpdir(), "aglx-design-proj-"));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length) {
    rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

describe("DesignStore", () => {
  it("migrates a legacy .agl-design store and git-ignores itself", () => {
    const root = tempProject();
    const first = new DesignStore(root);
    const art = first.createArtifact({ sessionId: "s", title: "Old", html: "<p>old</p>" });
    renameSync(join(root, ".aglx-design"), join(root, ".agl-design"));

    const store = new DesignStore(root);
    expect(existsSync(join(root, ".agl-design"))).toBe(false);
    expect(store.readArtifactHtml(art.id)).toContain("old");
    expect(readFileSync(join(root, ".aglx-design", ".gitignore"), "utf8")).toBe("*\n");
  });

  it("creates and lists artifacts tagged to a session", () => {
    const store = new DesignStore(tempProject());
    const art = store.createArtifact({
      sessionId: "sess-1",
      title: "Hero A",
      html: "<html><body>A</body></html>",
    });
    expect(art.id).toBeTruthy();
    expect(store.listArtifacts()).toEqual([
      expect.objectContaining({
        id: art.id,
        sessionId: "sess-1",
        title: "Hero A",
      }),
    ]);
    expect(store.readArtifactHtml(art.id)).toContain("A");
  });

  it("updates artifact html and title", () => {
    const store = new DesignStore(tempProject());
    const art = store.createArtifact({
      sessionId: "s",
      title: "Old",
      html: "<html><body>1</body></html>",
    });
    const updated = store.updateArtifact(art.id, {
      title: "New",
      html: "<html><body>2</body></html>",
    });
    expect(updated?.title).toBe("New");
    expect(store.readArtifactHtml(art.id)).toContain("2");
  });

  it("persists across store instances", () => {
    const root = tempProject();
    const a = new DesignStore(root);
    const art = a.createArtifact({
      sessionId: "s",
      title: "Keep",
      html: "<html><body>keep</body></html>",
    });
    const b = new DesignStore(root);
    expect(b.listArtifacts().map((x) => x.id)).toEqual([art.id]);
  });

  it("records judgments and drains by session", () => {
    const store = new DesignStore(tempProject());
    const art = store.createArtifact({
      sessionId: "s1",
      title: "V1",
      html: "<html></html>",
    });
    store.addJudgment({
      sessionId: "s1",
      artifactId: art.id,
      payload: { choice: "approve" },
    });
    store.addJudgment({
      sessionId: "s2",
      artifactId: null,
      payload: { note: "other session" },
    });
    const drained = store.drainJudgments("s1");
    expect(drained).toHaveLength(1);
    expect(drained[0]?.payload).toEqual({ choice: "approve" });
    expect(store.drainJudgments("s1")).toHaveLength(0);
    expect(store.drainJudgments("s2")).toHaveLength(1);
  });

  it("removes an artifact", () => {
    const store = new DesignStore(tempProject());
    const art = store.createArtifact({
      sessionId: "s",
      title: "X",
      html: "<html></html>",
    });
    expect(store.removeArtifact(art.id)).toBe(true);
    expect(store.listArtifacts()).toEqual([]);
  });

  it("stores set attribution and judgment routing for swarm variants", () => {
    const store = new DesignStore(tempProject());
    const art = store.createArtifact({
      sessionId: "child-a",
      judgeSessionId: "orchestrator",
      set: "Spoke — swarm",
      author: "direction-a",
      model: "claude-opus",
      title: "Brutalist rack",
      html: "<html><body>A</body></html>",
    });
    expect(art.set).toBe("Spoke — swarm");
    expect(art.author).toBe("direction-a");
    expect(art.model).toBe("claude-opus");
    expect(art.judgeSessionId).toBe("orchestrator");
    expect(store.judgmentTargetSession(art.id)).toBe("orchestrator");
    expect(store.listArtifactsInSet("Spoke — swarm")).toHaveLength(1);
    expect(store.listArtifactsInSet("other")).toHaveLength(0);
  });

  it("stamps lastJudgment on the artifact and keeps it after drain", () => {
    const store = new DesignStore(tempProject());
    const art = store.createArtifact({
      sessionId: "s",
      title: "V",
      html: "<html></html>",
    });
    store.addJudgment({
      sessionId: "s",
      artifactId: art.id,
      payload: { choice: "pick", text: "go" },
    });
    store.drainJudgments("s");
    const again = store.getArtifact(art.id);
    expect(again?.lastJudgment?.choice).toBe("pick");
    expect(again?.lastJudgment?.note).toBe("go");
  });

  it("resetDesignData clears artifacts and files", () => {
    const store = new DesignStore(tempProject());
    store.createArtifact({
      sessionId: "s",
      title: "X",
      html: "<html>x</html>",
    });
    const result = store.resetDesignData();
    expect(result.removedArtifacts).toBe(1);
    expect(store.listArtifacts()).toEqual([]);
  });
});

  it("stores parentArtifactId for workflow nesting", () => {
    const store = new DesignStore(tempProject());
    const parent = store.createArtifact({
      sessionId: "s",
      title: "Sign-in A",
      html: "<html></html>",
      set: "Sign-in",
    });
    const child = store.createArtifact({
      sessionId: "s",
      title: "Sources stacked",
      html: "<html></html>",
      set: "Sources",
      parentArtifactId: parent.id,
    });
    expect(store.getArtifact(child.id)?.parentArtifactId).toBe(parent.id);
  });

