"use client";

// ============================================================
// ComprehensiveRecapTab — Mode 3 (Hybrid API + Manual 2-step)
//
// Step 1: User input transcript + metadata + extra context.
//         Klik "Generate Recap" → API generate ComprehensiveRecap.
// Step 2: User review & edit setiap section.
//         Pilih target sync (Exec Doc / Internal Doc / Sheet / Tracker).
//         Klik "Sync to Workspace" → API sync paralel.
//
// Filosofi: Mode 2 (Post-Meeting) = full auto, 1 klik. Mode 3 = comprehensive
// recap untuk meeting padat (board, planning, retro) di mana user butuh
// REVIEW dulu sebelum kirim ke leadership.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ActionItem,
  ActionItemStatus,
  ComprehensiveRecapOutput,
  ComprehensiveRecapResponse,
  ComprehensiveRecapSyncRequest,
  ComprehensiveRecapSyncResponse,
  ComprehensiveRecapSyncTargets,
  MeetingType,
  RecapDecision,
  RecapDiscussionPoint,
  RecapNextStep,
  RecapRisk,
} from "@/lib/types";
import { ACTION_ITEM_STATUSES } from "@/lib/types";
import { useMeetingTypes } from "@/hooks/useMeetingTypes";
import { useClipboard } from "@/hooks/useClipboard";

const STATUS_STYLES: Record<ActionItemStatus, string> = {
  Pending: "bg-amber-500/10 text-warning border-amber-500/20",
  "In Progress": "bg-primary/10 text-primary border-primary/20",
  Done: "bg-emerald-500/10 text-success border-emerald-500/20",
  Blocked: "bg-error-bg text-error border-error/20",
};

function todayIsoDate(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

const DEFAULT_TARGETS: ComprehensiveRecapSyncTargets = {
  toExecDoc: true,
  toInternalDoc: true,
  toSheet: true,
  toTracker: true,
};

function recapToPlainText(recap: ComprehensiveRecapOutput): string {
  const lines: string[] = [];
  if (recap.context.trim()) {
    lines.push("## Context", recap.context.trim(), "");
  }
  if (recap.executiveSummary.trim()) {
    lines.push("## Executive Summary", recap.executiveSummary.trim(), "");
  }
  if (recap.discussionPoints.length > 0) {
    lines.push("## Discussion Points");
    for (const dp of recap.discussionPoints) {
      lines.push(`- ${dp.topic}`, `  ${dp.summary}`);
    }
    lines.push("");
  }
  if (recap.decisions.length > 0) {
    lines.push("## Decisions");
    for (const d of recap.decisions) {
      lines.push(d.rationale ? `- ${d.decision} (${d.rationale})` : `- ${d.decision}`);
    }
    lines.push("");
  }
  if (recap.actionItems.length > 0) {
    lines.push("## Action Items");
    for (const ai of recap.actionItems) {
      lines.push(`- [${ai.status}] ${ai.task} — ${ai.pic} — ${ai.timeline}`);
    }
    lines.push("");
  }
  if (recap.openQuestions.length > 0) {
    lines.push("## Open Questions");
    for (const q of recap.openQuestions) lines.push(`- ${q}`);
    lines.push("");
  }
  if (recap.risks.length > 0) {
    lines.push("## Risks");
    for (const r of recap.risks) {
      lines.push(r.mitigation ? `- ${r.risk} — Mitigation: ${r.mitigation}` : `- ${r.risk}`);
    }
    lines.push("");
  }
  if (recap.nextSteps.length > 0) {
    lines.push("## Next Steps");
    for (const ns of recap.nextSteps) {
      lines.push(ns.when ? `- ${ns.step} (${ns.when})` : `- ${ns.step}`);
    }
  }
  return lines.join("\n").trim();
}

export default function ComprehensiveRecapTab() {
  const { meetingTypes, loading: loadingTypes } = useMeetingTypes();

  // ---- Step 1: input form ----
  const [transcript, setTranscript] = useState("");
  const [extraContext, setExtraContext] = useState("");
  const [meetingType, setMeetingType] = useState<MeetingType>("jeremy_jd");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState<string>(todayIsoDate());
  const [participantsRaw, setParticipantsRaw] = useState("");
  const [recordingUrl, setRecordingUrl] = useState("");

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // ---- Step 2: edit + sync ----
  const [recap, setRecap] = useState<ComprehensiveRecapOutput | null>(null);
  const [targets, setTargets] = useState<ComprehensiveRecapSyncTargets>(DEFAULT_TARGETS);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<ComprehensiveRecapSyncResponse | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const { copied, copy } = useClipboard();

  useEffect(() => {
    if (loadingTypes) return;
    if (meetingTypes.length === 0) return;
    if (!meetingTypes.some((t) => t.id === meetingType)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMeetingType(meetingTypes[0].id);
    }
  }, [loadingTypes, meetingTypes, meetingType]);

  const buildMetadata = useCallback(() => {
    const participants = participantsRaw
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      type: meetingType,
      title: title.trim() || undefined,
      date,
      participants: participants.length ? participants : undefined,
      recordingUrl: recordingUrl.trim() || undefined,
    };
  }, [meetingType, title, date, participantsRaw, recordingUrl]);

  const handleGenerate = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!transcript.trim()) return;
      setGenerating(true);
      setGenerateError(null);
      setRecap(null);
      setSyncResult(null);
      setSyncError(null);
      try {
        const res = await fetch("/api/comprehensive-recap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: transcript.trim(),
            metadata: buildMetadata(),
            extraContext: extraContext.trim() || undefined,
          }),
        });
        const json = (await res.json()) as ComprehensiveRecapResponse;
        if (!res.ok || !json.success || !json.data) {
          setGenerateError(json.error || "Gagal generate recap.");
          return;
        }
        setRecap(json.data);
        // Reset to default targets when fresh recap arrives.
        setTargets(DEFAULT_TARGETS);
      } catch {
        setGenerateError("Network error. Cek koneksi dan coba lagi.");
      } finally {
        setGenerating(false);
      }
    },
    [transcript, extraContext, buildMetadata]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  const handleSync = useCallback(async () => {
    if (!recap) return;
    if (
      !targets.toExecDoc &&
      !targets.toInternalDoc &&
      !targets.toSheet &&
      !targets.toTracker
    ) {
      setSyncError("Pilih minimal 1 tujuan sync.");
      return;
    }
    setSyncing(true);
    setSyncError(null);
    setSyncResult(null);
    try {
      const payload: ComprehensiveRecapSyncRequest = {
        recap,
        metadata: buildMetadata(),
        targets,
      };
      const res = await fetch("/api/comprehensive-recap/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as ComprehensiveRecapSyncResponse;
      if (!res.ok || !json.success) {
        setSyncError(json.error || "Gagal sync recap.");
        return;
      }
      setSyncResult(json);
    } catch {
      setSyncError("Network error saat sync.");
    } finally {
      setSyncing(false);
    }
  }, [recap, targets, buildMetadata]);

  const resetToStep1 = () => {
    setRecap(null);
    setSyncResult(null);
    setSyncError(null);
  };

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* ============ Step 1: Input Form ============ */}
      <form ref={formRef} onSubmit={handleGenerate} className="glass-card p-6 space-y-5">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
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
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Comprehensive Recap{" "}
              <span className="text-xs font-normal text-muted ml-2">
                Mode 3 — Hybrid 2-step
              </span>
            </h2>
            <p className="text-xs text-muted">
              Untuk meeting padat (board, planning, retro). Generate dulu, review &amp; edit, baru sync.
            </p>
          </div>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 text-xs text-muted">
          <span
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              recap
                ? "bg-success/10 text-success border-success/20"
                : "bg-primary/10 text-primary border-primary/20"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            Step 1 — Generate
          </span>
          <span className="text-muted/40">→</span>
          <span
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              recap
                ? "bg-primary/10 text-primary border-primary/20"
                : "bg-surface text-muted/60 border-border"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            Step 2 — Review &amp; Sync
          </span>
        </div>

        {/* Metadata grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label htmlFor="recap-type" className="text-sm font-medium text-muted">
              Tipe Meeting
            </label>
            <select
              id="recap-type"
              value={meetingType}
              onChange={(e) => setMeetingType(e.target.value)}
              disabled={loadingTypes && meetingTypes.length === 0}
              className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all"
            >
              {meetingTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="recap-date" className="text-sm font-medium text-muted">
              Tanggal Meeting
            </label>
            <input
              id="recap-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all [color-scheme:dark]"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="recap-title" className="text-sm font-medium text-muted">
            Judul Meeting <span className="text-muted/50">(opsional)</span>
          </label>
          <input
            id="recap-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Q2 Planning — All Hands"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="recap-participants" className="text-sm font-medium text-muted">
            Peserta <span className="text-muted/50">(opsional, pisah dengan koma)</span>
          </label>
          <input
            id="recap-participants"
            type="text"
            value={participantsRaw}
            onChange={(e) => setParticipantsRaw(e.target.value)}
            placeholder="Jeremy, JD, Melvil, Haris"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="recap-transcript" className="text-sm font-medium text-muted">
            Meeting Transcript
          </label>
          <textarea
            id="recap-transcript"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Paste full transcript di sini..."
            rows={10}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all resize-none font-mono text-sm leading-relaxed"
          />
          <div className="flex items-center justify-between text-xs text-muted/50">
            <span>
              {transcript.length > 0
                ? `${transcript.split(/\s+/).filter(Boolean).length} kata`
                : "Belum ada transcript"}
            </span>
            <span className="hidden sm:block">⌘ / Ctrl + Enter untuk generate</span>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="recap-context" className="text-sm font-medium text-muted">
            Extra context <span className="text-muted/50">(opsional)</span>
          </label>
          <textarea
            id="recap-context"
            value={extraContext}
            onChange={(e) => setExtraContext(e.target.value)}
            placeholder="Background/konteks yang tidak ada di transkrip — mis. 'meeting follow-up dari Q1 review', 'kontes Jeremy sedang travel jadi ikut async via Slack'..."
            rows={3}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all resize-none text-sm"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="recap-rec" className="text-sm font-medium text-muted">
            Link Rekaman <span className="text-muted/50">(opsional)</span>
          </label>
          <input
            id="recap-rec"
            type="url"
            value={recordingUrl}
            onChange={(e) => setRecordingUrl(e.target.value)}
            placeholder="https://drive.google.com/file/d/..."
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        <button
          type="submit"
          disabled={!transcript.trim() || generating}
          className="btn-glow w-full flex items-center justify-center gap-3 px-6 py-4 rounded-xl text-sm font-semibold transition-all cursor-pointer bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white hover:shadow-lg hover:shadow-fuchsia-500/25 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none"
        >
          {generating ? (
            <>
              <svg className="w-5 h-5 animate-spin-slow" fill="none" viewBox="0 0 24 24">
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
              Generating recap...
            </>
          ) : recap ? (
            "Re-generate Recap"
          ) : (
            "Generate Comprehensive Recap"
          )}
        </button>

        {generateError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {generateError}
          </div>
        )}
      </form>

      {/* ============ Step 2: Editor ============ */}
      {recap && (
        <RecapEditor
          recap={recap}
          onChange={setRecap}
          targets={targets}
          onTargetsChange={setTargets}
          onSync={handleSync}
          onReset={resetToStep1}
          syncing={syncing}
          syncError={syncError}
          syncResult={syncResult}
          copied={copied}
          onCopy={() => copy(recapToPlainText(recap))}
        />
      )}
    </div>
  );
}

// ============================================================
// RecapEditor — full-featured editor for ComprehensiveRecap
// ============================================================

interface RecapEditorProps {
  recap: ComprehensiveRecapOutput;
  onChange: (next: ComprehensiveRecapOutput) => void;
  targets: ComprehensiveRecapSyncTargets;
  onTargetsChange: (t: ComprehensiveRecapSyncTargets) => void;
  onSync: () => void;
  onReset: () => void;
  syncing: boolean;
  syncError: string | null;
  syncResult: ComprehensiveRecapSyncResponse | null;
  copied: boolean;
  onCopy: () => void;
}

function RecapEditor({
  recap,
  onChange,
  targets,
  onTargetsChange,
  onSync,
  onReset,
  syncing,
  syncError,
  syncResult,
  copied,
  onCopy,
}: RecapEditorProps) {
  // Section-level mutators
  const updateField = <K extends keyof ComprehensiveRecapOutput>(
    key: K,
    value: ComprehensiveRecapOutput[K]
  ) => onChange({ ...recap, [key]: value });

  const toggleTarget = (k: keyof ComprehensiveRecapSyncTargets) =>
    onTargetsChange({ ...targets, [k]: !targets[k] });

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Top action bar */}
      <div className="glass-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <span>Step 2 — Review &amp; Edit</span>
          </h3>
          <p className="text-xs text-muted">
            Hasil generate dari Gemini. Edit langsung di field, lalu pilih tujuan sync di bawah.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onCopy}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              copied
                ? "bg-success/20 text-success"
                : "bg-surface hover:bg-surface-hover text-muted hover:text-foreground border border-border"
            }`}
          >
            {copied ? "Copied!" : "Copy as Markdown"}
          </button>
          <button
            onClick={onReset}
            className="text-xs text-muted hover:text-error border border-border hover:border-error/40 rounded-lg px-3 py-1.5 transition-colors cursor-pointer"
          >
            Discard recap
          </button>
        </div>
      </div>

      {/* Context + Executive Summary */}
      <div className="glass-card p-6 space-y-5">
        <SectionHeader
          tone="violet"
          title="Context"
          subtitle="Kenapa meeting ini terjadi, latar belakang."
        />
        <textarea
          value={recap.context}
          onChange={(e) => updateField("context", e.target.value)}
          rows={3}
          className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all resize-none text-sm leading-relaxed"
        />

        <SectionHeader
          tone="primary"
          title="Executive Summary"
          subtitle="TL;DR 2-3 kalimat — yang akan masuk Doc Executive."
        />
        <textarea
          value={recap.executiveSummary}
          onChange={(e) => updateField("executiveSummary", e.target.value)}
          rows={3}
          className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all resize-none text-sm leading-relaxed"
        />
      </div>

      {/* Discussion Points */}
      <DiscussionPointsEditor
        points={recap.discussionPoints}
        onChange={(next) => updateField("discussionPoints", next)}
      />

      {/* Decisions */}
      <DecisionsEditor
        decisions={recap.decisions}
        onChange={(next) => updateField("decisions", next)}
      />

      {/* Action Items */}
      <ActionItemsEditor
        items={recap.actionItems}
        onChange={(next) => updateField("actionItems", next)}
      />

      {/* Open Questions */}
      <OpenQuestionsEditor
        questions={recap.openQuestions}
        onChange={(next) => updateField("openQuestions", next)}
      />

      {/* Risks */}
      <RisksEditor risks={recap.risks} onChange={(next) => updateField("risks", next)} />

      {/* Next Steps */}
      <NextStepsEditor
        steps={recap.nextSteps}
        onChange={(next) => updateField("nextSteps", next)}
      />

      {/* Sync targets */}
      <div className="glass-card p-6 space-y-5">
        <SectionHeader
          tone="emerald"
          title="Pilih Tujuan Sync"
          subtitle="Setiap target jalan independen. Kalau salah satu gagal, yang lain tetap ke-sync."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TargetCheckbox
            label="Executive Doc"
            description="TL;DR + decisions + action items + next steps. Untuk Jeremy/JD."
            checked={targets.toExecDoc}
            onToggle={() => toggleTarget("toExecDoc")}
          />
          <TargetCheckbox
            label="Internal Doc"
            description="Full recap (semua section). Untuk arsip pribadi."
            checked={targets.toInternalDoc}
            onToggle={() => toggleTarget("toInternalDoc")}
          />
          <TargetCheckbox
            label="Sheet1 (legacy)"
            description="Action items per row di Sheet1 — sama dengan flow Post-Meeting."
            checked={targets.toSheet}
            onToggle={() => toggleTarget("toSheet")}
          />
          <TargetCheckbox
            label="Tracker tab"
            description="Action items masuk Tracker → muncul di Weekly Digest."
            checked={targets.toTracker}
            onToggle={() => toggleTarget("toTracker")}
          />
        </div>

        {syncError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {syncError}
          </div>
        )}

        <button
          type="button"
          onClick={onSync}
          disabled={syncing}
          className="btn-glow w-full flex items-center justify-center gap-3 px-6 py-4 rounded-xl text-sm font-semibold transition-all cursor-pointer bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:shadow-lg hover:shadow-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none"
        >
          {syncing ? (
            <>
              <svg className="w-5 h-5 animate-spin-slow" fill="none" viewBox="0 0 24 24">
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
              Syncing...
            </>
          ) : (
            "Sync to Workspace"
          )}
        </button>

        {syncResult?.results && (
          <div className="rounded-xl bg-surface/60 border border-border p-4 space-y-2">
            <p className="text-xs uppercase tracking-wide text-muted">Sync results</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <SyncResultBadge label="Exec Doc" status={syncResult.results.execDoc} />
              <SyncResultBadge label="Internal Doc" status={syncResult.results.internalDoc} />
              <SyncResultBadge label="Sheet1" status={syncResult.results.sheet} />
              <SyncResultBadge label="Tracker" status={syncResult.results.tracker} />
            </div>
            {typeof syncResult.trackerItemsAdded === "number" &&
              syncResult.trackerItemsAdded > 0 && (
                <p className="text-xs text-muted">
                  {syncResult.trackerItemsAdded} action item ditambahkan ke Tracker.
                </p>
              )}
            {syncResult.errors && (
              <div className="text-xs text-error/80 space-y-0.5 pt-1 border-t border-border">
                {Object.entries(syncResult.errors).map(([k, v]) => (
                  <p key={k}>
                    <span className="font-medium">{k}:</span> {v}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Small helper components
// ============================================================

interface SectionHeaderProps {
  tone: "violet" | "primary" | "emerald" | "amber";
  title: string;
  subtitle?: string;
  count?: number;
  onAdd?: () => void;
  addLabel?: string;
}

const TONE_BG: Record<SectionHeaderProps["tone"], string> = {
  violet: "bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 border-violet-500/20 text-violet-300",
  primary: "bg-gradient-to-br from-primary/20 to-accent/20 border-primary/20 text-primary",
  emerald: "bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border-emerald-500/20 text-success",
  amber: "bg-gradient-to-br from-amber-500/20 to-orange-500/20 border-amber-500/20 text-warning",
};

function SectionHeader({ tone, title, subtitle, count, onAdd, addLabel }: SectionHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${TONE_BG[tone]}`}>
          <span className="text-xs font-bold">
            {title.charAt(0).toUpperCase()}
          </span>
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {title}
            {typeof count === "number" && (
              <span className="ml-2 text-xs font-normal text-muted">({count})</span>
            )}
          </h3>
          {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="text-xs font-medium text-success border border-success/20 hover:border-success/40 hover:bg-emerald-500/10 rounded-lg px-3 py-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          + {addLabel ?? "Add"}
        </button>
      )}
    </div>
  );
}

function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="text-xs text-muted hover:text-error transition-colors cursor-pointer flex-shrink-0 px-2 py-1 rounded border border-border hover:border-error/40"
    >
      ×
    </button>
  );
}

interface TargetCheckboxProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

function TargetCheckbox({ label, description, checked, onToggle }: TargetCheckboxProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
        checked
          ? "bg-primary/10 border-primary/40"
          : "bg-surface border-border hover:border-muted/40"
      }`}
    >
      <div className="flex items-center gap-2 mb-1">
        <div
          className={`w-4 h-4 rounded border flex items-center justify-center ${
            checked
              ? "bg-primary border-primary text-white"
              : "border-border bg-surface"
          }`}
        >
          {checked && (
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
        <span className="text-sm font-medium text-foreground">{label}</span>
      </div>
      <p className="text-xs text-muted ml-6">{description}</p>
    </button>
  );
}

function SyncResultBadge({
  label,
  status,
}: {
  label: string;
  status: "synced" | "skipped" | "error";
}) {
  const styles =
    status === "synced"
      ? "bg-success/10 text-success border-success/20"
      : status === "error"
        ? "bg-error-bg text-error border-error/20"
        : "bg-surface text-muted border-border";
  const icon =
    status === "synced" ? "✓" : status === "error" ? "✕" : "—";
  return (
    <div className={`flex items-center justify-between px-3 py-2 rounded-lg border ${styles}`}>
      <span className="font-medium">{label}</span>
      <span>{icon}</span>
    </div>
  );
}

// ---- Section editors ----

function DiscussionPointsEditor({
  points,
  onChange,
}: {
  points: RecapDiscussionPoint[];
  onChange: (next: RecapDiscussionPoint[]) => void;
}) {
  const update = (i: number, patch: Partial<RecapDiscussionPoint>) => {
    const next = points.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };
  const remove = (i: number) => onChange(points.filter((_, idx) => idx !== i));
  const add = () => onChange([...points, { topic: "", summary: "" }]);

  return (
    <div className="glass-card p-6 space-y-4">
      <SectionHeader
        tone="primary"
        title="Discussion Points"
        subtitle="Topik per topik. Urutkan sesuai alur meeting."
        count={points.length}
        onAdd={add}
        addLabel="Topic"
      />
      {points.length === 0 && (
        <p className="text-xs text-muted/70 italic">
          Tidak ada discussion points. Klik &quot;+ Topic&quot; untuk tambah.
        </p>
      )}
      <div className="space-y-3">
        {points.map((p, i) => (
          <div key={i} className="rounded-xl border border-border bg-surface/40 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <input
                type="text"
                value={p.topic}
                onChange={(e) => update(i, { topic: e.target.value })}
                placeholder="Topic"
                className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm font-medium"
              />
              <RemoveButton onClick={() => remove(i)} label={`Hapus topic ${i + 1}`} />
            </div>
            <textarea
              value={p.summary}
              onChange={(e) => update(i, { summary: e.target.value })}
              placeholder="Summary diskusi..."
              rows={2}
              className="w-full px-3 py-2 rounded-lg bg-surface border border-border text-foreground/90 focus:outline-none input-glow text-sm resize-none"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function DecisionsEditor({
  decisions,
  onChange,
}: {
  decisions: RecapDecision[];
  onChange: (next: RecapDecision[]) => void;
}) {
  const update = (i: number, patch: Partial<RecapDecision>) => {
    const next = decisions.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };
  const remove = (i: number) => onChange(decisions.filter((_, idx) => idx !== i));
  const add = () => onChange([...decisions, { decision: "", rationale: "" }]);

  return (
    <div className="glass-card p-6 space-y-4">
      <SectionHeader
        tone="amber"
        title="Decisions"
        subtitle="Setiap keputusan + rationale (alasan)."
        count={decisions.length}
        onAdd={add}
        addLabel="Decision"
      />
      {decisions.length === 0 && (
        <p className="text-xs text-muted/70 italic">Tidak ada keputusan tercatat.</p>
      )}
      <div className="space-y-3">
        {decisions.map((d, i) => (
          <div key={i} className="rounded-xl border border-border bg-surface/40 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <input
                type="text"
                value={d.decision}
                onChange={(e) => update(i, { decision: e.target.value })}
                placeholder="Decision"
                className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm font-medium"
              />
              <RemoveButton onClick={() => remove(i)} label={`Hapus decision ${i + 1}`} />
            </div>
            <input
              type="text"
              value={d.rationale ?? ""}
              onChange={(e) => update(i, { rationale: e.target.value })}
              placeholder="Rationale (opsional)"
              className="w-full px-3 py-2 rounded-lg bg-surface border border-border text-foreground/90 focus:outline-none input-glow text-sm"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function ActionItemsEditor({
  items,
  onChange,
}: {
  items: ActionItem[];
  onChange: (next: ActionItem[]) => void;
}) {
  const update = (i: number, patch: Partial<ActionItem>) => {
    const next = items.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };
  const remove = (i: number) => onChange(items.filter((_, idx) => idx !== i));
  const add = () =>
    onChange([
      ...items,
      { task: "", pic: "TBD", timeline: "Minggu ini", status: "Pending" },
    ]);

  return (
    <div className="glass-card p-6 space-y-4">
      <SectionHeader
        tone="emerald"
        title="Action Items"
        subtitle="Task + PIC + timeline + status. Sync ke Sheet1 / Tracker."
        count={items.length}
        onAdd={add}
        addLabel="Action"
      />
      {items.length === 0 && (
        <p className="text-xs text-muted/70 italic">Tidak ada action items.</p>
      )}
      <div className="space-y-3">
        {items.map((a, i) => (
          <div
            key={i}
            className="rounded-xl border border-border bg-surface/40 p-3 space-y-2"
          >
            <div className="flex items-start gap-2">
              <input
                type="text"
                value={a.task}
                onChange={(e) => update(i, { task: e.target.value })}
                placeholder="Task description"
                className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm"
              />
              <RemoveButton onClick={() => remove(i)} label={`Hapus action ${i + 1}`} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={a.pic}
                onChange={(e) => update(i, { pic: e.target.value })}
                placeholder="PIC"
                className="px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm"
              />
              <input
                type="text"
                value={a.timeline}
                onChange={(e) => update(i, { timeline: e.target.value })}
                placeholder="Timeline"
                className="px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm"
              />
              <select
                value={a.status}
                onChange={(e) =>
                  update(i, { status: e.target.value as ActionItemStatus })
                }
                className={`px-3 py-2 rounded-lg border focus:outline-none input-glow text-sm font-medium ${STATUS_STYLES[a.status]}`}
              >
                {ACTION_ITEM_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OpenQuestionsEditor({
  questions,
  onChange,
}: {
  questions: string[];
  onChange: (next: string[]) => void;
}) {
  const update = (i: number, value: string) => {
    const next = questions.slice();
    next[i] = value;
    onChange(next);
  };
  const remove = (i: number) => onChange(questions.filter((_, idx) => idx !== i));
  const add = () => onChange([...questions, ""]);

  return (
    <div className="glass-card p-6 space-y-4">
      <SectionHeader
        tone="amber"
        title="Open Questions"
        subtitle="Pertanyaan yang belum terjawab di meeting."
        count={questions.length}
        onAdd={add}
        addLabel="Question"
      />
      {questions.length === 0 && (
        <p className="text-xs text-muted/70 italic">Tidak ada open questions.</p>
      )}
      <div className="space-y-2">
        {questions.map((q, i) => (
          <div key={i} className="flex items-start gap-2">
            <input
              type="text"
              value={q}
              onChange={(e) => update(i, e.target.value)}
              placeholder="Question..."
              className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm"
            />
            <RemoveButton onClick={() => remove(i)} label={`Hapus question ${i + 1}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

function RisksEditor({
  risks,
  onChange,
}: {
  risks: RecapRisk[];
  onChange: (next: RecapRisk[]) => void;
}) {
  const update = (i: number, patch: Partial<RecapRisk>) => {
    const next = risks.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };
  const remove = (i: number) => onChange(risks.filter((_, idx) => idx !== i));
  const add = () => onChange([...risks, { risk: "", mitigation: "" }]);

  return (
    <div className="glass-card p-6 space-y-4">
      <SectionHeader
        tone="violet"
        title="Risks"
        subtitle="Blocker / concern + mitigation kalau ada."
        count={risks.length}
        onAdd={add}
        addLabel="Risk"
      />
      {risks.length === 0 && (
        <p className="text-xs text-muted/70 italic">Tidak ada risiko tercatat.</p>
      )}
      <div className="space-y-3">
        {risks.map((r, i) => (
          <div key={i} className="rounded-xl border border-border bg-surface/40 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <input
                type="text"
                value={r.risk}
                onChange={(e) => update(i, { risk: e.target.value })}
                placeholder="Risk / blocker"
                className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm font-medium"
              />
              <RemoveButton onClick={() => remove(i)} label={`Hapus risk ${i + 1}`} />
            </div>
            <input
              type="text"
              value={r.mitigation ?? ""}
              onChange={(e) => update(i, { mitigation: e.target.value })}
              placeholder="Mitigation (opsional)"
              className="w-full px-3 py-2 rounded-lg bg-surface border border-border text-foreground/90 focus:outline-none input-glow text-sm"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function NextStepsEditor({
  steps,
  onChange,
}: {
  steps: RecapNextStep[];
  onChange: (next: RecapNextStep[]) => void;
}) {
  const update = (i: number, patch: Partial<RecapNextStep>) => {
    const next = steps.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };
  const remove = (i: number) => onChange(steps.filter((_, idx) => idx !== i));
  const add = () => onChange([...steps, { step: "", when: "" }]);

  return (
    <div className="glass-card p-6 space-y-4">
      <SectionHeader
        tone="primary"
        title="Next Steps"
        subtitle="Fase / milestone berikut. Beda dengan action items individu."
        count={steps.length}
        onAdd={add}
        addLabel="Step"
      />
      {steps.length === 0 && (
        <p className="text-xs text-muted/70 italic">Tidak ada next steps.</p>
      )}
      <div className="space-y-3">
        {steps.map((s, i) => (
          <div key={i} className="flex items-start gap-2">
            <input
              type="text"
              value={s.step}
              onChange={(e) => update(i, { step: e.target.value })}
              placeholder="Step / milestone"
              className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-foreground focus:outline-none input-glow text-sm"
            />
            <input
              type="text"
              value={s.when ?? ""}
              onChange={(e) => update(i, { when: e.target.value })}
              placeholder="When (opsional)"
              className="w-32 px-3 py-2 rounded-lg bg-surface border border-border text-foreground/80 focus:outline-none input-glow text-xs"
            />
            <RemoveButton onClick={() => remove(i)} label={`Hapus step ${i + 1}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
