"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useClipboard } from "@/hooks/useClipboard";
import {
  TRACKER_PRIORITIES,
  TRACKER_STATUSES,
  type TrackerAddRequest,
  type TrackerAddResponse,
  type TrackerItem,
  type TrackerListResponse,
  type TrackerPriority,
  type TrackerStatus,
  type WeeklyDigestOutput,
  type WeeklyDigestRequest,
  type WeeklyDigestResponse,
} from "@/lib/types";

const STATUS_BADGE: Record<TrackerStatus, string> = {
  "To Discuss": "bg-amber-500/10 text-warning border-amber-500/20",
  "In Progress": "bg-primary/10 text-primary border-primary/20",
  Blocked: "bg-error-bg text-error border-error/20",
  "On Hold": "bg-slate-500/10 text-muted border-slate-500/20",
  Done: "bg-emerald-500/10 text-success border-emerald-500/20",
};

const PRIORITY_BADGE: Record<TrackerPriority, string> = {
  Urgent: "bg-error-bg text-error border-error/20",
  High: "bg-amber-500/10 text-warning border-amber-500/20",
  Medium: "bg-primary/10 text-primary border-primary/20",
  Low: "bg-slate-500/10 text-muted border-slate-500/20",
};

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function startOfWeek(d: Date): Date {
  // Monday as start of week
  const day = d.getDay(); // 0 = Sun, 1 = Mon
  const diff = (day + 6) % 7;
  const out = new Date(d);
  out.setDate(d.getDate() - diff);
  out.setHours(0, 0, 0, 0);
  return out;
}

function toIso(d: Date): string {
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function defaultWeekStart(): string {
  return toIso(startOfWeek(new Date()));
}

function defaultWeekEnd(): string {
  const start = startOfWeek(new Date());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return toIso(end);
}

export default function WeeklyDigestTab() {
  // Tracker state
  const [items, setItems] = useState<TrackerItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [trackerError, setTrackerError] = useState<string | null>(null);

  // Quick-add state
  const [topic, setTopic] = useState("");
  const [status, setStatus] = useState<TrackerStatus>("To Discuss");
  const [priority, setPriority] = useState<TrackerPriority>("Medium");
  const [stakeholder, setStakeholder] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState("Self note");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Digest state
  const [weekStart, setWeekStart] = useState(defaultWeekStart());
  const [weekEnd, setWeekEnd] = useState(defaultWeekEnd());
  const [focusAreas, setFocusAreas] = useState("");
  const [extraContext, setExtraContext] = useState("");
  const [composing, setComposing] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [digest, setDigest] = useState<WeeklyDigestOutput | null>(null);
  const [itemsConsidered, setItemsConsidered] = useState<number | null>(null);

  const { copied, copy } = useClipboard();

  const loadItems = useCallback(async () => {
    setLoadingItems(true);
    setTrackerError(null);
    try {
      const res = await fetch("/api/tracker");
      const json = (await res.json()) as TrackerListResponse;
      if (!res.ok || !json.success) {
        setTrackerError(json.error || "Failed to load tracker.");
        return;
      }
      setItems(json.items ?? []);
    } catch {
      setTrackerError("Network error loading tracker.");
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    // Initial load on mount — fetching from external source is the canonical
    // useEffect use-case. The lint rule is a heuristic.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadItems();
  }, [loadItems]);

  const summary = useMemo(() => {
    const counts: Record<TrackerStatus, number> = {
      "To Discuss": 0,
      "In Progress": 0,
      Blocked: 0,
      "On Hold": 0,
      Done: 0,
    };
    for (const item of items) counts[item.status]++;
    return counts;
  }, [items]);

  const handleAdd = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!topic.trim()) return;

      setAdding(true);
      setAddError(null);
      try {
        const payload: TrackerAddRequest = {
          topic: topic.trim(),
          status,
          priority,
          stakeholder: stakeholder.trim() || undefined,
          nextAction: nextAction.trim() || undefined,
          notes: notes.trim() || undefined,
          source: source.trim() || undefined,
        };
        const res = await fetch("/api/tracker", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as TrackerAddResponse;
        if (!res.ok || !json.success) {
          setAddError(json.error || "Failed to add item.");
          return;
        }
        // Reset form (keep status/priority/source for fast repeated entry)
        setTopic("");
        setStakeholder("");
        setNextAction("");
        setNotes("");
        await loadItems();
      } catch {
        setAddError("Network error while adding item.");
      } finally {
        setAdding(false);
      }
    },
    [topic, status, priority, stakeholder, nextAction, notes, source, loadItems]
  );

  const handleCompose = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setComposing(true);
      setDigestError(null);
      setDigest(null);
      setItemsConsidered(null);
      try {
        const payload: WeeklyDigestRequest = {
          weekStart,
          weekEnd,
          focusAreas: focusAreas.trim() || undefined,
          extraContext: extraContext.trim() || undefined,
        };
        const res = await fetch("/api/weekly-digest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as WeeklyDigestResponse;
        if (!res.ok || !json.success || !json.data) {
          setDigestError(json.error || "Failed to compose digest.");
          return;
        }
        setDigest(json.data);
        setItemsConsidered(json.itemsConsidered ?? null);
      } catch {
        setDigestError("Network error while composing digest.");
      } finally {
        setComposing(false);
      }
    },
    [weekStart, weekEnd, focusAreas, extraContext]
  );

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Backlog summary */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center">
              <svg
                className="w-4 h-4 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"
                />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Backlog Tracker
              </h2>
              <p className="text-xs text-muted">
                Persistent backlog stored in Google Sheet · Tab “Tracker”
              </p>
            </div>
          </div>
          <button
            onClick={loadItems}
            disabled={loadingItems}
            className="text-xs text-muted hover:text-foreground border border-border rounded-lg px-3 py-1.5 transition-colors cursor-pointer disabled:opacity-40"
          >
            {loadingItems ? "Loading..." : "Refresh"}
          </button>
        </div>

        {trackerError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {trackerError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {TRACKER_STATUSES.map((s) => (
            <div
              key={s}
              className={`rounded-lg px-3 py-2 text-xs font-medium border ${STATUS_BADGE[s]}`}
            >
              <div className="text-[10px] uppercase tracking-wide opacity-70">
                {s}
              </div>
              <div className="text-lg font-semibold">{summary[s]}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick-add */}
      <form
        onSubmit={handleAdd}
        className="glass-card p-6 space-y-4"
        aria-label="Add tracker item"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/20 flex items-center justify-center">
            <svg
              className="w-4 h-4 text-success"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4v16m8-8H4"
              />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-foreground">
            Add new item to tracker
          </h3>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="t-topic">
            Topic
          </label>
          <input
            id="t-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. FU JD about handover document"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted" htmlFor="t-status">
              Status
            </label>
            <select
              id="t-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TrackerStatus)}
              className="w-full px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all"
            >
              {TRACKER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted" htmlFor="t-priority">
              Priority
            </label>
            <select
              id="t-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TrackerPriority)}
              className="w-full px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all"
            >
              {TRACKER_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label
              className="text-sm font-medium text-muted"
              htmlFor="t-stakeholder"
            >
              Stakeholder
            </label>
            <input
              id="t-stakeholder"
              type="text"
              value={stakeholder}
              onChange={(e) => setStakeholder(e.target.value)}
              placeholder="Jeremy / JD / Melvil / Self"
              className="w-full px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="t-next">
            Next action <span className="text-muted/50">(optional)</span>
          </label>
          <input
            id="t-next"
            type="text"
            value={nextAction}
            onChange={(e) => setNextAction(e.target.value)}
            placeholder="e.g. Send draft to Jeremy by Friday"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="t-notes">
            Notes <span className="text-muted/50">(optional)</span>
          </label>
          <textarea
            id="t-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Context, links, decisions..."
            rows={3}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all resize-none text-sm"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="t-source">
            Source <span className="text-muted/50">(optional)</span>
          </label>
          <input
            id="t-source"
            type="text"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Self note / Meeting JD 2026-05-11 / ..."
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        {addError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {addError}
          </div>
        )}

        <button
          type="submit"
          disabled={!topic.trim() || adding}
          className="btn-glow flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {adding ? "Adding..." : "Add to tracker"}
        </button>
      </form>

      {/* Digest composer */}
      <form
        onSubmit={handleCompose}
        className="glass-card p-6 space-y-5"
        aria-label="Compose weekly digest"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary/20 to-accent/20 border border-primary/20 flex items-center justify-center">
            <svg
              className="w-4 h-4 text-primary"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Compose Weekly Digest for Jeremy
            </h3>
            <p className="text-xs text-muted">
              Pulls all tracker items, filters by week + still-open, then asks
              Gemini to write the message in English.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted" htmlFor="d-start">
              Week start
            </label>
            <input
              id="d-start"
              type="date"
              value={weekStart}
              onChange={(e) => setWeekStart(e.target.value)}
              max={weekEnd}
              className="w-full px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all [color-scheme:dark]"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted" htmlFor="d-end">
              Week end
            </label>
            <input
              id="d-end"
              type="date"
              value={weekEnd}
              onChange={(e) => setWeekEnd(e.target.value)}
              min={weekStart}
              max={todayIso()}
              className="w-full px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all [color-scheme:dark]"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="d-focus">
            Focus areas this week{" "}
            <span className="text-muted/50">(optional)</span>
          </label>
          <input
            id="d-focus"
            type="text"
            value={focusAreas}
            onChange={(e) => setFocusAreas(e.target.value)}
            placeholder="Reporting audit, Night shift, Internship"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="d-extra">
            Extra context for Jeremy{" "}
            <span className="text-muted/50">(optional)</span>
          </label>
          <textarea
            id="d-extra"
            value={extraContext}
            onChange={(e) => setExtraContext(e.target.value)}
            placeholder="Anything that's not in the tracker but Jeremy should know — e.g. mother-in-law surgery affecting bandwidth, etc."
            rows={3}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all resize-none text-sm"
          />
        </div>

        {digestError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {digestError}
          </div>
        )}

        <button
          type="submit"
          disabled={composing}
          className="btn-glow w-full flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl text-sm font-semibold transition-all cursor-pointer bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {composing ? (
            <>
              <svg
                className="w-5 h-5 animate-spin-slow"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              Composing digest...
            </>
          ) : (
            "Generate digest"
          )}
        </button>
      </form>

      {/* Digest result */}
      {digest && (
        <div className="glass-card p-6 space-y-4 animate-fade-in-up">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/20 flex items-center justify-center">
                <svg
                  className="w-4 h-4 text-success"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Weekly Digest — {digest.weekRange}
                </h3>
                {itemsConsidered !== null && (
                  <p className="text-xs text-muted">
                    {itemsConsidered} tracker items considered.
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => copy(digest.fullText)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                copied
                  ? "bg-success/20 text-success"
                  : "bg-surface hover:bg-surface-hover text-muted hover:text-foreground border border-border"
              }`}
            >
              {copied ? "Copied!" : "Copy full message"}
            </button>
          </div>

          <pre className="whitespace-pre-wrap text-sm text-foreground/90 leading-relaxed bg-surface/60 p-5 rounded-xl border border-border max-h-[640px] overflow-auto font-sans">
            {digest.fullText}
          </pre>
        </div>
      )}

      {/* Recent items list (collapsed view) */}
      {items.length > 0 && (
        <details className="glass-card p-6 group">
          <summary className="cursor-pointer flex items-center justify-between text-sm font-medium text-foreground list-none">
            <span>All tracker items ({items.length})</span>
            <span className="text-muted text-xs group-open:rotate-180 transition-transform">
              ▾
            </span>
          </summary>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border max-h-[480px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface/80 sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2 text-muted font-medium">
                    Updated
                  </th>
                  <th className="text-left px-3 py-2 text-muted font-medium">
                    Topic
                  </th>
                  <th className="text-left px-3 py-2 text-muted font-medium">
                    Status
                  </th>
                  <th className="text-left px-3 py-2 text-muted font-medium">
                    Priority
                  </th>
                  <th className="text-left px-3 py-2 text-muted font-medium">
                    Stakeholder
                  </th>
                </tr>
              </thead>
              <tbody>
                {items
                  .slice()
                  .sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated))
                  .map((item) => (
                    <tr
                      key={item.id}
                      className="border-t border-border hover:bg-surface/40 transition-colors"
                    >
                      <td className="px-3 py-2 text-muted whitespace-nowrap">
                        {item.lastUpdated}
                      </td>
                      <td className="px-3 py-2 text-foreground/80 max-w-[360px]">
                        <div className="truncate" title={item.topic}>
                          {item.topic}
                        </div>
                        {item.nextAction && (
                          <div
                            className="text-[11px] text-muted/80 truncate"
                            title={item.nextAction}
                          >
                            → {item.nextAction}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${STATUS_BADGE[item.status]}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${PRIORITY_BADGE[item.priority]}`}
                        >
                          {item.priority}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-muted whitespace-nowrap">
                        {item.stakeholder || "—"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
