import React, { useLayoutEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Pressable, Image, Modal } from "react-native";
import { AlertCircle, Minus, Plus, Shirt, ShoppingBag, X } from "lucide-react-native";
import { Card } from "../ui/Card";
import { ChildSwitcher } from "../ChildSwitcher";
import { api, resolveAvatarUrl } from "../../services/api";
import { segar } from "../../services/simpananData";
import { useAnakTerpilih } from "../../services/anakTerpilihService";
import { useThemeColors } from "../../context/ThemeContext";
import { formatRupiah } from "../../utils/keuanganFormat";
import {
  STATUS_SERAGAM, daftarKategori, daftarUkuran, jumlahBarang, kolomDetail, rentangHarga, saring, siapStok, tambahKeranjang, tanggalPanjang, totalHarga,
  type BarisKeranjang, type ProdukSeragam, type TokoSeragam,
} from "../../utils/seragam";

const WARNA_STATUS = {
  menunggu: { box: "bg-amber-100 dark:bg-amber-900/30", txt: "text-amber-700 dark:text-amber-300" },
  selesai: { box: "bg-green-100 dark:bg-green-900/30", txt: "text-green-700 dark:text-green-300" },
  batal: { box: "bg-muted", txt: "text-muted-foreground" },
  hangus: { box: "bg-red-100 dark:bg-red-900/30", txt: "text-red-700 dark:text-red-300" },
};

// Pembayaran belum tersambung rekening/QRIS/payment gateway: jangan menjanjikan pembayaran dari aplikasi.
const CATATAN_BAYAR = "Tagihan dibuat setelah fitting dan tampil di menu Pembayaran. Pembayaran di loket Keuangan; QR pembayaran belum tersedia.";

function Lembar({ judul, onTutup, children }: { judul: string; onTutup: () => void; children: React.ReactNode }) {
  const colors = useThemeColors();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onTutup}>
      <View className="flex-1 justify-end bg-black/60">
        <Pressable className="flex-1" accessibilityLabel="Tutup" onPress={onTutup} />
        <View className="rounded-t-2xl bg-card" style={{ maxHeight: "88%" }}>
          <View className="flex-row items-start justify-between px-4 pt-4 pb-2" style={{ gap: 12 }}>
            <Text className="text-base font-bold text-foreground flex-1">{judul}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Tutup" hitSlop={10} onPress={onTutup}><X size={20} color={colors.mutedForeground} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Foto({ p, tinggi, rasio }: { p: ProdukSeragam; tinggi?: number; rasio?: number }) {
  const colors = useThemeColors();
  const url = resolveAvatarUrl(p.foto);
  const gaya = { width: "100%" as const, height: tinggi, aspectRatio: rasio };
  return url
    ? <Image source={{ uri: url }} style={gaya} resizeMode="cover" accessibilityLabel={p.nama} />
    : <View className="items-center justify-center bg-muted" style={gaya}><Shirt size={40} color={colors.mutedForeground} /></View>;
}

function Chip({ aktif, teks, onPress }: { aktif: boolean; teks: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: aktif }} onPress={onPress}
      className={`rounded-full border px-3 py-1.5 ${aktif ? "bg-primary border-primary" : "bg-card border-border"}`}>
      <Text className={`text-xs font-medium ${aktif ? "text-primary-foreground" : "text-foreground"}`}>{teks}</Text>
    </Pressable>
  );
}

function BarisChip({ semua, pilihan, nilai, onPilih }: { semua: string; pilihan: string[]; nilai: string | null; onPilih: (v: string | null) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
      <Chip aktif={!nilai} teks={semua} onPress={() => onPilih(null)} />
      {pilihan.map((v) => <Chip key={v} aktif={nilai === v} teks={v} onPress={() => onPilih(v)} />)}
    </ScrollView>
  );
}

function Tombol({ teks, onPress, mati }: { teks: string; onPress: () => void; mati?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={mati} onPress={onPress} className={`items-center rounded-xl bg-primary py-3 ${mati ? "opacity-50" : ""}`}>
      <Text className="text-sm font-semibold text-primary-foreground">{teks}</Text>
    </Pressable>
  );
}

function DetailProduk({ p, maksBarang, onTambah, onTutup }: { p: ProdukSeragam; maksBarang: number; onTambah: (b: BarisKeranjang) => void; onTutup: () => void }) {
  const colors = useThemeColors();
  const [kode, setKode] = useState<string | null>(null);
  const [jumlah, setJumlah] = useState(1);
  const u = p.ukuran.find((x) => x.kode === kode) ?? null;
  const kolom = kolomDetail(p);
  const maks = u ? Math.min(u.tersedia, maksBarang) : 1;
  return (
    <Lembar judul={p.nama} onTutup={onTutup}>
      <View className="rounded-xl overflow-hidden"><Foto p={p} tinggi={208} /></View>
      <Text className="text-xs text-muted-foreground mt-2">{p.kategori}</Text>
      <Text className="text-lg font-bold text-foreground">{u ? formatRupiah(u.harga) : rentangHarga(p, formatRupiah)}</Text>
      {p.deskripsi ? <Text className="text-sm text-muted-foreground mt-1">{p.deskripsi}</Text> : null}

      <Text className="text-sm font-semibold text-foreground mt-4 mb-2">Pilih ukuran</Text>
      <View className="flex-row flex-wrap" style={{ gap: 8 }}>
        {p.ukuran.map((x) => (
          <Pressable key={x.kode} accessibilityRole="button" accessibilityState={{ selected: kode === x.kode, disabled: x.tersedia < 1 }} disabled={x.tersedia < 1}
            onPress={() => { setKode(x.kode); setJumlah(1); }}
            className={`items-center rounded-lg border px-3 py-1.5 ${kode === x.kode ? "bg-primary border-primary" : "bg-card border-border"} ${x.tersedia < 1 ? "opacity-40" : ""}`}
            style={{ minWidth: 64 }}>
            <Text className={`text-sm font-bold ${kode === x.kode ? "text-primary-foreground" : "text-foreground"}`}>{x.label}</Text>
            <Text className={`text-[10px] ${kode === x.kode ? "text-primary-foreground" : "text-muted-foreground"}`}>{x.tersedia > 0 ? `stok ${x.tersedia}` : "habis"}</Text>
          </Pressable>
        ))}
      </View>

      {kolom.length > 0 && (
        <View className="mt-4">
          <Text className="text-sm font-semibold text-foreground mb-1">Ukuran dalam cm</Text>
          <View className="flex-row py-1">
            <Text className="text-xs text-muted-foreground" style={{ width: 56 }}>Ukuran</Text>
            {kolom.map((k) => <Text key={k} className="text-xs text-muted-foreground text-right flex-1">{k}</Text>)}
          </View>
          {p.ukuran.map((x) => (
            <View key={x.kode} className={`flex-row border-t border-border py-1.5 ${kode === x.kode ? "bg-primary/10" : ""}`}>
              <Text className="text-xs font-bold text-foreground" style={{ width: 56 }}>{x.label}</Text>
              {kolom.map((k) => <Text key={k} className="text-xs text-foreground text-right flex-1">{x.detail.find((d) => d.nama === k)?.cm ?? "-"}</Text>)}
            </View>
          ))}
        </View>
      )}

      <View className="flex-row items-center mt-4" style={{ gap: 12 }}>
        <View className="flex-row items-center rounded-xl border border-border">
          <Pressable accessibilityLabel="Kurangi" disabled={jumlah <= 1} onPress={() => setJumlah((n) => n - 1)} className={`p-3 ${jumlah <= 1 ? "opacity-40" : ""}`}><Minus size={14} color={colors.foreground} /></Pressable>
          <Text className="text-sm font-semibold text-foreground text-center" style={{ width: 24 }}>{jumlah}</Text>
          <Pressable accessibilityLabel="Tambah" disabled={!u || jumlah >= maks} onPress={() => setJumlah((n) => n + 1)} className={`p-3 ${!u || jumlah >= maks ? "opacity-40" : ""}`}><Plus size={14} color={colors.foreground} /></Pressable>
        </View>
        <View className="flex-1">
          <Tombol teks={u ? "Masukkan keranjang" : "Pilih ukuran dulu"} mati={!u}
            onPress={() => { if (u) { onTambah({ ukuran: u.kode, namaProduk: p.nama, label: u.label, harga: u.harga, jumlah, maks: u.tersedia }); onTutup(); } }} />
        </View>
      </View>
    </Lembar>
  );
}

export function SeragamScreen() {
  const colors = useThemeColors();
  const pilihan = useAnakTerpilih();
  const [data, setData] = useState<TokoSeragam | null>(null);
  const [error, setError] = useState("");
  const [versi, setVersi] = useState(0);
  const [tab, setTab] = useState<"toko" | "pesanan">("toko");
  const [kategori, setKategori] = useState<string | null>(null);
  const [ukuran, setUkuran] = useState<string | null>(null);
  const [buka, setBuka] = useState<ProdukSeragam | null>(null);
  const [keranjang, setKeranjang] = useState<{ anak: number | null; baris: BarisKeranjang[] }>({ anak: null, baris: [] });
  const [periksa, setPeriksa] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [galatKirim, setGalatKirim] = useState("");
  const [berhasil, setBerhasil] = useState<{ kode: string; kedaluwarsaAt: string; instruksi: string } | null>(null);
  const [yakinBatal, setYakinBatal] = useState<string | null>(null);

  useLayoutEffect(() => {
    let batal = false;
    segar(`seragam:${pilihan ?? 0}`, () => api.seragamToko(pilihan ?? undefined), (res: any) => {
      if (batal) return;
      if (!res?.success) { setError(res?.message ?? "Gagal memuat seragam."); return; }
      setError("");
      setData(res.data);
    }).catch(() => { if (!batal) setError("Gagal memuat seragam. Periksa koneksi internet."); });
    return () => { batal = true; };
  }, [pilihan, versi]);

  if (!data) {
    return error ? (
      <View className="flex-1 bg-background p-4">
        <Card><View className="flex-row items-start gap-2.5"><AlertCircle size={16} color="#dc2626" /><Text className="text-sm text-foreground flex-1">{error}</Text></View></Card>
      </View>
    ) : <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;
  }

  const anakAktif = data.anak.find((a) => a.id === data.aktifId) ?? null;
  const baris = keranjang.anak === data.aktifId ? keranjang.baris : []; // keranjang tidak terbawa ke anak lain
  const ubahKeranjang = (b: BarisKeranjang[]) => { setKeranjang({ anak: data.aktifId, baris: b }); setGalatKirim(""); };
  const maksBarang = data.pengaturan?.maksBarang ?? 10;
  const menunggu = data.pesanan.filter((p) => p.status === "menunggu").length;
  const tampil = saring(data.produk, kategori, ukuran);
  const tutupBerhasil = () => { setBerhasil(null); setTab("pesanan"); };

  const kirim = async () => {
    if (mengirim || data.aktifId === null) return;
    setMengirim(true);
    setGalatKirim("");
    try {
      const res: any = await api.seragamPesan(data.aktifId, baris.map((b) => ({ ukuran: b.ukuran, jumlah: b.jumlah })));
      if (res?.success) { ubahKeranjang([]); setPeriksa(false); setBerhasil(res.data); }
      else setGalatKirim(res?.message ?? "Pesanan gagal dikirim.");
    } catch {
      setGalatKirim("Pesanan gagal dikirim. Periksa koneksi, lalu cek tab Pesanan Saya sebelum mencoba lagi.");
    }
    setMengirim(false);
    setVersi((v) => v + 1);
  };

  const batalkan = async (kode: string) => {
    setYakinBatal(null);
    try {
      const res: any = await api.seragamBatal(kode);
      if (!res?.success) setError(res?.message ?? "Pesanan gagal dibatalkan.");
    } catch { setError("Pesanan gagal dibatalkan. Periksa koneksi internet."); }
    setVersi((v) => v + 1);
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }}>
        <ChildSwitcher children={data.anak.map((a) => ({ id: a.id, nama: a.nama, kelas_nama: a.kelas }))} activeId={data.aktifId} onChange={() => { setBuka(null); setPeriksa(false); }} />
        {error ? <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text> : null}
        {data.demo ? <Text className="text-xs text-muted-foreground">Mode Demo: contoh tampilan, pesanan tidak disimpan.</Text> : null}

        <View className="flex-row rounded-xl bg-muted p-1" style={{ gap: 4 }}>
          {([["toko", "Daftar Seragam"], ["pesanan", menunggu > 0 ? `Pesanan Saya (${menunggu})` : "Pesanan Saya"]] as const).map(([id, teks]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} className={`flex-1 items-center rounded-lg py-2 ${tab === id ? "bg-card" : ""}`}>
              <Text className={`text-sm font-semibold ${tab === id ? "text-foreground" : "text-muted-foreground"}`}>{teks}</Text>
            </Pressable>
          ))}
        </View>

        {tab === "toko" && (!data.tersedia || data.produk.length === 0) && (
          <Card><Text className="text-sm text-muted-foreground">{data.anak.length === 0 ? "Akun ini belum tertaut ke data anak." : "Belum ada seragam yang ditawarkan. Silakan tanyakan ke bagian Keuangan."}</Text></Card>
        )}
        {tab === "toko" && data.tersedia && data.produk.length > 0 && (
          <>
            <View style={{ gap: 8 }}>
              <BarisChip semua="Semua jenis" pilihan={daftarKategori(data.produk)} nilai={kategori} onPilih={setKategori} />
              <BarisChip semua="Semua ukuran" pilihan={daftarUkuran(data.produk)} nilai={ukuran} onPilih={setUkuran} />
            </View>
            {tampil.length === 0 && <Card><Text className="text-sm text-muted-foreground">Tidak ada seragam yang cocok dengan saringan.</Text></Card>}
            <View className="flex-row flex-wrap justify-between" style={{ rowGap: 12 }}>
              {tampil.map((p) => {
                const ready = siapStok(p, ukuran);
                const warna = ready ? WARNA_STATUS.selesai : WARNA_STATUS.hangus;
                return (
                  <Pressable key={p.kode} accessibilityRole="button" onPress={() => setBuka(p)} className="rounded-2xl border border-border bg-card overflow-hidden" style={{ width: "48.5%" }}>
                    <View>
                      <Foto p={p} rasio={1} />
                      {!ready && (
                        <View className="absolute inset-0 items-center justify-center bg-black/55">
                          <View className="rounded-full bg-black/70 px-3 py-1.5"><Text className="text-xs font-bold text-white">{ukuran ? `Ukuran ${ukuran} habis` : "Stok habis"}</Text></View>
                        </View>
                      )}
                    </View>
                    <View className="p-2.5">
                      <Text className="text-sm font-semibold text-foreground" numberOfLines={2}>{p.nama}</Text>
                      <Text className="text-xs font-bold text-primary mt-0.5">{rentangHarga(p, formatRupiah)}</Text>
                      <View className={`self-start rounded-full px-2 py-0.5 mt-1.5 ${warna.box}`}><Text className={`text-[10px] font-semibold ${warna.txt}`}>{ready ? "Ready stok" : "Tidak tersedia"}</Text></View>
                      <Text className="text-[11px] text-muted-foreground mt-1" numberOfLines={1}>Ukuran {p.ukuran.map((u) => u.label).join(", ")}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {tab === "pesanan" && data.pesanan.length === 0 && (
          <Card><Text className="text-sm text-muted-foreground">Belum ada pesanan{anakAktif ? ` untuk ${anakAktif.nama}` : ""}.</Text></Card>
        )}
        {tab === "pesanan" && data.pesanan.map((p) => (
          <Card key={p.kode}>
            <View className="flex-row items-start justify-between" style={{ gap: 12 }}>
              <Text selectable className="text-base font-bold text-foreground" style={{ letterSpacing: 1 }}>{p.kode}</Text>
              <View className={`rounded-full px-2 py-1 ${WARNA_STATUS[p.status].box}`}><Text className={`text-[10px] font-semibold ${WARNA_STATUS[p.status].txt}`}>{STATUS_SERAGAM[p.status]}</Text></View>
            </View>
            <View className="mt-2">
              {p.items.map((i, n) => <Text key={n} className="text-xs text-foreground">{i.jumlah}x {i.namaProduk} · ukuran {i.ukuran} · {formatRupiah(i.harga)}</Text>)}
            </View>
            <Text className="text-xs text-muted-foreground mt-2">Total {formatRupiah(totalHarga(p.items))}</Text>
            {p.status === "menunggu" && (
              <>
                <Text className="text-xs text-amber-700 dark:text-amber-300 mt-1">Datang paling lambat {tanggalPanjang(p.kedaluwarsaAt)}. Sebutkan kode di atas.</Text>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => (yakinBatal === p.kode ? batalkan(p.kode) : setYakinBatal(p.kode))} className="mt-2 self-start">
                  <Text className="text-xs font-semibold text-red-600 dark:text-red-400">{yakinBatal === p.kode ? "Tekan sekali lagi untuk membatalkan" : "Batalkan pesanan"}</Text>
                </Pressable>
              </>
            )}
            {p.status === "selesai" && <Text className="text-xs text-muted-foreground mt-1">{CATATAN_BAYAR}</Text>}
          </Card>
        ))}
      </ScrollView>

      {tab === "toko" && baris.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => setPeriksa(true)} className="mx-4 mb-4 flex-row items-center justify-between rounded-2xl bg-primary px-4 py-3">
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <ShoppingBag size={18} color="#ffffff" />
            <Text className="text-sm font-semibold text-primary-foreground">{jumlahBarang(baris)} barang · {formatRupiah(totalHarga(baris))}</Text>
          </View>
          <Text className="text-sm font-semibold text-primary-foreground">Lihat & pesan</Text>
        </Pressable>
      )}

      {buka && <DetailProduk p={buka} maksBarang={maksBarang} onTambah={(b) => ubahKeranjang(tambahKeranjang(baris, b, maksBarang))} onTutup={() => setBuka(null)} />}

      {periksa && baris.length > 0 && (
        <Lembar judul={`Pesanan untuk ${anakAktif?.nama ?? "anak"}`} onTutup={() => setPeriksa(false)}>
          <View style={{ gap: 8 }}>
            {baris.map((b) => (
              <View key={b.ukuran} className="flex-row items-start justify-between" style={{ gap: 12 }}>
                <View className="flex-1">
                  <Text className="text-sm text-foreground">{b.jumlah}x {b.namaProduk} · ukuran {b.label}</Text>
                  <Text className="text-xs text-muted-foreground">{formatRupiah(b.harga * b.jumlah)}</Text>
                </View>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => ubahKeranjang(baris.filter((x) => x.ukuran !== b.ukuran))}>
                  <Text className="text-xs font-semibold text-red-600 dark:text-red-400">Hapus</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <Text className="text-sm font-bold text-foreground mt-3">Perkiraan total {formatRupiah(totalHarga(baris))}</Text>
          <Text className="text-xs text-muted-foreground mt-2">Maksimal {maksBarang} barang. Setelah memesan, datang ke sekolah dalam {data.pengaturan?.masaHari} hari kerja; bila tidak, pesanan hangus. Ukuran masih bisa diganti saat fitting.</Text>
          <Text className="text-xs text-muted-foreground mt-1 mb-3">{CATATAN_BAYAR}</Text>
          {galatKirim ? <Text className="text-xs text-red-600 dark:text-red-400 mb-2">{galatKirim}</Text> : null}
          <Tombol teks={mengirim ? "Mengirim..." : "Pesan sekarang"} mati={mengirim} onPress={kirim} />
        </Lembar>
      )}

      {berhasil && (
        <Lembar judul="Pesanan tercatat" onTutup={tutupBerhasil}>
          <Text className="text-xs text-muted-foreground">Kode pesanan</Text>
          <Text selectable className="text-3xl font-bold text-foreground" style={{ letterSpacing: 3 }}>{berhasil.kode}</Text>
          <Text className="text-sm text-foreground mt-3">Datang ke sekolah paling lambat <Text className="font-bold">{tanggalPanjang(berhasil.kedaluwarsaAt)}</Text> dan sebutkan kode ini.</Text>
          {berhasil.instruksi ? <Text className="text-sm text-muted-foreground mt-2">{berhasil.instruksi}</Text> : null}
          <Text className="text-xs text-muted-foreground mt-2 mb-4">{CATATAN_BAYAR}</Text>
          <Tombol teks="Mengerti" onPress={tutupBerhasil} />
        </Lembar>
      )}
    </View>
  );
}
