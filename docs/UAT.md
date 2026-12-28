# Senarai semak UAT sebelum Go Live
- [ ] Firebase configured (projek PKSDS tersendiri; Spark).
- [ ] Rules dan index exemptions deployed.
- [ ] Domain Cloudflare Pages ditambah ke Firebase Authorized domains.
- [ ] Admin utama provisioned; Super Admin boleh login.
- [ ] Import data asal sekali; semak nama AJK dan gambar arkib.
- [ ] Portal awam terus dibuka tanpa login; Log Masuk Admin terdapat di footer.
- [ ] Admin: tambah, edit dan sorok berita serta pengumuman secara berasingan.
- [ ] Admin: muat naik gambar AJK baharu.
- [ ] Admin: kemaskini pautan WhatsApp / Facebook.
- [ ] Editor: mampu urus berita, pengumuman, aktiviti dan galeri; tidak boleh ubah AJK, settings atau akses pengguna.
- [ ] Admin PKSDS: lantik Editor, tarik balik akses Editor, tidak boleh melantik Admin/Super Admin.
- [ ] Pengunjung tanpa login: hanya dapat lihat kandungan diterbitkan.
- [ ] Pengguna yang aksesnya ditarik balik tidak boleh menulis.
- [ ] Uji telefon Android dan iOS, termasuk popup Google.
- [ ] Dua pelayar/peranti: perubahan AJK dilihat pelawat selepas refresh.
- [ ] Pengurusan persatuan menyemak semua rekod sebelum pengumuman rasmi.
- [ ] Pelan pemilikan akaun dan backup manual dipersetujui.
    
## Status pemeriksaan pembangun
- Node.js syntax check: lulus.
- Semakan fail aset dan rujukan DOM statik: lulus.
- Firestore emulator rules: 10 ujian lulus, termasuk import arkib.
- Login sebenar dan ujian pelayar pada Cloudflare: belum dijalankan (Firebase config dan deployment sebenar diperlukan).
