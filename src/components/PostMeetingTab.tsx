"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MeetingType, ProcessResponse } from "@/lib/types";
import { useMeetingTypes } from "@/hooks/useMeetingTypes";
import ResultsPanel from "./ResultsPanel";

function todayIsoDate(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

export default function PostMeetingTab() {
  const { meetingTypes, loading: loadingTypes } = useMeetingTypes();
  const [transcript, setTranscript] = useState("");
  const [recordingUrl, setRecordingUrl] = useState("");
  const [meetingType, setMeetingType] = useState<MeetingType>("jeremy_jd");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState<string>(todayIsoDate());
  const [participantsRaw, setParticipantsRaw] = useState("");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ProcessResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // If the currently-selected meeting type id no longer exists in the
  // dynamic list (because user deleted it in Preferences), fall back to
  // the first available type to keep the form valid.
  useEffect(() => {
    if (loadingTypes) return;
    if (meetingTypes.length === 0) return;
    if (!meetingTypes.some((t) => t.id === meetingType)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMeetingType(meetingTypes[0].id);
    }
  }, [loadingTypes, meetingTypes, meetingType]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!transcript.trim()) return;

      setLoading(true);
      setError(null);
      setResult(null);

      const participants = participantsRaw
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      try {
        const res = await fetch("/api/process-meeting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: transcript.trim(),
            metadata: {
              type: meetingType,
              title: title.trim() || undefined,
              date,
              participants: participants.length ? participants : undefined,
              recordingUrl: recordingUrl.trim() || undefined,
            },
          }),
        });

        const data: ProcessResponse = await res.json();

        if (!res.ok || !data.success) {
          setError(data.error || "Terjadi kesalahan. Coba lagi.");
          return;
        }

        setResult(data);
      } catch {
        setError("Network error. Cek koneksi dan coba lagi.");
      } finally {
        setLoading(false);
      }
    },
    [transcript, recordingUrl, meetingType, title, date, participantsRaw]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Form */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="glass-card p-6 space-y-5"
      >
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
                d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
              />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            Post-Meeting Processing
          </h2>
        </div>

        {/* Meeting metadata: type + date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label
              htmlFor="meeting-type"
              className="text-sm font-medium text-muted"
            >
              Tipe Meeting
            </label>
            <select
              id="meeting-type"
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
            <label
              htmlFor="meeting-date"
              className="text-sm font-medium text-muted"
            >
              Tanggal Meeting
            </label>
            <input
              id="meeting-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all [color-scheme:dark]"
            />
          </div>
        </div>

        {/* Title + participants */}
        <div className="space-y-2">
          <label
            htmlFor="meeting-title"
            className="text-sm font-medium text-muted"
          >
            Judul Meeting{" "}
            <span className="text-muted/50">(opsional)</span>
          </label>
          <input
            id="meeting-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Weekly Sync — Sprint 21"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="meeting-participants"
            className="text-sm font-medium text-muted"
          >
            Peserta{" "}
            <span className="text-muted/50">(opsional, pisah dengan koma)</span>
          </label>
          <input
            id="meeting-participants"
            type="text"
            value={participantsRaw}
            onChange={(e) => setParticipantsRaw(e.target.value)}
            placeholder="Jeremy, JD, Haris"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        {/* Transcript */}
        <div className="space-y-2">
          <label
            htmlFor="transcript"
            className="text-sm font-medium text-muted"
          >
            Meeting Transcript
          </label>
          <textarea
            id="transcript"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Paste transcript Tactiq / Otter / sumber lain di sini..."
            rows={12}
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all resize-none font-mono text-sm leading-relaxed"
          />
          <div className="flex items-center justify-between text-xs text-muted/50">
            <span>
              {transcript.length > 0
                ? `${transcript.split(/\s+/).filter(Boolean).length} kata`
                : "Belum ada transcript"}
            </span>
            <span className="hidden sm:block">
              ⌘ / Ctrl + Enter untuk submit
            </span>
          </div>
        </div>

        {/* Recording URL */}
        <div className="space-y-2">
          <label
            htmlFor="recording-url"
            className="text-sm font-medium text-muted"
          >
            Link Rekaman{" "}
            <span className="text-muted/50">
              (opsional — YouTube private / Drive)
            </span>
          </label>
          <input
            id="recording-url"
            type="url"
            value={recordingUrl}
            onChange={(e) => setRecordingUrl(e.target.value)}
            placeholder="https://drive.google.com/file/d/..."
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all"
          />
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={!transcript.trim() || loading}
          className="btn-glow w-full flex items-center justify-center gap-3 px-6 py-4 rounded-xl text-sm font-semibold transition-all cursor-pointer bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none"
        >
          {loading ? (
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
              Memproses transcript...
            </>
          ) : (
            <>
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
              Generate & Sync ke Workspace
            </>
          )}
        </button>
      </form>

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-4 animate-fade-in-up">
          <div className="glass-card p-6 space-y-3">
            <div className="shimmer h-4 w-40 rounded-lg" />
            <div className="shimmer h-3 w-full rounded-lg" />
            <div className="shimmer h-3 w-4/5 rounded-lg" />
            <div className="shimmer h-3 w-3/5 rounded-lg" />
          </div>
          <div className="glass-card p-6 space-y-3">
            <div className="shimmer h-4 w-48 rounded-lg" />
            <div className="shimmer h-3 w-full rounded-lg" />
            <div className="shimmer h-3 w-5/6 rounded-lg" />
          </div>
          <div className="glass-card p-6 space-y-3">
            <div className="shimmer h-4 w-36 rounded-lg" />
            <div className="shimmer h-10 w-full rounded-lg" />
            <div className="shimmer h-10 w-full rounded-lg" />
            <div className="shimmer h-10 w-full rounded-lg" />
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="animate-fade-in-up glass-card p-5 border-error/20 bg-error-bg/30">
          <div className="flex items-start gap-3">
            <svg
              className="w-5 h-5 text-error flex-shrink-0 mt-0.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"
              />
            </svg>
            <div>
              <p className="text-sm font-medium text-error">
                Processing Failed
              </p>
              <p className="text-sm text-error/80 mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      {result?.data && (
        <ResultsPanel
          data={result.data}
          googleDocsStatus={result.googleDocsStatus}
          googleSheetsStatus={result.googleSheetsStatus}
          googleDocsError={result.googleDocsError}
          googleSheetsError={result.googleSheetsError}
        />
      )}
    </div>
  );
}
