"use client";

import { useState } from "react";
import type {
  ActionItemStatus,
  ExecutiveOutline,
  MeetingOutput,
} from "@/lib/types";
import { useClipboard } from "@/hooks/useClipboard";

interface ResultsPanelProps {
  data: MeetingOutput;
  googleDocsStatus?: "success" | "error";
  googleSheetsStatus?: "success" | "error";
  googleDocsError?: string;
  googleSheetsError?: string;
}

const STATUS_STYLES: Record<ActionItemStatus, string> = {
  Pending: "bg-amber-500/10 text-warning border-amber-500/20",
  "In Progress": "bg-primary/10 text-primary border-primary/20",
  Done: "bg-emerald-500/10 text-success border-emerald-500/20",
  Blocked: "bg-error-bg text-error border-error/20",
};

function executiveOutlineToText(outline: ExecutiveOutline): string {
  const section = (title: string, items: string[]) =>
    items.length === 0
      ? ""
      : `${title}\n${items.map((i) => `• ${i}`).join("\n")}`;
  return [
    section("Progress", outline.progress),
    section("Priorities", outline.priorities),
    section("Decisions", outline.decisions),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export default function ResultsPanel({
  data,
  googleDocsStatus,
  googleSheetsStatus,
  googleDocsError,
  googleSheetsError,
}: ResultsPanelProps) {
  const { copied: copiedExec, copy: copyExec } = useClipboard();
  const { copied: copiedInternal, copy: copyInternal } = useClipboard();
  const [showInternal, setShowInternal] = useState(false);

  const executiveText = executiveOutlineToText(data.executiveOutline);

  return (
    <div className="animate-fade-in-up space-y-5">
      {/* Sync Status Badges */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-3">
          {googleDocsStatus && (
            <div
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium ${
                googleDocsStatus === "success"
                  ? "bg-success-bg text-success border border-success/20"
                  : "bg-error-bg text-error border border-error/20"
              }`}
            >
              {googleDocsStatus === "success" ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
              {googleDocsStatus === "success"
                ? "Synced ke Google Docs"
                : "Google Docs sync gagal"}
            </div>
          )}
          {googleSheetsStatus && (
            <div
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium ${
                googleSheetsStatus === "success"
                  ? "bg-success-bg text-success border border-success/20"
                  : "bg-error-bg text-error border border-error/20"
              }`}
            >
              {googleSheetsStatus === "success" ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
              {googleSheetsStatus === "success"
                ? "Synced ke Google Sheet"
                : "Sheet sync gagal"}
            </div>
          )}
        </div>
        {(googleDocsError || googleSheetsError) && (
          <div className="text-xs text-error/80 space-y-1">
            {googleDocsError && <p>Docs: {googleDocsError}</p>}
            {googleSheetsError && <p>Sheet: {googleSheetsError}</p>}
          </div>
        )}
      </div>

      {/* Executive Outline */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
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
                  d="M4 6h16M4 12h10M4 18h7"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground">
                Executive Outline
              </h3>
              <p className="text-xs text-muted">
                Versi scannable untuk Jeremy & JD.
              </p>
            </div>
          </div>
          <button
            onClick={() => copyExec(executiveText)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              copiedExec
                ? "bg-success/20 text-success"
                : "bg-surface hover:bg-surface-hover text-muted hover:text-foreground border border-border"
            }`}
          >
            {copiedExec ? "Disalin!" : "Salin outline"}
          </button>
        </div>

        <OutlineSection
          title="Progress"
          icon="emerald"
          items={data.executiveOutline.progress}
        />
        <OutlineSection
          title="Priorities"
          icon="amber"
          items={data.executiveOutline.priorities}
        />
        <OutlineSection
          title="Decisions"
          icon="primary"
          items={data.executiveOutline.decisions}
        />
      </div>

      {/* Action Items */}
      <div className="glass-card p-6 space-y-3">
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
                d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-foreground">
            Action Items
          </h3>
          <span className="text-xs font-medium text-muted bg-surface px-2.5 py-1 rounded-full border border-border">
            {data.actionItems.length} item
          </span>
        </div>

        {data.actionItems.length === 0 ? (
          <p className="text-sm text-muted italic">
            Tidak ada action item terdeteksi di transkrip ini.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface/80">
                  <th className="text-left px-4 py-3 text-muted font-medium">
                    Task
                  </th>
                  <th className="text-left px-4 py-3 text-muted font-medium">
                    PIC
                  </th>
                  <th className="text-left px-4 py-3 text-muted font-medium">
                    Timeline
                  </th>
                  <th className="text-left px-4 py-3 text-muted font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.actionItems.map((item, i) => (
                  <tr
                    key={i}
                    className="border-t border-border hover:bg-surface/40 transition-colors"
                  >
                    <td className="px-4 py-3 text-foreground/80">
                      {item.task}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-medium border border-primary/20">
                        {item.pic}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted text-xs">
                      {item.timeline}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border ${STATUS_STYLES[item.status]}`}
                      >
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Internal long-form (collapsible) */}
      <div className="glass-card p-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-slate-500/20 to-zinc-500/20 border border-slate-500/20 flex items-center justify-center">
              <svg
                className="w-4 h-4 text-muted"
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
              <h3 className="text-lg font-semibold text-foreground">
                Internal Summary
              </h3>
              <p className="text-xs text-muted">
                Long-form Markdown — catatan pribadi, tidak dibagikan ke leadership.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => copyInternal(data.internalSummary)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                copiedInternal
                  ? "bg-success/20 text-success"
                  : "bg-surface hover:bg-surface-hover text-muted hover:text-foreground border border-border"
              }`}
            >
              {copiedInternal ? "Disalin!" : "Salin"}
            </button>
            <button
              onClick={() => setShowInternal((s) => !s)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-surface hover:bg-surface-hover text-muted hover:text-foreground border border-border transition-all cursor-pointer"
            >
              {showInternal ? "Sembunyikan" : "Tampilkan"}
            </button>
          </div>
        </div>

        {showInternal && (
          <pre className="whitespace-pre-wrap text-sm text-foreground/80 leading-relaxed font-mono bg-surface/50 p-4 rounded-xl border border-border max-h-[480px] overflow-auto">
            {data.internalSummary}
          </pre>
        )}
      </div>
    </div>
  );
}

interface OutlineSectionProps {
  title: string;
  icon: "primary" | "amber" | "emerald";
  items: string[];
}

const ICON_COLORS: Record<OutlineSectionProps["icon"], string> = {
  primary: "text-primary",
  amber: "text-warning",
  emerald: "text-success",
};

function OutlineSection({ title, icon, items }: OutlineSectionProps) {
  if (items.length === 0) {
    return (
      <div className="space-y-2">
        <h4 className={`text-sm font-semibold uppercase tracking-wide ${ICON_COLORS[icon]}`}>
          {title}
        </h4>
        <p className="text-sm text-muted italic">— tidak ada item —</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <h4 className={`text-sm font-semibold uppercase tracking-wide ${ICON_COLORS[icon]}`}>
        {title}
      </h4>
      <ul className="space-y-2">
        {items.map((item, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <span className={`flex-shrink-0 mt-1.5 w-1.5 h-1.5 rounded-full ${ICON_COLORS[icon]} bg-current`} />
            <span className="text-foreground/80 leading-relaxed">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
