"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  MeetingTypeEntry,
  PreferencesGetResponse,
  PreferencesPostResponse,
} from "@/lib/types";

const ID_PATTERN = /^[a-z0-9_-]+$/i;

const SETTING_KEYS = {
  geminiApiKey: "gemini_api_key",
  geminiModel: "gemini_model",
  googleDocId: "google_doc_id",
  googleDocInternalId: "google_doc_internal_id",
} as const;

function slugify(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

export default function PreferencesTab() {
  // ---- Password section state ----
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  // ---- Meeting types section state ----
  const [types, setTypes] = useState<MeetingTypeEntry[]>([]);
  const [typesLoading, setTypesLoading] = useState(true);
  const [typesError, setTypesError] = useState<string | null>(null);
  const [typesSuccess, setTypesSuccess] = useState<string | null>(null);
  const [typesSaving, setTypesSaving] = useState(false);

  // Quick-add row
  const [newId, setNewId] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newIdEdited, setNewIdEdited] = useState(false);

  // ---- LLM + Google Workspace section ----
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [geminiApiKeyConfigured, setGeminiApiKeyConfigured] = useState(false);
  const [geminiApiKeyEnvFallback, setGeminiApiKeyEnvFallback] = useState(false);
  const [geminiModel, setGeminiModel] = useState("");
  const [googleDocId, setGoogleDocId] = useState("");
  const [googleDocInternalId, setGoogleDocInternalId] = useState("");
  const [envFallbacks, setEnvFallbacks] = useState<Record<string, boolean>>({});
  const [llmSaving, setLlmSaving] = useState(false);
  const [llmError, setLlmError] = useState<string | null>(null);
  const [llmSuccess, setLlmSuccess] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setTypesLoading(true);
    setTypesError(null);
    try {
      const res = await fetch("/api/preferences");
      const json = (await res.json()) as PreferencesGetResponse;
      if (!res.ok || !json.success) {
        setTypesError(json.error || "Failed to load preferences.");
        return;
      }
      setTypes(json.meetingTypes ?? []);
      const settings = json.settings ?? {};
      setGeminiModel(settings[SETTING_KEYS.geminiModel] ?? "");
      setGoogleDocId(settings[SETTING_KEYS.googleDocId] ?? "");
      setGoogleDocInternalId(
        settings[SETTING_KEYS.googleDocInternalId] ?? ""
      );
      const sc = json.secretConfigured ?? {};
      setGeminiApiKeyConfigured(!!sc[SETTING_KEYS.geminiApiKey]);
      const ef = json.envFallbacks ?? {};
      setEnvFallbacks(ef);
      setGeminiApiKeyEnvFallback(!!ef[SETTING_KEYS.geminiApiKey]);
    } catch {
      setTypesError("Network error.");
    } finally {
      setTypesLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll();
  }, [loadAll]);

  // Auto-fill id from label until user explicitly edits id
  useEffect(() => {
    if (!newIdEdited) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNewId(slugify(newLabel));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newLabel]);

  const handleChangePassword = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setPwError(null);
      setPwSuccess(null);
      if (!currentPassword || !newPassword || !confirmPassword) {
        setPwError("Semua field password harus diisi.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setPwError("Konfirmasi password tidak cocok.");
        return;
      }
      if (newPassword.length < 4) {
        setPwError("Password baru minimal 4 karakter.");
        return;
      }
      setPwSaving(true);
      try {
        const res = await fetch("/api/preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "change_password",
            currentPassword,
            newPassword,
          }),
        });
        const json = (await res.json()) as PreferencesPostResponse;
        if (!res.ok || !json.success) {
          setPwError(json.error || "Gagal mengganti password.");
          return;
        }
        setPwSuccess(
          json.warning ||
            "Password berhasil diganti. Login berikutnya pakai password baru."
        );
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } catch {
        setPwError("Network error.");
      } finally {
        setPwSaving(false);
      }
    },
    [currentPassword, newPassword, confirmPassword]
  );

  const updateLocalType = useCallback(
    (idx: number, patch: Partial<MeetingTypeEntry>) => {
      setTypes((prev) => {
        const next = prev.slice();
        next[idx] = { ...next[idx], ...patch };
        return next;
      });
    },
    []
  );

  const removeLocalType = useCallback((idx: number) => {
    setTypes((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const addLocalType = useCallback(() => {
    const id = newId.trim();
    const label = newLabel.trim();
    if (!id || !label) {
      setTypesError("Label dan ID harus diisi.");
      return;
    }
    if (!ID_PATTERN.test(id)) {
      setTypesError("ID hanya boleh huruf, angka, underscore, atau dash.");
      return;
    }
    if (types.some((t) => t.id === id)) {
      setTypesError(`ID "${id}" sudah ada.`);
      return;
    }
    setTypesError(null);
    setTypes((prev) => [...prev, { id, label }]);
    setNewId("");
    setNewLabel("");
    setNewIdEdited(false);
  }, [newId, newLabel, types]);

  const handleSaveTypes = useCallback(async () => {
    setTypesError(null);
    setTypesSuccess(null);
    if (types.length === 0) {
      setTypesError("Minimal 1 meeting type harus ada.");
      return;
    }
    const seen = new Set<string>();
    for (const t of types) {
      if (!t.id || !ID_PATTERN.test(t.id)) {
        setTypesError(`ID "${t.id}" tidak valid.`);
        return;
      }
      if (seen.has(t.id)) {
        setTypesError(`ID duplikat: "${t.id}".`);
        return;
      }
      seen.add(t.id);
      if (!t.label.trim()) {
        setTypesError(`Label kosong untuk id "${t.id}".`);
        return;
      }
    }

    setTypesSaving(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_meeting_types", types }),
      });
      const json = (await res.json()) as PreferencesPostResponse;
      if (!res.ok || !json.success) {
        setTypesError(json.error || "Gagal menyimpan meeting types.");
        return;
      }
      if (json.meetingTypes) setTypes(json.meetingTypes);
      setTypesSuccess("Meeting types tersimpan.");
    } catch {
      setTypesError("Network error.");
    } finally {
      setTypesSaving(false);
    }
  }, [types]);

  const handleSaveLlmSettings = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLlmError(null);
      setLlmSuccess(null);
      setLlmSaving(true);
      try {
        // Only send fields that have values OR were intentionally cleared.
        // The API treats empty string as "clear this setting → fallback to env".
        const settings: Record<string, string> = {};
        if (geminiApiKey.trim()) {
          settings[SETTING_KEYS.geminiApiKey] = geminiApiKey.trim();
        }
        settings[SETTING_KEYS.geminiModel] = geminiModel.trim();
        settings[SETTING_KEYS.googleDocId] = googleDocId.trim();
        settings[SETTING_KEYS.googleDocInternalId] = googleDocInternalId.trim();

        const res = await fetch("/api/preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "set_settings", settings }),
        });
        const json = (await res.json()) as PreferencesPostResponse;
        if (!res.ok || !json.success) {
          setLlmError(json.error || "Gagal menyimpan settings.");
          return;
        }
        setLlmSuccess("Settings tersimpan.");
        setGeminiApiKey(""); // clear the input so the masked state shows again
        await loadAll();
      } catch {
        setLlmError("Network error.");
      } finally {
        setLlmSaving(false);
      }
    },
    [geminiApiKey, geminiModel, googleDocId, googleDocInternalId, loadAll]
  );

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* ============ Change password ============ */}
      <form onSubmit={handleChangePassword} className="glass-card p-6 space-y-4">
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
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Ganti Password
            </h3>
            <p className="text-xs text-muted">
              Tersimpan di Google Sheet (tab Settings). Tidak perlu redeploy.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="pw-current">
            Password lama
          </label>
          <input
            id="pw-current"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted" htmlFor="pw-new">
              Password baru
            </label>
            <input
              id="pw-new"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all"
            />
          </div>
          <div className="space-y-2">
            <label
              className="text-sm font-medium text-muted"
              htmlFor="pw-confirm"
            >
              Konfirmasi password baru
            </label>
            <input
              id="pw-confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all"
            />
          </div>
        </div>

        {pwError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {pwError}
          </div>
        )}
        {pwSuccess && (
          <div className="text-sm text-success bg-emerald-500/10 border border-success/20 rounded-lg p-3">
            {pwSuccess}
          </div>
        )}

        <button
          type="submit"
          disabled={
            pwSaving || !currentPassword || !newPassword || !confirmPassword
          }
          className="btn-glow flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
        >
          {pwSaving ? "Menyimpan..." : "Update Password"}
        </button>
      </form>

      {/* ============ LLM + Google Workspace ============ */}
      <form
        onSubmit={handleSaveLlmSettings}
        className="glass-card p-6 space-y-5"
      >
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
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              LLM &amp; Google Workspace
            </h3>
            <p className="text-xs text-muted">
              Atur API key dan Doc tujuan dari sini. Override env. Kosongkan
              untuk fallback ke env.
            </p>
          </div>
        </div>

        {/* Gemini API Key */}
        <div className="space-y-2">
          <label
            className="text-sm font-medium text-muted flex items-center gap-2"
            htmlFor="gemini-api-key"
          >
            Gemini API Key
            {geminiApiKeyConfigured && (
              <span className="text-[10px] uppercase tracking-wide bg-success/20 text-success px-2 py-0.5 rounded">
                tersimpan di sheet
              </span>
            )}
            {!geminiApiKeyConfigured && geminiApiKeyEnvFallback && (
              <span className="text-[10px] uppercase tracking-wide bg-primary/20 text-primary px-2 py-0.5 rounded">
                pakai env
              </span>
            )}
            {!geminiApiKeyConfigured && !geminiApiKeyEnvFallback && (
              <span className="text-[10px] uppercase tracking-wide bg-error/20 text-error px-2 py-0.5 rounded">
                belum di-set
              </span>
            )}
          </label>
          <input
            id="gemini-api-key"
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder={
              geminiApiKeyConfigured
                ? "•••••••• (kosongkan untuk tidak ganti)"
                : "AIza..."
            }
            autoComplete="off"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all font-mono text-sm"
          />
          <p className="text-xs text-muted/70">
            Generate di{" "}
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline"
            >
              aistudio.google.com/apikey
            </a>
            . Disimpan di Google Sheet (privat untuk akun kamu + service account).
          </p>
        </div>

        {/* Gemini Model */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted" htmlFor="gemini-model">
            Gemini Model{" "}
            <span className="text-muted/50">(default: gemini-2.5-flash)</span>
          </label>
          <input
            id="gemini-model"
            type="text"
            value={geminiModel}
            onChange={(e) => setGeminiModel(e.target.value)}
            placeholder="gemini-2.5-flash"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all font-mono text-sm"
          />
          <p className="text-xs text-muted/70">
            Pilihan umum: <code>gemini-2.5-flash</code> (cepat, murah) atau{" "}
            <code>gemini-2.5-pro</code> (lebih dalam, lebih lambat).
          </p>
        </div>

        {/* Google Doc ID (executive) */}
        <div className="space-y-2">
          <label
            className="text-sm font-medium text-muted"
            htmlFor="google-doc-id"
          >
            Google Doc ID — Executive (untuk Jeremy/JD)
          </label>
          <input
            id="google-doc-id"
            type="text"
            value={googleDocId}
            onChange={(e) => setGoogleDocId(e.target.value)}
            placeholder="1AbC...xyz"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all font-mono text-sm"
          />
          <p className="text-xs text-muted/70">
            Ambil dari URL Google Doc:{" "}
            <code>docs.google.com/document/d/&lt;ID&gt;/edit</code>. Pastikan
            sudah di-share ke service account email sebagai Editor.
          </p>
        </div>

        {/* Google Doc Internal */}
        <div className="space-y-2">
          <label
            className="text-sm font-medium text-muted"
            htmlFor="google-doc-internal"
          >
            Google Doc ID — Internal{" "}
            <span className="text-muted/50">(opsional, untuk catatan pribadi)</span>
          </label>
          <input
            id="google-doc-internal"
            type="text"
            value={googleDocInternalId}
            onChange={(e) => setGoogleDocInternalId(e.target.value)}
            placeholder="1XyZ...abc (kosongkan kalau tidak pakai)"
            className="w-full px-4 py-3 rounded-xl bg-surface border border-border text-foreground placeholder:text-muted/50 focus:outline-none input-glow transition-all font-mono text-sm"
          />
          <p className="text-xs text-muted/70">
            Internal summary panjang akan ditulis ke Doc ini kalau di-set.
            Service account juga harus dikasih akses Editor.
          </p>
        </div>

        {llmError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {llmError}
          </div>
        )}
        {llmSuccess && (
          <div className="text-sm text-success bg-emerald-500/10 border border-success/20 rounded-lg p-3">
            {llmSuccess}
          </div>
        )}

        <button
          type="submit"
          disabled={llmSaving}
          className="btn-glow flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
        >
          {llmSaving ? "Menyimpan..." : "Simpan settings"}
        </button>
      </form>

      {/* ============ Manage meeting types ============ */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between">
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
                  d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Tipe Meeting
              </h3>
              <p className="text-xs text-muted">
                Tambah, edit, atau hapus pilihan dropdown di tab Post-Meeting.
              </p>
            </div>
          </div>
          <button
            onClick={loadAll}
            disabled={typesLoading}
            className="text-xs text-muted hover:text-foreground border border-border rounded-lg px-3 py-1.5 transition-colors cursor-pointer disabled:opacity-40"
          >
            {typesLoading ? "Loading..." : "Refresh"}
          </button>
        </div>

        {typesError && (
          <div className="text-sm text-error bg-error-bg border border-error/20 rounded-lg p-3">
            {typesError}
          </div>
        )}
        {typesSuccess && (
          <div className="text-sm text-success bg-emerald-500/10 border border-success/20 rounded-lg p-3">
            {typesSuccess}
          </div>
        )}

        {/* Existing rows */}
        <div className="space-y-2">
          {types.map((t, idx) => (
            <div
              key={`${t.id}-${idx}`}
              className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center"
            >
              <input
                type="text"
                value={t.label}
                onChange={(e) => updateLocalType(idx, { label: e.target.value })}
                placeholder="Label (contoh: Jeremy + JD)"
                className="px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all text-sm"
              />
              <input
                type="text"
                value={t.id}
                onChange={(e) =>
                  updateLocalType(idx, {
                    id: e.target.value.trim().toLowerCase(),
                  })
                }
                placeholder="id (huruf/angka/_/-)"
                className="px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => removeLocalType(idx)}
                className="text-xs text-error/80 hover:text-error border border-error/20 hover:border-error/40 rounded-lg px-3 py-2 transition-colors cursor-pointer"
                aria-label={`Hapus ${t.label}`}
              >
                Hapus
              </button>
            </div>
          ))}
          {types.length === 0 && !typesLoading && (
            <p className="text-xs text-muted/70 italic">
              Belum ada meeting type. Tambah di bawah.
            </p>
          )}
        </div>

        {/* Add new row */}
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center pt-3 border-t border-border">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Label baru (e.g. 1-on-1 Asif)"
            className="px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all text-sm"
          />
          <input
            type="text"
            value={newId}
            onChange={(e) => {
              setNewId(e.target.value.trim().toLowerCase());
              setNewIdEdited(true);
            }}
            placeholder="id (auto dari label)"
            className="px-3 py-2.5 rounded-xl bg-surface border border-border text-foreground focus:outline-none input-glow transition-all text-sm font-mono"
          />
          <button
            type="button"
            onClick={addLocalType}
            disabled={!newLabel.trim() || !newId.trim()}
            className="text-xs font-medium text-success border border-success/20 hover:border-success/40 hover:bg-emerald-500/10 rounded-lg px-3 py-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            + Tambah
          </button>
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-muted/60">
            ID dipakai sebagai identifier internal. Sebaiknya jangan diubah
            kalau tipe sudah punya history transcript.
          </p>
          <button
            type="button"
            onClick={handleSaveTypes}
            disabled={typesSaving}
            className="btn-glow flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-primary to-accent text-white hover:shadow-lg hover:shadow-primary/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
          >
            {typesSaving ? "Menyimpan..." : "Simpan perubahan"}
          </button>
        </div>
      </div>

      {/* Help block */}
      <div className="glass-card p-6 space-y-2 text-sm text-muted">
        <h4 className="text-foreground font-medium">Tips singkat</h4>
        <ul className="list-disc list-inside space-y-1">
          <li>
            Settings tersimpan di tab <code>Settings</code> Google Sheet kamu.
            Kalau ingin reset darurat, hapus row terkait di sheet → app akan
            fallback ke env vars.
          </li>
          <li>
            Setelah ganti password, login lama (yang sudah login) tetap valid
            sampai cookie expired (30 hari) atau browser di-clear.
          </li>
          <li>
            Tipe meeting baru langsung muncul di tab Post-Meeting tanpa
            redeploy.
          </li>
          <li>
            Env vars yang TIDAK BISA dipindah ke sini (alasan teknis):{" "}
            <code>GOOGLE_SHEET_ID</code>, <code>GOOGLE_PRIVATE_KEY</code>,{" "}
            <code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code>, <code>APP_PASSWORD</code>{" "}
            (bootstrap), <code>AUTH_SECRET</code>. Itu tetap di Vercel env.
          </li>
        </ul>
      </div>

      {Object.keys(envFallbacks).length > 0 && (
        <div className="glass-card p-4 text-xs text-muted/70">
          <span className="font-medium text-muted">Env fallback aktif untuk:</span>{" "}
          {Object.entries(envFallbacks)
            .filter(([, v]) => v)
            .map(([k]) => k)
            .join(", ") || "(tidak ada)"}
        </div>
      )}
    </div>
  );
}
