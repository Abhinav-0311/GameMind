import type { DesignAgentArtifact } from "@/lib/api";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function records(value: unknown) {
  return Array.isArray(value) ? value.map(record).filter(item => Object.keys(item).length > 0) : [];
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function strings(value: unknown) {
  return Array.isArray(value) ? value.flatMap(item => text(item) ?? []) : [];
}

const questState: Record<string, string> = { not_started: "Before quest acceptance", active: "Active quest", completed: "Completed quest", failed: "Failed quest" };
const stage: Record<string, string> = { offer: "Quest offer", greeting: "Greeting", progress: "Progress", completion: "Completion" };

function label(labels: Record<string, string>, value: unknown, fallback: string) {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(labels, value) ? labels[value] : fallback;
}

const detailLink = "inline-flex min-h-11 items-center rounded-md text-xs font-semibold text-[var(--accent)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]";

export default function QuestHandoff({ artifact, status, gameplayOnly, onShowDetails, onShowTrace, corrections }: {
  artifact: DesignAgentArtifact;
  status: string;
  gameplayOnly?: boolean;
  onShowDetails?: () => void;
  onShowTrace?: () => void;
  corrections?: {
    paths: Map<object, string>;
    busy: boolean;
    request: (speech: { path: string; title: string; buttonId: string }) => void;
  };
}) {
  const quests = records(artifact.content.quest_hooks?.content?.quests);
  const npcs = records(artifact.content.npc_archetypes?.content?.npcs);
  const approved = status === "completed" && artifact.immutable && artifact.artifact_type === "final";
  return (
    <section id="design-quest-handoff" tabIndex={-1} aria-labelledby="quest-handoff-title" className="status-strip min-w-0 scroll-mt-24 rounded-lg p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <div>
          <p className="page-kicker">Design preview</p>
          <h2 id="quest-handoff-title" className="mt-1 text-xl font-bold">Quest handoff</h2>
        </div>
        <span className="rounded-full bg-[var(--card-muted)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
          {approved ? "Approved design" : status === "failed" ? "Draft · run stopped" : "Draft · not approved"}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
        {approved ? "Approved design rules are not verified runtime bindings."
          : gameplayOnly ? "Gameplay only. Review the proposed events and retry rules."
          : "Lines and proposed events still need design review."}
      </p>
      <nav aria-label="Quest handoff details" className="mt-1 flex flex-wrap gap-x-5">
        <a href="#design-blueprint-details" onClick={onShowDetails} className={detailLink}>View quest details</a>
        <a href="#design-workflow-trace" onClick={onShowTrace} className={detailLink}>Workflow trace</a>
      </nav>
      {quests.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--text-secondary)]">No quests in this artifact.</p>
      ) : (
        <div className="mt-2 divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {quests.map((quest, i) => {
            const id = text(quest.id);
            const uniquelyLinked = id && quests.filter(item => item.id === id).length === 1;
            const lines = uniquelyLinked ? npcs.flatMap(npc => records(npc.dialogue_triggers).flatMap(trigger => {
              const eligibility = record(trigger.eligibility);
              const spoken = text(trigger.text);
              return eligibility.quest_id === id && spoken ? [{ npc: text(npc.name), spoken, trigger, eligibility }] : [];
            })) : [];
            const contract = record(quest.state_contract);
            const completion = record(contract.completion);
            const actions = record(contract.event_actions);
            const objectives = records(contract.objectives);
            const events = strings(completion.required_flags).map(flag => {
              const state = objectives.find(objective => objective.flag === flag);
              const event = text(state?.event);
              return { objective: text(state?.objective), action: event ? text(actions[event]) : undefined };
            });
            const specified = completion.mode === "all" && events.length > 0 && events.every(row => row.action);
            const failures = strings(record(contract.failure).events);
            const restart = text(record(contract.restart).event);
            const hooks = strings(quest.dialogue_hooks);
            return (
              <article key={`${id ?? "quest"}:${i}`} className="min-w-0 break-words py-5">
                <h3 className="text-lg font-semibold leading-6">{text(quest.title) ?? `Quest ${i + 1}`}</h3>
                <p className="mt-1 text-sm leading-6">{text(quest.objective) ?? "Player goal not specified."}</p>
                <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                  {text(quest.reward) ? <>Reward: {text(quest.reward)}</> : "Reward not specified."}
                </p>
                {(!gameplayOnly || lines.length > 0) && <h4 className="mt-4 text-xs font-semibold text-[var(--text-secondary)]">Linked NPC dialogue</h4>}
                {lines.length === 0 ? (
                  !gameplayOnly && <p className="mt-1 text-sm text-[var(--text-secondary)]">No NPC dialogue is linked to this quest.</p>
                ) : (
                  <ul className="mt-2 space-y-3">
                    {lines.map(({ npc, spoken, trigger, eligibility }, j) => {
                      const title = `${npc ?? "Speaker not specified"} · ${label(stage, eligibility.stage, "Other situation")}`;
                      const path = corrections?.paths.get(trigger);
                      const buttonId = `rewrite-line-${i}-${j}`;
                      return (
                        <li key={`${text(trigger.trigger) ?? "line"}:${j}`} className="border-l border-[var(--border-strong)] pl-3">
                          <div className="flex flex-wrap items-center justify-between gap-x-3">
                            <p className="text-xs font-semibold">{title}</p>
                            {status === "awaiting_review" && !artifact.immutable && corrections && path && (
                              <button type="button" id={buttonId} aria-label={`Rewrite line · ${title}`}
                                className={`${detailLink} disabled:opacity-50`} disabled={corrections.busy}
                                onClick={() => corrections.request({ path, title, buttonId })}>Rewrite line</button>
                            )}
                          </div>
                          <blockquote className="mt-1 whitespace-pre-wrap text-[0.9375rem] italic leading-6">“{spoken}”</blockquote>
                          <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                            {text(trigger.situation) ?? "Situation not specified"} · {label(questState, eligibility.lifecycle, "Quest state not specified")}
                            {eligibility.progress === "incomplete" ? " · Incomplete objectives" : eligibility.progress === "complete" ? " · Objectives complete" : ""}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-4">
                  <h4 className={`text-xs font-semibold ${specified && approved ? "text-[var(--text-secondary)]" : "text-[var(--warning-text)]"}`}>
                    {specified && approved ? "Completion design" : "Needs designer decision"}
                  </h4>
                  <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                    {!specified ? "Completion event not specified. Resolve the missing rule before wiring."
                      : approved ? "All listed actions are required by the approved design." : "Confirm the proposed completion events before wiring. All listed actions are required in this draft."}
                  </p>
                  {events.length > 0 && <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-6">
                    {events.map(({ objective, action }, index) => <li key={index}>
                      {objective && <p className="font-medium">{objective}</p>}
                      <p className="text-[var(--text-secondary)]">Completion event · {action ?? "Not specified"}</p>
                    </li>)}
                  </ol>}
                  {(failures.length > 0 || restart) && (
                    <dl className="mt-4 grid gap-x-4 gap-y-1 text-sm leading-6 sm:grid-cols-[auto_1fr]">
                      {failures.length > 0 && <>
                        <dt className="font-medium">Failure</dt>
                        <dd>{failures.map((event, index) => <p key={index}>{text(actions[event]) ?? "Event not specified"}</p>)}</dd>
                      </>}
                      {restart && <>
                        <dt className="font-medium">Restart</dt>
                        <dd>{text(actions[restart]) ?? "Event not specified"}</dd>
                      </>}
                    </dl>
                  )}
                </div>
                {hooks.length > 0 && (
                  <details className="mt-2">
                    <summary className="min-h-11 cursor-pointer content-center rounded-md text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">Unbound quest hooks</summary>
                    <p className="text-xs leading-5 text-[var(--text-secondary)]">These entries have no linked NPC trigger. They may be notes rather than spoken lines.</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-sm leading-6">{hooks.map((hook, index) => <li key={index}>{hook}</li>)}</ul>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
