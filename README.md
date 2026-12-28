# PKSDS Community Hub — V1.1

Portal web awam Persatuan Komuniti Seri Damai Sejahtera (PKSDS); pelawat tidak perlu log masuk. Ruang CMS hanya boleh dibuka melalui Log Masuk Admin di footer. Reka bentuk dan kandungan arkib diambil daripada [laman asal](https://sites.google.com/view/pksds). Tiada gambar rekaan AI. Senarai AJK di laman asal boleh disemak dan diganti melalui modul CMS.

## Seni bina
- GitHub: sumber kod.
- Cloudflare Pages: hosting statik.
- Firebase Authentication: log masuk Google.
- Cloud Firestore: data bersama, imej JPEG terkompres kecil pada rekod, peranan dan akses. **Tidak memerlukan Firebase Storage atau pengaktifan billing untuk penggunaan dalam kuota Spark.**
- Security Rules menolak penulisan tanpa akses, membezakan rekod draf/terbit, menghadkan medan dan saiz imej serta melindungi pemilik.

**Jangan terbitkan portal sebagai sistem rasmi sehingga Firebase dan aturan keselamatan disediakan dan diuji.** Fail konfigurasi kini kosong; apabila laman dibuka sebelum konfigurasi, ia memaparkan arkib asal sebagai pratonton dan admin dinyahdayakan.

## A. Sediakan Firebase (sekali oleh pembangun)
1. Masuk https://console.firebase.google.com/ dengan Google account yang akan memegang projek. Create project baharu, contohnya `pksds-community-hub` (ID Firebase mesti unik). Kekalkan Spark, tanpa billing. Jangan gunakan projek PZCHub.
2. Project settings → General → Your apps → Web. Daftar aplikasi Web, salin objek Firebase Web config ke `public/firebase-config.js` (apiKey, authDomain, projectId, appId; medan lain daripada config boleh disertakan). Web config adalah konfigurasi klien awam, tidak memberi hak admin. **Jangan gunakan service account/private keys.**
3. Authentication → Sign-in method → Google → Enable. Pilih emel sokongan yang sah, Save.
4. Firestore Database → Create database. Pilih lokasi yang sesuai dan Production/locked mode. Pastikan pangkalan data (default) tersedia.
5. Deploy Security Rules dan index exemptions dengan CLI Firebase, daripada akar repo:
   ```sh
   npm ci
   npx firebase login
   npx firebase deploy --only firestore:rules,firestore:indexes --project ID_PROJEK_FIREBASE
   ```
   Jika tidak menggunakan CLI, salin keseluruhan `firestore.rules` ke tab Rules dalam Firebase Console dan Publish; pengecualian indeks dalam `firestore.indexes.json` boleh dikonfigurasi kemudian dari Indexes. Elakkan mode test terbuka.
6. Bootstrap **Super Admin** secara manual dalam Firestore Console:
   - Collection: `admins`
   - Document ID: alamat emel Google sebenar pemilik (huruf kecil, contoh `alamat@gmail.com`).
   - Fields: `role` (string) = `super_admin`; `active` (boolean) = true; `rev` (number) = 1.
   - Hanya pemilik projek Firebase Admin sebenar boleh menambah Super Admin. Aplikasi tidak boleh menaik taraf sesiapa ke peranan ini.

## B. Deploy Cloudflare Pages
1. Gunakan repository GitHub `matjeri99/PKSDS-Community-Hub` (Public, dipersetujui pemilik). Kandungan akar repo termasuk folder `public/`, rules, tests, docs. Jangan upload `node_modules/` atau credential sebenar.
2. Dalam Cloudflare Dashboard → Workers & Pages → Create application → Pages → Connect to Git → pilih repo tadi.
3. Production branch: branch utama (lazimnya `main`). Framework preset: None; Build command: kosong atau `exit 0`; Build output directory: `public`. Save and Deploy.
4. Salin domain `nama.pages.dev` sebenar. Firebase Console → Authentication → Settings → Authorized domains → Add domain. Masukkan domain Pages tepat, tanpa https atau path. Jika custom domain ditambah kelak, tambah domain itu juga.
5. Buka domain portal. Log Masuk Admin (di footer) → Masuk dengan Google sebagai Super Admin → Import data asal (sekali). Sistem tidak akan menimpa rekod sedia ada dengan import.
6. Semak kandungan, kemaskini gambar AJK yang sah, dan uji log masuk dengan akaun editor. Lantik Admin Persatuan / Editor daripada menu Akses pentadbir. Semak maklumat arkib sebelum pengumuman kepada penduduk.

## C. Peranan dan pengurusan selepas serahan

| Peranan | Akses |
|---|---|
| Orang awam | Membaca artikel, pengumuman, aktiviti, AJK dan galeri yang diterbitkan tanpa login. |
| Editor | Menambah, mengemas kini dan menyimpan draf atau menerbitkan berita, pengumuman, aktiviti dan galeri. |
| Admin PKSDS | Seluruh kandungan, laman utama, jawatankuasa, pautan rasmi serta pemberian/penarikan balik akses Editor. |
| Webmaster / Super Admin | Penyelenggaraan, setup, pemulihan, akses Admin PKSDS dan Editor. Super Admin tidak boleh dilantik melalui aplikasi. |

Akses Admin PKSDS terhadap senarai pengguna dihadkan kepada Editor oleh Firestore Security Rules. Editor tidak boleh mengurus akses. Maklumat akaun tidak kelihatan kepada pelawat.


- AJK gunakan Log Masuk Admin di footer melalui browser telefon (Chrome/Safari; elakkan in-app browser jika Google popup tidak berfungsi).
- Berita, pengumuman, aktiviti dan gambar merupakan modul berasingan, dengan pilihan draf atau terbit. Admin PKSDS boleh urus seluruh kandungan dan melantik/menyahaktifkan Editor sendiri. Super Admin hanya diperlukan untuk pengurusan akses Admin PKSDS atau kerja teknikal.
- Data terus masuk ke Cloud Firestore; penduduk lain melihat perubahan pada lawatan/muat semula seterusnya.
- Had versi ringan: gambar dikompres ke JPEG dan maksimum ~180 KB teks imej; sesuai galeri ringkas, bukan storan imej/video resolusi tinggi. Paparan membaca sehingga 100 rekod diterbitkan setiap modul. Pantau kuota dan arkibkan kandungan lama; jangan masukkan data sensitif (portal awam).
- Akun pemilik Firebase/Cloudflare/GitHub perlu disediakan untuk kesinambungan, dengan dua pemegang akses pemilik yang diberi kuasa oleh persatuan melalui konsol perkhidmatan. Jangan kongsi satu kata laluan.
- Untuk backup berkala tanpa billing, pentadbir teknikal boleh membuat eksport melalui skrip server terasing yang diluluskan; tidak ada fungsi backup automatik dalam versi ini.

## D. Ujian pembangunan
```sh
npm ci
npm run check
npm run test:rules
```

Ujian rules dijalankan dalam Firestore Emulator (projek demo, bukan projek sebenar) dan memerlukan Java. Semak juga UAT di URL Cloudflare sebenar: log masuk owner, import, tambah AJK, log masuk Editor, draf, revoke Editor, muat semula pada pelayar lain. 
