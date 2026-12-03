// Atur Menu (2026-12-03) - padanan native dari webview AturMenu.tsx (JAGA KEDUANYA SEJAJAR): tekan-tahan lalu geser ikon; jatuhkan di tengah ikon lain =
// folder baru, di tepi = urutkan, di area folder = pindah, di Beranda = pintasan (maks 8). Ketuk ikon = pilihan yang sama sebagai tombol. Tombol Default.
// Seret memakai PanResponder di akar: setelah tekan-tahan, gerakan jari diambil alih dari ikon/ScrollView.
// Mulus di HP lama: ikon bayangan digerakkan lewat Animated (tanpa menggambar ulang React), React hanya diperbarui saat sasaran berganti, ikon dimemo.
import React, { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView, Switch, TextInput, Modal, PanResponder, Vibration, Animated } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, ChevronDown, ChevronUp, FolderPlus, Home, Minus, RotateCcw, Check } from "lucide-react-native";
import { IkonMenu, type MenuCategory, type QuickMenuItem } from "./QuickMenuGrid";
import { useThemeColors } from "../context/ThemeContext";
import {
  MAKS_BERANDA, MAKS_NAMA, gabungJadiKategori, gantiNama, geserKategori, kategoriBaru, kategoriDari, keluarkanBeranda, pindahItem, siapSimpan, susunanBawaan, taruhBeranda,
  type Susunan,
} from "../utils/susunanMenu";

/** Elemen native yang bisa diukur posisinya. Dipakai `measure` (pageX/pageY) karena satu acuan dengan koordinat sentuhan (measureInWindow bisa bergeser setinggi status bar di Android). */
type Terukur = { measure: (cb: (x: number, y: number, w: number, h: number, pageX: number, pageY: number) => void) => void };
const BERANDA = "beranda";
const BARU = "folder-baru";
const TAHAN_MS = 180;

interface Kotak { x: number; y: number; w: number; h: number }
interface Sasaran { jenis: "gabung" | "sisip" | "wadah"; zona: string; label?: string; sesudah?: boolean }
export interface HasilAtur { susunan: Susunan | null; hideBeritaTerbaru: boolean; hideBeritaTerpopuler: boolean }

type DaftarUbin = React.MutableRefObject<Map<string, { view: Terukur; zona: string; label: string }>>;
interface PropUbin {
  item: QuickMenuItem; zona: string; diseret: boolean; tanda: "gabung" | "sebelum" | "sesudah" | null; warnaMinus: string; daftar: DaftarUbin;
  aksi: React.MutableRefObject<{
    mulai: (label: string, zona: string, x: number, y: number) => void;
    lepas: () => void;
    klik: (label: string, zona: string) => void;
    keluarkan: (label: string) => void;
  }>;
}

/** Satu ikon. Dimemo: saat menyeret hanya ikon yang tandanya berubah yang digambar ulang. */
const Ubin = React.memo(function Ubin({ item, zona, diseret, tanda, warnaMinus, daftar, aksi }: PropUbin) {
  const label = item.label;
  const kunci = `${zona}|${label}`;
  return (
    <View ref={(v) => { if (v) daftar.current.set(kunci, { view: v as unknown as Terukur, zona, label }); else daftar.current.delete(kunci); }} collapsable={false} style={{ width: "25%", padding: 4 }}>
      {tanda === "sebelum" || tanda === "sesudah" ? <View className="absolute top-2 bottom-2 w-1 rounded-full bg-primary" style={tanda === "sesudah" ? { right: 0 } : { left: 0 }} /> : null}
      <Pressable
        delayLongPress={TAHAN_MS}
        onLongPress={(e) => aksi.current.mulai(label, zona, e.nativeEvent.pageX, e.nativeEvent.pageY)}
        onPressOut={() => aksi.current.lepas()}
        onPress={() => aksi.current.klik(label, zona)}
        accessibilityLabel={`${label}. Ketuk untuk pilihan, tahan lalu geser untuk memindahkan`}
        className={`items-center rounded-2xl border py-2 ${tanda === "gabung" ? "border-primary bg-primary/15" : "border-border bg-card"}`}
        style={{ opacity: diseret ? 0.3 : 1, transform: [{ scale: tanda === "gabung" ? 1.06 : 1 }] }}
      >
        <IkonMenu item={item} ukuran={50} />
        <Text numberOfLines={2} className="mt-1 text-center text-[10.5px] font-medium text-foreground px-0.5">{label}</Text>
      </Pressable>
      {zona === BERANDA ? (
        <Pressable onPress={() => aksi.current.keluarkan(label)} hitSlop={8} accessibilityLabel={`Keluarkan ${label} dari Beranda`}
          className="absolute top-0 left-0 h-6 w-6 rounded-full bg-muted border border-border items-center justify-center">
          <Minus size={13} color={warnaMinus} />
        </Pressable>
      ) : null}
    </View>
  );
});

export function AturMenu({ categories, awal, hasBerita, hideTerbaru, hideTerpopuler, onBatal, onSimpan }: {
  categories: MenuCategory[]; awal: Susunan; hasBerita: boolean; hideTerbaru: boolean; hideTerpopuler: boolean;
  onBatal: () => void; onSimpan: (h: HasilAtur) => Promise<boolean>;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const peta = new Map<string, QuickMenuItem>(categories.flatMap((c) => c.items).map((i) => [i.label, i]));
  const tersedia = new Set(peta.keys());
  const [s, setS] = useState<Susunan>(awal);
  const [bawaan, setBawaan] = useState(false);
  const [terbaru, setTerbaru] = useState(!hideTerbaru);
  const [terpopuler, setTerpopuler] = useState(!hideTerpopuler);
  const [seret, setSeret] = useState<{ label: string; dari: string } | null>(null);
  const hantu = useRef(new Animated.ValueXY()).current;
  const [sasaran, setSasaran] = useState<Sasaran | null>(null);
  const [pilih, setPilih] = useState<{ label: string; dari: string } | null>(null);
  const [namai, setNamai] = useState<string | null>(null);
  const [pesan, setPesan] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);
  const sRef = useRef(s);
  sRef.current = s;
  const nomor = useRef(0);
  const idBaru = () => `f${Date.now().toString(36)}${nomor.current++}`;

  const ubah = (baru: Susunan) => {
    if (baru === sRef.current) return false;
    sRef.current = baru;
    setS(baru);
    setBawaan(false);
    return true;
  };

  useEffect(() => {
    if (!pesan) return;
    const t = setTimeout(() => setPesan(""), 3000);
    return () => clearTimeout(t);
  }, [pesan]);

  const keBeranda = (label: string, sebelum?: string | null) => {
    const kini = sRef.current;
    const baru = taruhBeranda(kini, label, tersedia, sebelum);
    if (baru === kini && !kini.beranda.includes(label)) setPesan(`Beranda sudah penuh (${MAKS_BERANDA} menu). Keluarkan salah satu dulu.`);
    ubah(baru);
  };

  const terapkan = (d: { label: string; dari: string }, t: Sasaran) => {
    const kini = sRef.current;
    const daftar = t.zona === BERANDA ? kini.beranda : kini.kategori.find((k) => k.id === t.zona)?.item ?? [];
    const tanpa = daftar.filter((l) => l !== d.label);
    const sebelum = t.jenis === "sisip" && t.label ? (t.sesudah ? tanpa[tanpa.indexOf(t.label) + 1] ?? null : t.label) : null;
    if (t.zona === BERANDA) { keBeranda(d.label, sebelum); return; }
    const dasar = d.dari === BERANDA ? keluarkanBeranda(kini, d.label) : kini;
    if (t.zona === BARU) { const id = idBaru(); if (ubah(kategoriBaru(dasar, d.label, id))) setNamai(id); else ubah(dasar); return; }
    if (t.jenis === "gabung" && t.label) {
      const id = idBaru();
      const hasil = gabungJadiKategori(dasar, d.label, t.label, id);
      if (hasil !== dasar) { ubah(hasil); setNamai(id); }
      else ubah(pindahItem(dasar, d.label, t.zona, t.label));
      return;
    }
    ubah(pindahItem(dasar, d.label, t.zona, sebelum));
  };

  // ---------------- seret ----------------
  const akar = useRef<Terukur | null>(null);
  const gulir = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const posisiGulir = useRef(0);
  const ubinRef = useRef(new Map<string, { view: Terukur; zona: string; label: string }>());
  const wadahRef = useRef(new Map<string, Terukur>());
  const kotakUbin = useRef<{ zona: string; label: string; k: Kotak }[]>([]);
  const kotakWadah = useRef<{ zona: string; k: Kotak }[]>([]);
  const asalAkar = useRef({ x: 0, y: 0, h: 0 });
  const gulirAwal = useRef(0);
  const aktif = useRef<{ label: string; dari: string; x: number; y: number; diambil: boolean } | null>(null);
  const sasaranRef = useRef<Sasaran | null>(null);
  const timerGulir = useRef<ReturnType<typeof setInterval> | null>(null);
  const terapkanRef = useRef(terapkan);
  terapkanRef.current = terapkan;

  const ukur = () => {
    akar.current?.measure((_x, _y, _w, h, x, y) => { asalAkar.current = { x, y, h }; });
    kotakUbin.current = [];
    kotakWadah.current = [];
    ubinRef.current.forEach((u) => u.view.measure((_x, _y, w, h, x, y) => { kotakUbin.current.push({ zona: u.zona, label: u.label, k: { x, y, w, h } }); }));
    wadahRef.current.forEach((v, zona) => v.measure((_x, _y, w, h, x, y) => { kotakWadah.current.push({ zona, k: { x, y, w, h } }); }));
  };

  const cari = (px: number, py: number, label: string): Sasaran | null => {
    const geser = posisiGulir.current - gulirAwal.current; // kotak diukur saat seret mulai
    const y = py + geser;
    const dalam = (k: Kotak) => px >= k.x && px <= k.x + k.w && y >= k.y && y <= k.y + k.h;
    const wadah = kotakWadah.current.find((w) => dalam(w.k));
    if (!wadah) return null;
    const ubin = kotakUbin.current.find((u) => u.zona === wadah.zona && u.label !== label && dalam(u.k));
    if (ubin) {
      const rx = (px - ubin.k.x) / ubin.k.w;
      if (wadah.zona !== BERANDA && rx > 0.24 && rx < 0.76) return { jenis: "gabung", zona: wadah.zona, label: ubin.label };
      return { jenis: "sisip", zona: wadah.zona, label: ubin.label, sesudah: rx >= 0.5 };
    }
    return { jenis: "wadah", zona: wadah.zona };
  };

  const geserHantu = (x: number, y: number) => hantu.setValue({ x: x - asalAkar.current.x - 32, y: y - asalAkar.current.y - 32 });

  const perbarui = () => {
    const a = aktif.current;
    if (!a) return;
    geserHantu(a.x, a.y);
    const t = cari(a.x, a.y, a.label);
    const lama = sasaranRef.current;
    if (lama?.jenis === t?.jenis && lama?.zona === t?.zona && lama?.label === t?.label && lama?.sesudah === t?.sesudah) return;
    sasaranRef.current = t;
    setSasaran(t);
  };

  const akhiri = (jatuhkan: boolean) => {
    const a = aktif.current;
    if (!a) return;
    if (timerGulir.current) clearInterval(timerGulir.current);
    timerGulir.current = null;
    aktif.current = null;
    if (jatuhkan && sasaranRef.current) terapkanRef.current({ label: a.label, dari: a.dari }, sasaranRef.current);
    sasaranRef.current = null;
    setSeret(null);
    setSasaran(null);
  };
  useEffect(() => () => { if (timerGulir.current) clearInterval(timerGulir.current); }, []);

  const mulai = (label: string, dari: string, x: number, y: number) => {
    aktif.current = { label, dari, x, y, diambil: false };
    gulirAwal.current = posisiGulir.current;
    ukur();
    Vibration.vibrate(20);
    geserHantu(x, y);
    setSeret({ label, dari });
    // Gulir otomatis bila ikon dibawa ke tepi atas/bawah.
    timerGulir.current = setInterval(() => {
      const a = aktif.current;
      if (!a || !a.diambil) return;
      const atas = asalAkar.current.y, bawah = atas + asalAkar.current.h;
      // Makin dekat tepi makin cepat.
      const keAtas = atas + 140 - a.y, keBawah = a.y - (bawah - 170);
      const langkah = keAtas > 0 ? -Math.min(18, 3 + keAtas / 8) : keBawah > 0 ? Math.min(18, 3 + keBawah / 8) : 0;
      if (langkah === 0) return;
      const tujuan = Math.max(0, posisiGulir.current + langkah);
      gulir.current?.scrollTo({ y: tujuan, animated: false });
      perbarui();
    }, 16);
  };

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: () => aktif.current !== null,
    onPanResponderGrant: () => { if (aktif.current) aktif.current.diambil = true; },
    onPanResponderMove: (e) => {
      const a = aktif.current;
      if (!a) return;
      a.x = e.nativeEvent.pageX;
      a.y = e.nativeEvent.pageY;
      perbarui();
    },
    onPanResponderRelease: () => akhiri(true),
    onPanResponderTerminate: () => akhiri(false),
    onPanResponderTerminationRequest: () => false,
  })).current;

  const aksi = useRef<PropUbin["aksi"]["current"]>(null!);
  aksi.current = {
    mulai,
    // Dilepas tanpa digeser: batalkan. (Bila gerakan sudah diambil alih PanResponder, `diambil` = true dan ini diabaikan.)
    lepas: () => { setTimeout(() => { if (aktif.current && !aktif.current.diambil) akhiri(false); }, 0); },
    klik: (label, zona) => setPilih({ label, dari: zona }),
    keluarkan: (label) => { ubah(keluarkanBeranda(sRef.current, label)); },
  };

  const ubin = (label: string, zona: string) => {
    const item = peta.get(label);
    if (!item) return null;
    const t = sasaran && sasaran.label === label && sasaran.zona === zona ? sasaran : null;
    return (
      <Ubin key={label} item={item} zona={zona} aksi={aksi} daftar={ubinRef} warnaMinus={colors.foreground} diseret={seret?.label === label && seret.dari === zona}
        tanda={t?.jenis === "gabung" ? "gabung" : t?.jenis === "sisip" ? (t.sesudah ? "sesudah" : "sebelum") : null} />
    );
  };

  const wadah = (zona: string, isi: React.ReactNode, kelas = "") => (
    <View ref={(v) => { if (v) wadahRef.current.set(zona, v as unknown as Terukur); else wadahRef.current.delete(zona); }} collapsable={false}
      className={`rounded-2xl border p-2 ${sasaran?.zona === zona ? "border-primary bg-primary/5" : "border-border"} ${kelas}`}>
      {isi}
    </View>
  );

  const diBeranda = s.beranda.filter((l) => tersedia.has(l));
  const kategoriTampil = s.kategori.map((k, i) => ({ k, i, item: k.item.filter((l) => tersedia.has(l)) })).filter((x) => x.item.length > 0);
  const asal = pilih ? kategoriDari(s, pilih.label) : undefined;
  const itemSeret = seret ? peta.get(seret.label) : undefined;

  const simpan = async () => {
    setMenyimpan(true);
    const ok = await onSimpan({ susunan: bawaan ? null : siapSimpan(s), hideBeritaTerbaru: !terbaru, hideBeritaTerpopuler: !terpopuler });
    if (!ok) { setMenyimpan(false); setPesan("Gagal menyimpan. Periksa koneksi lalu coba lagi."); }
  };

  const pulihkan = () => {
    const awalan = susunanBawaan(categories.map((c) => ({ title: c.title, item: c.items.map((i) => i.label) })));
    sRef.current = awalan;
    setS(awalan);
    setBawaan(true);
    setTerbaru(true);
    setTerpopuler(true);
    setPesan("Susunan asli dikembalikan. Tekan Simpan untuk memakainya.");
  };

  return (
    <View ref={(v) => { akar.current = v as unknown as Terukur | null; }} collapsable={false} className="flex-1 bg-background" {...pan.panHandlers}>
      <ScrollView ref={gulir} className="flex-1 px-4 pt-14" scrollEnabled={!seret} scrollEventThrottle={16} keyboardShouldPersistTaps="handled"
        onScroll={(e) => { posisiGulir.current = e.nativeEvent.contentOffset.y; }} contentContainerStyle={{ paddingBottom: insets.bottom + 160, gap: 12 }}>
        <View className="flex-row items-center gap-2 -ml-1">
          <Pressable onPress={onBatal} accessibilityLabel="Batal" className="p-1.5 rounded-full"><ArrowLeft size={18} color={colors.foreground} /></Pressable>
          <Text className="flex-1 text-base font-bold text-foreground">Atur Menu</Text>
          <Pressable onPress={pulihkan} className="flex-row items-center gap-1.5 rounded-lg border border-border px-3 py-2">
            <RotateCcw size={14} color={colors.primary} /><Text className="text-xs font-medium text-primary">Default</Text>
          </Pressable>
        </View>
        <Text className="text-xs text-muted-foreground">Tahan lalu geser ikon untuk memindahkan. Jatuhkan di atas ikon lain untuk membuat folder. Ketuk ikon untuk pilihan lain. Ketuk nama folder untuk menggantinya.</Text>

        {wadah(BERANDA, (
          <>
            <View className="flex-row items-center gap-1.5 px-1 pb-1">
              <Home size={15} color={colors.primary} />
              <Text className="flex-1 text-sm font-bold text-foreground">Beranda</Text>
              <Text className="text-xs text-muted-foreground">{diBeranda.length}/{MAKS_BERANDA}</Text>
            </View>
            <View className="flex-row flex-wrap" style={{ minHeight: 92 }}>
              {diBeranda.map((l) => ubin(l, BERANDA))}
              {diBeranda.length === 0 ? <Text className="w-full text-center text-xs text-muted-foreground py-6">Seret menu ke sini untuk menampilkannya di Beranda.</Text> : null}
            </View>
          </>
        ))}

        {kategoriTampil.map(({ k, i, item }) => (
          <React.Fragment key={k.id}>
            {wadah(k.id, (
              <>
                <View className="flex-row items-center gap-1 px-1 pb-1">
                  {namai === k.id ? (
                    <TextInput autoFocus selectTextOnFocus value={k.nama} maxLength={MAKS_NAMA} accessibilityLabel="Nama folder" returnKeyType="done"
                      onChangeText={(v) => ubah(gantiNama(sRef.current, k.id, v))} onBlur={() => setNamai(null)} onSubmitEditing={() => setNamai(null)}
                      className="flex-1 rounded-lg border border-primary px-2 py-1 text-sm font-bold text-foreground" />
                  ) : (
                    <Pressable onPress={() => setNamai(k.id)} className="flex-1 py-1">
                      <Text numberOfLines={1} className="text-sm font-bold text-foreground underline">{k.nama || "Folder"}</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={() => ubah(geserKategori(sRef.current, k.id, -1))} disabled={i === 0} accessibilityLabel={`Naikkan ${k.nama}`} className="p-1.5" style={{ opacity: i === 0 ? 0.3 : 1 }}><ChevronUp size={16} color={colors.mutedForeground} /></Pressable>
                  <Pressable onPress={() => ubah(geserKategori(sRef.current, k.id, 1))} disabled={i === s.kategori.length - 1} accessibilityLabel={`Turunkan ${k.nama}`} className="p-1.5" style={{ opacity: i === s.kategori.length - 1 ? 0.3 : 1 }}><ChevronDown size={16} color={colors.mutedForeground} /></Pressable>
                </View>
                <View className="flex-row flex-wrap">{item.map((l) => ubin(l, k.id))}</View>
              </>
            ))}
          </React.Fragment>
        ))}

        {wadah(BARU, (
          <View className="flex-row items-center justify-center gap-2 py-4">
            <FolderPlus size={16} color={colors.mutedForeground} /><Text className="text-xs text-muted-foreground">Seret ke sini untuk folder baru</Text>
          </View>
        ), "border-dashed")}

        {hasBerita ? (
          <View className="rounded-xl border border-border bg-card p-3 gap-2">
            <Text className="text-xs font-semibold text-foreground">Berita di Beranda</Text>
            <View className="flex-row items-center justify-between">
              <Text className="text-sm text-foreground">Berita Terbaru</Text>
              <Switch value={terbaru} onValueChange={setTerbaru} trackColor={{ true: colors.primary }} />
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-sm text-foreground">Berita Terpopuler</Text>
              <Switch value={terpopuler} onValueChange={setTerpopuler} trackColor={{ true: colors.primary }} />
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View className="absolute left-0 right-0 bottom-0 p-4 bg-background border-t border-border" style={{ paddingBottom: insets.bottom + 56 }}>
        {pesan ? <Text className="mb-2 rounded-lg bg-foreground text-background text-xs px-3 py-2 text-center">{pesan}</Text> : null}
        <Pressable onPress={() => void simpan()} disabled={menyimpan} className="flex-row items-center justify-center gap-1.5 rounded-xl bg-primary py-3" style={{ opacity: menyimpan ? 0.6 : 1 }}>
          <Check size={16} color={colors.primaryForeground} />
          <Text className="text-sm font-semibold" style={{ color: colors.primaryForeground }}>{menyimpan ? "Menyimpan..." : "Simpan"}</Text>
        </Pressable>
      </View>

      {seret && itemSeret ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, elevation: 12, zIndex: 20, transform: [{ translateX: hantu.x }, { translateY: hantu.y }, { scale: 1.12 }] }}>
          <IkonMenu item={itemSeret} ukuran={64} />
        </Animated.View>
      ) : null}

      <Modal visible={!!pilih} transparent animationType="fade" onRequestClose={() => setPilih(null)}>
        <Pressable className="flex-1 justify-end" style={{ backgroundColor: "rgba(0,0,0,0.5)" }} onPress={() => setPilih(null)}>
          <Pressable onPress={() => {}} className="rounded-t-3xl bg-card border border-border p-4" style={{ maxHeight: "75%", paddingBottom: insets.bottom + 24 }}>
            {pilih ? (
              <ScrollView>
                <Text className="text-sm font-bold text-foreground pb-2">{pilih.label}</Text>
                <Pressable className="py-3" onPress={() => { if (s.beranda.includes(pilih.label)) ubah(keluarkanBeranda(sRef.current, pilih.label)); else keBeranda(pilih.label); setPilih(null); }}>
                  <Text className="text-sm text-foreground">{s.beranda.includes(pilih.label) ? "Keluarkan dari Beranda" : "Tampilkan di Beranda"}</Text>
                </Pressable>
                <Text className="text-xs text-muted-foreground pt-2">Pindah ke folder</Text>
                {s.kategori.filter((k) => k.id !== asal?.id && k.item.some((l) => tersedia.has(l))).map((k) => (
                  <Pressable key={k.id} className="py-3" onPress={() => { ubah(pindahItem(sRef.current, pilih.label, k.id)); setPilih(null); }}>
                    <Text className="text-sm text-foreground">{k.nama || "Folder"}</Text>
                  </Pressable>
                ))}
                <Pressable className="flex-row items-center gap-2 py-3" onPress={() => { const id = idBaru(); if (ubah(kategoriBaru(sRef.current, pilih.label, id))) setNamai(id); setPilih(null); }}>
                  <FolderPlus size={15} color={colors.primary} /><Text className="text-sm font-medium text-primary">Folder baru</Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
