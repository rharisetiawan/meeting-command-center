# Meeting Command Center

Internal tool untuk otomatisasi workflow meeting + reporting harian/mingguan:

1. **Pre-Meeting** — bikin agenda meeting yang gampang di-copy.
2. **Post-Meeting** (Mode 2 — full auto) — paste transcript Tactiq (atau sumber lain) → LLM (default: **Gemini**)
   ekstrak jadi **dual output**:
   - **Executive Outline** (Progress / Priorities / Decisions / Action Items) → otomatis
     ke-sync ke Google Doc **shared** untuk leadership.
   - **Internal Summary** (Markdown long-form) → otomatis ke-sync ke Google Doc
     **pribadi** (opsional).
   - **Action Items** dengan kolom Status (`Pending` / `In Progress` / `Done` /
     `Blocked`) → otomatis di-append ke Google Sheet tracker.
3. **Comprehensive Recap** (Mode 3 — Hybrid 2-step) — untuk meeting padat
   (board, planning, retro). Step 1: generate recap lengkap dari transkrip
   (Context, Exec Summary, Discussion Points, Decisions, Action Items, Open
   Questions, Risks, Next Steps). Step 2: review &amp; edit di UI, lalu pilih
   sendiri tujuan sync (Exec Doc / Internal Doc / Sheet1 / Tracker — masing-
   masing independent).
4. **Weekly Digest** — backlog tracker + 1-klik compose pesan rekap mingguan
   untuk Jeremy (English).
   - Persistent backlog di Google Sheet tab **Tracker**.
   - Quick-add form supaya tidak perlu buka Sheet manual.
   - Compose digest: filter by week range, kirim ke Gemini, hasilnya
     langsung siap di-copy.

Stack: **Next.js 16 (App Router)**, React 19, TypeScript 5, Tailwind v4, `@google/genai`,
`googleapis`.

---

## Kenapa app ini ada

Permintaan dari leadership (Jeremy): butuh **outline scannable** setelah tiap meeting
(progres + prioritas + action items), bukan transkrip mentah dan bukan narasi panjang.

App ini menggantikan workflow manual:

> Tactiq → Zoom → Gemini (manual prompt) → copy hasil → paste ke Google Docs
> → update Sheet to-do list

Sekarang cukup paste transcript + isi metadata meeting → 1 klik → dual output otomatis
ke-sync.

---

## Setup

### 1. Prasyarat

- **Node.js 20+** (Next.js 16 minimum requirement).
- Akses ke Google Cloud Console (untuk service account) & Google AI Studio (untuk
  Gemini API key).

### 2. Install dependencies

```bash
npm install
```

### 3. Konfigurasi `.env.local`

Salin `.env.example` jadi `.env.local`, lalu isi semua value:

```bash
cp .env.example .env.local
```

Variable wajib & opsional:

| Env var                          | Wajib | Keterangan                                                                          |
| -------------------------------- | :---: | ----------------------------------------------------------------------------------- |
| `APP_PASSWORD`                   |   ✓\* | Shared password untuk gating UI. Kosongkan untuk dev tanpa auth.                    |
| `GEMINI_API_KEY`                 |   ✓   | Generate di https://aistudio.google.com/apikey                                      |
| `GEMINI_MODEL`                   |       | Default `gemini-2.5-flash`. Bisa diganti `gemini-2.5-pro` untuk hasil lebih dalam.  |
| `LLM_PROVIDER`                   |       | Default `gemini`. Untuk swap provider (lihat _Mengganti LLM_ di bawah).             |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`   |   ✓   | Email service account (`xxx@yyy.iam.gserviceaccount.com`).                          |
| `GOOGLE_PRIVATE_KEY`             |   ✓   | Private key PEM dalam **satu baris**, newline di-escape jadi literal `\n`.          |
| `GOOGLE_DOC_ID`                  |   ✓   | Doc shared (leadership). Service account harus di-share sebagai **Editor**.         |
| `GOOGLE_DOC_INTERNAL_ID`         |       | (Opsional) Doc pribadi untuk internal summary. Kosongkan kalau tidak mau auto-sync. |
| `GOOGLE_SHEET_ID`                |   ✓   | Sheet action items tracker. Service account harus di-share sebagai **Editor**.      |

> \* Wajib di production. Di dev, kalau kosong, gate otomatis di-bypass.

### 4. Setup Google Service Account

1. Buka [Google Cloud Console → IAM & Admin → Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts)
   → **Create Service Account**.
2. Aktifkan API: **Google Docs API** & **Google Sheets API** di
   [API Library](https://console.cloud.google.com/apis/library).
3. Di service account → tab **Keys** → **Add Key → Create new key → JSON**.
   Download file JSON, ambil `client_email` & `private_key`.
4. Di Google Doc dan Google Sheet target, klik **Share** → paste `client_email`
   → kasih role **Editor**.

### 5. Run

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Login pakai `APP_PASSWORD` (kalau
di-set), lalu masuk ke tab **Post-Meeting**.

---

## Deploy ke Vercel

1. Push repo ke GitHub.
2. Import project di [Vercel](https://vercel.com/new).
3. Di **Project Settings → Environment Variables**, tambahin semua variable dari
   `.env.example`.
   - Untuk `GOOGLE_PRIVATE_KEY`, paste **persis** seperti di JSON (dengan literal `\n`,
     bukan newline asli). Helper di `src/lib/google.ts` otomatis konversi.
4. Deploy.

API route `/api/process-meeting` aman dipakai di serverless function default Vercel
(timeout 10 detik di Hobby plan; kalau transcript panjang, upgrade ke Pro atau ubah
`maxDuration` di route handler).

---

## Mengganti LLM

Provider abstraction ada di `src/lib/llm/`:

- `types.ts` — interface `LLMProvider`.
- `gemini.ts` — implementasi Gemini (default).
- `index.ts` — factory `getLLMProvider()` yang dipilih berdasarkan `LLM_PROVIDER` env.

Untuk tambah provider baru (mis. Claude / OpenAI):

1. Buat file `src/lib/llm/<provider>.ts` yang export object implementing `LLMProvider`.
2. Tambah `case` di `getLLMProvider()` di `src/lib/llm/index.ts`.
3. Set `LLM_PROVIDER=<provider>` di env.

Pakai `responseJsonSchema` (atau equivalent) supaya output tetap structured dan
`validateOutput()` di provider tidak break.

---

## Auth

Pakai shared password sederhana via `src/proxy.ts` (Next.js 16 proxy — pengganti
middleware lama).

Flow:

1. Request masuk → cek cookie `mcc_auth`.
2. Kalau cookie value === `APP_PASSWORD` → lanjut.
3. Kalau tidak → page redirect ke `/login`, API balikin `401`.
4. `POST /api/login` dengan body `{ password }` → set HttpOnly cookie 30 hari.
5. `POST /api/logout` → clear cookie.

Cocok untuk **internal tool 1 user**. Untuk multi-user / regulated, upgrade ke
Google OAuth allowlist atau NextAuth.

---

## Struktur Output

`POST /api/process-meeting` body:

```jsonc
{
  "transcript": "...",
  "metadata": {
    "type": "jeremy_jd",        // jeremy_jd | melvil | ampm | internal | other
    "title": "Weekly Sync",     // optional
    "date": "2026-05-16",       // ISO date string
    "participants": ["Jeremy", "JD", "Haris"], // optional
    "recordingUrl": "https://drive.google.com/file/d/..." // optional
  }
}
```

Response (success):

```jsonc
{
  "success": true,
  "data": {
    "internalSummary": "## Context\n...",
    "executiveOutline": {
      "progress": ["..."],
      "priorities": ["..."],
      "decisions": ["..."]
    },
    "actionItems": [
      { "task": "...", "pic": "Haris", "timeline": "Minggu ini", "status": "Pending" }
    ]
  },
  "googleDocsStatus": "success",
  "googleSheetsStatus": "success"
}
```

---

## Weekly Digest (tab #3)

Workflow dirancang untuk **Hari sebagai Production Manager** yang harus kirim
rekap mingguan ke Jeremy. Tujuan utamanya: **single source of truth** untuk
backlog harian, dan **1-klik compose** untuk pesan mingguan.

### Sheet schema (tab `Tracker`)

App otomatis bikin tab `Tracker` di **Spreadsheet yang sama** dengan
`GOOGLE_SHEET_ID` (jadi tidak perlu spreadsheet kedua). Header row:

| Col | Field         | Notes                                            |
| --- | ------------- | ------------------------------------------------ |
| A   | ID            | Auto-generated, jangan edit manual.              |
| B   | Created       | YYYY-MM-DD, auto.                                |
| C   | LastUpdated   | YYYY-MM-DD. Edit manual kalau update item.       |
| D   | Topic         | Required. Short title.                           |
| E   | Status        | `To Discuss` / `In Progress` / `Blocked` / `On Hold` / `Done` |
| F   | Priority      | `Urgent` / `High` / `Medium` / `Low`             |
| G   | Stakeholder   | Jeremy / JD / Melvil / Self / ...                |
| H   | Source        | Mis. "Meeting JD 2026-05-11", "Self note".       |
| I   | NextAction    | Concrete next step.                              |
| J   | Notes         | Longer context, links, decisions.                |

### Daily routine (5-10 menit)

**Pagi:** buka tab Weekly Digest → lihat backlog summary di atas.
**Setelah meeting:** pakai tab Post-Meeting (action items otomatis ke Sheet1
tracker; tambah item strategis ke Tracker manual via Quick-Add kalau perlu).
**Selama hari:** kalau ada follow-up baru / catatan baru → Quick-Add form di
tab Weekly Digest.
**Update status:** edit langsung di Google Sheet tab `Tracker` (kolom Status
+ LastUpdated).

### Mingguan (sebelum meeting Jeremy)

1. Buka tab Weekly Digest.
2. Atur Week start / Week end (default: minggu berjalan, Senin → Minggu).
3. (Opsional) Isi **Focus areas** atau **Extra context**.
4. Klik **Generate digest**.
5. Review hasil → Copy full message → kirim ke Jeremy via Slack/email.

Item yang masuk digest:
- Item dengan `LastUpdated` di dalam week range, **DAN/ATAU**
- Item yang masih open (status != Done), supaya Jeremy dapat full picture
  backlog yang masih pending.

### Tone

Output digest sengaja dibikin **English Hari-style** (sedikit imperfect
grammar, conversational), bukan ChatGPT-perfect. Tujuannya supaya Jeremy
tahu ini benar-benar dari Hari, bukan output mentah AI.

---

## Scripts

```bash
npm run dev     # Start Next.js dev server (turbopack)
npm run build   # Build untuk production
npm run start   # Run production build
npm run lint    # ESLint
```

---

## Roadmap

Yang belum (Jalur A scope minimal):

- ❑ Tests (unit untuk validator, integration untuk Google helpers di-stub).
- ❑ Rate limiting per-IP di `/api/process-meeting`.
- ❑ Tab Pre-Meeting yang load action items pending dari Sheet untuk carry-over agenda.
- ❑ Tab "Action Items Tracker" untuk update Status dari UI (sekarang harus edit Sheet
  manual).
- ❑ Auth: upgrade ke Google OAuth allowlist kalau ada >1 user.
- ❑ Weekly Digest: edit/delete row tracker dari UI (sekarang masih append-only).
- ❑ Weekly Digest: auto-import action items dari Sheet1 (post-meeting) ke Tracker.
- ❑ Comprehensive Recap: simpan draft di localStorage biar tidak hilang kalau
  refresh sebelum sync.
