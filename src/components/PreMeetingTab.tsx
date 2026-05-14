"use client";

import { useState, useMemo } from "react";
import { useClipboard } from "@/hooks/useClipboard";

export default function PreMeetingTab() {
  const [title, setTitle] = useState("");
  const [dateTime, setDateTime] = useState(() => {
    const now = new Date();
    // Format to YYYY-MM-DDTHH:MM for datetime-local input
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60000);
    return local.toISOString().slice(0, 16);
  });
  const [agenda, setAgenda] = useState("");
  const { copied, copy } = useClipboard();

  const formattedAgenda = useMemo(() => {
    if (!title && !agenda) return "";

    const date = new Date(dateTime);
    const formattedDate = date.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const formattedTime = date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const lines = agenda
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => {
        const stripped = l.replace(/^[\s\-\*•]+/, "").trim();
        return `  • ${stripped}`;
      })
      .join("\n");

    return [
      `📋 ${title || "Untitled Meeting"}`,
      `📅 ${formattedDate}`,
      `🕐 ${formattedTime}`,
      ``,
      `── Agenda ──────────────────────`,
      lines || "  (No agenda items yet)",
      `────────────────────────────────`,
    ].join("\n");
  }, [title, dateTime, agenda]);

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Form Section */}
      <div className="glass-card p-6 space-y-5">
        <div className="flex items-center gap-3 mb-2">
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
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
              />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            Meeting Agenda
          </h2>
        </div>

        {/* Meeting Title */}
        <div className="space-y-2">
          <label
            htmlFor="meeting-title"
            className="text-sm font-medium text-muted"
          >
            Meeting Title
          </label>
          <input
            id="meeting-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Sprint Planning — Week 20"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        {/* Date & Time */}
        <div className="space-y-2">
          <label
            htmlFor="meeting-datetime"
            className="text-sm font-medium text-muted"
          >
            Date & Time
          </label>
          <input
            id="meeting-datetime"
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all [color-scheme:dark]"
          />
        </div>

        {/* Agenda Items */}
        <div className="space-y-2">
          <label
            htmlFor="agenda-items"
            className="text-sm font-medium text-muted"
          >
            Agenda Items{" "}
            <span className="text-muted/50">(one per line)</span>
          </label>
          <textarea
            id="agenda-items"
            value={agenda}
            onChange={(e) => setAgenda(e.target.value)}
            placeholder={`Review last sprint outcomes\nDiscuss blockers and dependencies\nAlign on next sprint goals\nQ&A and open discussion`}
            rows={6}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all resize-none font-mono text-sm leading-relaxed"
          />
        </div>
      </div>

      {/* Preview Section */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-emerald-600/20 border border-emerald-500/20 flex items-center justify-center">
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
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              Live Preview
            </h2>
          </div>

          <button
            onClick={() => copy(formattedAgenda)}
            disabled={!formattedAgenda}
            className={`btn-glow flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              copied
                ? "bg-success/20 text-success border border-success/30"
                : "bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed"
            }`}
          >
            {copied ? (
              <>
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
                Copied!
              </>
            ) : (
              <>
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                </svg>
                Copy to Clipboard
              </>
            )}
          </button>
        </div>

        {/* Formatted Preview */}
        <div className="rounded-xl bg-background/60 border border-border p-5 min-h-[140px]">
          {formattedAgenda ? (
            <pre className="text-sm text-foreground/90 font-mono whitespace-pre-wrap leading-relaxed">
              {formattedAgenda}
            </pre>
          ) : (
            <div className="flex flex-col items-center justify-center h-[120px] text-muted/40">
              <svg
                className="w-8 h-8 mb-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                />
              </svg>
              <span className="text-sm">
                Start typing to see the preview
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
