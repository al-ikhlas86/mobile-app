import React, { useCallback, useEffect, useState, useLayoutEffect, useRef } from "react";
import { View, Text, ScrollView, ActivityIndicator, Alert, Linking, AppState, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { SimplePicker } from "../ui/SimplePicker";
import { api } from "../../services/api";
import { useThemeColors } from "../../context/ThemeContext";
import { Isian, Kolom, Lencana, type Res } from "./psb/mShared";
import { segar, ikutiServer } from "../../services/simpananData";
import { bukaWhatsApp, bukaEmail } from "../../utils/bantuan";

// Email & Kontak (Admin IT) di HP: padanan layar web. Rahasia tidak pernah dikirim balik oleh server; kolom kosong = tidak diubah.
interface StatusEmail {
  mode: string; aktif: string | null; nama: string; kunciEnkripsi: boolean; urlBalik: string; cadanganEnv: boolean;
  gmail: { clientId: string; adaRahasia: boolean; klienSiap: boolean; terhubung: boolean; akun: string };
  smtp: { host: string; port: number; user: string; from: string; adaSandi: boolean; lengkap: boolean };
  terakhir: { waktu: number | null; ok: boolean | null; alasan: string | null; via: string | null };
}
const NAMA_JALUR: Record<string, string> = { gmail: "Gmail (OAuth)", smtp: "SMTP", "smtp-env": "SMTP bawaan server (.env)" };

export function KomunikasiScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [st, setSt] = useState<StatusEmail | null>(null);
  const [galat, setGalat] = useState("");
  const muat = useCallback(async () => {
    await segar("email-status", () => api.komunikasiEmail(), (jawab: any) => {
      const res = jawab as Res<StatusEmail>;
      if (res.success && res.data) { setSt(res.data); setGalat(""); } else setGalat(res.message || "Gagal memuat pengaturan email.");
    });
  }, []);
  useLayoutEffect(() => {
    void muat();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") void muat(); });
    return () => sub.remove();
  }, [muat]);

  if (galat && !st) return <View className="flex-1 bg-background px-4 py-8 gap-3"><Text className="text-sm text-red-600">{galat}</Text><View className="flex-row"><Button size="sm" variant="outline" onPress={() => void muat()}>Coba lagi</Button></View></View>;
  if (!st) return <View className="flex-1 bg-background items-center justify-center"><ActivityIndicator color={colors.primary} /></View>;
  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 + insets.bottom, gap: 4 }} keyboardShouldPersistTaps="handled">
      <KartuBantuan />
      <KartuEmail st={st} onUbah={setSt} onMuat={muat} />
      <KartuKontak />
    </ScrollView>
  );
}

function KartuEmail({ st, onUbah, onMuat }: { st: StatusEmail; onUbah: (s: StatusEmail) => void; onMuat: () => Promise<void> }) {
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);
  const [nama, setNama] = useState(st.nama);
  const [clientId, setClientId] = useState(st.gmail.clientId);
  const [rahasia, setRahasia] = useState("");
  const [smtp, setSmtp] = useState({ host: st.smtp.host, port: String(st.smtp.port), user: st.smtp.user, pass: "", from: st.smtp.from });
  const [ke, setKe] = useState("");
  const [jenis, setJenis] = useState(st.mode === "smtp" ? "smtp" : "gmail");
  const [lanjutan, setLanjutan] = useState(false);
  // Isian ikut berubah hanya bila nilai di server berubah (mis. simpanan lama diganti jawaban terbaru).
  useEffect(() => { setNama(st.nama); }, [st.nama]);
  useEffect(() => { setClientId(st.gmail.clientId); }, [st.gmail.clientId]);
  useEffect(() => { setSmtp((s) => ({ ...s, host: st.smtp.host, port: String(st.smtp.port), user: st.smtp.user, from: st.smtp.from })); }, [st.smtp.host, st.smtp.port, st.smtp.user, st.smtp.from]);
  useEffect(() => { setJenis(st.mode === "smtp" ? "smtp" : "gmail"); }, [st.mode]);

  const jalankan = async (fn: () => Promise<unknown>, ok?: string) => {
    setSibuk(true); setPesan(null);
    const res = (await fn()) as Res<StatusEmail>;
    setSibuk(false);
    if (!res.success) { setPesan({ ok: false, t: res.message || "Gagal." }); return null; }
    if (res.data && typeof res.data === "object" && "mode" in res.data) onUbah(res.data as StatusEmail);
    if (ok) setPesan({ ok: true, t: ok });
    return res;
  };
  const hubungkan = async () => {
    const res = await jalankan(() => api.komunikasiGmailMulai());
    const url = (res?.data as unknown as { url?: string } | undefined)?.url;
    if (url) { setPesan({ ok: true, t: "Selesaikan izin di Google, lalu kembali ke aplikasi (status diperbarui otomatis)." }); void Linking.openURL(url); }
  };
  const uji = async () => {
    const res = await jalankan(() => api.komunikasiUji(ke.trim()));
    const h = res?.data as unknown as { terkirim: boolean; alasan: string | null } | undefined;
    if (h) setPesan(h.terkirim ? { ok: true, t: `Email uji terkirim ke ${ke.trim()}. Periksa kotak masuk (dan spam).` } : { ok: false, t: `Gagal terkirim: ${h.alasan}` });
    void onMuat();
  };
  const t = st.terakhir;

  return (
    <Card padding="lg">
      <View className="gap-3">
        <View className="gap-1">
          <Text className="font-semibold text-sm text-foreground">Email pengirim sistem</Text>
          {st.aktif ? <Lencana jenis="terbuka" teks={`Aktif: ${NAMA_JALUR[st.aktif] ?? st.aktif}`} /> : <Lencana jenis="draft" teks="Belum diatur" />}
          <Text className="text-xs text-muted-foreground mt-1">Dipakai untuk Key formulir, tanda lunas, dan konfirmasi PSB. Tiap email hanya ke SATU alamat tujuan, maksimal 5 per alamat per jam.</Text>
          {st.aktif === "gmail" ? <Text className="text-xs text-foreground">Terhubung sebagai {st.gmail.akun}.</Text> : null}
          {t.waktu ? <Text className="text-xs text-muted-foreground">Terakhir: {new Date(t.waktu).toLocaleString("id-ID")} · {t.ok ? "berhasil" : `gagal (${t.alasan})`}</Text> : null}
          {!st.kunciEnkripsi ? <Text className="text-xs text-red-600">Kunci enkripsi server belum diatur; rahasia tidak bisa disimpan.</Text> : null}
        </View>

        <Isian label="Nama pengirim"><Kolom value={nama} onChangeText={setNama} maxLength={60} /></Isian>
        <View className="flex-row"><Button size="sm" variant="outline" disabled={sibuk || nama === st.nama} onPress={() => void jalankan(() => api.komunikasiEmailNama(nama), "Nama pengirim disimpan.")}>Simpan nama</Button></View>

        <Isian label="Jenis pengirim"><SimplePicker value={jenis} options={[{ value: "gmail", label: "Gmail (OAuth)" }, { value: "smtp", label: "SMTP (email sekolah/lainnya)" }]} onChange={setJenis} /></Isian>

        {jenis === "gmail" ? (
          <View className="gap-3">
            <Pressable onPress={() => setLanjutan((x) => !x)} accessibilityRole="button"><Text className="text-sm font-semibold text-foreground">{lanjutan || !st.gmail.klienSiap ? "▾" : "▸"} Langkah 1 - Daftarkan aplikasi ke Google (sekali saja) <Text className={st.gmail.klienSiap ? "text-green-700" : "text-amber-700"}>{st.gmail.klienSiap ? "✓ Sudah diisi" : "Belum diisi"}</Text></Text></Pressable>
            {lanjutan || !st.gmail.klienSiap ? (
              <View className="gap-3">
                <Text className="text-xs text-muted-foreground">Di Google Cloud Console: buat proyek, aktifkan Gmail API, buat OAuth client ID jenis Web, isi Authorized redirect URI dengan alamat berikut, lalu salin Client ID dan secret ke sini.</Text>
                <Text selectable className="bg-muted rounded-md px-2.5 py-2 text-xs text-foreground" style={{ fontFamily: "monospace" }}>{st.urlBalik}</Text>
                <Isian label="Client ID"><Kolom value={clientId} onChangeText={setClientId} maxLength={200} autoCapitalize="none" autoCorrect={false} /></Isian>
                <Isian label="Client secret" bantuan={st.gmail.adaRahasia ? "Tersimpan. Kosongkan bila tidak diganti." : undefined}><Kolom value={rahasia} onChangeText={setRahasia} maxLength={200} secureTextEntry autoCapitalize="none" autoCorrect={false} /></Isian>
                <View className="flex-row"><Button size="sm" variant="outline" disabled={sibuk || !clientId} onPress={async () => { if (await jalankan(() => api.komunikasiGmailKlien(clientId.trim(), rahasia.trim()), "Disimpan. Sekarang ketuk Hubungkan Gmail.")) setRahasia(""); }}>Simpan</Button></View>
              </View>
            ) : null}
            <View className="border-t border-border pt-4 gap-2">
              <Text className="text-sm font-semibold text-foreground">Langkah 2 - Hubungkan Gmail pengirim <Text className={st.gmail.terhubung ? "text-green-700" : "text-muted-foreground"}>{st.gmail.terhubung ? "✓ Tersambung" : "Belum tersambung"}</Text></Text>
            {st.gmail.terhubung ? (
              <View className="gap-2">
                <Text className="text-sm text-foreground">Terhubung sebagai <Text className="font-bold">{st.gmail.akun}</Text></Text>
                <View className="flex-row flex-wrap gap-2">
                  {st.mode !== "gmail" ? <Button size="sm" variant="primary" disabled={sibuk} onPress={() => void jalankan(() => api.komunikasiMode("gmail"), "Pengirim diganti ke Gmail.")}>Pakai Gmail ini</Button> : null}
                  <Button size="sm" variant="outline" disabled={sibuk} onPress={() => void hubungkan()}>Ganti akun Gmail</Button>
                  <Button size="sm" variant="outline" disabled={sibuk} onPress={() => Alert.alert("Putuskan sambungan", "Email sistem berhenti terkirim sampai ada pengirim lain.", [{ text: "Batal", style: "cancel" }, { text: "Putuskan", style: "destructive", onPress: () => void jalankan(() => api.komunikasiPutus(), "Sambungan Gmail diputuskan.") }])}>Putuskan sambungan</Button>
                </View>
              </View>
            ) : (
              <View className="gap-2">
                <Text className="text-xs text-muted-foreground">Ketuk tombol, pilih akun Gmail pengirim di Google, lalu Izinkan. Hanya izin &quot;kirim email&quot;, tanpa menyimpan sandi.</Text>
                <View className="flex-row"><Button size="sm" variant="primary" disabled={sibuk} onPress={() => (st.gmail.klienSiap ? void hubungkan() : setPesan({ ok: false, t: "Aplikasi belum didaftarkan ke Google (sekali saja). Isi Client ID dan Client secret di bagian Pengaturan sekali saja di bawah, lalu ketuk Hubungkan Gmail lagi." }))}>Hubungkan Gmail</Button></View>
              </View>
            )}
            </View>
          </View>
        ) : (
          <View className="gap-3">
            <Text className="text-xs text-muted-foreground">Untuk email resmi sekolah atau layanan pengirim email. Ganti dari Gmail ke SMTP cukup isi form lalu tekan &quot;Pakai SMTP ini&quot;; tanpa deploy.</Text>
            <Isian label="Host SMTP"><Kolom value={smtp.host} onChangeText={(v) => setSmtp({ ...smtp, host: v })} maxLength={253} autoCapitalize="none" autoCorrect={false} placeholder="smtp.gmail.com" /></Isian>
            <Isian label="Port"><SimplePicker value={smtp.port} options={[{ value: "587", label: "587 (STARTTLS)" }, { value: "465", label: "465 (SSL)" }, { value: "25", label: "25" }, { value: "2525", label: "2525" }]} onChange={(v) => setSmtp({ ...smtp, port: v })} /></Isian>
            <Isian label="Pengguna"><Kolom value={smtp.user} onChangeText={(v) => setSmtp({ ...smtp, user: v })} maxLength={254} autoCapitalize="none" autoCorrect={false} /></Isian>
            <Isian label="Sandi" bantuan={st.smtp.adaSandi ? "Tersimpan. Kosongkan bila tidak diganti." : undefined}><Kolom value={smtp.pass} onChangeText={(v) => setSmtp({ ...smtp, pass: v })} maxLength={200} secureTextEntry autoCapitalize="none" autoCorrect={false} /></Isian>
            <Isian label="Alamat pengirim (From)"><Kolom value={smtp.from} onChangeText={(v) => setSmtp({ ...smtp, from: v })} maxLength={254} keyboardType="email-address" autoCapitalize="none" /></Isian>
            <View className="flex-row flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={sibuk} onPress={async () => { if (await jalankan(() => api.komunikasiSmtp({ host: smtp.host.trim(), port: Number(smtp.port), user: smtp.user.trim(), pass: smtp.pass, from: smtp.from.trim() }), "Pengaturan SMTP disimpan.")) setSmtp((s) => ({ ...s, pass: "" })); }}>Simpan SMTP</Button>
              {st.smtp.lengkap && st.mode !== "smtp" ? <Button size="sm" variant="primary" disabled={sibuk} onPress={() => void jalankan(() => api.komunikasiMode("smtp"), "Pengirim diganti ke SMTP.")}>Pakai SMTP ini</Button> : null}
            </View>
          </View>
        )}

        <View className="gap-2 border-t border-border pt-3">
          <Isian label="Kirim email uji" bantuan="Isi alamat email Anda sendiri."><Kolom value={ke} onChangeText={setKe} maxLength={254} keyboardType="email-address" autoCapitalize="none" /></Isian>
          <View className="flex-row"><Button size="sm" variant="outline" disabled={sibuk || !ke || !st.aktif} onPress={() => void uji()}>Kirim email uji</Button></View>
        </View>
        {pesan ? <Text className={`text-sm ${pesan.ok ? "text-green-700" : "text-red-600"}`}>{pesan.t}</Text> : null}
      </View>
    </Card>
  );
}

interface KatalogAdmin { id: number; kode: string; nama: string; label: string; nomor: string; email: string; tampilAtur: boolean | null; urutan: number; jenisAtur: "pendidikan" | "pengurus" | null; jenisOtomatis: "pendidikan" | "pengurus"; tampilEfektif: boolean; adaUnit: boolean }
interface IsiKatalog { label: string; nomor: string; email: string; tampil: string; jenis: string; urutan: string }

// Kontak bantuan (CS): satu nomor WhatsApp + email untuk tombol Hubungi Admin di layar masuk, Profil, dan pesan galat aplikasi.
function KartuBantuan() {
  const [f, setF] = useState({ nama: "", wa: "", email: "" });
  const [awal, setAwal] = useState<typeof f | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);
  const benih = useRef<typeof f | undefined>(undefined);
  const tampil = (wa: string) => (wa ? `0${wa.slice(2)}` : "");
  useLayoutEffect(() => {
    let kedua = false;
    void segar("email-bantuan", () => api.komunikasiBantuan(), (jawab: any) => {
      const res = jawab as Res<{ nama: string; wa: string; email: string }>;
      if (!res.success || !res.data) { setPesan({ ok: false, t: res.message || "Gagal memuat kontak bantuan." }); return; }
      const baru = { nama: res.data.nama, wa: tampil(res.data.wa), email: res.data.email };
      const lama = kedua ? benih.current : undefined; kedua = true; benih.current = baru;
      setAwal(baru); setF((ketik) => ikutiServer(ketik, lama, baru));
    });
  }, []);
  const simpan = async () => {
    setSibuk(true); setPesan(null);
    const res = (await api.komunikasiBantuanSimpan(f.nama, f.wa, f.email)) as Res<{ nama: string; wa: string; email: string }>;
    setSibuk(false);
    if (!res.success) { setPesan({ ok: false, t: res.message || "Gagal menyimpan." }); return; }
    const baru = { nama: res.data!.nama, wa: tampil(res.data!.wa), email: res.data!.email };
    benih.current = baru; setAwal(baru); setF(baru); setPesan({ ok: true, t: "Tersimpan. Tombol Hubungi Admin di aplikasi langsung memakai kontak ini." });
  };
  const berubah = !awal || f.nama !== awal.nama || f.wa !== awal.wa || f.email !== awal.email;
  const siap = { nama: f.nama || "Admin", wa: f.wa.replace(/\D/g, "").replace(/^0/, "62"), email: f.email };
  return (
    <Card padding="lg">
      <View className="gap-3">
        <View className="gap-1">
          <Text className="font-semibold text-sm text-foreground">Kontak bantuan (CS)</Text>
          <Text className="text-xs text-muted-foreground">Cukup isi sekali di sini. Tombol Hubungi Admin di layar masuk, Profil, dan pesan galat aplikasi akan membuka WhatsApp ke nomor ini atau membuat email ke alamat ini, dengan nama, akun, dan versi aplikasi sudah terisi di pesan. Kosongkan salah satu bila tidak dipakai.</Text>
        </View>
        <Isian label="Nama tampil"><Kolom value={f.nama} onChangeText={(v) => setF({ ...f, nama: v })} maxLength={60} placeholder="Admin Al-Ikhlas 86" /></Isian>
        <Isian label="Nomor WhatsApp"><Kolom value={f.wa} onChangeText={(v) => setF({ ...f, wa: v })} maxLength={25} keyboardType="phone-pad" placeholder="0812-3456-7890" /></Isian>
        <Isian label="Email"><Kolom value={f.email} onChangeText={(v) => setF({ ...f, email: v })} maxLength={254} keyboardType="email-address" autoCapitalize="none" placeholder="admin@sekolah.sch.id" /></Isian>
        <View className="flex-row flex-wrap gap-2">
          <Button size="sm" variant="primary" disabled={sibuk || !berubah} loading={sibuk} onPress={() => void simpan()}>Simpan</Button>
          {awal?.wa ? <Button size="sm" variant="outline" onPress={() => bukaWhatsApp(siap, "Uji dari menu Email & Kontak")}>Coba buka WhatsApp</Button> : null}
          {awal?.email ? <Button size="sm" variant="outline" onPress={() => bukaEmail(siap, "Uji dari menu Email & Kontak")}>Coba buat email</Button> : null}
        </View>
        {pesan ? <Text className={`text-sm ${pesan.ok ? "text-green-700" : "text-red-600"}`}>{pesan.t}</Text> : null}
      </View>
    </Card>
  );
}

function KartuKontak() {
  const [data, setData] = useState<{ bawaan: string; urutanProfil: "pengurus" | "pendidik"; katalog: KatalogAdmin[] } | null>(null);
  const [isi, setIsi] = useState<Record<number, IsiKatalog>>({});
  const [bawaan, setBawaan] = useState("");
  const [sibuk, setSibuk] = useState<number | "b" | "u" | null>(null);
  const [pesan, setPesan] = useState<{ ok: boolean; t: string } | null>(null);

  const benih = useRef<{ isi?: Record<number, IsiKatalog>; bawaan?: string }>({});
  const muat = useCallback(async () => {
    let kedua = false;
    await segar("email-kontak", () => api.komunikasiKontak(), (jawab: any) => {
      const res = jawab as Res<{ bawaan: string; urutanProfil: "pengurus" | "pendidik"; katalog: KatalogAdmin[] }>;
      if (!res.success || !res.data) { setPesan({ ok: false, t: res.message || "Gagal memuat katalog." }); return; }
      const baru = Object.fromEntries(res.data.katalog.map((k) => [k.id, { label: k.label || `Admin ${k.kode}`, nomor: k.nomor, email: k.email, tampil: k.tampilAtur === null ? "auto" : k.tampilAtur ? "ya" : "tidak", jenis: k.jenisAtur ?? "auto", urutan: String(k.urutan) }]));
      const bawaanBaru = res.data.bawaan;
      // Saat simpanan lalu diikuti jawaban server, isian yang sedang diketik tidak ditimpa.
      const lama = kedua ? benih.current : {};
      kedua = true;
      benih.current = { isi: baru, bawaan: bawaanBaru };
      setData(res.data);
      setIsi((ketik) => ikutiServer(ketik, lama.isi, baru));
      setBawaan((ketik) => ikutiServer(ketik, lama.bawaan, bawaanBaru));
    });
  }, []);
  useLayoutEffect(() => { void muat(); }, [muat]);

  const ubah = (id: number, k: keyof IsiKatalog, v: string) => setIsi((s) => ({ ...s, [id]: { ...s[id], [k]: v } }));
  const simpan = async (k: KatalogAdmin) => {
    const f = isi[k.id];
    setSibuk(k.id); setPesan(null);
    if (f.nomor.trim() || f.email.trim()) {
      const r1 = (await api.komunikasiKontakSimpan(k.id, f.label, f.nomor, f.email)) as Res;
      if (!r1.success) { setSibuk(null); setPesan({ ok: false, t: r1.message || "Gagal menyimpan kontak." }); return; }
    }
    const r2 = (await api.komunikasiKatalogWeb(k.id, { tampil: f.tampil === "auto" ? null : f.tampil === "ya", urutan: Number(f.urutan) || 0, jenis: f.jenis === "auto" ? null : (f.jenis as "pendidikan" | "pengurus") })) as Res;
    setSibuk(null);
    if (!r2.success) { setPesan({ ok: false, t: r2.message || "Gagal menyimpan pengaturan website." }); return; }
    setPesan({ ok: true, t: `${k.nama} disimpan. Website memperbarui dirinya dalam ±30 menit.` }); void muat();
  };
  const hapus = (k: KatalogAdmin) => Alert.alert("Hapus kontak", `Hapus kontak person ${k.nama}? Halaman/email PSB memakai nomor bawaan dan website tidak menampilkan kontaknya.`, [
    { text: "Batal", style: "cancel" },
    { text: "Hapus", style: "destructive", onPress: async () => { setSibuk(k.id); const res = (await api.komunikasiKontakHapus(k.id)) as Res; setSibuk(null); if (!res.success) setPesan({ ok: false, t: res.message || "Gagal menghapus." }); else void muat(); } },
  ]);
  const simpanBawaan = async () => {
    setSibuk("b"); setPesan(null);
    const res = (await api.komunikasiKontakBawaan(bawaan)) as Res; setSibuk(null);
    if (!res.success) { setPesan({ ok: false, t: res.message || "Gagal menyimpan." }); return; }
    setPesan({ ok: true, t: "Nomor bawaan disimpan." }); void muat();
  };
  const ubahUrutanProfil = async (v: string) => {
    if (v !== "pengurus" && v !== "pendidik") return;
    setSibuk("u"); setPesan(null);
    const res = (await api.komunikasiUrutanProfil(v)) as Res; setSibuk(null);
    if (!res.success) { setPesan({ ok: false, t: res.message || "Gagal menyimpan." }); return; }
    setPesan({ ok: true, t: "Urutan halaman profil disimpan." }); void muat();
  };

  return (
    <Card padding="lg">
      <View className="gap-3">
        <View className="gap-1">
          <Text className="font-semibold text-sm text-foreground">Katalog di website &amp; kontak person</Text>
          <Text className="text-xs text-muted-foreground">Website yayasan mengikuti katalog yang terdaftar: jenjang, kontak WhatsApp/email, tombol Hubungi administrasi, dan halaman profil. Katalog baru muncul sendiri di sini; di website ia tampil otomatis setelah Data Master-nya tersambung (atau paksa lewat pilihan Tampil). Nomor yang sama dipakai halaman dan email PSB sesuai katalog pendaftarannya.</Text>
        </View>
        {!data ? <ActivityIndicator /> : null}
        {data?.katalog.map((k) => (
          <View key={k.id} className="border-t border-border pt-4 gap-2">
            <Text className="text-sm font-semibold text-foreground">{k.nama} ({k.kode})</Text>
            <Lencana jenis={k.tampilEfektif ? "terbuka" : "draft"} teks={k.tampilEfektif ? "Tampil di website" : k.adaUnit ? "Disembunyikan" : "Belum tampil (Data Master belum tersambung)"} />
            <Isian label="Nama kontak"><Kolom value={isi[k.id]?.label ?? ""} onChangeText={(v) => ubah(k.id, "label", v)} maxLength={80} placeholder={`Admin ${k.kode}`} /></Isian>
            <Isian label="Nomor WhatsApp"><Kolom value={isi[k.id]?.nomor ?? ""} onChangeText={(v) => ubah(k.id, "nomor", v)} maxLength={25} keyboardType="phone-pad" placeholder="0812-3456-7890" /></Isian>
            <Isian label="Email kontak"><Kolom value={isi[k.id]?.email ?? ""} onChangeText={(v) => ubah(k.id, "email", v)} maxLength={254} keyboardType="email-address" autoCapitalize="none" placeholder="admin@sekolah.sch.id" /></Isian>
            <Isian label="Tampil di website"><SimplePicker value={isi[k.id]?.tampil ?? "auto"} options={[{ value: "auto", label: "Otomatis (saat Data Master tersambung)" }, { value: "ya", label: "Selalu tampilkan" }, { value: "tidak", label: "Sembunyikan" }]} onChange={(v) => ubah(k.id, "tampil", v)} /></Isian>
            <Isian label="Jenis" bantuan="Pendidikan = jenjang sekolah. Pengurus = tim pengurus yayasan."><SimplePicker value={isi[k.id]?.jenis ?? "auto"} options={[{ value: "auto", label: `Otomatis (${k.jenisOtomatis})` }, { value: "pendidikan", label: "Pendidikan" }, { value: "pengurus", label: "Pengurus" }]} onChange={(v) => ubah(k.id, "jenis", v)} /></Isian>
            <Isian label="Urutan tampil" bantuan="Angka kecil tampil lebih dulu."><Kolom value={isi[k.id]?.urutan ?? "0"} onChangeText={(v) => ubah(k.id, "urutan", v.replace(/\D/g, ""))} maxLength={3} keyboardType="number-pad" /></Isian>
            <View className="flex-row gap-2">
              <Button size="sm" variant="primary" disabled={sibuk !== null} loading={sibuk === k.id} onPress={() => void simpan(k)}>Simpan</Button>
              {k.nomor || k.email ? <Button size="sm" variant="outline" disabled={sibuk !== null} onPress={() => hapus(k)}>Hapus kontak</Button> : null}
            </View>
          </View>
        ))}
        {data ? (
          <View className="border-t border-border pt-4 gap-2">
            <Isian label="Urutan di halaman Profil website" bantuan="Pengurus yayasan ditampilkan sebelum atau sesudah pendidik/guru.">
              <SimplePicker value={data.urutanProfil} options={[{ value: "pengurus", label: "Pengurus dulu, lalu pendidik" }, { value: "pendidik", label: "Pendidik dulu, lalu pengurus" }]} onChange={(v) => void ubahUrutanProfil(v)} />
            </Isian>
          </View>
        ) : null}
        {data ? (
          <View className="border-t border-border pt-4 gap-2">
            <Isian label="Nomor bawaan" bantuan="Dipakai bila katalog belum punya nomor sendiri dan di halaman PSB lintas katalog."><Kolom value={bawaan} onChangeText={setBawaan} maxLength={25} keyboardType="phone-pad" /></Isian>
            <View className="flex-row"><Button size="sm" variant="outline" disabled={sibuk !== null || bawaan === data.bawaan} onPress={() => void simpanBawaan()}>Simpan nomor bawaan</Button></View>
          </View>
        ) : null}
        {pesan ? <Text className={`text-sm ${pesan.ok ? "text-green-700" : "text-red-600"}`}>{pesan.t}</Text> : null}
      </View>
    </Card>
  );
}
