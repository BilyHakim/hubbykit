# HubbyKit

<img src="public/hubbykit.svg" width="72" alt="Logo HubbyKit">

Toolkit developer offline dengan Svelte, TypeScript, dan Tauri 2. Semua data diproses di perangkat sendiri.

**[⬇ Unduh installer Windows](https://github.com/BilyHakim/hubbykit/releases/latest)**

![Galeri Modules](docs/screenshots/modules.png)

## Instalasi

1. Buka [halaman release terbaru](https://github.com/BilyHakim/hubbykit/releases/latest).
2. Unduh `HubbyKit_<versi>_x64-setup.exe` di bagian **Assets**.
3. Jalankan installer. Installer belum ditandatangani secara digital, jadi jika Windows SmartScreen muncul, klik **More info** lalu **Run anyway**.

## Screenshot

Screenshot diambil dari versi web. Di desktop, beberapa tombol berbeda, misalnya pada Markdown to PDF.

| JSON Beautifier | Markdown Viewer |
| --- | --- |
| ![JSON Beautifier](docs/screenshots/json.png) | ![Markdown Viewer](docs/screenshots/markdown-viewer.png) |
| **Markdown to PDF** | **Diff Checker (tema gelap)** |
| ![Markdown to PDF](docs/screenshots/markdown-pdf.png) | ![Diff Checker](docs/screenshots/diff.png) |
| **QR Code** | **Galeri Modules (tema gelap)** |
| ![QR Code](docs/screenshots/qr.png) | ![Galeri tema gelap](docs/screenshots/modules-dark.png) |

## Tool

| Kategori | Tool |
| --- | --- |
| Formatters | JSON Beautifier, SQL Formatter, XML / HTML Pretty |
| Converters | JSON to Go Struct, YAML ↔ JSON, Markdown to PDF, Unix Timestamp |
| Encoders / Security | JWT Debugger, Base64, URL Encode, Hash Generator |
| Generators | UUID / ULID, Mock JSON, QR Code, Password Generator |
| Text & Testing | Markdown Viewer, Word Count, Diff Checker, Regex Tester, cURL to Code |

- JSON Beautifier memvalidasi input dan mempertahankan token angka serta string saat format atau minify.
- SQL Formatter mendukung beberapa dialek. Validasi terhadap skema database tetap dilakukan di database.
- JWT Debugger menampilkan header, claims, dan signature dalam hex. Verifikasi signature tidak tersedia.
- Mock JSON menerima objek dengan tipe field `string`, `name`, `email`, `integer`, `boolean`, `date`, atau `uuid`.
- cURL to Code menghasilkan JavaScript Fetch atau Python Requests dari URL HTTP(S), method, header, body literal, dan opsi redirect. Konversi berjalan offline.
- Word Count memperbarui jumlah kata, karakter, kalimat, paragraf, dan baris saat teks berubah.
- Markdown Viewer membuka file `.md` dan menampilkan setiap `[ ]` / `[x]` di luar kode dan link sebagai ceklis yang bisa diklik. Teks setelah `Catatan:` pada baris berceklis bisa diisi dari pratinjau. Di desktop, ceklis dan catatan otomatis tersimpan ke file; baris lain tidak diubah.
- Markdown to PDF menampilkan pratinjau Markdown dan halaman PDF A4. Gunakan Download PDF untuk memilih folder dan nama file, atau Copy as PDF untuk menempelkannya di File Explorer. Versi web menyediakan Print / Save PDF melalui browser.

## Pengembangan

Aplikasi terbuka di galeri Modules. Pilih kartu untuk membuka tool, lalu gunakan tombol Modules untuk kembali.

Siapkan Node.js 24, Rust, Visual Studio C++ Build Tools, dan WebView2 untuk pengembangan desktop Windows.

```sh
npm ci
npm run tauri dev
```

Jalankan `npm run tauri build` untuk membuat executable dan installer NSIS di `src-tauri/target/release`. Untuk versi web, jalankan `npm run dev` atau layani hasil `npm run build` dari folder `dist`. Gunakan HTTPS untuk akses clipboard dan Web Crypto di luar localhost.

Jalankan `npm run check` untuk pemeriksaan TypeScript dan Svelte, serta `npm test` untuk pengujian tool.

## Membuat release

Naikkan versi di `package.json`, `src-tauri/tauri.conf.json`, dan `src-tauri/Cargo.toml`, commit, lalu push tag:

```sh
git tag v1.2.3
git push origin main v1.2.3
```

GitHub Actions akan membangun installer dan menerbitkannya di halaman Releases.
