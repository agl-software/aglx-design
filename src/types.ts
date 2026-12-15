export type ArtifactId = string;
export type SessionId = string;
export type JudgmentId = string;

export interface DesignArtifact {
  id: ArtifactId;
  /** Session that created the artifact (child or solo agent). */
  sessionId: SessionId;
  title: string;
/** Optional board label; variants that share a set render as one compare grid. */
  set?: string;
  /**
   * Workflow nesting: when set, this artifact’s deliverable is shown indented
   * under the named parent variant in the left rail (subsequent step after that pick).
   */
  parentArtifactId?: ArtifactId;
  /**
   * Session that should receive judgments for this artifact.
   * Defaults to sessionId. Orchestrators set this to their own session so
   * swarm children publish variants but the parent awaits the pick.
   */
  judgeSessionId?: SessionId;
  /** Short label for who produced this variant (agent name, role, etc.). */
  author?: string;
  /** Model id/label when variants come from different models. */
  model?: string;
  /** Latest builder judgment stamped on this artifact (survives queue drain). */
  lastJudgment?: {
    choice: string;
    at: string;
    note?: string;
  };
  html: string;
  createdAt: string;
  updatedAt: string;
}

export interface Judgment {
  id: JudgmentId;
  sessionId: SessionId;
  artifactId: ArtifactId | null;
  payload: unknown;
  createdAt: string;
}

export interface ServerMeta {
  token: string;
  port: number;
  projectRoot: string;
  startedAt: string;
}

export interface DesignState {
  artifacts: DesignArtifact[];
  judgments: Judgment[];
}
