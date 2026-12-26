"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { ApiRequestError, api, getActiveProjectId, type RuntimeCreatedQuest } from "@/lib/api";

interface DocumentItem {
  id: string;
  title: string;
  chunks_count: number;
}

interface NpcItem {
  id: string;
  slug: string;
  name: string;
  title?: string;
}

interface Citation {
  document_id: string;
  chunk_id: string;
  title: string;
  similarity: number | null;
}

type Emotions = Record<string, number>;

interface ChatMessage {
  sender: "player" | "npc";
  text: string;
  suggested_animation?: string;
  emotions?: Emotions;
  citations?: Citation[];
  timestamp: string;
}

interface QuestObjective {
  id?: string;
  objective_index: number;
  description: string;
  target_type: string;
  target_id: string;
  quantity_required: number;
}

interface Quest {
  id?: string;
  npc_slug: string;
  title: string;
  description: string;
  difficulty: string;
  rewards: {
    gold: number;
    xp: number;
    items: string[];
  };
  objectives: QuestObjective[];
}

interface RuntimeBundleSetup {
  blueprint_id: string;
  npcs: Array<{ slug: string }>;
}

function runtimeReleaseMessage(detail: unknown) {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "message" in detail && typeof detail.message === "string") {
    return detail.message;
  }
  return "No eligible runtime release is available for this project.";
}

function requestErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "Your session has ended. Sign in to continue this runtime test.";
    if (error.status === 403) return "You do not have access to this workspace or permission for this action.";
  }
  if (error instanceof TypeError) return `${fallback} Check the API connection, then retry.`;
  return error instanceof Error ? error.message : fallback;
}

export default function VerticalSliceSimulator() {
  const [projectId, setProjectId] = useState(getActiveProjectId);
  const [playerId, setPlayerId] = useState("default_player");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [npcs, setNpcs] = useState<NpcItem[]>([]);
  const [runtimeBundle, setRuntimeBundle] = useState<RuntimeBundleSetup | null>(null);
  const [runtimeReleaseError, setRuntimeReleaseError] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [selectedNpcSlug, setSelectedNpcSlug] = useState("");
  const [isLoadingSetup, setIsLoadingSetup] = useState(true);
  const [setupFailed, setSetupFailed] = useState(false);
  const [setupRetry, setSetupRetry] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [questLoading, setQuestLoading] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [generatedQuest, setGeneratedQuest] = useState<Quest | null>(null);
  const [registeredQuest, setRegisteredQuest] = useState<RuntimeCreatedQuest | null>(null);
  const [acceptedQuestId, setAcceptedQuestId] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(1);
  const [hintText, setHintText] = useState<string | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [currentHintLevel, setCurrentHintLevel] = useState(0);
  const [rawPayload, setRawPayload] = useState<unknown | null>(null);
  const [requiresSignIn, setRequiresSignIn] = useState(false);

  useEffect(() => {
    const abortController = new AbortController();

    const fetchOptions = async () => {
      setIsLoadingSetup(true);
      setError(null);
      setSetupFailed(false);
      setRequiresSignIn(false);
      setRuntimeBundle(null);
      setRuntimeReleaseError(null);

      try {
        const [docsData, npcsData, bundleResult] = await Promise.all([
          api.getRuntimeDocuments(projectId, abortController.signal),
          api.getRuntimeNpcs(projectId, abortController.signal),
          api.getLatestRuntimeBundle(projectId, abortController.signal)
            .then((bundle) => ({ bundle, releaseError: null }))
            .catch((error: unknown) => {
              if (error instanceof ApiRequestError && error.status === 404) return { bundle: null, releaseError: null };
              if (error instanceof ApiRequestError && error.status === 409) return { bundle: null, releaseError: runtimeReleaseMessage(error.message) };
              throw error;
            }),
        ]);

        const bundleData: RuntimeBundleSetup | null = bundleResult.bundle;
        const releaseError = bundleResult.releaseError;
        const runtimeNpcSlugs = new Set(bundleData?.npcs.map((npc) => npc.slug) ?? []);
        const runtimeNpcs = npcsData.filter((npc) => runtimeNpcSlugs.has(npc.slug));

        if (!abortController.signal.aborted) {
          setDocuments(docsData);
          setNpcs(runtimeNpcs);
          setRuntimeBundle(bundleData);
          setRuntimeReleaseError(releaseError);
          setSelectedDocId((current) => docsData.some((doc) => doc.id === current) ? current : docsData[0]?.id || "");
          setSelectedNpcSlug((current) => runtimeNpcs.some((npc) => npc.slug === current) ? current : runtimeNpcs[0]?.slug || "");
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (!abortController.signal.aborted) {
          setDocuments([]);
          setNpcs([]);
          setSetupFailed(true);
          setRequiresSignIn(err instanceof ApiRequestError && err.status === 401);
          setError(requestErrorMessage(err, "Runtime setup could not be loaded."));
        }
      } finally {
        if (!abortController.signal.aborted) setIsLoadingSetup(false);
      }
    };

    void Promise.resolve().then(fetchOptions);

    return () => abortController.abort();
  }, [projectId, setupRetry]);

  useEffect(() => {
    if (cooldownRemaining <= 0) return;

    const timer = window.setInterval(() => {
      setCooldownRemaining((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [cooldownRemaining]);

  const selectedDocument = useMemo(
    () => documents.find((doc) => doc.id === selectedDocId) ?? null,
    [documents, selectedDocId]
  );

  const selectedNpc = useMemo(
    () => npcs.find((npc) => npc.slug === selectedNpcSlug) ?? null,
    [npcs, selectedNpcSlug]
  );

  const setupReady = Boolean(!isLoadingSetup && !setupFailed && selectedDocument && selectedNpc && runtimeBundle);
  const actionPending = isSending || questLoading || hintLoading;
  const hasDialogue = chatHistory.some((message) => message.sender === "npc");
  const runState = acceptedQuestId ? "Quest active" : generatedQuest ? "Quest generated" : hasDialogue ? "Dialogue ready" : "Setup";
  const playtestSteps = [
    { label: "Setup", complete: setupReady },
    { label: "Dialogue", complete: hasDialogue },
    { label: "Quest", complete: Boolean(generatedQuest) },
    { label: "Hint", complete: Boolean(hintText) },
  ];

  const resetSession = () => {
    setConversationId(null);
    setChatHistory([]);
    setMessageInput("");
    setGeneratedQuest(null);
    setRegisteredQuest(null);
    setAcceptedQuestId(null);
    setHintText(null);
    setHintLevel(1);
    setCooldownRemaining(0);
    setCurrentHintLevel(0);
    setRawPayload(null);
    setError(null);
  };

  const changeRunContext = (update: (value: string) => void, value: string) => {
    resetSession();
    update(value);
  };

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!messageInput.trim() || !selectedNpcSlug || !setupReady) return;

    const playerMessage = messageInput.trim();
    const nextHistory: ChatMessage[] = [
      ...chatHistory,
      {
        sender: "player",
        text: playerMessage,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ];

    setMessageInput("");
    setChatHistory(nextHistory);
    setIsSending(true);
    setError(null);

    try {
      const data = await api.sendRuntimeDialogue(projectId, playerId, {
        npc_slug: selectedNpcSlug,
        player_message: playerMessage,
        player_id: playerId,
        conversation_id: conversationId || undefined,
        prompt_version: "v1",
        source_document_id: selectedDocId || undefined,
      });
      setRawPayload(data);
      if (data.conversation_id) setConversationId(data.conversation_id);

      setChatHistory([
        ...nextHistory,
        {
          sender: "npc",
          text: data.response_text,
          suggested_animation: data.suggested_animation,
          emotions: data.npc_emotions,
          citations: data.citations,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } catch (err) {
      setMessageInput(playerMessage);
      setChatHistory(chatHistory);
      setRequiresSignIn(err instanceof ApiRequestError && err.status === 401);
      setError(requestErrorMessage(err, "NPC dialogue could not be generated."));
    } finally {
      setIsSending(false);
    }
  };

  const generateQuest = async () => {
    if (!selectedNpcSlug || !setupReady) return;
    setQuestLoading(true);
    setError(null);

    try {
      const data = await api.generateRuntimeQuest(projectId, playerId, {
        npc_slug: selectedNpcSlug,
        player_id: playerId,
        player_level: 5,
      });
      setGeneratedQuest(data);
      setRegisteredQuest(null);
      setAcceptedQuestId(null);
      setHintText(null);
      setRawPayload(data);
    } catch (err) {
      setRequiresSignIn(err instanceof ApiRequestError && err.status === 401);
      setError(requestErrorMessage(err, "Quest narrative could not be generated."));
    } finally {
      setQuestLoading(false);
    }
  };

  const acceptQuest = async () => {
    if (!generatedQuest || !setupReady || questLoading) return;
    setQuestLoading(true);
    setError(null);

    try {
      const createdQuest = registeredQuest ?? await api.createRuntimeQuest(projectId, playerId, {
        npc_slug: generatedQuest.npc_slug,
        title: generatedQuest.title,
        description: generatedQuest.description,
        difficulty: generatedQuest.difficulty,
        gold_reward: generatedQuest.rewards.gold,
        xp_reward: generatedQuest.rewards.xp,
        item_rewards: generatedQuest.rewards.items,
        objectives: generatedQuest.objectives.map((objective) => ({
          objective_index: objective.objective_index,
          description: objective.description,
          target_type: objective.target_type,
          target_id: objective.target_id,
          quantity_required: objective.quantity_required,
        })),
      });
      setRegisteredQuest(createdQuest);

      await api.startRuntimeQuest(projectId, playerId, createdQuest.id);

      setAcceptedQuestId(createdQuest.id);
      setRawPayload(createdQuest);
    } catch (err) {
      setRequiresSignIn(err instanceof ApiRequestError && err.status === 401);
      setError(requestErrorMessage(err, "Quest could not be accepted."));
    } finally {
      setQuestLoading(false);
    }
  };

  const requestHint = async () => {
    if (!acceptedQuestId) return;
    setHintLoading(true);
    setError(null);

    try {
      const data = await api.generateRuntimeHint(projectId, playerId, {
        quest_id: acceptedQuestId,
        player_id: playerId,
        hint_level: hintLevel,
      });
      setHintText(data.hint);
      setRawPayload(data);

      try {
        const statusData = await api.getRuntimeHintStatus(projectId, playerId, acceptedQuestId);
        setCooldownRemaining(statusData.cooldown_remaining_seconds);
        setCurrentHintLevel(statusData.current_level);
      } catch {
        // The generated hint remains useful even if the nonessential status refresh fails.
      }
    } catch (err) {
      setRequiresSignIn(err instanceof ApiRequestError && err.status === 401);
      setError(requestErrorMessage(err, "Hint request failed."));
    } finally {
      setHintLoading(false);
    }
  };

  return (
    <main className="page-shell">
      <section className="flex flex-col gap-5 py-8 sm:py-10 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="page-kicker">Runtime test</p>
          <h1 className="display-title mt-4 text-[2.05rem] leading-tight sm:text-[2.8rem]">
            Walk through the game loop.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-[var(--text-secondary)]">
            Verify the player-facing flow before connecting any game engine: dialogue first, then a quest, then a
            measured hint.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusPill
            ready={setupReady && !isLoadingSetup}
            label={isLoadingSetup ? "Loading" : setupFailed ? "Setup unavailable" : runtimeReleaseError ? "Release blocked" : setupReady ? "Run ready" : "Needs setup"}
          />
          <button type="button" onClick={resetSession} disabled={isLoadingSetup || setupFailed || actionPending} className="btn-secondary disabled:opacity-50">
            Reset run
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <div className="flex shrink-0 items-center gap-2">
            {requiresSignIn ? (
              <Link
                href="/login?continue=%2Fvertical-slice"
                className="rounded px-2 py-1 text-xs font-semibold text-rose-800 transition hover:bg-rose-500/10 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              >
                Sign in
              </Link>
            ) : null}
            {setupFailed ? (
              <button type="button" className="btn-secondary" onClick={() => setSetupRetry((value) => value + 1)}>Retry setup</button>
            ) : <button
              type="button"
              onClick={() => setError(null)}
              className="rounded px-2 py-1 text-xs font-semibold text-rose-800 transition hover:bg-rose-500/10 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
            >
              Dismiss
            </button>}
          </div>
        </div>
      )}

      <section className="panel overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-2 border-b border-[var(--border)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="mono-label text-[var(--text-tertiary)]">01 / Configure</p>
            <h2 className="mt-1 text-lg font-semibold tracking-normal text-[var(--foreground)]">Choose the run context</h2>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Dialogue source: {selectedDocument?.title ?? "Not selected"} · NPC: {selectedNpc?.name ?? "Not selected"} · Release: {runtimeBundle ? "approved" : "not available"}
          </p>
        </div>
        <div className="grid gap-0 lg:grid-cols-2">
          <SetupSelect
            label="Dialogue lore source"
            value={selectedDocId}
            onChange={(value) => changeRunContext(setSelectedDocId, value)}
            emptyText={setupFailed ? "Source choices are unavailable until setup reloads." : "Upload a document before running dialogue."}
            emptyHref="/knowledge"
            emptyAction="Open Knowledge"
            disabled={isLoadingSetup || actionPending}
            options={documents.map((doc) => ({
              value: doc.id,
              label: `${doc.title} (${doc.chunks_count} chunks)`,
            }))}
          />
          <SetupSelect
            label="NPC"
            value={selectedNpcSlug}
            onChange={(value) => changeRunContext(setSelectedNpcSlug, value)}
            emptyText={setupFailed ? "NPC choices are unavailable until setup reloads." : runtimeReleaseError ? "Repair the blocked runtime release before playtesting." : "Materialize an approved runtime NPC before playtesting."}
            emptyHref="/blueprints"
            emptyAction="Open Blueprints"
            disabled={isLoadingSetup || actionPending}
            options={npcs.map((npc) => ({
              value: npc.slug,
              label: `${npc.name}${npc.title ? `, ${npc.title}` : ""}`,
            }))}
          />
        </div>
        <p className="border-t border-[var(--border)] px-5 py-3 text-xs leading-5 text-[var(--text-secondary)]">
          Dialogue retrieval is limited to this source. Quest generation uses approved runtime data instead.
        </p>
        <details className="border-t border-[var(--border)] px-5 py-4">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--text-secondary)] transition hover:text-[var(--foreground)]">
            Project and player scope
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Project ID" value={projectId} onChange={(value) => changeRunContext(setProjectId, value)} disabled={actionPending} />
            <Field label="Player ID" value={playerId} onChange={(value) => changeRunContext(setPlayerId, value)} disabled={actionPending} />
          </div>
        </details>
      </section>

      {runtimeReleaseError && (
        <section className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm leading-6 text-[var(--foreground)]" role="status">
          <span className="font-semibold">Runtime release blocked.</span> {runtimeReleaseError} Repair the blueprint in Blueprints, then return to this test.
        </section>
      )}

      <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="panel flex min-h-[30rem] flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
            <div>
              <p className="mono-label text-[var(--text-tertiary)]">02 / Dialogue</p>
              <h2 className="mt-1 font-display text-xl font-semibold tracking-normal text-[var(--foreground)]">Talk to {selectedNpc?.name ?? "your NPC"}</h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Ground the conversation in the selected source, then inspect the response only if needed.
              </p>
            </div>
            <StatusPill ready={Boolean(conversationId || chatHistory.length)} label={conversationId ? "Live" : "Idle"} />
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {chatHistory.length === 0 ? (
              <div className="flex h-full min-h-56 items-center justify-center text-center">
                <div className="max-w-sm">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">Begin with a grounded question</h3>
                  <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
                    Ask who this character is, what the player should do next, or what danger exists nearby.
                  </p>
                </div>
              </div>
            ) : (
              chatHistory.map((message, index) => (
                <ChatBubble key={`${message.timestamp}-${index}`} message={message} />
              ))
            )}
            {isSending && (
              <div className="mr-auto max-w-[82%] rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--text-secondary)]">
                {selectedNpc?.name ?? "NPC"} is responding...
              </div>
            )}
          </div>

          <form onSubmit={sendMessage} className="border-t border-[var(--border)] p-4">
            <label className="sr-only" htmlFor="dialogue-message">
              Message to NPC
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="dialogue-message"
                type="text"
                value={messageInput}
                onChange={(event) => setMessageInput(event.target.value)}
                placeholder={setupReady ? `Ask ${selectedNpc?.name ?? "the NPC"} something...` : "Complete setup first"}
                disabled={isSending || !setupReady}
                className="min-h-11 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--card)] px-3 text-sm text-[var(--foreground)] outline-none transition placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 disabled:cursor-not-allowed disabled:opacity-55"
              />
              <button
                type="submit"
                disabled={isSending || !messageInput.trim() || !setupReady}
                className="btn-primary min-h-11 px-5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSending ? "Sending..." : "Start dialogue"}
              </button>
            </div>
          </form>
        </div>

        <aside className="space-y-4">
          <section className="panel overflow-hidden rounded-2xl">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <p className="mono-label text-[var(--text-tertiary)]">Run progress</p>
              <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{runState}</p>
            </div>
            <ol className="divide-y divide-[var(--border)]">
              {playtestSteps.map((step, index) => (
                <li key={step.label} className="flex items-center gap-3 px-5 py-3">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${step.complete ? "bg-[var(--green)] text-white" : "bg-[var(--card-muted)] text-[var(--text-secondary)]"}`}>
                    {step.complete ? "Done" : index + 1}
                  </span>
                  <span className="text-sm font-medium text-[var(--foreground)]">{step.label}</span>
                </li>
              ))}
            </ol>
          </section>

          <QuestPanel
            quest={generatedQuest}
            acceptedQuestId={acceptedQuestId}
            loading={questLoading}
            disabled={!setupReady}
            onGenerate={generateQuest}
            onAccept={acceptQuest}
          />

          <HintPanel
            acceptedQuestId={acceptedQuestId}
            hintLevel={hintLevel}
            setHintLevel={setHintLevel}
            hintText={hintText}
            cooldownRemaining={cooldownRemaining}
            currentHintLevel={currentHintLevel}
            loading={hintLoading}
            onRequest={requestHint}
          />

          <details className="rounded-xl border border-[var(--border)] bg-[var(--card-muted)]">
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--text-secondary)] transition hover:text-[var(--foreground)]">
              View runtime payload
            </summary>
            <div className="max-h-80 overflow-y-auto border-t border-[var(--border)] p-4">
              {rawPayload ? (
                <pre className="whitespace-pre-wrap text-xs leading-5 text-[var(--text-secondary)]">
                  {JSON.stringify(rawPayload, null, 2)}
                </pre>
              ) : (
                <p className="text-sm leading-6 text-[var(--text-secondary)]">
                  Run an action to inspect the integration payload that a game client receives.
                </p>
              )}
            </div>
          </details>
        </aside>
      </section>
    </main>
  );
}

function SetupSelect({
  label,
  value,
  onChange,
  options,
  emptyText,
  emptyHref,
  emptyAction,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  emptyText: string;
  emptyHref: string;
  emptyAction: string;
  disabled: boolean;
}) {
  const selectId = useId();
  return (
    <div className="border-b border-[var(--border)] p-5 lg:border-b-0 lg:border-r last:border-r-0">
      <label htmlFor={options.length ? selectId : undefined} className="mono-label text-[var(--text-secondary)]">{label}</label>
      {options.length === 0 ? (
        <div className="mt-3 rounded-md border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-sm leading-6 text-[var(--text-secondary)]">{emptyText}</p>
          <Link
            href={emptyHref}
            className="mt-3 inline-flex min-h-9 items-center rounded-md border border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--foreground)] transition hover:border-[var(--accent)] hover:bg-[var(--card-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          >
            {emptyAction}
          </Link>
        </div>
      ) : (
        <select
          id={selectId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className="mt-3 min-h-11 w-full rounded-md border border-[var(--border-strong)] bg-[var(--card)] px-3 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 disabled:cursor-not-allowed disabled:opacity-55"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function Field({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled: boolean }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-[var(--text-secondary)]">{label}</span>
      <input
        type="text"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 min-h-11 w-full rounded-md border border-[var(--border-strong)] bg-[var(--card)] px-3 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
      />
    </label>
  );
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isPlayer = message.sender === "player";

  return (
    <article className={`flex ${isPlayer ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[86%] rounded-lg border px-4 py-3 ${
          isPlayer
            ? "border-[color-mix(in_srgb,var(--accent)_24%,var(--border))] bg-[var(--accent-soft)] text-[var(--foreground)]"
            : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]"
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-4 text-[10px] font-semibold uppercase tracking-normal text-[var(--text-secondary)]">
          <span>{isPlayer ? "Player" : "NPC"}</span>
          <span>{message.timestamp}</span>
        </div>
        <p className="whitespace-pre-wrap text-sm leading-6">{message.text}</p>

        {!isPlayer && (message.suggested_animation || message.emotions || message.citations?.length) && (
          <details className="mt-3 border-t border-[var(--border)] pt-3">
            <summary className="cursor-pointer text-xs font-semibold text-[var(--accent)] transition hover:text-[var(--accent-hover)]">
              Unity details
            </summary>
            <div className="mt-3 space-y-3">
              {message.suggested_animation && (
                <FactRow label="Suggested animation" value={message.suggested_animation} />
              )}
              {message.emotions && (
                <div className="space-y-2">
                  {Object.entries(message.emotions).map(([emotion, value]) => (
                    <div key={emotion}>
                      <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                        <span className="capitalize">{emotion}</span>
                        <span>{Math.round(value * 100)}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                        <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${value * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {message.citations && message.citations.length > 0 && (
                <div className="space-y-2">
                  {message.citations.map((citation) => (
                    <div key={citation.chunk_id} className="panel-muted rounded-xl p-3">
                      <div className="flex justify-between gap-3 text-xs">
                        <span className="font-semibold text-[var(--foreground)]">{citation.title}</span>
                        <span className="text-[var(--accent)]">{citation.similarity === null ? "Unknown" : `${Math.round(citation.similarity * 100)}%`}</span>
                      </div>
                      <p className="mt-2 break-all text-[10px] leading-4 text-[var(--text-secondary)]">Chunk: {citation.chunk_id}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </details>
        )}
      </div>
    </article>
  );
}

function QuestPanel({
  quest,
  acceptedQuestId,
  loading,
  disabled,
  onGenerate,
  onAccept,
}: {
  quest: Quest | null;
  acceptedQuestId: string | null;
  loading: boolean;
  disabled: boolean;
  onGenerate: () => void;
  onAccept: () => void;
}) {
  return (
    <section className="panel overflow-hidden rounded-2xl">
      <div className="border-b border-[var(--border)] px-5 py-4">
        <h2 className="font-display text-xl font-semibold tracking-normal text-[var(--foreground)]">Quest</h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">Generate a contextual objective and register it for the player.</p>
      </div>
      <div className="p-5">
        {!quest ? (
          <div>
            <p className="text-sm leading-6 text-[var(--text-secondary)]">
              No quest is active. Generate one after selecting the NPC and source document.
            </p>
            <button
              type="button"
              onClick={onGenerate}
              disabled={loading || disabled}
              className="btn-primary mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Generating..." : "Generate quest"}
            </button>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-xl font-semibold leading-7 tracking-normal text-[var(--foreground)]">{quest.title}</h3>
              <span className="rounded-full border border-[var(--border-strong)] px-2 py-1 text-[10px] font-semibold uppercase tracking-normal text-[var(--accent)]">
                {quest.difficulty}
              </span>
            </div>
            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">{quest.description}</p>
            <div className="mt-4 space-y-2">
              {quest.objectives.map((objective) => (
                <div key={`${objective.objective_index}-${objective.description}`} className="panel-muted rounded-xl p-3">
                  <p className="text-sm leading-6 text-[var(--foreground)]">{objective.description}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <FactTile label="Gold" value={String(quest.rewards.gold)} />
              <FactTile label="XP" value={String(quest.rewards.xp)} />
            </div>
            {acceptedQuestId ? (
              <div className="mt-5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-center text-sm font-semibold text-emerald-800">
                Quest accepted
              </div>
            ) : (
              <button
                type="button"
                onClick={onAccept}
                disabled={loading}
                className="btn-primary mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Accepting..." : "Accept quest"}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function HintPanel({
  acceptedQuestId,
  hintLevel,
  setHintLevel,
  hintText,
  cooldownRemaining,
  currentHintLevel,
  loading,
  onRequest,
}: {
  acceptedQuestId: string | null;
  hintLevel: number;
  setHintLevel: (level: number) => void;
  hintText: string | null;
  cooldownRemaining: number;
  currentHintLevel: number;
  loading: boolean;
  onRequest: () => void;
}) {
  return (
    <section className="panel overflow-hidden rounded-2xl">
      <div className="border-b border-[var(--border)] px-5 py-4">
        <h2 className="font-display text-xl font-semibold tracking-normal text-[var(--foreground)]">Progressive hints</h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">Escalate from subtle guidance to direct help.</p>
      </div>
      <div className="p-5">
        {!acceptedQuestId ? (
          <p className="text-sm leading-6 text-[var(--text-secondary)]">Accept a quest before requesting hints.</p>
        ) : (
          <div>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={hintLevel === level}
                  onClick={() => setHintLevel(level)}
                  className={`min-h-10 rounded-md border text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                    hintLevel === level
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--card)]"
                      : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:bg-[var(--card-muted)]"
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onRequest}
              disabled={loading || cooldownRemaining > 0}
              className="btn-primary mt-4 w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {cooldownRemaining > 0 ? `Cooldown ${cooldownRemaining}s` : loading ? "Requesting..." : "Request hint"}
            </button>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <FactTile label="Current level" value={`${currentHintLevel} / 3`} />
              <FactTile label="Cooldown" value={cooldownRemaining > 0 ? `${cooldownRemaining}s` : "Ready"} />
            </div>
            {hintText && (
              <div className="panel-muted mt-4 rounded-xl p-3">
                <p className="mono-label text-[var(--text-secondary)]">Hint</p>
                <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">{hintText}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function StatusPill({ ready, label }: { ready: boolean; label: string }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-normal ${
        ready ? "bg-emerald-500/10 text-emerald-800" : "bg-[var(--card-muted)] text-[var(--text-secondary)]"
      }`}
    >
      {label}
    </span>
  );
}

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <span className="text-sm text-[var(--text-secondary)]">{label}</span>
      <span className="max-w-40 truncate text-right text-sm font-semibold text-[var(--foreground)]">{value}</span>
    </div>
  );
}

function FactTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel-muted rounded-xl p-3">
      <p className="mono-label text-[var(--text-secondary)]">{label}</p>
      <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{value}</p>
    </div>
  );
}
