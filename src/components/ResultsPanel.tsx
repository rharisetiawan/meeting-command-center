"use client";

import type { MeetingOutput } from "@/lib/types";
import { useClipboard } from "@/hooks/useClipboard";

interface ResultsPanelProps {
  data: MeetingOutput;
  googleDocsStatus?: "success" | "error";
  googleSheetsStatus?: "success" | "error";
}

export default function ResultsPanel({
  data,
  googleDocsStatus,
  googleSheetsStatus,
}: ResultsPanelProps) {
  const { copied, copy } = useClipboard();

  const fullText = [
    "Executive Summary:",
    data.executiveSummary,
    "",
    "Key Discussion Points:",
    ...data.keyDiscussionPoints.map((p, i) => `${i + 1}. ${p}`),
    "",
    "Action Items:",
    ...data.actionItems.map(
      (a) => `• ${a.task} — PIC: ${a.pic} — Timeline: ${a.timeline}`
    ),
  ].join("\n");

  return (
    <div className="animate-fade-in-up space-y-5">
      {/* Sync Status Badges */}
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
              ? "Synced to Google Docs"
              : "Google Docs sync failed"}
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
              ? "Synced to Google Sheets"
              : "Google Sheets sync failed"}
          </div>
        )}
      </div>

      {/* Executive Summary */}
      <div className="glass-card p-6 space-y-3">
        <div className="flex items-center justify-between">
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
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-foreground">
              Executive Summary
            </h3>
          </div>
          <button
            onClick={() => copy(fullText)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              copied
                ? "bg-success/20 text-success"
                : "bg-surface hover:bg-surface-hover text-muted hover:text-foreground border border-border"
            }`}
          >
            {copied ? "Copied!" : "Copy All"}
          </button>
        </div>
        <p className="text-foreground/80 leading-relaxed text-sm">
          {data.executiveSummary}
        </p>
      </div>

      {/* Key Discussion Points */}
      <div className="glass-card p-6 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/20 flex items-center justify-center">
            <svg
              className="w-4 h-4 text-warning"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-foreground">
            Key Discussion Points
          </h3>
        </div>
        <ul className="space-y-2.5">
          {data.keyDiscussionPoints.map((point, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-surface border border-border flex items-center justify-center text-xs text-muted font-medium">
                {i + 1}
              </span>
              <span className="text-foreground/80 leading-relaxed pt-0.5">
                {point}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Action Items Table */}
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
            {data.actionItems.length} items
          </span>
        </div>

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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
