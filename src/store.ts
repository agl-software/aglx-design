import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import type {
  DesignArtifact,
  DesignState,
  Judgment,
  ServerMeta,
} from "./types.js";

const STORE_DIR = ".aglx-design";
/** Pre-rename store dir; migrated in place on first open. */
const LEGACY_STORE_DIR = ".agl-design";
const STATE_FILE = "state.json";
const META_FILE = "server.json";
const ARTIFACTS_DIR = "artifacts";

function emptyState(): DesignState {
  return { artifacts: [], judgments: [] };
}

function choiceFromPayload(payload: unknown): string {
  if (payload && typeof payload === "object" && "choice" in payload) {
    const c = (payload as { choice?: unknown }).choice;
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return "judgment";
}

function noteFromPayload(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const p = payload as { text?: unknown; note?: unknown };
  if (typeof p.text === "string" && p.text.trim()) return p.text.trim();
  if (typeof p.note === "string" && p.note.trim()) return p.note.trim();
  return undefined;
}

export class DesignStore {
  readonly projectRoot: string;
  readonly storePath: string;

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot;
    this.storePath = join(projectRoot, STORE_DIR);
    const legacy = join(projectRoot, LEGACY_STORE_DIR);
    if (!existsSync(this.storePath) && existsSync(legacy)) {
      renameSync(legacy, this.storePath);
    }
    mkdirSync(join(this.storePath, ARTIFACTS_DIR), { recursive: true });
    // Store holds the server token; ignore itself in any repo regardless of
    // the project's own .gitignore.
    const ignore = join(this.storePath, ".gitignore");
    if (!existsSync(ignore)) writeFileSync(ignore, "*\n", "utf8");
    if (!existsSync(this.statePath())) {
      this.writeState(emptyState());
    }
  }

  private statePath(): string {
    return join(this.storePath, STATE_FILE);
  }

  private metaPath(): string {
    return join(this.storePath, META_FILE);
  }

  private artifactPath(id: string): string {
    return join(this.storePath, ARTIFACTS_DIR, `${id}.html`);
  }

  private readState(): DesignState {
    try {
      const raw = readFileSync(this.statePath(), "utf8");
      const parsed = JSON.parse(raw) as DesignState;
      return {
        artifacts: parsed.artifacts ?? [],
        judgments: parsed.judgments ?? [],
      };
    } catch {
      return emptyState();
    }
  }

  private writeState(state: DesignState): void {
    writeFileSync(this.statePath(), JSON.stringify(state, null, 2), "utf8");
  }

  listArtifacts(): DesignArtifact[] {
    return this.readState().artifacts.map((a) => ({
      ...a,
      html: this.readArtifactHtml(a.id) ?? a.html ?? "",
    }));
  }

  getArtifact(id: string): DesignArtifact | undefined {
    return this.listArtifacts().find((a) => a.id === id);
  }

  readArtifactHtml(id: string): string | undefined {
    try {
      return readFileSync(this.artifactPath(id), "utf8");
    } catch {
      return undefined;
    }
  }

createArtifact(input: {
    sessionId: string;
    title: string;
    html: string;
    set?: string;
    parentArtifactId?: string;
    judgeSessionId?: string;
    author?: string;
    model?: string;
  }): DesignArtifact {
    const now = new Date().toISOString();
    const artifact: DesignArtifact = {
      id: randomUUID(),
      sessionId: input.sessionId,
      title: input.title,
      html: input.html,
      createdAt: now,
      updatedAt: now,
    };
    if (input.set?.trim()) artifact.set = input.set.trim();
    if (input.parentArtifactId?.trim()) {
      artifact.parentArtifactId = input.parentArtifactId.trim();
    }
    if (input.judgeSessionId?.trim()) {
      artifact.judgeSessionId = input.judgeSessionId.trim();
    }
    if (input.author?.trim()) artifact.author = input.author.trim();
    if (input.model?.trim()) artifact.model = input.model.trim();
    writeFileSync(this.artifactPath(artifact.id), input.html, "utf8");
    const state = this.readState();
    const { html: _html, ...meta } = artifact;
    state.artifacts.push({ ...meta, html: "" });
    this.writeState(state);
    return artifact;
  }

  updateArtifact(
    id: string,
patch: {
      title?: string;
      html?: string;
      set?: string | null;
      parentArtifactId?: string | null;
      judgeSessionId?: string | null;
      author?: string | null;
      model?: string | null;
    },
  ): DesignArtifact | undefined {
    const state = this.readState();
    const idx = state.artifacts.findIndex((a) => a.id === id);
    if (idx < 0) return undefined;
    const current = state.artifacts[idx]!;
    const now = new Date().toISOString();
    if (patch.title !== undefined) current.title = patch.title;
if (patch.set !== undefined) {
      if (patch.set === null || patch.set.trim() === "") delete current.set;
      else current.set = patch.set.trim();
    }
    if (patch.parentArtifactId !== undefined) {
      if (
        patch.parentArtifactId === null ||
        patch.parentArtifactId.trim() === ""
      ) {
        delete current.parentArtifactId;
      } else current.parentArtifactId = patch.parentArtifactId.trim();
    }
    if (patch.judgeSessionId !== undefined) {
      if (patch.judgeSessionId === null || patch.judgeSessionId.trim() === "") {
        delete current.judgeSessionId;
      } else current.judgeSessionId = patch.judgeSessionId.trim();
    }
    if (patch.author !== undefined) {
      if (patch.author === null || patch.author.trim() === "") delete current.author;
      else current.author = patch.author.trim();
    }
    if (patch.model !== undefined) {
      if (patch.model === null || patch.model.trim() === "") delete current.model;
      else current.model = patch.model.trim();
    }
    if (patch.html !== undefined) {
      writeFileSync(this.artifactPath(id), patch.html, "utf8");
    }
    current.updatedAt = now;
    state.artifacts[idx] = current;
    this.writeState(state);
    return this.getArtifact(id);
  }

  /** Session that should receive judgments for an artifact. */
  judgmentTargetSession(artifactId: string | null | undefined): string | undefined {
    if (!artifactId) return undefined;
    const art = this.getArtifact(artifactId);
    if (!art) return undefined;
    return art.judgeSessionId?.trim() || art.sessionId;
  }

  listArtifactsInSet(setName: string): DesignArtifact[] {
    const want = setName.trim();
    return this.listArtifacts().filter((a) => (a.set ?? "").trim() === want);
  }

  removeArtifact(id: string): boolean {
    const state = this.readState();
    const before = state.artifacts.length;
    state.artifacts = state.artifacts.filter((a) => a.id !== id);
    if (state.artifacts.length === before) return false;
    this.writeState(state);
    try {
      rmSync(this.artifactPath(id));
    } catch {
      /* already gone */
    }
    return true;
  }

  addJudgment(input: {
    sessionId: string;
    artifactId: string | null;
    payload: unknown;
  }): Judgment {
    const judgment: Judgment = {
      id: randomUUID(),
      sessionId: input.sessionId,
      artifactId: input.artifactId,
      payload: input.payload,
      createdAt: new Date().toISOString(),
    };
    const state = this.readState();
    state.judgments.push(judgment);
    if (input.artifactId) {
      const idx = state.artifacts.findIndex((a) => a.id === input.artifactId);
      if (idx >= 0) {
        const choice = choiceFromPayload(input.payload);
        const note = noteFromPayload(input.payload);
        state.artifacts[idx]!.lastJudgment = {
          choice,
          at: judgment.createdAt,
          ...(note ? { note } : {}),
        };
        state.artifacts[idx]!.updatedAt = judgment.createdAt;
      }
    }
    this.writeState(state);
    return judgment;
  }

  /** Remove all artifacts + pending judgments (keeps server token/port meta). */
  resetDesignData(): { removedArtifacts: number } {
    const state = this.readState();
    const removedArtifacts = state.artifacts.length;
    for (const a of state.artifacts) {
      try {
        rmSync(this.artifactPath(a.id));
      } catch {
        /* ignore */
      }
    }
    this.writeState(emptyState());
    return { removedArtifacts };
  }

  /** Return and clear pending judgments for a session. */
  drainJudgments(sessionId: string): Judgment[] {
    const state = this.readState();
    const matched = state.judgments.filter((j) => j.sessionId === sessionId);
    state.judgments = state.judgments.filter((j) => j.sessionId !== sessionId);
    this.writeState(state);
    return matched;
  }

  peekJudgments(sessionId: string): Judgment[] {
    return this.readState().judgments.filter((j) => j.sessionId === sessionId);
  }

  readMeta(): ServerMeta | undefined {
    try {
      return JSON.parse(readFileSync(this.metaPath(), "utf8")) as ServerMeta;
    } catch {
      return undefined;
    }
  }

  writeMeta(meta: ServerMeta): void {
    writeFileSync(this.metaPath(), JSON.stringify(meta, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
  }

  ensureToken(): string {
    const existing = this.readMeta();
    if (existing?.token) return existing.token;
    return randomBytes(24).toString("hex");
  }
}

/** Stable port in 47000–47999 derived from project root path. */
export function portForProject(projectRoot: string): number {
  let hash = 0;
  for (let i = 0; i < projectRoot.length; i++) {
    hash = (hash * 31 + projectRoot.charCodeAt(i)) >>> 0;
  }
  return 47000 + (hash % 1000);
}
