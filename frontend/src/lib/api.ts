const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const activeProjectStorageKey = "gamemind-active-project";
const projectChangeEvent = "gamemind-project-change";
let activeProjectUserId: string | null = null;

export interface GameProject {
  id: string;
  name: string;
  created_at: string;
}

export interface AuthUser {
  id: string;
  email: string;
  created_at: string;
}

export interface AuthSession {
  auth_required: boolean;
  user: AuthUser | null;
  gemini_byok_enabled?: boolean;
  gemini_key_configured?: boolean;
}

export interface WorkspaceMember {
  id: string;
  email: string;
  role: "owner" | "editor" | "viewer";
  joined_at: string;
}

function scopedActiveProjectStorageKey() {
  return activeProjectUserId ? `${activeProjectStorageKey}:${activeProjectUserId}` : activeProjectStorageKey;
}

function activeProjectId() {
  if (typeof window === "undefined") return "default_project";
  return window.localStorage.getItem(scopedActiveProjectStorageKey()) || (activeProjectUserId ? "" : "default_project");
}

export function getActiveProjectId() {
  return activeProjectId();
}

export function setActiveProjectId(projectId: string) {
  const storageKey = scopedActiveProjectStorageKey();
  if (projectId) {
    window.localStorage.setItem(storageKey, projectId);
  } else {
    window.localStorage.removeItem(storageKey);
  }
  window.dispatchEvent(new Event(projectChangeEvent));
}

/**
 * Project selection is scoped to the signed-in account. This prevents a
 * previously selected workspace from being reused when a different account
 * opens the dashboard in the same browser profile.
 */
export function setActiveProjectUser(userId: string | null) {
  if (activeProjectUserId === userId) return;
  activeProjectUserId = userId;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(projectChangeEvent));
}

export function subscribeToProjectChange(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(projectChangeEvent, callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(projectChangeEvent, callback);
  };
}

async function projectFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const projectId = activeProjectId();
  if (!headers.has("X-Game-Project-ID") && projectId) {
    headers.set("X-Game-Project-ID", projectId);
  }

  return globalThis.fetch(input, { ...init, headers, credentials: init.credentials ?? "include" });
}

// API calls are project-scoped unless an individual request supplies its own header.
const fetch = projectFetch;

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly runId?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export function requestFailureMessage(error: unknown, subject: string): string {
  if (error instanceof ApiRequestError && error.status === 401) return `${subject} unavailable. Sign in again, then retry.`;
  if (error instanceof ApiRequestError && error.status === 403) return `${subject} unavailable. Your account does not have access to this workspace.`;
  return `${subject} unavailable. Check the API connection and configured dashboard origin, then retry.`;
}

async function responseErrorMessage(response: Response, fallback: string): Promise<string> {
  const payload = await response.json().catch(() => ({}));
  const detail = payload?.detail;
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && typeof detail.message === "string") return detail.message;
  return fallback;
}

async function runtimeRequest<T>(
  path: string,
  projectId: string,
  fallback: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-Game-Project-ID", projectId);
  const response = await projectFetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (!response.ok) throw new ApiRequestError(await responseErrorMessage(response, fallback), response.status);
  return response.json();
}

export interface DocumentResponse {
  id: string;
  title: string;
  content_type: string;
  source_kind: string;
  source_document_id?: string | null;
  revision_number: number;
  created_at: string;
  updated_at: string;
  chunks_count: number;
}

export interface ChunkResponse {
  id: string;
  chunk_index: number;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface DocumentDetailResponse extends DocumentResponse {
  chunks: ChunkResponse[];
}

export interface RuntimeNpc {
  id: string;
  slug: string;
  name: string;
  title?: string;
}

export interface RuntimeCitation {
  document_id: string;
  chunk_id: string;
  title: string;
  similarity: number | null;
}

export interface RuntimeDialogueRequest {
  npc_slug: string;
  player_message: string;
  player_id: string;
  conversation_id?: string;
  prompt_version: string;
  source_document_id?: string;
}

export interface RuntimeDialogueResponse {
  conversation_id?: string;
  response_text: string;
  suggested_animation?: string;
  npc_emotions?: Record<string, number>;
  citations?: RuntimeCitation[];
}

export interface RuntimeQuestObjective {
  objective_index: number;
  description: string;
  target_type: string;
  target_id: string;
  quantity_required: number;
}

export interface RuntimeQuestGenerationRequest {
  npc_slug: string;
  player_id: string;
  player_level: number;
}

export interface RuntimeGeneratedQuest {
  npc_slug: string;
  title: string;
  description: string;
  difficulty: string;
  rewards: {
    gold: number;
    xp: number;
    items: string[];
  };
  objectives: RuntimeQuestObjective[];
}

export interface RuntimeQuestCreateRequest {
  npc_slug: string;
  title: string;
  description: string;
  difficulty: string;
  gold_reward: number;
  xp_reward: number;
  item_rewards: string[];
  objectives: RuntimeQuestObjective[];
}

export interface RuntimeCreatedQuest {
  id: string;
}

export interface RuntimeHintRequest {
  quest_id: string;
  player_id: string;
  hint_level: number;
}

export interface RuntimeHintResponse {
  hint: string;
}

export interface RuntimeHintStatusResponse {
  cooldown_remaining_seconds: number;
  current_level: number;
}

export interface RuntimeBundleResponse {
  blueprint_id: string;
  npcs: Array<{ slug: string }>;
}

export interface GddReviewFinding {
  title: string;
  severity: "covered" | "needs_decision" | "conflict";
  message: string;
  guidance?: string | null;
  priority: "critical" | "high" | "medium" | "low";
  recommended_source_kind?: string | null;
  citations: string[];
}

export interface GddReviewResponse {
  document_id: string;
  title: string;
  revision_number: number;
  summary: { covered: number; needs_decision: number; conflicts: number };
  findings: GddReviewFinding[];
}

export interface DesignDecision {
  id: string;
  document_id: string;
  game_project_id: string;
  category: string;
  title: string;
  guidance?: string | null;
  severity: "needs_decision" | "conflict";
  priority: "critical" | "high" | "medium" | "low";
  recommended_source_kind?: string | null;
  evidence_document_id?: string | null;
  decision?: string | null;
  status: "open" | "resolved";
  created_at: string;
  updated_at: string;
}

export interface DecisionCoverageResponse {
  document_id: string;
  revision_number: number;
  summary: {
    source_backed: number;
    needs_source_evidence: number;
    decision_open: number;
    evidence_attached: number;
  };
  items: Array<{
    decision_id: string;
    title: string;
    decision?: string | null;
    status: "open" | "resolved";
    origin_revision_number: number;
    evidence_status: "source_backed" | "needs_source_evidence" | "decision_open" | "evidence_attached";
    evidence_document_id?: string | null;
    evidence_document_title?: string | null;
    citations: string[];
  }>;
}

export interface TechnicalBriefTemplateResponse {
  filename: string;
  content: string;
}

export interface QueryResult {
  chunk_id: string;
  content: string;
  document_id: string;
  title: string;
  chunk_index: number;
  similarity: number;
  confidence: string;
  source_document_id?: string;
  revision_number?: number;
}

export interface QueryResponse {
  query: string;
  results: QueryResult[];
  message?: string | null;
}

export interface HealthResponse {
  status: string;
  database: string;
  chromadb: string;
  ai_mode: string;
  llm_provider: string;
  embedding_provider: string;
  vector_collection: string;
  vector_dimension: number;
}

export interface DesignAgentBlueprintSection {
  content: Record<string, unknown>;
  citations: string[];
  confidence: "High" | "Medium" | "Low";
  warnings: string[];
}

export interface DesignAgentArtifact {
  id: string;
  version: number;
  artifact_type: "draft" | "revision" | "final" | string;
  content: Record<string, DesignAgentBlueprintSection>;
  immutable: boolean;
  blueprint_id?: string | null;
  created_at: string;
}

export interface DesignAgentCritiqueFinding {
  severity: "high" | "medium" | "low";
  section: string;
  issue: string;
  recommendation: string;
  reference?: { artifact_path: string; artifact_value: unknown;
    evidence_chunk_id: string | null; evidence_quote: string | null; replacement?: unknown } | null;
}

export interface DesignAgentQualityMetric {
  key: string;
  label: string;
  value: number;
  passed: boolean;
  detail: string;
}

export interface DesignAgentQualityScorecard {
  metrics: DesignAgentQualityMetric[];
  overall_score: number;
  passed: boolean;
  blockers: string[];
  unresolved_assumptions: { record: string; assumption: string; section?: DesignAgentProposalConfirmation["section"]; record_id?: string }[];
  unsupported_sections?: string[];
  incomplete_sections?: string[];
  excluded_sections?: string[];
  unspecified_sections?: string[];
  assessed_sections?: string[];
  quest_integration_gaps?: { record_id: string; record: string; objectives: string[] }[];
  recovered_sections?: string[];
}

export interface DesignAgentProposalConfirmation {
  section: "npc_archetypes" | "quest_hooks";
  record_id: string;
  assumption: string;
}

export interface DesignAgentCritique {
  id: string;
  artifact_id: string;
  content: {
    verdict?: "ready_for_review" | "needs_revision" | string;
    findings?: DesignAgentCritiqueFinding[];
    summary?: string;
    quality_scorecard?: DesignAgentQualityScorecard;
  };
  provider_name: string;
  model_name: string;
  created_at: string;
}

export interface DesignFindingResolutionCreate {
  critique_id: string;
  artifact_sha256: string;
  critique_sha256: string;
  evidence_sha256: string;
  finding_id: string;
  reason: string;
  artifact_path: string;
  evidence_chunk_id: string;
  evidence_quote: string;
}

export interface DesignFindingResolution extends DesignFindingResolutionCreate {
  id: string;
  artifact_id: string;
  artifact_version: number;
  finding_index: number;
  artifact_value: unknown;
  reviewer_label: string;
  created_at: string;
}

export interface DesignFindingReview {
  artifact_id: string;
  critique_id: string;
    evidence_snapshot_id: string;
  artifact_sha256: string;
  critique_sha256: string;
  evidence_sha256: string;
  can_record: boolean;
  critique_blocked: boolean;
  system_checks?: DesignAgentCritique["content"] | null;
  findings: { finding_id: string; index: number; finding: DesignAgentCritiqueFinding;
    origin: "model" | "server" | "unknown"; can_resolve: boolean; resolution_applies: boolean; status_message: string }[];
  resolutions: DesignFindingResolution[];
}

export interface DraftQualityAdvisory {
  id: string;
  check: "quest_label_mismatch" | "objective_text_copied_as_dialogue" | "warning_in_rules"
    | "empty_quest_dialogue" | "quest_label_in_assumptions" | "runtime_value_without_support" | "quest_dialogue_narration";
  severity: "low" | "medium";
  paths: string[];
  message: string;
  values: Record<string, unknown>;
}

export interface DraftQualityEvaluation {
  artifact_id: string;
  advisories: DraftQualityAdvisory[];
}

export interface DesignAgentRun {
  id: string;
  game_project_id: string;
  objective: string;
  document_ids: string[];
  status: string;
  current_node?: string | null;
  provider_name: string;
  degraded: boolean;
  draft_evaluation?: DraftQualityEvaluation | null;
  has_evaluation?: boolean;
  defer_runtime?: boolean;
  gameplay_only?: boolean;
  allow_unspecified_memory?: boolean;
  retrieval_revision: number;
  revision_count: number;
  max_revisions: number;
  consecutive_revision_failures: number;
  max_consecutive_revision_failures: number;
  last_error?: string | null;
  approval_blocked_reason?: string | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
  current_artifact?: DesignAgentArtifact | null;
  critique?: DesignAgentCritique | null;
}

export interface DesignAgentTraceItem {
  id: string;
  node_name: string;
  attempt: number;
  status: string;
  provider_name?: string | null;
  model_name?: string | null;
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  details: Record<string, unknown>;
  error?: string | null;
  started_at: string;
  completed_at?: string | null;
}

export interface DesignAgentTrace {
  run_id: string;
  status: string;
  items: DesignAgentTraceItem[];
}

export interface DesignAgentEvidence {
  artifact_id: string;
  snapshot_id: string;
  revision: number;
  items: {
    chunk_id: string;
    document_id: string | null;
    title: string;
    content: string;
    chunk_index: number | null;
  }[];
}

export interface DesignAgentRuntimeExport {
  api_version: string;
  run_id: string;
  blueprint_id: string;
  game_project_id: string;
  runtime_data: Record<string, unknown>;
}

export interface DesignAgentEvaluationMetric {
  key: string;
  label: string;
  value: number;
  numerator: number;
  denominator: number;
  target: string;
  passed: boolean;
  source: "human_review" | "system_verified";
}

export interface DesignAgentEvaluation {
  id: string;
  run_id: string;
  game_project_id: string;
  rubric_version: string;
  evaluator_label: string;
  metrics: DesignAgentEvaluationMetric[];
  overall_score: number;
  passed: boolean;
  created_at: string;
}

export const api = {
  async updateGeminiKey(key: string | null): Promise<void> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/gemini-key`, {
      method: key === null ? "DELETE" : "PUT",
      credentials: "include",
      ...(key === null ? {} : {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      }),
    });
    if (!res.ok) throw new ApiRequestError(await responseErrorMessage(res, "Could not update your Gemini key."), res.status);
  },

  async getAuthSession(): Promise<AuthSession> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/session`, { credentials: "include" });
    if (res.status === 401) return { auth_required: true, user: null };
    if (!res.ok) throw new ApiRequestError("Could not verify your session.", res.status);
    return res.json();
  },

  async register(email: string, password: string): Promise<AuthUser> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/register`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || "Could not create your account.");
    }
    return res.json();
  },

  async login(email: string, password: string): Promise<AuthUser> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || "Invalid email or password.");
    }
    return res.json();
  },

  async logout(): Promise<void> {
    await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/logout`, { method: "POST", credentials: "include" });
  },

  async requestPasswordReset(email: string): Promise<void> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/password-reset/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    if (!res.ok) throw new Error("Could not request a password reset.");
  },

  async confirmPasswordReset(token: string, password: string): Promise<void> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/password-reset/confirm`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) });
    if (!res.ok) { const error = await res.json().catch(() => ({})); throw new Error(error.detail || "This reset link is invalid or expired."); }
  },

  async confirmEmailVerification(token: string): Promise<void> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/email-verification/confirm`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    if (!res.ok) { const error = await res.json().catch(() => ({})); throw new Error(error.detail || "This verification link is invalid or expired."); }
  },

  async requestEmailVerification(email: string): Promise<void> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/auth/email-verification/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    if (!res.ok) throw new Error("Could not request a verification link.");
  },

  async acceptInvitation(token: string): Promise<GameProject> {
    const res = await globalThis.fetch(`${API_BASE_URL}/api/v1/projects/invitations/accept`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    if (!res.ok) { const error = await res.json().catch(() => ({})); throw new Error(error.detail || "This invitation is invalid or expired."); }
    return res.json();
  },

  async getProjects(): Promise<GameProject[]> {
    const res = await fetch(`${API_BASE_URL}/api/v1/projects/`);
    if (!res.ok) throw new ApiRequestError("Failed to fetch workspaces", res.status);
    return res.json();
  },

  async createProject(name: string): Promise<GameProject> {
    const res = await fetch(`${API_BASE_URL}/api/v1/projects/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to create workspace");
    }
    return res.json();
  },

  async getWorkspaceMembers(projectId: string): Promise<WorkspaceMember[]> {
    const res = await fetch(`${API_BASE_URL}/api/v1/projects/${projectId}/members`, {
      credentials: "include",
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || "Could not load workspace members.");
    }
    return res.json();
  },

  async inviteWorkspaceMember(projectId: string, email: string, role: "editor" | "viewer"): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/v1/projects/${projectId}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, role }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || "Could not create the invitation.");
    }
  },

  async getHealth(): Promise<HealthResponse> {
    const res = await fetch(`${API_BASE_URL}/health`);
    if (!res.ok) throw new ApiRequestError("Health check failed", res.status);
    return res.json();
  },

  async getRuntimeDocuments(projectId: string, signal?: AbortSignal): Promise<DocumentResponse[]> {
    return runtimeRequest("/api/v1/documents/", projectId, "Documents could not be loaded for this project.", { signal });
  },

  async getRuntimeNpcs(projectId: string, signal?: AbortSignal): Promise<RuntimeNpc[]> {
    return runtimeRequest("/api/v1/npcs", projectId, "NPCs could not be loaded for this project.", { signal });
  },

  async getLatestRuntimeBundle(projectId: string, signal?: AbortSignal): Promise<RuntimeBundleResponse> {
    return runtimeRequest(
      "/api/v1/blueprints/runtime/latest-bundle",
      projectId,
      "No eligible runtime release is available for this project.",
      { signal },
    );
  },

  async sendRuntimeDialogue(
    projectId: string,
    playerId: string,
    payload: RuntimeDialogueRequest,
  ): Promise<RuntimeDialogueResponse> {
    return runtimeRequest("/api/v1/dialogue/chat", projectId, "Dialogue request failed.", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Player-ID": playerId },
      body: JSON.stringify(payload),
    });
  },

  async generateRuntimeQuest(
    projectId: string,
    playerId: string,
    payload: RuntimeQuestGenerationRequest,
  ): Promise<RuntimeGeneratedQuest> {
    return runtimeRequest("/api/v1/quests/generate", projectId, "Quest generation failed.", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Player-ID": playerId },
      body: JSON.stringify(payload),
    });
  },

  async createRuntimeQuest(
    projectId: string,
    playerId: string,
    payload: RuntimeQuestCreateRequest,
  ): Promise<RuntimeCreatedQuest> {
    return runtimeRequest("/api/v1/quests", projectId, "Generated quest could not be registered.", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Player-ID": playerId },
      body: JSON.stringify(payload),
    });
  },

  async startRuntimeQuest(
    projectId: string,
    playerId: string,
    questId: string,
  ): Promise<unknown> {
    return runtimeRequest("/api/v1/quests/progress", projectId, "Quest progress could not be started.", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Player-ID": playerId },
      body: JSON.stringify({ quest_id: questId, player_id: playerId }),
    });
  },

  async generateRuntimeHint(
    projectId: string,
    playerId: string,
    payload: RuntimeHintRequest,
  ): Promise<RuntimeHintResponse> {
    return runtimeRequest("/api/v1/hints/generate", projectId, "Hint could not be generated.", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Player-ID": playerId },
      body: JSON.stringify(payload),
    });
  },

  async getRuntimeHintStatus(
    projectId: string,
    playerId: string,
    questId: string,
  ): Promise<RuntimeHintStatusResponse> {
    const query = new URLSearchParams({ quest_id: questId, player_id: playerId });
    return runtimeRequest(`/api/v1/hints/status?${query.toString()}`, projectId, "Hint status could not be loaded.", {
      headers: { "X-Player-ID": playerId },
    });
  },

  async uploadDocument(file: File, sourceKind?: string): Promise<DocumentResponse> {
    const formData = new FormData();
    formData.append("file", file);
    if (sourceKind) formData.append("source_kind", sourceKind);

    const res = await fetch(`${API_BASE_URL}/api/v1/documents/upload`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to upload document");
    }
    return res.json();
  },

  async updateDocumentSourceKind(id: string, sourceKind: string): Promise<DocumentResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents/${id}/source-kind`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_kind: sourceKind }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not update source type");
    }
    return res.json();
  },

  async uploadDocumentRevision(documentId: string, file: File): Promise<DocumentResponse> {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_BASE_URL}/api/v1/documents/${documentId}/revision`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to upload document revision");
    }
    return res.json();
  },

  async loadFrostpeakDemoDocument(): Promise<DocumentResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents/demo/frostpeak`, {
      method: "POST",
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to load Frostpeak demo document");
    }
    return res.json();
  },

  async getDocuments(): Promise<DocumentResponse[]> {
    return runtimeRequest("/api/v1/documents/", activeProjectId(), "Failed to fetch documents");
  },

  async getDocument(id: string): Promise<DocumentDetailResponse> {
    return runtimeRequest(`/api/v1/documents/${id}`, activeProjectId(), "Failed to fetch document details");
  },

  async reviewDocument(id: string): Promise<GddReviewResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/reviews/documents/${id}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not review this source document");
    }
    return res.json();
  },

  async getDesignDecisions(documentId: string): Promise<DesignDecision[]> {
    return runtimeRequest(`/api/v1/decisions/?document_id=${documentId}`, activeProjectId(), "Could not load design decisions");
  },

  async syncDesignDecisions(documentId: string): Promise<DesignDecision[]> {
    const res = await fetch(`${API_BASE_URL}/api/v1/decisions/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ document_id: documentId }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not create design decisions");
    }
    return res.json();
  },

  async getDecisionCoverage(documentId: string): Promise<DecisionCoverageResponse> {
    return runtimeRequest(`/api/v1/decisions/coverage?document_id=${documentId}`, activeProjectId(), "Could not assess decision coverage");
  },

  async updateDesignDecision(id: string, payload: { decision?: string; status?: "open" | "resolved" }): Promise<DesignDecision> {
    const res = await fetch(`${API_BASE_URL}/api/v1/decisions/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not save design decision");
    }
    return res.json();
  },

  async attachDecisionEvidence(id: string, evidenceDocumentId: string): Promise<DesignDecision> {
    const res = await fetch(`${API_BASE_URL}/api/v1/decisions/${id}/evidence`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evidence_document_id: evidenceDocumentId }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not attach the evidence source");
    }
    return res.json();
  },

  async getTechnicalBriefTemplate(documentId: string): Promise<TechnicalBriefTemplateResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents/${documentId}/templates/technical-brief`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not prepare the technical brief template");
    }
    return res.json();
  },

  async deleteDocument(id: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Failed to delete document");
  },

  async queryLore(query: string, limit: number = 5, includeHistory: boolean = false): Promise<QueryResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/query`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, limit, include_history: includeHistory }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to query lore");
    }
    return res.json();
  },

  // NPC Studio CRUD Endpoints
  async getNPCs(): Promise<NPCProfile[]> {
    const res = await fetch(`${API_BASE_URL}/api/v1/npcs`);
    if (!res.ok) throw new Error("Failed to fetch NPC profiles");
    return res.json();
  },

  async getNPC(id: string): Promise<NPCProfile> {
    const res = await fetch(`${API_BASE_URL}/api/v1/npcs/${id}`);
    if (!res.ok) throw new Error("Failed to fetch NPC profile details");
    return res.json();
  },

  async createNPC(npc: NPCProfileCreate): Promise<NPCProfile> {
    const res = await fetch(`${API_BASE_URL}/api/v1/npcs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(npc),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (Array.isArray(errData.detail)) {
        // Validation error array
        const messages = errData.detail.map((d: { loc: (string | number)[]; msg: string }) => `${d.loc.join(".")}: ${d.msg}`);
        throw new Error(messages.join(" | "));
      }
      throw new Error(errData.detail || "Failed to create NPC profile");
    }
    return res.json();
  },

  async updateNPC(id: string, npc: NPCProfileUpdate): Promise<NPCProfile> {
    const res = await fetch(`${API_BASE_URL}/api/v1/npcs/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(npc),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (Array.isArray(errData.detail)) {
        const messages = errData.detail.map((d: { loc: (string | number)[]; msg: string }) => `${d.loc.join(".")}: ${d.msg}`);
        throw new Error(messages.join(" | "));
      }
      throw new Error(errData.detail || "Failed to update NPC profile");
    }
    return res.json();
  },

  async deleteNPC(id: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/v1/npcs/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to delete NPC profile");
    }
  },

  async assembleDialogue(payload: DialogueAssembleRequest): Promise<DialogueAssembleResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/dialogue/assemble`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (Array.isArray(errData.detail)) {
        const messages = errData.detail.map((d: { loc: (string | number)[]; msg: string }) => `${d.loc.join(".")}: ${d.msg}`);
        throw new Error(messages.join(" | "));
      }
      throw new Error(errData.detail || "Failed to assemble dialogue prompt");
    }
    return res.json();
  },

  async chatDialogue(payload: DialogueChatRequest): Promise<DialogueChatResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/dialogue/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (Array.isArray(errData.detail)) {
        const messages = errData.detail.map((d: { loc: (string | number)[]; msg: string }) => `${d.loc.join(".")}: ${d.msg}`);
        throw new Error(messages.join(" | "));
      }
      throw new Error(errData.detail || "Failed to execute dialogue chat");
    }
    return res.json();
  },

  async getOverviewMetrics(): Promise<OverviewMetrics> {
    return runtimeRequest("/api/v1/analytics/overview", activeProjectId(), "Failed to fetch analytics overview");
  },

  async getNPCCosts(): Promise<NPCCostBreakdown[]> {
    return runtimeRequest("/api/v1/analytics/costs", activeProjectId(), "Failed to fetch NPC cost breakdowns");
  },

  async getMemoryMetrics(): Promise<MemoryMetrics> {
    return runtimeRequest("/api/v1/analytics/memory", activeProjectId(), "Failed to fetch memory analytics metrics");
  },

  async getTelemetryLogs(params?: { npc_slug?: string; action_type?: string; limit?: number; offset?: number }): Promise<PaginatedLogs> {
    const queryParts = [];
    if (params?.npc_slug) queryParts.push(`npc_slug=${params.npc_slug}`);
    if (params?.action_type) queryParts.push(`action_type=${params.action_type}`);
    if (params?.limit) queryParts.push(`limit=${params.limit}`);
    if (params?.offset) queryParts.push(`offset=${params.offset}`);
    const queryStr = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    return runtimeRequest(`/api/v1/analytics/logs${queryStr}`, activeProjectId(), "Failed to fetch telemetry logs");
  },

  async getQuests(): Promise<QuestResponse[]> {
    const res = await fetch(`${API_BASE_URL}/api/v1/quests`);
    if (!res.ok) throw new Error("Failed to fetch quests");
    return res.json();
  },

  async generateHint(payload: HintGenerateRequest): Promise<HintResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/hints/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to generate hint");
    }
    return res.json();
  },

  async getHintStatus(questId: string, playerId: string): Promise<HintStatusResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/hints/status?quest_id=${questId}&player_id=${playerId}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to fetch hint status");
    }
    return res.json();
  },

  async getDesignAgentRuns(): Promise<DesignAgentRun[]> {
    return runtimeRequest("/api/v1/design-agent/runs", activeProjectId(), "Could not load design-agent runs");
  },

  async createDesignAgentRun(payload: {
    objective: string;
    document_ids: string[];
    max_revisions?: number;
    hosted_provider_consent?: boolean;
    fresh_dialogue?: boolean;
    defer_runtime?: boolean;
    gameplay_only?: boolean;
    allow_unspecified_memory?: boolean;
    dialogue_policy?: string | null;
  }): Promise<DesignAgentRun> {
    const res = await fetch(`${API_BASE_URL}/api/v1/design-agent/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const detail = errData.detail;
      throw new ApiRequestError(
        typeof detail === "string" ? detail : typeof detail?.message === "string" ? detail.message : "Could not start the design-agent run",
        res.status,
        [502, 503].includes(res.status) && typeof detail?.run_id === "string" ? detail.run_id : undefined,
      );
    }
    return res.json();
  },

  async getDesignAgentRun(runId: string): Promise<DesignAgentRun> {
    const res = await fetch(`${API_BASE_URL}/api/v1/design-agent/runs/${runId}`);
    if (!res.ok) throw new Error("Could not refresh this design-agent run");
    return res.json();
  },

  async reviewDesignAgentRun(
    runId: string,
    payload: { decision: "approve" | "reject" | "request_correction"; reason?: string; target_sections?: string[]; target_paths?: string[];
      artifact_id?: string; confirmed_proposals?: DesignAgentProposalConfirmation[]; acknowledge_degraded?: boolean },
  ): Promise<DesignAgentRun> {
    const res = await fetch(`${API_BASE_URL}/api/v1/design-agent/runs/${runId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new ApiRequestError(await responseErrorMessage(res, "Could not submit the review decision"), res.status);
    }
    return res.json();
  },

  async retryDesignAgentCritique(runId: string, projectId: string,
    payload: { artifact_id: string; failed_execution_id: string; hosted_provider_consent: boolean }): Promise<DesignAgentRun> {
    return runtimeRequest(`/api/v1/design-agent/runs/${encodeURIComponent(runId)}/retry-critique`, projectId,
      "Could not retry the saved draft review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  },

  async getDesignAgentEvidence(runId: string, artifactId: string): Promise<DesignAgentEvidence> {
    return runtimeRequest(
      `/api/v1/design-agent/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(artifactId)}/evidence`,
      activeProjectId(), "Could not load this draft's frozen evidence",
    );
  },

  async getDesignFindingReviews(runId: string, artifactId: string, projectId: string): Promise<DesignFindingReview> {
    return runtimeRequest(`/api/v1/design-agent/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(artifactId)}/finding-resolutions`,
      projectId, "Could not load finding reviews");
  },

  async recordDesignFindingReview(runId: string, artifactId: string, projectId: string, payload: DesignFindingResolutionCreate): Promise<DesignFindingResolution> {
    return runtimeRequest(`/api/v1/design-agent/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(artifactId)}/finding-resolutions`,
      projectId, "Could not record the finding review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  },

  async getDesignAgentTrace(runId: string): Promise<DesignAgentTrace> {
    const res = await fetch(`${API_BASE_URL}/api/v1/design-agent/runs/${runId}/trace`);
    if (!res.ok) throw new Error("Could not load the workflow trace");
    return res.json();
  },

  async getDesignAgentEvaluation(runId: string, hasEvaluation: boolean): Promise<DesignAgentEvaluation | null> {
    if (!hasEvaluation) return null;
    const res = await fetch(`${API_BASE_URL}/api/v1/design-agent/runs/${runId}/evaluation`);
    if (!res.ok) throw new ApiRequestError(await responseErrorMessage(res, "Could not load the human evaluation"), res.status);
    return res.json();
  },

  async getDesignAgentTechnicalBrief(runId: string): Promise<{ markdown: string; filename: string }> {
    const res = await fetch(`${API_BASE_URL}/api/v1/design-agent/runs/${runId}/exports/technical-brief`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not export the technical brief");
    }
    const disposition = res.headers.get("content-disposition") || "";
    const filename = disposition.match(/filename="?([^";]+)"?/)?.[1] || "gamemind-agent-brief.md";
    return { markdown: await res.text(), filename };
  },

  async getDesignAgentRuntimeExport(runId: string): Promise<DesignAgentRuntimeExport> {
    const res = await fetch(`${API_BASE_URL}/api/v1/design-agent/runs/${runId}/exports/runtime`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not export the runtime bundle");
    }
    return res.json();
  },

  async generateBlueprint(documentId: string, supportingDocumentIds: string[] = []): Promise<BlueprintResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ document_id: documentId, supporting_document_ids: supportingDocumentIds }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to generate blueprint");
    }
    return res.json();
  },

  async getBlueprints(): Promise<BlueprintResponse[]> {
    return runtimeRequest("/api/v1/blueprints/", activeProjectId(), "Failed to fetch blueprints");
  },

  async approveBlueprint(blueprintId: string): Promise<BlueprintResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/approve`, {
      method: "PUT",
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const detail = errData.detail;
      if (detail && typeof detail === "object") {
        const readiness = detail.readiness as BlueprintReadinessResponse | undefined;
        const issues = [
          ...(readiness?.missing_required || []).map((item) => `Missing: ${item}.`),
          ...(readiness?.blockers || []),
        ];
        throw new Error([detail.message, ...issues.slice(0, 2)].filter(Boolean).join(" ") || "Failed to approve blueprint");
      }
      throw new Error(detail || "Failed to approve blueprint");
    }
    return res.json();
  },

  async exportBlueprint(blueprintId: string): Promise<BlueprintExportResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/export`);
    if (!res.ok) throw new Error("Failed to export blueprint");
    return res.json();
  },

  async getBlueprintBrief(blueprintId: string): Promise<{ markdown: string; filename: string }> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/brief`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not export blueprint brief");
    }
    const disposition = res.headers.get("content-disposition") || "";
    const filename = disposition.match(/filename="?([^";]+)"?/)?.[1] || "gamemind-brief.md";
    return { markdown: await res.text(), filename };
  },

  async getBlueprintReadiness(blueprintId: string): Promise<BlueprintReadinessResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/readiness`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to assess blueprint readiness");
    }
    return res.json();
  },

  async getBlueprintProvenance(blueprintId: string): Promise<BlueprintProvenanceResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/provenance`);
    if (!res.ok) throw new Error("Could not load blueprint citations");
    return res.json();
  },

  async compareBlueprints(baseBlueprintId: string, revisedBlueprintId: string): Promise<BlueprintComparisonResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${baseBlueprintId}/compare/${revisedBlueprintId}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to compare blueprints");
    }
    return res.json();
  },

  async getBlueprintChangeImpact(blueprintId: string, proposalDocumentId: string): Promise<BlueprintChangeImpactResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/change-impact/${proposalDocumentId}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Could not preview change impact");
    }
    return res.json();
  },

  async materializeBlueprint(blueprintId: string, confirmIncomplete: boolean = false): Promise<MaterializationReportResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/materialize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm_incomplete: confirmIncomplete }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Failed to materialize blueprint");
    }
    return res.json();
  },

  async getBlueprintRuntimeBundle(blueprintId: string): Promise<BlueprintRuntimeBundleResponse> {
    const res = await fetch(`${API_BASE_URL}/api/v1/blueprints/${blueprintId}/runtime-bundle`);
    if (!res.ok) throw new Error("Failed to fetch blueprint runtime bundle");
    return res.json();
  },
};

export interface NPCProfile {
  id: string;
  slug: string;
  name: string;
  title?: string;
  personality_summary: string;
  dialogue_style?: string;
  voice_profile?: string;
  faction_alignment?: string;
  animation_hints?: Record<string, string>;
  memory_settings?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface NPCProfileCreate {
  slug: string;
  name: string;
  title?: string;
  personality_summary: string;
  dialogue_style?: string;
  voice_profile?: string;
  faction_alignment?: string;
  animation_hints?: Record<string, string>;
  memory_settings?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface NPCProfileUpdate {
  name?: string;
  title?: string;
  personality_summary?: string;
  dialogue_style?: string;
  voice_profile?: string;
  faction_alignment?: string;
  animation_hints?: Record<string, Record<string, string>>;
  memory_settings?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface DialogueAssembleRequest {
  npc_slug: string;
  player_message: string;
  selected_chunk_ids?: string[];
}

export interface RetrievedChunkMetadata {
  id: string;
  document_id: string;
  chunk_index: number;
  character_count: number;
}

export interface DialogueAssembleResponse {
  npc_slug: string;
  player_message: string;
  system_prompt: string;
  npc_context: string;
  retrieved_context: string;
  assembled_prompt: string;
  prompt_version: string;
  character_count: number;
  estimated_tokens: number;
  retrieved_chunk_count: number;
  retrieved_chunks: RetrievedChunkMetadata[];
  warnings: string[];
}

export interface DialogueChatRequest extends DialogueAssembleRequest {
  prompt_version?: string;
  model_override?: string;
}

export interface SafetyRating {
  category: string;
  probability: string;
  blocked?: boolean;
}

export interface ChatTelemetry {
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  safety_ratings: SafetyRating[];
  safety_blocked?: boolean;
  error?: string;
}

export interface DialogueChatResponse {
  npc_slug: string;
  response_text: string;
  prompt_version: string;
  model_used: string;
  llm_provider: string;
  telemetry: ChatTelemetry;
  warnings: string[];
}

export interface OverviewMetrics {
  total_cost_usd: number;
  total_requests: number;
  avg_latency_ms: number;
  total_input_tokens: number;
  total_output_tokens: number;
  safety_blocked_count: number;
  error_count: number;
  breakdown_by_action: { action: string; count: number; cost: number }[];
  breakdown_by_model: { model: string; count: number }[];
}

export interface NPCCostBreakdown {
  npc_slug: string;
  requests_count: number;
  total_cost_usd: number;
}

export interface MemoryMetrics {
  active_memories: number;
  archived_memories: number;
  promoted_memories: number;
  average_importance_score: number;
  failed_chroma_indexing_count: number;
}

export interface TelemetryLog {
  id: string;
  conversation_id?: string;
  action_type: string;
  npc_slug: string;
  model_used: string;
  llm_provider: string;
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  safety_blocked: boolean;
  safety_ratings?: Record<string, unknown>;
  error?: string;
  created_at: string;
}

export interface PaginatedLogs {
  total: number;
  logs: TelemetryLog[];
}

export interface QuestResponse {
  id: string;
  npc_slug: string;
  title: string;
  description: string;
  difficulty: string;
  gold_reward: number;
  xp_reward: number;
  objectives: unknown[];
}

export interface HintGenerateRequest {
  quest_id: string;
  player_id: string;
  hint_level: number;
}

export interface HintResponse {
  hint_level: number;
  hint: string;
  spoiler_level: string;
  cache_status: "hit" | "miss";
}

export interface HintStatusResponse {
  quest_id: string;
  player_id: string;
  current_level: number;
  last_requested_at: string | null;
  cooldown_remaining_seconds: number;
}

export interface BlueprintSectionResponse {
  content: Record<string, unknown>;
  citations: string[];
  confidence: string;
  warnings: string[];
}

export interface BlueprintResponse {
  id: string;
  game_project_id: string;
  title: string;
  document_id?: string;
  source_document_ids: string[];
  summary: BlueprintSectionResponse;
  narrative_direction: BlueprintSectionResponse;
  art_style_direction: BlueprintSectionResponse;
  npc_archetypes: BlueprintSectionResponse;
  npc_memory_design: BlueprintSectionResponse;
  level_design_suggestions: BlueprintSectionResponse;
  gameplay_systems?: BlueprintSectionResponse;
  quest_hooks: BlueprintSectionResponse;
  unity_runtime_preview: BlueprintSectionResponse;
  status: string;
  materialization_manifest?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface BlueprintReadinessResponse {
  status: "planning_only" | "runtime_blocked" | "runtime_review" | "runtime_ready" | "runtime_deferred";
  can_approve: boolean;
  can_materialize: boolean;
  can_serve_runtime: boolean;
  runtime_release_reason: "ready" | "unapproved" | "unmaterialized" | "empty_materialization" | "content_blocked" | "runtime_deferred";
  runtime_release_blockers: string[];
  missing_required: string[];
  blockers: string[];
  advisories: string[];
}

export interface BlueprintProvenanceResponse {
  blueprint_id: string;
  sections: Array<{
    section: string;
    citations: Array<{
      chunk_id: string;
      document_id: string;
      document_title: string;
      revision_number: number;
      chunk_index: number;
    }>;
  }>;
}

export interface BlueprintComparisonSection {
  section: string;
  status: string;
  before_warnings: number;
  after_warnings: number;
}

export interface BlueprintComparisonResponse {
  base_blueprint_id: string;
  revised_blueprint_id: string;
  changed_sections: BlueprintComparisonSection[];
}

export interface BlueprintChangeImpactResponse {
  blueprint_id: string;
  proposal_document_id: string;
  proposal_title: string;
  impacts: Array<{
    section: string;
    matched_terms: string[];
    message: string;
  }>;
}

export interface BlueprintExportResponse {
  api_version: string;
  blueprint_id: string;
  game_project_id: string;
  exported_at: string;
  runtime_data: Record<string, unknown>;
}

export interface MaterializationReportSection {
  created: string[];
  updated: string[];
  skipped: string[];
}

export interface MaterializationReportResponse {
  status: string;
  npcs: MaterializationReportSection;
  quests: MaterializationReportSection;
  memories: MaterializationReportSection;
  flags: MaterializationReportSection;
  warnings: string[];
}

export interface BlueprintRuntimeBundleResponse {
  api_version: string;
  blueprint_id: string;
  game_project_id: string;
  npcs: Record<string, unknown>[];
  quests: Record<string, unknown>[];
  memories: Record<string, unknown>[];
  world_flags: Record<string, unknown>[];
}
