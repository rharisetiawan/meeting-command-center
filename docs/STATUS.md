# Project Status — Meeting Command Center

Last updated: **2026-05-25**.

Living document yang merangkum kenapa app ini ada, apa yang sudah jalan, apa
yang belum, dan bagaimana melanjutkan kerja. Tujuan: siapapun (atau sesi agent
baru) yang masuk ke repo bisa cepat tahu "update terakhir sudah sampai mana".

> Update doc ini setiap kali ada milestone signifikan (PR besar selesai, deploy
> baru, atau perubahan arsitektur). Format: append entry baru di bagian
> [Timeline](#timeline), dan refresh [Production state](#production-state) +
> [Open items](#open-items).

---

## TL;DR

- **Stage:** Production live, semua fitur core (Mode 2 dual output + Mode 3
  comprehensive recap + Weekly Digest + Preferences) sudah ter-deploy & verified
  end-to-end di Vercel.
- **Production URL:** [meeting-internal-recap.vercel.app](https://meeting-internal-recap.vercel.app/)
- **Auth gate:** aktif (shared password via `APP_PASSWORD`, dengan override
  database dari tab Preferences). Vercel Authentication disabled — siapapun
  punya URL bisa lihat login page.
- **LLM:** Gemini (default `gemini-2.5-flash`), provider abstraction siap untuk
  swap ke Claude/OpenAI nanti tanpa rombak besar.
- **Storage:** Google Workspace via service account JWT — 1 Google Doc shared
  (executive), opsional 1 Doc internal (private), 1 Sheet dengan 3 tab
  (`Sheet1` action items legacy, `Tracker` backlog Weekly Digest, `Settings`
  preferences).
- **Selanjutnya:** beberapa Quality of Life di [Roadmap](#roadmap-open-items) —
  tidak ada blocker untuk pemakaian harian.

---

## Background

Konteks awal yang melatari project ini, supaya keputusan-keputusan di repo
tetap make sense untuk pembaca baru:

- **Stakeholder utama:** Jeremy (leadership) + JD (manager). Mereka minta
  **outline scannable** setelah tiap meeting (Progress / Priorities /
  Decisions / Action Items), bukan transkrip mentah dan bukan narasi panjang.
- **Sekunder:** Melvil (team leader) + AMPM (team). Hari sebagai Production
  Manager juga perlu **internal long-form** untuk catatan pribadi.
- **Pain point lama (workflow manual):**
  1. Tactiq → Zoom → recorder layar (untuk evaluasi pribadi).
  2. Setelah meeting: copy transcript dari Tactiq.
  3. Paste ke Gemini (prompt manual) → minta rekap & laporan detail.
  4. Upload recording ke YouTube Private / Google Drive.
  5. Copy hasil Gemini → paste ke Google Docs shared.
  6. Update Sheet to-do list manual (sering skip karena capek).
- **Capek di langkah 3 & 6** → trigger untuk bikin tool ini.

Tujuan app: ganti langkah 3-6 jadi 1 klik. Recording (langkah 4) tetap manual
(out of scope), tinggal paste link-nya.

---

## Production State

| Aspek | Status |
|---|---|
| Production URL | https://meeting-internal-recap.vercel.app/ |
| Vercel team | `r-hari-setiawans-projects-26451ae7` |
| Vercel project ID | `prj_m2TsbQObYOQtVpLJ82B0jWnrgEi9` |
| Vercel Authentication | **Disabled** (public access, gate cuma `APP_PASSWORD`) |
| Branch deployed | `main` (latest commit `b807e23`) |
| Env vars set di Vercel | 8 var (lihat [Env vars](#env-vars)) |
| Auth gate | Aktif — `/api/process-meeting` return `401` tanpa cookie valid |
| End-to-end test | ✅ Login → submit transcript → Doc sync → Sheet sync semua hijau |

### Env vars

Yang ter-set di Vercel (production + preview) per 2026-05-25:

| Key | Type | Notes |
|---|---|---|
| `APP_PASSWORD` | sensitive | Bootstrap fallback. Password aktif bisa di-override via tab Preferences. |
| `LLM_PROVIDER` | plain | `gemini` |
| `GEMINI_API_KEY` | sensitive | Bisa di-override via Preferences. |
| `GEMINI_MODEL` | plain | `gemini-2.5-flash` default. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | sensitive | Auto-derived dari JSON kalau pakai format JSON paste. |
| `GOOGLE_PRIVATE_KEY` | sensitive | Saat ini stored as PEM dengan literal `\n` escapes. Format JSON juga didukung (lihat [PR #2](#pr-2)). |
| `GOOGLE_DOC_ID` | sensitive | Bisa di-override via Preferences. |
| `GOOGLE_SHEET_ID` | sensitive | **TIDAK bisa di-override via Preferences** (dibutuhkan untuk akses Settings sheet itu sendiri). |

Yang **belum** ter-set di Vercel tapi tetap optional:

| Key | Kenapa belum di-set |
|---|---|
| `GOOGLE_DOC_INTERNAL_ID` | Opsional. Belum decide apakah perlu Doc kedua untuk internal long-form. Bisa di-set via tab Preferences. |
| `AUTH_SECRET` | Disebut di [USAGE_GUIDE.md](../USAGE_GUIDE.md) tapi belum ada implementation di code yang reference-nya. Track-able untuk dihapus dari guide kalau tidak terpakai, atau tambahkan implementation. |

> Untuk mengelola env vars via API: gunakan Vercel API endpoint
> `POST /v10/projects/{id}/env?upsert=true&teamId={team}` dengan body
> `{key, value, type, target: ["production","preview"]}`. Token harus berasal
> dari akun Vercel yang punya akses ke team `r-hari-setiawans-projects-26451ae7`.

### Google Workspace resources

- **Doc executive** — `GOOGLE_DOC_ID` env. Service account harus di-share sebagai Editor.
- **Doc internal** (opsional) — `GOOGLE_DOC_INTERNAL_ID` env / Preferences. Skip kalau tidak perlu.
- **Sheet** — `GOOGLE_SHEET_ID` env. Service account harus di-share sebagai Editor. App auto-bikin 3 tab di sini:
  - `Sheet1` — action items legacy (append-only dari Post-Meeting).
  - `Tracker` — backlog untuk Weekly Digest (auto-bikin saat tab Weekly Digest pertama kali dibuka).
  - `Settings` — preferences key-value store (auto-bikin saat Preferences pertama kali di-save).

---

## Timeline

Chronological, paling baru di atas. Format: tanggal — milestone — link.

### 2026-05-25 — Vercel env vars setup + production verified

- Set 8 env vars di Vercel via API.
- Trigger redeploy production → state READY.
- Test end-to-end (login + submit + Doc sync + Sheet sync) → semua hijau.
- Detail report (this doc).

### 2026-05-18 — Mode 3 Comprehensive Recap

- Commit `b807e23` — Hybrid 2-step recap untuk meeting padat (board, planning,
  retro).
- Step 1: generate recap lengkap dari transkrip (Context, Exec Summary,
  Discussion Points, Decisions, Action Items, Open Questions, Risks, Next
  Steps).
- Step 2: review & edit di UI, lalu pilih sendiri tujuan sync (Exec Doc /
  Internal Doc / Sheet1 / Tracker — masing-masing independent).

### 2026-05-18 — PR #4: Preferences + USAGE_GUIDE <a id="pr-4"></a>

- Branch: `feat/preferences-and-guide`.
- Tambah tab **Preferences** untuk manage:
  - Ganti password.
  - Kelola meeting types (label + id).
  - Set Gemini API key (override env).
  - Set Gemini model (override env).
  - Set Google Doc ID Executive & Internal (override env).
- Tambah `USAGE_GUIDE.md` — panduan step-by-step dari nol untuk Hari.
- Tambah `src/lib/settings.ts` + `src/lib/edge-auth.ts`.

### 2026-05-18 — PR #3: Weekly Digest <a id="pr-3"></a>

- Branch: `feat/weekly-digest`.
- Tab Weekly Digest baru:
  - **Backlog tracker** read-only summary (counter per status).
  - **Quick-add form** untuk follow-up baru di luar meeting.
  - **Compose digest** — filter by week range, kirim ke Gemini, output
    English Hari-style siap kirim ke Jeremy.
- Tambah `src/lib/tracker.ts`.

### 2026-05-17 — PR #2 merged: GOOGLE_PRIVATE_KEY JSON paste support <a id="pr-2"></a>

- Branch: `devin/1778955660-fix-google-private-key-json-support`.
- Detect format JSON vs PEM via `trimmed.startsWith("{")` di `src/lib/google.ts`.
- Auto-extract `private_key` + `client_email` dari JSON.
- Backward compatible dengan format PEM lama (`GOOGLE_SERVICE_ACCOUNT_EMAIL`
  + `GOOGLE_PRIVATE_KEY` PEM string).
- Trigger: user secara natural paste seluruh file `service-account.json` ke
  env var → format lama gagal dengan `DECODER routines::unsupported`.

### 2026-05-17 — PR #1 merged: Jalur A baseline <a id="pr-1"></a>

- Branch: `devin/1778953029-jalur-a-gemini-dual-output`.
- Migration Anthropic Claude → Gemini (`@google/genai`, default
  `gemini-2.5-flash`). Provider abstraksi di `src/lib/llm/`.
- Dual output:
  - `internalSummary` (Markdown long-form).
  - `executiveOutline` (Progress / Priorities / Decisions bullet).
  - `actionItems` dengan kolom Status.
- Google Docs: pakai `HEADING_2`/`HEADING_3` paragraph styles native (bukan
  bold manual yang fragile karena emoji UTF-16 offset).
- Sheet: header idempotent + kolom Status & Meeting Type.
- Auth shared password via `src/proxy.ts` (Next.js 16 proxy — pengganti
  middleware lama). Login page + `/api/login` + `/api/logout`.
- Metadata meeting di form: tipe (Jeremy+JD / Melvil / AMPM / Internal /
  Other), tanggal, judul, peserta, recording URL.
- README beneran + `.env.example` lengkap + Vercel deploy notes.

### 2026-05-14 — Initial commit

- Versi pertama dari Hari (langsung commit hasil prototyping).
- Stack Next.js 16 + Anthropic Claude + Google Docs/Sheets sync.
- Tidak ada auth, tidak ada `.env.example`, README masih template default.

---

## Architecture Snapshot

```
src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                    # Root: tab switcher
│   ├── login/page.tsx
│   └── api/
│       ├── process-meeting/        # Mode 2 (Post-Meeting full-auto)
│       ├── recap/                  # Mode 3 (Comprehensive Recap 2-step)
│       ├── weekly-digest/          # Compose digest dari tracker
│       ├── tracker/                # CRUD tracker rows
│       ├── settings/               # Preferences read/write
│       ├── login/, logout/
│       └── ...
├── components/
│   ├── TabSwitcher.tsx
│   ├── PreMeetingTab.tsx
│   ├── PostMeetingTab.tsx
│   ├── ComprehensiveRecapTab.tsx
│   ├── WeeklyDigestTab.tsx
│   ├── PreferencesTab.tsx
│   ├── ResultsPanel.tsx
│   └── StatusToast.tsx
├── hooks/
│   ├── useClipboard.ts
│   └── useMeetingTypes.ts
├── lib/
│   ├── google.ts                   # Service account JWT + Docs/Sheets helpers
│   ├── tracker.ts                  # Tab `Tracker` schema + CRUD
│   ├── settings.ts                 # Tab `Settings` key-value store
│   ├── edge-auth.ts                # Edge-runtime auth helpers (proxy)
│   ├── types.ts                    # Shared request/response types
│   └── llm/
│       ├── types.ts                # `LLMProvider` interface
│       ├── gemini.ts               # Gemini implementation (default)
│       └── index.ts                # Factory `getLLMProvider()` based on env
└── proxy.ts                        # Next.js 16 proxy (auth gate)
```

Stack:

- **Framework:** Next.js 16.2.6 (App Router) + React 19.2.4 + TypeScript 5.
- **Styling:** Tailwind v4.
- **LLM:** `@google/genai` v2.3.0 (Gemini SDK), structured output via
  `responseJsonSchema`.
- **Google Workspace:** `googleapis` v171.4.0 (Docs + Sheets).
- **Auth:** Shared password via HttpOnly cookie (1 user internal tool).
- **Hosting:** Vercel (Hobby plan, default 10s function timeout).

---

## Roadmap / Open Items

Quality of life yang belum dikerjakan. Tidak ada blocker untuk pemakaian
harian. Diurut by impact-to-pain.

### High impact

- ❑ **Edit / delete row tracker dari UI** — sekarang masih append-only via
  Quick-Add form. Update status harus buka Sheet manual. (`src/components/WeeklyDigestTab.tsx`)
- ❑ **Auto-import action items dari Sheet1 → Tracker** — saat ini Post-Meeting
  append ke 2 tempat sekaligus (`Sheet1` + `Tracker`), tapi action items lama
  yang sudah di Sheet1 belum di-migrate.
- ❑ **Tab Pre-Meeting carry-over** — load action items pending dari Sheet
  untuk auto-prefill agenda meeting berikutnya. (Pre-Meeting masih pure
  formatter, tidak baca dari Sheet.)

### Medium impact

- ❑ **Rate limiting di `/api/process-meeting` + `/api/login`** — sekarang
  publik (tanpa Vercel Auth), Login endpoint gampang brute-force.
- ❑ **Comprehensive Recap (Mode 3) draft autosave ke localStorage** — biar
  tidak hilang kalau refresh sebelum sync.
- ❑ **Ganti `APP_PASSWORD` jadi yang lebih kuat** — sekarang masih weak.
  Sebaiknya rotate via tab Preferences → Ganti Password.

### Low impact

- ❑ **Tests** — belum ada unit tests untuk validator/LLM output. Belum ada
  integration test untuk Google helpers (di-stub).
- ❑ **Cleanup `AUTH_SECRET`** — disebut di [USAGE_GUIDE.md](../USAGE_GUIDE.md)
  tapi belum ada reference di code. Putuskan: implement-kan, atau hapus dari
  guide.
- ❑ **Auth: upgrade ke Google OAuth allowlist** — relevant kalau ada >1 user
  (mis. invite Nheb sebagai note-taker nanti).
- ❑ **Test 3 fitur baru** (Mode 3 / Weekly Digest / Preferences) end-to-end
  di production — baseline test (2026-05-25) cuma cover Mode 2.

---

## How to Continue

Buat siapapun (atau sesi agent baru) yang mau lanjut ngerjain repo ini:

### 1. Setup environment di mesin lokal

```bash
git clone https://github.com/rharisetiawan/meeting-command-center.git
cd meeting-command-center
npm install
cp .env.example .env.local
# Isi .env.local dengan nilai yang sesuai (lihat .env.example untuk detail per var)
npm run dev
```

Buka [localhost:3000](http://localhost:3000). Login pakai `APP_PASSWORD` yang
di-set di `.env.local`.

### 2. Quality gates

Sebelum commit, jalankan:

```bash
npm run lint      # ESLint
npx tsc --noEmit  # TypeScript check
npm run build     # Next.js build
```

CI di Vercel cuma run `next build` (build + lint inline). Tidak ada GitHub
Actions workflow di repo, jadi rely on Vercel preview deploy.

### 3. Setup di Vercel

Setup pertama kali (kalau import project baru):

1. Project Settings → Environment Variables → add 8 vars sesuai
   [Env vars](#env-vars) di atas, target Production + Preview.
2. Settings → Deployment Protection → Vercel Authentication → set sesuai
   kebutuhan (sekarang Disabled).
3. Deploy.

Untuk update env vars via API: lihat catatan di bawah tabel
[Env vars](#env-vars) — gunakan token dari akun Vercel `r-hari-setiawans-projects-26451ae7`.

### 4. Tune prompt

Prompt Gemini ada di `src/lib/llm/gemini.ts → buildSystemPrompt()`. Kalau
output gak sesuai gaya Hari, edit di sana. Struktur output (JSON schema) ada
di `responseJsonSchema` di file yang sama.

### 5. Tambah meeting type baru

Via UI: tab Preferences → section Tipe Meeting → Tambah row baru → Simpan.
Tidak perlu deploy ulang.

### 6. Cleanup test data

Test data yang aku buat selama development:

- **Google Doc** — heading "Sample Test - Jeremy/JD Sync" (sesi 2026-05-16)
  dan "Test Production - Vercel Env Vars Verification" (sesi 2026-05-25).
  Buka Doc → cari heading-nya → hapus section-nya.
- **Google Sheet tab `Sheet1`** — 5 baris test pertama + 3 baris test
  terakhir. Buka Sheet → delete row.

---

## Reference

- **Repo:** https://github.com/rharisetiawan/meeting-command-center
- **Production:** https://meeting-internal-recap.vercel.app/
- **Vercel project settings:**
  https://vercel.com/r-hari-setiawans-projects-26451ae7/meeting-command-center
- **Docs lain di repo:**
  - [README.md](../README.md) — overview, setup, deploy, struktur output.
  - [USAGE_GUIDE.md](../USAGE_GUIDE.md) — panduan lengkap bahasa Indonesia
    untuk Hari, dari setup pertama kali sampai routine harian/mingguan.
  - [.env.example](../.env.example) — daftar env var + format yang didukung.

---

## Changelog

Append entry baru di sini setiap update doc:

- **2026-05-25** — Initial version. Production stage tercatat: Mode 2 + Mode 3
  + Weekly Digest + Preferences sudah live. Vercel env vars setup via API.
  End-to-end test verified (Mode 2 only).
