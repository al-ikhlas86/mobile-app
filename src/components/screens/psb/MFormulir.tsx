import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { View, Text, Switch, Pressable } from "react-native";
import { Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react-native";
import { Button } from "../../ui/Button";
import { SimplePicker } from "../../ui/SimplePicker";
import { api } from "../../../services/api";
import { useThemeColors } from "../../../context/ThemeContext";
import { Isian, Kolom, TIPE_LABEL, adaPendaftar, type FieldForm, type GelombangDetail, type Res } from "./mShared";

// Form builder (HP): padanan TabFormulir web. Dua kolom sistem selalu ada; setelah ada pendaftar struktur dikunci sebagian oleh server.
const slug = (label: string) => label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^[^a-z]+/, "").slice(0, 30) || "kolom";
const kunciBaru = (label: string, dipakai: Set<string>) => { const d = slug(label); let k = d; let n = 2; while (dipakai.has(k) || k.length < 2) { k = `${d}_${n}`; n += 1; } return k; };

// uid keeps a row's identity while it is renamed or moved; the option text lives on the row so it moves with it.
interface Baris extends FieldForm { uid: number; opsiTeks: string }
let nomorUid = 0;
const keBaris = (f: FieldForm, uid?: number): Baris => ({ ...f, uid: uid ?? ++nomorUid, opsiTeks: (f.opsi ?? []).join("\n") });
type Ubah = (uid: number, patch: Partial<Baris>) => void;

// A closed row is only text: building every editor at once (inputs, pickers, switches, icons) made long forms stutter.
const RingkasKolom = React.memo(function RingkasKolom({ baris, nomor, onBuka }: { baris: Baris; nomor: number; onBuka: (uid: number) => void }) {
  const info = [TIPE_LABEL[baris.tipe] ?? baris.tipe, baris.wajib ? "Wajib" : null, baris.sistem ? "Kolom sistem" : null, baris.bagian || null].filter(Boolean).join(" · ");
  return (
    <Pressable onPress={() => onBuka(baris.uid)} accessibilityRole="button" className="flex-row items-center gap-3 border-b border-border px-4 py-3 active:bg-muted">
      <Text className="w-6 text-xs text-muted-foreground">{nomor}</Text>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-foreground" numberOfLines={2}>{baris.label || "(judul belum diisi)"}</Text>
        <Text className="text-xs text-muted-foreground" numberOfLines={1}>{info}</Text>
      </View>
      <Text className="text-xs font-semibold text-primary">Ubah</Text>
    </Pressable>
  );
});

const EditorKolom = React.memo(function EditorKolom({ baris: f, nomor, pertama, terakhir, terkunci, wajibTerkunci, onUbah, onPindah, onHapus, onTutup }: {
  baris: Baris; nomor: number; pertama: boolean; terakhir: boolean; terkunci: boolean; wajibTerkunci: boolean;
  onUbah: Ubah; onPindah: (uid: number, arah: -1 | 1) => void; onHapus: (uid: number) => void; onTutup: (uid: number) => void;
}) {
  const colors = useThemeColors();
  return (
    <View className="gap-2 border-b border-border bg-muted/40 px-4 py-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-xs font-semibold text-muted-foreground flex-1">Kolom {nomor}{f.sistem ? " · kolom sistem" : f.kunci ? ` · ${f.kunci}` : " · baru"}</Text>
        <Pressable onPress={() => onTutup(f.uid)} accessibilityRole="button" hitSlop={8}><Text className="text-xs font-semibold text-primary">Tutup</Text></Pressable>
      </View>
      <Isian label="Judul kolom"><Kolom value={f.label} onChangeText={(v) => onUbah(f.uid, { label: v })} maxLength={160} /></Isian>
      <Isian label="Jenis isian">{terkunci ? <Text className="text-sm text-foreground">{TIPE_LABEL[f.tipe] ?? f.tipe}</Text> : <SimplePicker value={f.tipe} options={Object.entries(TIPE_LABEL).map(([value, label]) => ({ value, label }))} onChange={(v) => onUbah(f.uid, { tipe: v })} />}</Isian>
      <Isian label="Bagian (pengelompokan)"><Kolom value={f.bagian ?? ""} onChangeText={(v) => onUbah(f.uid, { bagian: v })} maxLength={80} placeholder="mis. Data orang tua" /></Isian>
      <Isian label="Teks bantuan"><Kolom value={f.bantuan ?? ""} onChangeText={(v) => onUbah(f.uid, { bantuan: v })} maxLength={300} /></Isian>
      {f.tipe === "pilihan" ? <Isian label="Pilihan (satu per baris, minimal 2)"><Kolom value={f.opsiTeks} onChangeText={(v) => onUbah(f.uid, { opsiTeks: v })} multiline /></Isian> : null}
      <View className="flex-row items-center justify-between"><Text className="text-sm text-foreground">Wajib diisi</Text><Switch value={f.wajib} disabled={wajibTerkunci} onValueChange={(v) => onUbah(f.uid, { wajib: v })} /></View>
      <View className="flex-row gap-2">
        <Button size="sm" variant="outline" disabled={pertama} onPress={() => onPindah(f.uid, -1)} accessibilityLabel="Naikkan"><ArrowUp size={14} color={colors.primary} /> Naik</Button>
        <Button size="sm" variant="outline" disabled={terakhir} onPress={() => onPindah(f.uid, 1)} accessibilityLabel="Turunkan"><ArrowDown size={14} color={colors.primary} /> Turun</Button>
        <Button size="sm" variant="outline" disabled={terkunci} onPress={() => onHapus(f.uid)} accessibilityLabel="Hapus kolom"><Trash2 size={14} color={colors.primary} /> Hapus</Button>
      </View>
    </View>
  );
});

export function TabFormulir({ g, onChanged }: { g: GelombangDetail; onChanged: () => void }) {
  const colors = useThemeColors();
  const terkunciStruktur = adaPendaftar(g);
  const kunciLama = new Set(g.fields.map((f) => f.kunci));
  const [baris, setBaris] = useState<Baris[]>(() => g.fields.map((f) => keBaris(f)));
  const [terbuka, setTerbuka] = useState<ReadonlySet<number>>(() => new Set<number>());
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const [berhasil, setBerhasil] = useState(false);
  const kotor = useRef(false); // unsaved edits are never overwritten by a reload
  const versi = useRef(0);

  // The saved copy is shown first and the server answer may differ: follow it while nothing was edited here.
  const capServer = JSON.stringify(g.fields);
  useLayoutEffect(() => {
    if (kotor.current) return;
    setBaris((lama) => {
      const uidLama = new Map(lama.filter((b) => b.kunci).map((b) => [b.kunci, b.uid]));
      return g.fields.map((f) => keBaris(f, uidLama.get(f.kunci)));
    });
  }, [capServer]);

  const tandaiDiubah = useCallback(() => { kotor.current = true; versi.current += 1; setBerhasil(false); }, []);
  const ubah: Ubah = useCallback((uid, patch) => { tandaiDiubah(); setBaris((s) => s.map((f) => (f.uid === uid ? { ...f, ...patch } : f))); }, [tandaiDiubah]);
  const pindah = useCallback((uid: number, arah: -1 | 1) => {
    tandaiDiubah();
    setBaris((s) => {
      const i = s.findIndex((f) => f.uid === uid);
      const j = i + arah;
      if (i < 0 || j < 0 || j >= s.length) return s;
      const c = [...s]; [c[i], c[j]] = [c[j], c[i]]; return c;
    });
  }, [tandaiDiubah]);
  const hapus = useCallback((uid: number) => { tandaiDiubah(); setBaris((s) => s.filter((f) => f.uid !== uid)); }, [tandaiDiubah]);
  // Several rows may stay open: closing another one by itself would move the list under the finger.
  const bukaTutup = useCallback((uid: number) => setTerbuka((s) => { const n = new Set(s); if (!n.delete(uid)) n.add(uid); return n; }), []);
  const tambah = () => {
    tandaiDiubah();
    const baru = keBaris({ kunci: "", label: "", tipe: "teks", wajib: false, sistem: false, opsi: null, bantuan: null, bagian: null });
    setBaris((s) => [...s, baru]);
    bukaTutup(baru.uid);
  };

  const simpan = async () => {
    setGalat(""); setBerhasil(false); setSibuk(true);
    const dipakai = new Set(baris.filter((f) => f.kunci).map((f) => f.kunci));
    const kirim = baris.map((f) => {
      const kunci = f.kunci || kunciBaru(f.label, dipakai); dipakai.add(kunci);
      return { kunci, label: f.label, tipe: f.tipe, wajib: f.wajib, opsi: f.tipe === "pilihan" ? f.opsiTeks.split("\n").map((x) => x.trim()).filter(Boolean) : null, bantuan: f.bantuan || null, bagian: f.bagian || null };
    });
    const dikirim = versi.current;
    const res = (await api.psbFormulirSimpan(g.id, kirim)) as Res;
    setSibuk(false);
    if (!res.success) { setGalat(res.message || "Gagal menyimpan formulir."); return; }
    if (versi.current === dikirim) kotor.current = false;
    setBerhasil(true); onChanged();
  };

  if (!g.bisaKelola) return <Text className="text-sm text-muted-foreground">Anda hanya bisa melihat formulir. {baris.length} kolom.</Text>;
  return (
    <View className="gap-3">
      {terkunciStruktur ? <Text className="text-xs bg-muted rounded-md px-3 py-2 text-foreground">Gelombang ini sudah punya pendaftar. Kolom lama tidak bisa dihapus atau diganti jenisnya, dan kolom baru tidak boleh wajib. Judul, urutan, bantuan, dan penambahan pilihan tetap boleh.</Text> : null}
      <View className="-mx-4 border-t border-border">
        {baris.map((f, i) => (terbuka.has(f.uid) ? (
          <EditorKolom
            key={f.uid} baris={f} nomor={i + 1} pertama={i === 0} terakhir={i === baris.length - 1}
            terkunci={f.sistem || (terkunciStruktur && kunciLama.has(f.kunci))}
            wajibTerkunci={f.sistem || (terkunciStruktur && !kunciLama.has(f.kunci))}
            onUbah={ubah} onPindah={pindah} onHapus={hapus} onTutup={bukaTutup}
          />
        ) : <RingkasKolom key={f.uid} baris={f} nomor={i + 1} onBuka={bukaTutup} />))}
      </View>
      <View className="flex-row"><Button size="sm" variant="outline" disabled={baris.length >= 100} onPress={tambah}><Plus size={14} color={colors.primary} /> Tambah kolom</Button></View>
      {galat ? <Text className="text-sm text-red-600">{galat}</Text> : null}
      {berhasil ? <Text className="text-sm text-green-700">Formulir disimpan.</Text> : null}
      <View className="flex-row"><Button size="sm" variant="primary" disabled={sibuk} loading={sibuk} onPress={() => void simpan()}>Simpan formulir</Button></View>
    </View>
  );
}
