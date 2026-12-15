# Hal yang perlu dikonfirmasi

Daftar keputusan yang masih ditunggu sebelum fitur terkait bisa diselesaikan. Ditulis dalam Bahasa Indonesia supaya bisa langsung dibagikan ke anggota klub dan pengasuh. Centang dan tulis jawabannya di sini (atau sampaikan ke pengembang), lalu pindahkan ke bagian *Decisions* di [roadmap.md](roadmap.md).

Terakhir diperbarui: 14 Desember 2026.

## Untuk anggota / pengurus Aksara Garuda

### Login pengurus & anggota (menghambat: halaman admin `/admin`; sementara absen jaga & logbook pakai Kode Petugas)

- [x] **Akses sementara petugas (`/absen/petugas`, `/logbook`):** Sementara menggunakan **Kode Petugas** bersama + pilih nama dari daftar anggota aktif (disimpan di cookie HP).
- [ ] **Cara login pengurus untuk `/admin` (dan opsi peningkatan login anggota nanti).** Usulan: "Masuk dengan Google" (tidak perlu mengingat password). Alternatif: link login lewat email, atau email + password.
- [ ] **Cara menghubungkan akun ke anggota.** Usulan: **link undangan**. Pengurus menekan "Buat link undangan", mengirimnya lewat WhatsApp, anggota membuka link dan login. Alternatif: pengurus mengetik email Google setiap anggota terlebih dahulu (risiko salah ketik / anggota login dengan akun Google lain).
- [ ] **Siapa pengurus pertama** yang akan didaftarkan secara manual. Setelah itu, pengurus menambahkan anggota lain sendiri lewat website.

### Peminjaman buku (menghambat: aturan di logbook)

- [ ] **Batas peminjaman:** maksimal berapa buku yang boleh dipinjam satu orang dalam waktu bersamaan?
- [ ] **Pinjam saat masih terlambat:** apakah orang yang masih punya buku terlambat boleh meminjam lagi?
- [ ] **Perpanjangan:** cukup satu kali (+7 hari) seperti sekarang, atau boleh lebih?
- [ ] **Keterlambatan:** ada konsekuensi (denda, larangan pinjam sementara) atau pengingat? Catatan: sistem baru tidak menyimpan nomor HP, jadi pengingat dilakukan langsung oleh petugas.

### Absen jaga

- [ ] **Batas "terlambat" absen jaga:** absen dikirim berapa jam setelah shift selesai baru ditandai "terlambat" di rekap? (Usulan: 3 jam.) Tidak ada yang diblokir, hanya diberi tanda.
- [ ] **Kriteria staff of the month:** apa saja yang dihitung? (Usulan rekap: jumlah shift hadir, shift terjadwal yang tidak diisi, jumlah menggantikan orang lain, absen terlambat.)
- [ ] **Jumlah foto:** usulan 1–3 foto kondisi perpustakaan dan 1–3 foto audit buku per shift. Cukup?
- [ ] **Catatan audit (opsional):** perlu kolom teks singkat untuk hasil audit (mis. "5 buku perlu dirotasi")?

### Penyimpanan data

- [ ] **Foto bukti jaga disimpan berapa lama?** Usulan: satu semester; setelah itu foto dihapus, catatan absennya tetap ada.
- [ ] **Data kunjungan dan peminjaman disimpan berapa lama?**
- [ ] **Data penghuni yang sudah pindah** (pascahuni) disimpan berapa lama sebelum dihapus?

### Berita

- [ ] **Berita boleh dibaca siapa saja (publik), atau hanya penghuni?** Publik lebih sederhana dan lebih cepat.
- [ ] **Siapa yang boleh menulis berita:** semua anggota atau hanya pengurus?

### Akun milik klub (penting untuk serah terima)

- [ ] **Buat satu akun Google milik klub** (bukan akun pribadi) untuk memegang GitHub, Supabase, dan Vercel.
- [ ] **Siapa 2 pengurus** yang ikut menjadi pemilik akun-akun tersebut, supaya klub tidak terkunci jika satu orang lulus.
- [ ] **Siapa yang menyimpan password dan data pemulihan** akun klub, dan bagaimana diserahterimakan setiap tahun.

### Data anggota

- [ ] **Cocokkan daftar anggota dengan data penghuni.** 4 nama di daftar anggota berbeda ejaan dengan data penghuni (salah ketik). Pengurus mengonfirmasi orang yang benar saat mendaftarkan anggota di website.
- [ ] **Nama panggilan setiap anggota** untuk jadwal shift (mis. nama yang dipakai di sheet jadwal sekarang).

## Untuk pengasuh / pengelola asrama

- [ ] **Data penghuni tahunan:** apakah pengasuh bisa memberikan file data penghuni (nama lengkap, angkatan, kampus) setiap awal tahun ajaran, dan setiap ada penghuni baru di tengah tahun? Siapa kontaknya?
- [ ] **Daftar pegawai / mentor** yang boleh meminjam buku: nama dan jabatan.
- [ ] **Aturan akses perpustakaan:** konfirmasi resmi bahwa pascahuni tidak boleh masuk, kecuali mantan anggota klub; pegawai/mentor hanya boleh meminjam, tidak menetap di perpustakaan.
- [ ] **Peminjaman saat shift pagi/siang hari kerja:** ketika pengasuh/mentor yang menjaga (Senin–Jumat shift 1–2), siapa yang mencatat peminjaman buku? Di sistem baru, peminjaman dicatat oleh anggota klub yang login.
- [ ] **Persetujuan data:** sistem menyimpan nama penghuni, catatan kunjungan, dan peminjaman (tanpa nomor HP). Data hanya bisa dilihat pengurus. Apakah pengasuh setuju?
- [ ] **Laporan:** apakah pengasuh membutuhkan laporan rutin (mis. jumlah kunjungan per bulan, per kampus/angkatan)? Jika ya, formatnya seperti apa?
