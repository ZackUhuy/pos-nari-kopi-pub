# ☕ Nari Kopi — POS (Point of Sale)

Aplikasi kasir (POS) modern berbasis web untuk coffee shop. Dibangun dengan **Vite + Vanilla JS** (frontend) dan **Google Apps Script + Google Sheets** (backend).

## 🌟 Fitur

- 🛒 **Kasir POS** — Proses transaksi cepat dengan antarmuka intuitif
- 📋 **Manajemen Menu** — CRUD menu lengkap (nama, kategori, harga, HPP, stok, foto)
- 📊 **Dashboard** — Laporan pendapatan, profit, dan jumlah transaksi
- 🔐 **Login & Role** — Sistem login dengan 2 role: **Owner** (akses penuh) dan **Karyawan** (kasir saja)
- 📴 **Offline-First** — Tetap bisa beroperasi tanpa internet, auto-sync saat online
- 🖨️ **Bluetooth Printer** — Cetak struk langsung ke thermal printer via Web Bluetooth
- 📱 **PWA** — Bisa di-install seperti aplikasi native

---

## 🏗️ Arsitektur

### Alur Kerja (Development)
```
┌─────────────────┐   HTTPS GET (Langsung)   ┌───────────────────┐
│    Frontend     │ ───────────────────────▶ │ Google Apps Script│
│   (Vite + JS)    │ ◀─────────────────────── │     (Code.gs)     │
└─────────────────┘       JSON Response      └───────────────────┘
        │
        ▼
  ┌──────────────┐
  │  IndexedDB    │  ← Cache offline & antrian sinkronisasi
  └──────────────┘
```

### Alur Kerja (Production - Vercel)
```
┌───────────────┐     HTTPS GET      ┌───────────────────┐   HTTPS GET (Proxy)   ┌───────────────────┐
│   Frontend    │ ─────────────────▶ │ Vercel Serverless │ ────────────────────▶ │ Google Apps Script│
│  (Vite + JS)  │ ◀───────────────── │  (Proxy Function) │ ◀──────────────────── │     (Code.gs)     │
└───────────────┘   JSON Response    └───────────────────┘     (Inject Secret)   └───────────────────┘
        │
        ▼
  ┌──────────────┐
  │  IndexedDB    │  ← Cache offline & antrian sinkronisasi
  └──────────────┘
```

---

## 🔒 Keamanan API

Semua request ke backend dilindungi oleh 3 layer keamanan:

| Layer | Mekanisme | Detail |
|-------|-----------|--------|
| **API Secret** | Shared key di setiap request | Tanpa key → `"Akses ditolak"` |
| **Auth Token** | Server-generated token saat login | Disimpan di `PropertiesService`, expired 24 jam |
| **Rate Limiting** | Max 10 request/menit per action | Via `CacheService`, cooldown 60 detik |

---

## 📡 Dokumentasi API

**Base URL:**
```
https://script.google.com/macros/s/{DEPLOYMENT_ID}/exec
```

Semua request menggunakan **HTTP GET**. Data dikirim via query parameter.

### Parameter Wajib

| Parameter | Tipe | Keterangan |
|-----------|------|------------|
| `action` | string | Nama endpoint yang dipanggil |
| `secret` | string | API secret key (harus cocok dengan `API_SECRET` di Code.gs) |
| `payload` | JSON string | Data request (opsional, tergantung endpoint) |

### Format Response

```json
{
  "status": "success" | "error",
  "message": "...",
  "data": { ... }
}
```

### Error Codes

| Code | Message | Penyebab |
|------|---------|----------|
| — | `Akses ditolak: API key tidak valid` | `secret` parameter tidak cocok |
| — | `Terlalu banyak permintaan...` | Rate limit exceeded (>10 req/menit) |
| `AUTH_EXPIRED` | `Sesi tidak valid atau sudah kadaluarsa` | Auth token expired/invalid |

---

### 🔑 Auth Endpoints

#### `login`

Login user dan dapatkan auth token.

```
GET ?action=login&secret={API_SECRET}&payload={"username":"...","password":"..."}
```

**Request Payload:**
| Field | Tipe | Wajib | Keterangan |
|-------|------|-------|------------|
| `username` | string | ✅ | Username akun |
| `password` | string | ✅ | Password (plain text, di-hash server-side) |

**Response Sukses:**
```json
{
  "status": "success",
  "data": {
    "username": "owner",
    "role": "owner",
    "nama": "Owner Nari Kopi",
    "authToken": "aBcDeFgHiJkLmNoPqRsTuVwXyZ..."
  }
}
```

> ⚠️ Simpan `authToken` — diperlukan untuk semua endpoint yang butuh autentikasi.

---

#### `logout`

Revoke auth token di server.

```
GET ?action=logout&secret={API_SECRET}&payload={"authToken":"..."}
```

---

### 📋 Menu Endpoints

#### `getMenu`

Ambil semua data menu. **Tidak butuh auth token.**

```
GET ?action=getMenu&secret={API_SECRET}
```

**Response:**
```json
{
  "status": "success",
  "data": [
    {
      "id": "MNU-ABC123",
      "kategori": "Kopi",
      "nama": "Espresso",
      "foto": "https://...",
      "hargaJual": 18000,
      "hpp": 5000,
      "stok": 99
    }
  ]
}
```

---

#### `addMenu` 🔐

Tambah menu baru. **Butuh auth token.**

```
GET ?action=addMenu&secret={API_SECRET}&payload={"authToken":"...","item":{...}}
```

**Payload `item`:**
| Field | Tipe | Wajib | Keterangan |
|-------|------|-------|------------|
| `id` | string | ❌ | Auto-generate jika kosong |
| `nama` | string | ✅ | Nama menu |
| `kategori` | string | ❌ | Kategori (Kopi, Non-Kopi, Makanan, dll) |
| `hargaJual` | number | ❌ | Harga jual (Rp) |
| `hpp` | number | ❌ | Harga Pokok Produksi (Rp) |
| `stok` | number | ❌ | Jumlah stok |
| `foto` | string | ❌ | URL foto menu |

---

#### `updateMenu` 🔐

Update menu berdasarkan ID. **Butuh auth token.**

```
GET ?action=updateMenu&secret={API_SECRET}&payload={"authToken":"...","item":{...}}
```

**Payload `item`:** Sama seperti `addMenu`, tapi `id` **wajib**.

---

#### `deleteMenu` 🔐

Hapus menu berdasarkan ID. **Butuh auth token.**

```
GET ?action=deleteMenu&secret={API_SECRET}&payload={"authToken":"...","id":"MNU-ABC123"}
```

---

### 💰 Transaction Endpoints

#### `saveTransaction` 🔐

Simpan satu transaksi. **Butuh auth token.** Idempotent (duplikat ID diabaikan).

```
GET ?action=saveTransaction&secret={API_SECRET}&payload={"authToken":"...","transaction":{...}}
```

**Payload `transaction`:**
| Field | Tipe | Wajib | Keterangan |
|-------|------|-------|------------|
| `idTransaksi` | string | ✅ | ID unik transaksi (format: `TRX-YYYYMMDD-XXXX`) |
| `waktu` | string | ❌ | ISO 8601 timestamp (default: now) |
| `itemTerjual` | string | ❌ | Deskripsi item terjual |
| `totalHarga` | number | ❌ | Total harga (Rp) |
| `totalHPP` | number | ❌ | Total HPP (Rp) |
| `profitBersih` | number | ❌ | Profit bersih (Rp) |
| `pajak` | number | ❌ | Pajak PB1 (Rp) |
| `metodePembayaran` | string | ❌ | `"Cash"` atau `"QRIS"` (default: Cash) |

---

#### `syncBatch` 🔐

Sync batch transaksi dari antrian offline. **Butuh auth token.**

```
GET ?action=syncBatch&secret={API_SECRET}&payload={"authToken":"...","transactions":[...]}
```

**Payload:** Array dari objek `transaction` (sama seperti `saveTransaction`).

---

#### `getTransactions` 🔐

Ambil data transaksi. **Butuh auth token.** Bisa filter berdasarkan tanggal.

```
GET ?action=getTransactions&secret={API_SECRET}&payload={"authToken":"...","date":"2025-06-06"}
```

| Parameter | Tipe | Wajib | Keterangan |
|-----------|------|-------|------------|
| `date` | string | ❌ | Format `YYYY-MM-DD`. Kosongkan untuk semua tanggal. |

---

#### `getDashboard` 🔐

Ambil data agregasi dashboard. **Butuh auth token.**

```
GET ?action=getDashboard&secret={API_SECRET}&payload={"authToken":"...","date":"2025-06-06"}
```

**Response:**
```json
{
  "status": "success",
  "data": {
    "pendapatan": 500000,
    "totalTransaksi": 25,
    "profit": 200000,
    "tanggal": "2025-06-06"
  }
}
```

---

## 🗄️ Database (Google Sheets)

### `sheet_menu`
| Kolom | Tipe | Keterangan |
|-------|------|------------|
| ID | string | ID unik menu (MNU-XXXXXX) |
| Kategori | string | Kategori menu |
| Nama | string | Nama menu |
| Foto | string | URL foto |
| HargaJual | number | Harga jual (Rp) |
| HPP | number | Harga Pokok Produksi (Rp) |
| Stok | number | Jumlah stok tersedia |

### `sheet_transaksi`
| Kolom | Tipe | Keterangan |
|-------|------|------------|
| IDTransaksi | string | ID unik (TRX-YYYYMMDD-XXXX) |
| Waktu | string | ISO 8601 timestamp |
| ItemTerjual | string | Deskripsi item |
| TotalHarga | number | Total harga (Rp) |
| TotalHPP | number | Total HPP (Rp) |
| ProfitBersih | number | Profit (Rp) |
| PajakPB1 | number | Pajak PB1 (Rp) |
| MetodePembayaran | string | Cash / QRIS |

### `sheet_users`
| Kolom | Tipe | Keterangan |
|-------|------|------------|
| Username | string | Username login |
| Password | string | SHA-256 hash |
| Role | string | `owner` atau `karyawan` |
| Nama | string | Nama tampilan |
| CreatedAt | string | ISO 8601 timestamp |

---

## 👥 Akun Default

Akun default dibuat otomatis saat menjalankan `setupSheets()`. **Ganti password di `Code.gs` sebelum menjalankan fungsi tersebut.**

| Username | Password | Role | Akses |
|----------|----------|------|-------|
| `owner` | *(set di Code.gs)* | Owner | Semua fitur |
| `kasir` | *(set di Code.gs)* | Karyawan | Kasir POS saja |

---

## 🚀 Setup & Deploy

### Prerequisites
- Node.js 18+
- Akun Google (untuk Google Sheets & Apps Script)
- Akun Vercel (untuk Hosting)

### 1. Clone & Install
```bash
git clone https://github.com/ZackUhuy/pos-nari-kopi.git
cd pos-nari-kopi
npm install
```

### 2. Setup Backend (Google Apps Script)
1. Buat Google Spreadsheet baru.
2. Buka **Extensions > Apps Script** di spreadsheet baru Anda.
3. Copy-paste isi file [gas/Code.gs](file:///d:/Asiaap/nari%20kopi/gas/Code.gs) ke dalam editor Apps Script.
4. Ganti `SPREADSHEET_ID` dengan ID spreadsheet Anda.
5. Ganti `API_SECRET` dengan string random unik pilihan Anda.
6. Jalankan fungsi **`setupSheets()`** sekali di editor untuk membuat sheet otomatis & akun default.
7. Lakukan **Deploy > New Deployment > Web App**:
   - Execute as: **Me**
   - Who has access: **Anyone**
8. Salin URL Web App yang dihasilkan.

### 3. Konfigurasi Frontend (Lokal)
Buat file bernama `.env` di root folder proyek Anda:
```env
VITE_API_URL=https://script.google.com/macros/s/xxxx/exec
VITE_API_SECRET=nilai_api_secret_yang_sama_dengan_di_apps_script
```
*Catatan: File `.env` sudah terdaftar di `.gitignore` sehingga tidak akan terunggah ke GitHub.*

### 4. Jalankan Lokal (Development)
```bash
npm run dev
```
Aplikasi akan mendeteksi mode development dan langsung menghubungkan frontend Anda ke Google Apps Script secara langsung.

### 5. Deploy ke Vercel (Production)
1. Push proyek Anda ke repositori GitHub.
2. Hubungkan repositori tersebut ke **Vercel**.
3. Sebelum men-deploy di Vercel, masuk ke bagian **Environment Variables** dan tambahkan:
   *   `VITE_API_URL` = *URL Web App dari Apps Script*
   *   `VITE_API_SECRET` = *Kunci API Secret Anda*
4. Klik **Deploy**.
5. *Keamanan*: Pada lingkungan Production (Vercel), semua request dari frontend akan dilewatkan secara aman melalui serverless proxy (`/api/proxy`) untuk menyembunyikan API URL & Secret dari browser inspector.

### Tambah User Baru
Di editor Apps Script Google Sheets, jalankan fungsi berikut secara manual:
```javascript
addUser('username', 'password', 'karyawan', 'Nama Tampilan')
// Role: 'owner' atau 'karyawan'
```

---

## 📁 Struktur Proyek

```
pos-nari-kopi/
├── gas/
│   └── Code.gs              # Backend Google Apps Script
├── public/
│   ├── manifest.json         # PWA manifest
│   └── sw.js                 # Service Worker
├── src/
│   ├── components/
│   │   ├── cart.js           # Keranjang belanja
│   │   ├── header.js         # Navbar + user info
│   │   ├── menu-card.js      # Kartu menu
│   │   ├── modal.js          # Dialog modal
│   │   └── toast.js          # Notifikasi toast
│   ├── pages/
│   │   ├── admin.js          # Halaman admin (CRUD menu)
│   │   ├── dashboard.js      # Halaman dashboard
│   │   ├── login.js          # Halaman login
│   │   └── pos.js            # Halaman kasir POS
│   ├── services/
│   │   ├── api.js            # HTTP client ke GAS API
│   │   ├── auth.js           # Login, logout, session
│   │   ├── csv-export.js     # Export CSV
│   │   ├── db.js             # IndexedDB manager
│   │   ├── printer.js        # Bluetooth printer
│   │   └── sync.js           # Offline sync queue
│   ├── styles/
│   │   ├── admin.css
│   │   ├── dashboard.css
│   │   ├── index.css         # Design system utama
│   │   ├── login.css
│   │   └── pos.css
│   ├── utils/
│   │   ├── formatter.js      # Format currency, etc
│   │   └── helpers.js        # Utility & EventBus
│   ├── config.js             # Konfigurasi app
│   └── main.js               # Entry point + router
├── index.html
├── netlify.toml
├── package.json
└── vite.config.js
```

---

## 📄 Lisensi

Private — Nari Kopi ©
