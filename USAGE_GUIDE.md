# Panduan Lengkap — Meeting Command Center

Panduan step-by-step untuk Hari (Production Manager) menggunakan tool ini dari nol sampai mahir. Bahasa Indonesia, bisa dibaca tanpa background teknis.

---

## Daftar Isi

1. [Kapan & Untuk Apa](#1-kapan--untuk-apa)
2. [Setup Pertama Kali](#2-setup-pertama-kali) — sekali saja
3. [Routine Harian](#3-routine-harian) — 5–10 menit/hari
4. [Routine Mingguan](#4-routine-mingguan) — 10 menit, sebelum meeting Jeremy
5. [Tab-by-Tab Reference](#5-tab-by-tab-reference)
6. [Settings & Preferences](#6-settings--preferences)
7. [Troubleshooting](#7-troubleshooting)
8. [FAQ](#8-faq)

---

## 1. Kapan & Untuk Apa

Tool ini punya **4 tab**, masing-masing untuk fase berbeda:

| Tab | Kapan dipakai | Output |
|---|---|---|
| **Pre-Meeting** | Sebelum meeting | Agenda formatted siap di-paste ke Slack/Zoom |
| **Post-Meeting** | Setelah meeting selesai | Summary + Action Items, otomatis sync ke Google Docs & Sheets |
| **Weekly Digest** | Sepanjang minggu (catat backlog) + sebelum 1-on-1 Jeremy (generate digest) | Pesan English siap kirim ke Jeremy |
| **Preferences** | Saat ganti password / tambah meeting type / update API key | Setting tersimpan di Sheet |

---

## 2. Setup Pertama Kali

> Skip section ini kalau sudah deploy & login. Lompat ke [§3](#3-routine-harian).

### 2.1. Yang dibutuhkan
- Akun Google (untuk Sheet + Docs)
- Akun Vercel (gratis OK)
- Akun Google AI Studio (gratis untuk Gemini API key)

### 2.2. Bikin 1 Google Sheet kosong
1. Buka [sheets.google.com](https://sheets.google.com), bikin spreadsheet baru.
2. Beri nama bebas, mis. `Meeting Command Center`.
3. **Copy ID-nya** dari URL: `docs.google.com/spreadsheets/d/<INI_ID-NYA>/edit`. Simpan.

App akan otomatis bikin 3 tab di sini: `Sheet1` (action items legacy), `Tracker` (backlog untuk Weekly Digest), dan `Settings` (preferences).

### 2.3. Bikin 1 Google Doc kosong (atau 2)
1. Bikin Google Doc kosong → ini untuk **executive outline** (Jeremy/JD baca dari sini).
2. Copy ID dari URL: `docs.google.com/document/d/<ID>/edit`. Simpan.
3. Opsional: bikin Doc kedua untuk **internal long-form** (catatan pribadi panjang). Skip kalau tidak perlu.

### 2.4. Bikin Service Account
1. Buka [Google Cloud Console → IAM → Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts).
2. Klik **Create Service Account**. Nama bebas (mis. `mcc-bot`). Skip step 2 dan 3 (role + user access).
3. Setelah dibuat, klik service account → tab **Keys** → **Add Key** → **Create new key** → **JSON**. File JSON akan ter-download otomatis. **JANGAN HILANGKAN** file ini.
4. Buka [API Library](https://console.cloud.google.com/apis/library) → cari & enable: **Google Docs API** dan **Google Sheets API**.
5. Buka file JSON tadi, cari field `client_email` (formatnya `xxx@yyy.iam.gserviceaccount.com`).
6. Buka Google Sheet & Doc kamu → klik **Share** → paste `client_email` → set sebagai **Editor** → Send. Lakukan untuk Sheet dan kedua Doc.

### 2.5. Generate Gemini API Key
1. Buka [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Klik **Create API Key** → copy. Simpan.

### 2.6. Generate AUTH_SECRET
Buka terminal, jalankan: `openssl rand -hex 32` → copy hasilnya. Kalau tidak punya terminal, bisa pakai random string ~32 karakter (huruf+angka) buatan sendiri.

### 2.7. Deploy ke Vercel
1. Fork/import repo `meeting-command-center` ke Vercel.
2. Di **Project Settings → Environment Variables**, isi **5 variable wajib** ini:

| Variable | Value |
|---|---|
| `APP_PASSWORD` | Password awal (bisa ganti nanti via UI) |
| `AUTH_SECRET` | Hasil `openssl rand -hex 32` |
| `GOOGLE_PRIVATE_KEY` | **Paste seluruh isi file JSON service account** (yang dari step 2.4) |
| `GOOGLE_SHEET_ID` | ID Sheet dari step 2.2 |
| `GEMINI_API_KEY` | API key dari step 2.5 — *bisa di-skip dan set lewat UI nanti* |

**Tips:** Untuk `GOOGLE_PRIVATE_KEY`, paste isi JSON-nya **persis** (mulai dari `{` sampai `}` terakhir). App akan otomatis extract `client_email` dan `private_key` dari sana.

3. Deploy → tunggu 1-2 menit.

### 2.8. Login pertama
1. Buka URL Vercel deployment.
2. Login pakai `APP_PASSWORD` yang tadi di-set.
3. Masuk ke tab **Preferences** → set:
   - Gemini API Key (kalau belum di env)
   - Google Doc ID (Executive)
   - Google Doc ID (Internal) — opsional
4. Klik **Simpan settings**.
5. **Ganti password default kamu** di section "Ganti Password".

✅ **Setup selesai.** Selanjutnya: `APP_PASSWORD` env tetap ada sebagai fallback, tapi password aktif untuk login adalah yang barusan kamu ganti.

---

## 3. Routine Harian

**Total waktu:** 5–10 menit/hari, terdistribusi.

### 3.1. Setiap selesai meeting (5 menit)
1. Buka transkrip dari Tactiq / Otter / Zoom AI.
2. Buka tab **Post-Meeting**.
3. Pilih **Tipe Meeting** (mis. "Jeremy + JD"). Kalau tipenya belum ada, [tambah dulu di Preferences](#62-meeting-types).
4. Pilih **Tanggal** (default: hari ini).
5. (Opsional) Isi **Judul** dan **Peserta**.
6. **Paste transcript** mentah ke textarea.
7. (Opsional) Paste link rekaman.
8. Klik **Generate & Sync ke Workspace** — atau tekan **Cmd/Ctrl + Enter**.
9. Tunggu ~10–20 detik. Hasil muncul di bawah:
   - **Internal Summary** (markdown panjang, untuk catatan pribadi)
   - **Executive Outline** (Progress / Priorities / Decisions, untuk Jeremy)
   - **Action Items** (task + PIC + timeline + status)

**Yang otomatis terjadi di belakang layar:**
- ✅ Executive outline ditambahkan ke **Google Doc Executive** (Jeremy bisa baca)
- ✅ Internal summary ditambahkan ke **Google Doc Internal** (kalau di-set)
- ✅ Action items di-append ke **Sheet1** (legacy tracker)
- ✅ Action items juga di-append ke **tab Tracker** (sumber Weekly Digest) — supaya muncul di rekap mingguan

### 3.2. Sepanjang hari (1–2 menit per item)
Setiap kali ada **follow-up baru** di luar meeting (catatan pribadi, request dari customer, ide, dll):

1. Buka tab **Weekly Digest** → scroll ke section **"Add new item to tracker"**.
2. Isi minimal **Topic**, status, priority.
3. Klik **Add to tracker**.

Item langsung tersimpan di Google Sheet tab `Tracker`, dan akan ikut diperhitungkan di Weekly Digest.

### 3.3. Setiap akhir hari (5 menit)
Buka Google Sheet kamu → tab `Tracker`. Update kolom **Status** dan **LastUpdated** untuk item yang berubah hari ini:
- Sudah selesai? → ubah Status jadi `Done`, update `LastUpdated` ke tanggal hari ini.
- Masih nunggu Jeremy? → ubah jadi `Blocked`, isi `NextAction` dengan apa yang dibutuhkan.
- Lagi dikerjain? → `In Progress`.

> **Catatan:** Sekarang ini update status masih manual via Sheet langsung. UI buat edit row dari app belum ada (di roadmap).

---

## 4. Routine Mingguan

**Kapan:** ~30 menit sebelum meeting 1-on-1 dengan Jeremy.
**Total waktu:** 10 menit.

1. Buka tab **Weekly Digest**.
2. Lihat **Backlog Tracker** di paling atas — angka per status. Kalau `Done` masih kosong padahal kamu yakin ada yang done, cek kembali tab `Tracker` di Sheet → mungkin lupa update status.
3. Scroll ke section **"Compose Weekly Digest for Jeremy"**.
4. Atur **Week start** dan **Week end** (default: minggu berjalan, Senin–Minggu).
5. (Opsional) Isi **Focus areas this week** — mis. `Reporting audit, Night shift transition, Internship plan`.
6. (Opsional) Isi **Extra context for Jeremy** — hal yang tidak ada di tracker tapi penting Jeremy tahu (mis. "Mother-in-law surgery affected my bandwidth Tuesday-Wednesday").
7. Klik **Generate digest**. Tunggu ~10–20 detik.
8. Hasil keluar dalam format:

   ```
   Hi Jeremy,

   Weekly Update — May 12 - May 18, 2026

   [greeting Hari-style]

   Completed this week
     - ...

   In progress
     - ...

   Blocked / Waiting
     - ...

   Up next
     - ...

   Need your input
     - ...

   [closing]

   — Hari
   ```

9. **Review** isinya. Edit kalau ada yang kurang akurat (klik di textarea bisa edit langsung — tapi catatan: edit langsung tidak tersimpan karena ini cuma rendering, jadi kalau perlu fix banyak, edit di Sheet `Tracker`-nya lalu klik Generate ulang).
10. Klik **Copy full message** → paste ke Slack DM Jeremy / email.

✅ **Done.** Jeremy dapat scannable update dalam English style Hari.

---

## 5. Tab-by-Tab Reference

### 5.1. Pre-Meeting Tab

**Tujuan:** Bikin agenda meeting yang formatted dan gampang di-paste ke Slack/Zoom invite.

**Cara pakai:**
1. Isi judul meeting, tanggal/jam, dan agenda (1 item per baris).
2. Lihat **Live Preview** di bawah — ada emoji 📋 📅 🕐.
3. Klik **Copy to Clipboard**. Paste ke mana saja.

**Yang TIDAK terjadi:** Pre-Meeting tidak menyimpan apapun ke Sheet. Pure formatter.

---

### 5.2. Post-Meeting Tab

**Tujuan:** Proses transkrip mentah jadi 3 output sekaligus + auto-sync ke Workspace.

**Required fields:**
- Tipe Meeting (dropdown — bisa di-customize lewat Preferences)
- Tanggal Meeting
- Transcript

**Optional fields:**
- Judul Meeting
- Peserta (pisah dengan koma)
- Link rekaman (YouTube private / Drive / lainnya)

**Output:**
1. **Internal Summary** — Markdown long-form, Bahasa Indonesia. Untuk catatan pribadi & arsip. Otomatis ke-sync ke Google Doc Internal (kalau di-set).
2. **Executive Outline** — Bullet outline 3 section (Progress / Priorities / Decisions). Untuk Jeremy/JD. Otomatis ke-sync ke Google Doc Executive.
3. **Action Items** — Tabel dengan task, PIC, timeline, status. Otomatis ke-sync ke 2 tempat:
   - `Sheet1` (legacy tracker, format flat)
   - `Tracker` (untuk Weekly Digest)

**Status indicator di bawah hasil:**
- 🟢 Hijau = sync sukses
- 🔴 Merah = sync gagal — error message jelas (mis. "GOOGLE_DOC_ID belum di-set" atau "Service account tidak punya akses Editor").

**Tips:**
- Cmd/Ctrl + Enter untuk submit cepat tanpa klik tombol.
- Kalau transkrip > 200,000 karakter, akan ditolak (terlalu panjang untuk Gemini context). Potong manual atau pakai `gemini-2.5-pro` model di Preferences kalau perlu yang lebih besar.

---

### 5.3. Weekly Digest Tab

**Tiga section, dari atas ke bawah:**

**A. Backlog Tracker (read-only summary)**
Counter per status: To Discuss / In Progress / Blocked / On Hold / Done. Klik **Refresh** untuk reload.

**B. Add new item to tracker**
Quick-add form. Yang wajib: **Topic**. Yang lain opsional tapi recommended:
- **Status** — default `To Discuss`
- **Priority** — default `Medium`
- **Stakeholder** — siapa yang terlibat
- **Next action** — concrete next step
- **Notes** — context/links/decisions
- **Source** — default `Self note`. Bisa diisi `Meeting JD 2026-05-11`, `Slack DM Jeremy`, dll.

**C. Compose Weekly Digest for Jeremy**
Lihat [§4 Routine Mingguan](#4-routine-mingguan) untuk detail.

**D. All tracker items (collapsed)**
Kalau di-expand, kelihatan tabel semua item di tracker, sorted by LastUpdated. Hanya display — edit harus via Sheet langsung.

---

### 5.4. Preferences Tab

Lihat [§6](#6-settings--preferences).

---

## 6. Settings & Preferences

### 6.1. Ganti Password
1. Tab Preferences → section **Ganti Password**.
2. Isi password lama, password baru (min 4 karakter), konfirmasi.
3. Klik **Update Password**.
4. Password baru langsung aktif. Login lama (yang sudah login) tetap valid sampai cookie expired (30 hari).

### 6.2. Meeting Types
1. Tab Preferences → section **Tipe Meeting**.
2. Edit label / id existing rows. ID auto-generate dari label kalau kosong.
3. Atau klik **+ Tambah** untuk row baru.
4. Klik **Hapus** untuk remove (tidak hapus history yang sudah ada di Sheet).
5. Klik **Simpan perubahan**.

**Format ID:** hanya huruf, angka, underscore, atau dash. Mis: `jeremy_jd`, `1on1_asif`, `monthly-board`.

**Catatan:** ID dipakai sebagai identifier internal untuk transcript history. Kalau kamu rename ID dari tipe yang sudah pernah di-process, history Sheet tidak akan otomatis ter-update.

### 6.3. LLM & Google Workspace Settings
1. Tab Preferences → section **LLM & Google Workspace**.
2. Setiap field punya badge status:
   - 🟢 `tersimpan di sheet` — value ada di Sheet, ini yang dipakai
   - 🟦 `pakai env` — Sheet kosong, fallback ke env var
   - 🔴 `belum di-set` — kedua-duanya kosong, perlu di-set
3. Isi yang perlu, kosongkan yang ingin di-clear (akan fallback ke env).
4. Klik **Simpan settings**.

**Field yang tersedia:**
- **Gemini API Key** — secret, di-mask. Kosongkan kalau tidak ingin diganti.
- **Gemini Model** — `gemini-2.5-flash` (cepat) atau `gemini-2.5-pro` (lebih dalam).
- **Google Doc ID — Executive** — untuk Jeremy/JD baca.
- **Google Doc ID — Internal** — untuk catatan pribadi panjang. Opsional.

### 6.4. Apa yang TIDAK bisa diubah dari UI
- `GOOGLE_SHEET_ID` — diperlukan untuk akses Settings sheet itu sendiri.
- `GOOGLE_PRIVATE_KEY` — diperlukan untuk autentikasi ke Google API.
- `GOOGLE_SERVICE_ACCOUNT_EMAIL` — sama.
- `APP_PASSWORD` (env) — bootstrap fallback. Password aktif bisa diganti via UI.
- `AUTH_SECRET` — dipakai di edge runtime yang tidak bisa baca Sheet.

5 variable di atas tetap di Vercel env. Sisanya bisa kelola dari app.

---

## 7. Troubleshooting

### "Processing Failed: Gemini API key belum di-set"
Tab Preferences → set Gemini API Key.

### "Processing Failed: GOOGLE_SHEET_ID is not set"
Sheet ID belum di-set di Vercel env. Set di Project Settings → Environment Variables → redeploy.

### "Tracker read error: ... permission denied"
Service account belum di-share ke Sheet. Buka Sheet → Share → paste service account email (dari field `client_email` di JSON) → set Editor.

### "GOOGLE_PRIVATE_KEY tidak ter-set" atau "JSON gagal di-parse"
Re-paste isi JSON service account ke `GOOGLE_PRIVATE_KEY`. Pastikan **seluruh isi file** dari `{` sampai `}` ter-paste (bukan cuma field `private_key` saja).

### Tab Preferences error "Failed to load preferences"
Service account belum diberi akses Editor ke Sheet, atau Sheet ID salah.

### Login error "Password salah"
- Cek apakah baru saja ganti password. Pakai password baru.
- Kalau benar-benar lupa: buka Sheet langsung → tab `Settings` → hapus row dengan key `app_password`. Login berikutnya akan fallback ke `APP_PASSWORD` env.

### Weekly Digest output kelihatan "terlalu sempurna" / robotik
Edit prompt di `src/lib/llm/gemini.ts` function `buildDigestSystemPrompt()`. Atau switch ke model lebih kecil (`gemini-2.5-flash`) yang biasanya lebih natural untuk casual writing.

### Action items dari Post-Meeting tidak muncul di Weekly Digest
Cek tab `Tracker` di Sheet langsung — apakah baris baru muncul setelah klik "Generate & Sync"? Kalau tidak, periksa Vercel function logs untuk error `[API] Tracker append error`.

---

## 8. FAQ

**Q: Apakah Jeremy/JD perlu install apa-apa?**
A: Tidak. Mereka cukup buka Google Doc Executive yang sudah di-share.

**Q: Apakah aman menyimpan password di Google Sheet?**
A: Sheet ini hanya bisa diakses oleh akun Google kamu + service account. Tidak public. Untuk security level lebih tinggi, kamu bisa enkripsi value di Sheet manual, tapi untuk internal tool 1-user ini sudah cukup.

**Q: Berapa biaya pemakaian Gemini?**
A: Free tier Gemini biasanya cukup untuk 5–10 meeting/hari. Kalau over, ~$0.001 per transkrip 30 menit pakai `gemini-2.5-flash`. Cek [pricing terbaru](https://ai.google.dev/pricing).

**Q: Apakah saya bisa pakai Claude / OpenAI gantinya Gemini?**
A: Bisa, tapi perlu coding. Lihat `src/lib/llm/types.ts` interface `LLMProvider` dan tambah implementation baru di folder `src/lib/llm/`. Lalu update `getLLMProvider()` di `src/lib/llm/index.ts`.

**Q: Apa yang terjadi kalau Sheet `Tracker` saya delete tabnya manual?**
A: Tab akan auto-recreate saat berikutnya app baca tracker. Tapi data akan hilang.

**Q: Bisa untuk lebih dari 1 user?**
A: Saat ini single password (shared). Untuk multi-user, perlu ganti auth ke Google OAuth allowlist atau NextAuth. Bukan scope tool ini.

**Q: Apakah app bisa kirim langsung ke Slack/email?**
A: Belum. Sekarang masih copy-paste. Roadmap kalau dibutuhkan.

**Q: Saya lupa apa yang harus saya kerjakan minggu ini.**
A: Buka tab Weekly Digest → lihat Backlog Tracker (counter merah & oranye = perlu perhatian). Atau buka Sheet langsung tab `Tracker` → filter Status = `To Discuss` atau `Blocked`.

---

## Quick Reference Card

```
┌─────────────────────────────────────────────────────────────────┐
│  HARIAN                                                         │
│  • Selesai meeting → Post-Meeting tab → paste → Generate       │
│  • Ada follow-up baru → Weekly Digest tab → Add to tracker     │
│  • Akhir hari → buka Sheet, update Status & LastUpdated        │
│                                                                 │
│  MINGGUAN (sebelum 1-on-1 Jeremy)                              │
│  • Weekly Digest tab → set week range → Generate digest        │
│  • Copy full message → kirim ke Jeremy                         │
│                                                                 │
│  KAPAN PERLU                                                    │
│  • Ganti password → Preferences tab                            │
│  • Tambah tipe meeting → Preferences tab                       │
│  • Update API key → Preferences tab                            │
└─────────────────────────────────────────────────────────────────┘
```

---

**Punya feedback / bug / ide fitur?** Catat di tab `Tracker` Sheet kamu sendiri dengan stakeholder = `Self`, source = `App feedback`. Atau sampaikan ke developer langsung.

Selamat pakai 🚀
