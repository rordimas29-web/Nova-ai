# NOVA AI — Deploy Backend ke Vercel (Hobby / gratis)

Backend sekarang berupa **Vercel Serverless Functions** (folder `api/`), tanpa server yang berjalan terus-menerus
(tidak ada `app.listen()`), sehingga tidak perlu Render.

## Struktur

```
api/health.js     -> GET  /api/health
api/solve.js      -> POST /api/solve
api/ai/check.js   -> GET  /api/ai/check   (?deep=1 untuk uji generate sungguhan)
lib/nova.js       -> logika NOVA bersama (prompt, Gemini, fallback model, cooldown, validasi kuis, auth)
vercel.json       -> rewrite path lama + maxDuration
test/             -> pengujian otomatis (npm test), tidak ikut menjadi endpoint
```

## URL untuk aplikasi Android

Path lama **tetap berfungsi** lewat rewrite di `vercel.json`, jadi aplikasi Android cukup mengganti *base URL*
ke domain Vercel, tanpa mengubah path atau format request/response:

| Path lama (Android) | Path baru Vercel |
|---|---|
| `https://<proyek>.vercel.app/health` | `/api/health` |
| `https://<proyek>.vercel.app/solve` | `/api/solve` |
| `https://<proyek>.vercel.app/ai/check` | `/api/ai/check` |

Header `X-Nova-Token` tetap dipakai persis seperti sebelumnya.

> Gunakan domain **production** (`<proyek>.vercel.app`). URL preview per-deployment bisa dilindungi
> *Deployment Protection* Vercel dan akan membalas HTML login, bukan JSON, ke aplikasi.

## Environment Variables

Atur di **Vercel → Project → Settings → Environment Variables** (centang Production, dan Preview bila perlu).
Jangan pernah menaruh nilai-nilai ini di kode atau di GitHub.

| Nama | Wajib | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | Ya (kecuali `NOVA_MOCK=1`) | API key dari Google AI Studio |
| `NOVA_TOKEN` | Ya | Token rahasia yang sama dengan yang dikirim Android lewat `X-Nova-Token`. Buat acak & panjang. |
| `NOVA_MOCK` | Tidak | `1` = mode uji: tidak memanggil Gemini, jawaban contoh. **Jangan aktifkan di produksi.** |
| `GEMINI_MODEL` | Tidak | Default `gemini-3.8-flash` |
| `GEMINI_FALLBACK_MODEL` | Tidak | Default `gemini-3.6-flash`; kosongkan untuk menonaktifkan |
| `GEMINI_THINKING_LEVEL` | Tidak | `minimal`/`low`/`medium`/`high` |
| `RATE_LIMIT_PER_MIN` | Tidak | Default `30` permintaan `/solve` per IP per menit |

Setelah menambah/mengubah variabel, **redeploy** agar berlaku.

Bila variabel wajib belum diisi, semua endpoint membalas `500 {"code":"CONFIG_MISSING"}`; nama variabel yang kurang
tercatat di *Logs* Vercel (bukan di respons).

## Deploy: GitHub → Vercel

1. Buat repository GitHub, lalu dari folder proyek ini:
   ```bash
   git init && git add . && git commit -m "NOVA backend untuk Vercel"
   git branch -M main
   git remote add origin https://github.com/<akun>/<repo>.git
   git push -u origin main
   ```
   (`.gitignore` sudah mengecualikan `.env*` dan `node_modules`.)
2. Buka https://vercel.com/new → **Import** repository tersebut. Framework Preset: **Other**. Tanpa Build Command.
   Jika backend berada di subfolder repo, isi **Root Directory** ke subfolder itu.
3. Tambahkan Environment Variables di atas (minimal `GEMINI_API_KEY` dan `NOVA_TOKEN`) **sebelum** menekan Deploy.
4. Klik **Deploy**. Tiap `git push` ke `main` otomatis redeploy.

## Verifikasi setelah deploy

```bash
curl https://<proyek>.vercel.app/api/health
# {"ok":true,"provider":"gemini","model":"gemini-3.8-flash"}

curl -H "X-Nova-Token: <NOVA_TOKEN>" https://<proyek>.vercel.app/api/ai/check
curl -H "X-Nova-Token: <NOVA_TOKEN>" "https://<proyek>.vercel.app/api/ai/check?deep=1"

curl -X POST https://<proyek>.vercel.app/api/solve \
  -H "X-Nova-Token: <NOVA_TOKEN>" -H "Content-Type: application/json" \
  -d '{"mode":"short","text":"2+2? A.3 B.4 C.5"}'
```

Untuk uji tanpa Gemini: set `NOVA_MOCK=1`, redeploy, ulangi perintah di atas (respons memuat `"model":"mock"`),
lalu **kembalikan ke 0/hapus** dan redeploy.

## Batasan Vercel Hobby (dicek ke dokumentasi Vercel, Des 2026) & dampaknya

- Durasi fungsi: Hobby default dan maksimum **300 detik**. `vercel.json` menyetel `maxDuration: 60`, dan kode memakai
  anggaran total **55 detik** per request (`REQUEST_BUDGET_MS`), dengan batas **25 detik** per panggilan Gemini
  (`ATTEMPT_TIMEOUT_MS`). Jika habis → `504 AI_TIMEOUT` berformat JSON, bukan halaman error Vercel.
- Ukuran body request/response maksimum **4,5 MB** (batas aplikasi 300 KB tetap berlaku → `413`).
- Tidak memakai Cron, KV/Blob/Postgres, Edge Config, ataupun dependensi npm — hanya Functions.
- Penggunaan Hobby tetap tunduk pada kuota bulanan Vercel; cek halaman *Usage* di dashboard.
- **Rate limit & cooldown model bersifat best-effort**: disimpan di memori per instance, bukan global. Di serverless,
  beberapa instance bisa berjalan bersamaan, sehingga batas efektif bisa lebih longgar dari `RATE_LIMIT_PER_MIN`.
  Pelindung utama tetap `NOVA_TOKEN` dan kuota Gemini. Untuk batas yang ketat dibutuhkan penyimpanan bersama
  (mis. Upstash Redis), yang sengaja tidak ditambahkan agar tetap 100% gratis dan sederhana.

## Menjalankan tes lokal

```bash
npm test      # Node 22, tanpa dependensi, tanpa jaringan, tanpa API key
```

Uji lokal ala Vercel (opsional): `npx vercel dev` setelah `vercel login`, dengan variabel di `.env.local`.
