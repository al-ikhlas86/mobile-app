import React, { useEffect, useState } from "react";
import { useLencana, lencanaLabel } from "../utils/lencana";
import { View, Text, Pressable, Image } from "react-native";
import { iconSourceUntukLabel } from "../utils/menuIcons";
import { Grid3x3 } from "lucide-react-native";
import { useThemeColors } from "../context/ThemeContext";
import { api, type BerandaPreferensi } from "../services/api";
import { MAKS_BERANDA, rapikanSusunan } from "../utils/susunanMenu";

const DEFAULT_PREFS: BerandaPreferensi = { hiddenMenu: [], menuOrder: [], hideBeritaTerbaru: false, hideBeritaTerpopuler: false };

// Kustomisasi Beranda per-user (2026-09-03) - padanan native dari webview
// QuickMenuGrid.tsx, lihat catatan lengkap di sana.
// Label menu yang pernah berganti nama: preferensi beranda tersimpan per LABEL, jadi label lama dipetakan ke yang baru.
const LABEL_LAMA: Record<string, string> = { "Status Sinkronisasi": "Perangkat" };
const petakanLabel = (daftar: string[] | undefined) => (daftar ?? []).map((l) => LABEL_LAMA[l] ?? l);
export function useBerandaPreferensi() {
  const [prefs, setPrefs] = useState<BerandaPreferensi>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const res = await api.berandaPreferensi();
      if (res.success) setPrefs({ ...DEFAULT_PREFS, ...res.data, hiddenMenu: petakanLabel(res.data?.hiddenMenu), menuOrder: petakanLabel(res.data?.menuOrder) });
      setLoading(false);
    })();
  }, []);

  /** true = tersimpan di server. Tampilan hanya berubah bila berhasil. */
  async function simpan(next: BerandaPreferensi): Promise<boolean> {
    const res: any = await api.updateBerandaPreferensi(next);
    if (!res?.success) return false;
    setPrefs(next);
    return true;
  }

  return { prefs, loading, simpan };
}

export function terapkanUrutanMenu<T extends { label: string }>(items: T[], prefs: BerandaPreferensi): T[] {
  const visible = items.filter((i) => !prefs.hiddenMenu.includes(i.label));
  if (prefs.menuOrder.length === 0) return visible;
  const posisi = new Map(prefs.menuOrder.map((label, idx) => [label, idx]));
  return [...visible].sort((a, b) => {
    const pa = posisi.has(a.label) ? posisi.get(a.label)! : Infinity;
    const pb = posisi.has(b.label) ? posisi.get(b.label)! : Infinity;
    return pa - pb;
  });
}

export interface QuickMenuItem {
  label: string;
  icon: React.ReactNode;
  colorScheme: "blue" | "green" | "orange" | "red" | "purple" | "teal" | "indigo" | "pink";
  onPress: () => void;
  /** badgeCount (2026-09-24, Poin 3 Fase 2) - lihat catatan sama di webview QuickMenuGrid.tsx. */
  badgeCount?: number;
}
export interface MenuCategory {
  title: string;
  items: QuickMenuItem[];
}

// Perbaikan (2026-09-26) - lihat catatan sama persis di webview
// QuickMenuGrid.tsx (blue/green dulu sama2 emerald, indigo dulu lime).
export const MENU_BG_COLORS: Record<string, string> = {
  blue: "bg-blue-50 dark:bg-blue-950/45",
  green: "bg-green-50 dark:bg-green-950/45",
  orange: "bg-amber-50 dark:bg-amber-950/45",
  red: "bg-rose-50 dark:bg-rose-950/45",
  purple: "bg-violet-50 dark:bg-violet-950/45",
  teal: "bg-teal-50 dark:bg-teal-950/45",
  indigo: "bg-indigo-50 dark:bg-indigo-950/45",
  pink: "bg-pink-50 dark:bg-pink-950/45",
};

// Tombol menu BESAR gaya referensi (2026-10-04): ubin ikon 72dp + label di bawah, 3 kolom (tiap tombol = 1/3 lebar baris).
// Tiap menu berupa kartu berbatas + bayangan tipis (2026-11-27): sebelumnya ubin menyatu dengan latar halaman. Sama dengan QuickMenuGrid web.
const KARTU_MENU = { paddingVertical: 10, paddingHorizontal: 2, shadowColor: "#122518", shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 } as const;

/** Ikon sebuah menu (gambar bila ada, kalau tidak ikon berwarna) - dipakai di editor Atur Menu. */
export function IkonMenu({ item, ukuran }: { item: QuickMenuItem; ukuran: number }) {
  const sumber = iconSourceUntukLabel(item.label);
  const cadangan = React.isValidElement(item.icon) ? React.cloneElement(item.icon as React.ReactElement<{ size?: number }>, { size: Math.round(ukuran * 0.45) }) : item.icon;
  return (
    <View className={`rounded-2xl items-center justify-center ${sumber ? "bg-muted" : MENU_BG_COLORS[item.colorScheme]}`} style={{ width: ukuran, height: ukuran }}>
      {sumber ? <Image source={sumber} style={{ width: ukuran * 0.8, height: ukuran * 0.8 }} resizeMode="contain" /> : cadangan}
    </View>
  );
}

/** Menu yang tampil di Beranda: pilihan pengguna bila ada, kalau tidak 8 pertama menurut preferensi lama. */
export function menuBeranda(items: QuickMenuItem[], prefs: BerandaPreferensi): QuickMenuItem[] {
  if (!prefs.susunan) return terapkanUrutanMenu(items, prefs).slice(0, MAKS_BERANDA);
  const peta = new Map(items.map((i) => [i.label, i]));
  return rapikanSusunan(prefs.susunan, [{ title: "Menu", item: items.map((i) => i.label) }]).beranda.flatMap((l) => peta.get(l) ?? []).slice(0, MAKS_BERANDA);
}

export function QuickMenuButton({ item }: { item: QuickMenuItem }) {
  const lencana = useLencana();
  const angka = lencanaLabel(item.label, lencana) ?? item.badgeCount ?? 0;
  const iconSource = iconSourceUntukLabel(item.label);
  const ikonCadangan = React.isValidElement(item.icon) ? React.cloneElement(item.icon as React.ReactElement<{ size?: number }>, { size: 30 }) : item.icon;
  return (
    <Pressable onPress={item.onPress} className="active:opacity-70" style={{ width: "33.3333%", padding: 4 }}>
     <View className="items-center rounded-2xl border border-border bg-card" style={KARTU_MENU}>
      <View className="relative">
        {iconSource ? (
          <View className="w-[72px] h-[72px] rounded-2xl items-center justify-center bg-muted">
            <Image source={iconSource} style={{ width: 58, height: 58 }} resizeMode="contain" />
          </View>
        ) : (
          <View className={`w-[72px] h-[72px] rounded-2xl items-center justify-center ${MENU_BG_COLORS[item.colorScheme]}`}>
            {ikonCadangan}
          </View>
        )}
        {angka > 0 && (
          <View className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-red-500 items-center justify-center px-1">
            <Text className="text-white text-[10px] font-bold">{angka > 9 ? "9+" : angka}</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={2} className="mt-1.5 text-center text-[11.5px] font-medium text-foreground" style={{ width: "100%" }}>{item.label}</Text>
     </View>
    </Pressable>
  );
}

export function QuickMenuGrid({ items, onSeeAll }: { items: QuickMenuItem[]; onSeeAll: () => void }) {
  const colors = useThemeColors();
  const { prefs } = useBerandaPreferensi();
  const preview = menuBeranda(items, prefs); // maks 8 menu + "Semua Menu" = kisi 3x3 penuh
  // Menu berlencana yang tidak muat di beranda tetap kelihatan lewat angka di tombol "Semua Menu".
  const lencana = useLencana();
  const sisa = items.filter((i) => !preview.some((p) => p.label === i.label)).reduce((n, i) => n + (lencanaLabel(i.label, lencana) ?? i.badgeCount ?? 0), 0);
  return (
    <View className="flex-row flex-wrap">
      {preview.map((item, idx) => (
        <QuickMenuButton key={idx} item={item} />
      ))}
      <Pressable onPress={onSeeAll} className="active:opacity-70" style={{ width: "33.3333%", padding: 4 }}>
       <View className="items-center rounded-2xl border border-border bg-card" style={KARTU_MENU}>
        <View className="w-[72px] h-[72px] rounded-2xl items-center justify-center bg-secondary border border-dashed border-primary/40">
          <Grid3x3 size={30} color={colors.primary} />
        </View>
        <Text className="mt-1.5 text-center text-[11.5px] font-medium text-foreground">Semua Menu</Text>
          {sisa > 0 ? <View className="absolute top-1 right-3 min-w-[18px] h-[18px] rounded-full bg-red-500 items-center justify-center px-1"><Text className="text-white text-[10px] font-bold">{sisa > 9 ? "9+" : sisa}</Text></View> : null}
       </View>
      </Pressable>
    </View>
  );
}
