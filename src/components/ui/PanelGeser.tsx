import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Animated, View, Text, Pressable, ScrollView, StyleSheet, type LayoutChangeEvent, type ScrollViewProps, useWindowDimensions } from "react-native";
import PagerView, { type PageScrollStateChangedNativeEvent, type PagerViewOnPageSelectedEvent } from "react-native-pager-view";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeColors } from "../../context/ThemeContext";
import TahanGeser from "../../../modules/geser-native";

const PagerAnimasi = Animated.createAnimatedComponent(PagerView);

// Links a tab row to the pager next to it (same screen, or same pager page for nested tabs) so the highlight follows the
// finger on the UI thread instead of waiting for the swipe to settle and React to re-render.
interface Lingkup {
  halaman: Animated.Value;
  sisa: Animated.Value;
  jumlah: number; // pages of the pager feeding this scope, 0 = none
  atur: (n: number) => void;
  langganan: (f: () => void) => () => void;
}

function buatLingkup(awal = 0): Lingkup {
  const pendengar = new Set<() => void>();
  const l: Lingkup = {
    halaman: new Animated.Value(awal),
    sisa: new Animated.Value(0),
    jumlah: 0,
    atur: (n) => { if (l.jumlah !== n) { l.jumlah = n; pendengar.forEach((f) => f()); } },
    langganan: (f) => { pendengar.add(f); return () => { pendengar.delete(f); }; },
  };
  return l;
}

const LingkupTab = createContext<Lingkup | null>(null);

export function LingkupGeser({ children }: { children: React.ReactNode }) {
  const [l] = useState(() => buatLingkup());
  return <LingkupTab.Provider value={l}>{children}</LingkupTab.Provider>;
}

const KunciPanel = createContext<((ubah: number) => void) | null>(null);

/** A detail view opened inside a panel stops the surrounding pager from swiping away from it. */
export function useKunciGeser(aktif = true) {
  const ubah = useContext(KunciPanel);
  useEffect(() => {
    if (!ubah || !aktif) return;
    ubah(1);
    return () => ubah(-1);
  }, [ubah, aktif]);
}

export function KunciGeser({ aktif }: { aktif: boolean }) {
  useKunciGeser(aktif);
  return null;
}

interface PropsPanel {
  indeks: number;
  ubah: (i: number, n: number) => void;
  /** While the pager is moving the panel keeps its last render, so the animation never competes with React work. */
  beku: boolean;
  children: React.ReactNode;
}

const Panel = React.memo(
  function Panel({ indeks, ubah, children }: PropsPanel) {
    const kunci = useCallback((n: number) => ubah(indeks, n), [indeks, ubah]);
    return <KunciPanel.Provider value={kunci}><LingkupGeser>{children}</LingkupGeser></KunciPanel.Provider>;
  },
  (_lama, baru) => baru.beku,
);

interface Props {
  aktif: number;
  onPilih: (indeks: number) => void;
  panel: React.ReactNode[];
  /** For a pager that sits inside a vertical ScrollView: as tall as the visible page. */
  ikutIsi?: boolean;
}

// Swipeable tab pages on the native Android pager (finger tracking and settling run off the JS thread).
// The open page is mounted at once; its neighbours are mounted when the pager is at rest, never during the animation.
export function PanelGeser({ aktif, onPilih, panel, ikutIsi = false }: Props) {
  const penggeser = useRef<PagerView>(null);
  const [tinggi, setTinggi] = useState<Record<number, number>>({});
  const [hitung, setHitung] = useState<Record<number, number>>({});
  const [bergerak, setBergerak] = useState(false);
  const [pusat, setPusat] = useState<number | null>(null);
  const ubah = useCallback((i: number, n: number) => setHitung((h) => ({ ...h, [i]: (h[i] ?? 0) + n })), []);
  const posisi = useRef(aktif); // the page the native pager shows or is heading to
  const tujuanProgram = useRef<number | null>(null); // set while a tab tap is scrolling there
  const halamanAwal = useRef(aktif).current;

  const luar = useContext(LingkupTab);
  const [sendiri] = useState(() => buatLingkup(aktif));
  const lingkup = luar ?? sendiri;
  useLayoutEffect(() => {
    lingkup.halaman.setValue(posisi.current);
    lingkup.sisa.setValue(0);
    lingkup.atur(panel.length);
    return () => lingkup.atur(0);
  }, [lingkup, panel.length]);
  const saatGulir = useMemo(
    () => Animated.event([{ nativeEvent: { position: lingkup.halaman, offset: lingkup.sisa } }], { useNativeDriver: true }),
    [lingkup],
  );

  // A tab tap (or a parent decision) moves the pager.
  useEffect(() => {
    if (posisi.current === aktif) return;
    const jauh = Math.abs(aktif - posisi.current) > 1;
    posisi.current = aktif;
    tujuanProgram.current = aktif;
    if (jauh) penggeser.current?.setPageWithoutAnimation(aktif);
    else penggeser.current?.setPage(aktif);
  }, [aktif]);

  useEffect(() => {
    if (bergerak || pusat === aktif) return;
    const t = setTimeout(() => setPusat(aktif), 60);
    return () => clearTimeout(t);
  }, [aktif, bergerak, pusat]);

  // Safety net: a missed "idle" event must never leave the panels frozen.
  useEffect(() => {
    if (!bergerak) return;
    const t = setTimeout(() => setBergerak(false), 1500);
    return () => clearTimeout(t);
  }, [bergerak]);

  function saatStatus(e: PageScrollStateChangedNativeEvent) {
    const status = e.nativeEvent.pageScrollState;
    if (status === "dragging") {
      tujuanProgram.current = null; // the finger takes over
      setPusat(posisi.current);
    }
    setBergerak(status !== "idle");
  }

  // Reported after the page has settled. Pages passed while a tab tap is still scrolling are ignored, otherwise they
  // would be written back to `aktif` and start a left-right feedback loop (reported on Notifikasi, 2026-12-14).
  function saatPilih(e: PagerViewOnPageSelectedEvent) {
    const i = Math.round(e.nativeEvent.position);
    if (tujuanProgram.current === null || i === tujuanProgram.current) {
      lingkup.halaman.setValue(i); // settled: the highlight ends exactly on the page even if a scroll event was missed
      lingkup.sisa.setValue(0);
    }
    if (tujuanProgram.current !== null) {
      if (i === tujuanProgram.current) tujuanProgram.current = null;
      return;
    }
    if (i === posisi.current || i < 0 || i >= panel.length) return;
    posisi.current = i;
    onPilih(i);
  }

  return (
    <PagerAnimasi
      ref={penggeser}
      initialPage={halamanAwal}
      offscreenPageLimit={1}
      scrollEnabled={!((hitung[aktif] ?? 0) > 0)}
      onPageSelected={saatPilih}
      onPageScroll={saatGulir}
      onPageScrollStateChanged={saatStatus}
      style={ikutIsi ? { height: tinggi[aktif] ?? 320 } : { flex: 1 }}
    >
      {panel.map((isi, i) => (
        <View key={i} collapsable={false}>
          <TahanGeser style={{ flex: 1 }}>
            <View
              style={ikutIsi ? { minHeight: 320 } : { flex: 1 }}
              onLayout={ikutIsi ? (e) => { const h = e.nativeEvent.layout.height; setTinggi((t) => (t[i] === h ? t : { ...t, [i]: h })); } : undefined}
            >
              {i === aktif || (pusat !== null && Math.abs(i - pusat) <= 1) ? <Panel indeks={i} ubah={ubah} beku={bergerak}>{isi}</Panel> : null}
            </View>
          </TahanGeser>
        </View>
      ))}
    </PagerAnimasi>
  );
}

export interface TabItem {
  label: string;
  sub?: string;
  Icon?: React.ComponentType<{ size?: number; color?: string }>;
  angka?: number;
}

const LEBAR_PENANDA = 100; // the moving highlight is this wide and scaled to each tab

/**
 * Highlight that slides between tabs. Linked to the pager of the same scope when the counts match (follows the finger);
 * otherwise it glides to `aktif` by itself. `siap` is false until every tab has been measured.
 */
function useTabGeser(jumlah: number, aktif: number) {
  const luar = useContext(LingkupTab);
  const [sendiri] = useState(() => buatLingkup(aktif));
  const langganan = useCallback((f: () => void) => (luar ? luar.langganan(f) : () => {}), [luar]);
  const terhubung = useSyncExternalStore(langganan, () => luar !== null && luar.jumlah === jumlah);
  const l = terhubung && luar ? luar : sendiri;
  useEffect(() => {
    if (l !== sendiri) return;
    Animated.timing(sendiri.halaman, { toValue: aktif, duration: 160, useNativeDriver: true }).start();
  }, [aktif, l, sendiri]);

  const [letak, setLetak] = useState<Record<number, { x: number; w: number }>>({});
  const ukur = useCallback((i: number) => (e: LayoutChangeEvent) => {
    const { x, width: w } = e.nativeEvent.layout;
    setLetak((d) => (d[i] && d[i].x === x && d[i].w === w ? d : { ...d, [i]: { x, w } }));
  }, []);

  return useMemo(() => {
    const urut = Array.from({ length: jumlah }, (_, i) => i);
    const siap = jumlah > 1 && urut.every((i) => letak[i] && letak[i].w > 0);
    const nilai = Animated.add(l.halaman, l.sisa);
    const antara = (keluar: number[]) => nilai.interpolate({ inputRange: urut, outputRange: keluar, extrapolate: "clamp" });
    return {
      siap,
      letak,
      ukur,
      penanda: siap
        ? {
            position: "absolute" as const,
            left: 0,
            width: LEBAR_PENANDA,
            transform: [
              { translateX: antara(urut.map((i) => letak[i].x + letak[i].w / 2 - LEBAR_PENANDA / 2)) },
              { scaleX: antara(urut.map((i) => letak[i].w / LEBAR_PENANDA)) },
            ],
          }
        : null,
      /** 1 on tab `i`, fading to 0 on its neighbours. */
      terang: (i: number) => nilai.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" }),
    };
  }, [jumlah, letak, l, ukur]);
}

// Tab row in the Berita style: edge to edge, square, the active one filled.
export function TabRata({ tab, aktif, onPilih }: { tab: TabItem[]; aktif: number; onPilih: (indeks: number) => void }) {
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const baris = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const g = useTabGeser(tab.length, aktif);
  const x = g.letak[aktif]?.x;
  useEffect(() => {
    baris.current?.scrollTo({ x: Math.max(0, (x ?? 0) - 40), animated: true });
  }, [aktif, x]);

  const isi = ({ label, sub, Icon, angka }: TabItem, nyala: boolean) => (
    <>
      {Icon ? <Icon size={15} color={nyala ? colors.primaryForeground : colors.mutedForeground} /> : null}
      <View className="items-center">
        <Text className={`text-sm font-semibold ${nyala ? "text-primary-foreground" : "text-foreground"}`}>{label}</Text>
        {sub ? <Text className={`text-[10px] ${nyala ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{sub}</Text> : null}
      </View>
      {angka ? (
        <View className="bg-amber-500 rounded-full min-w-[18px] h-[18px] px-1 items-center justify-center">
          <Text className="text-white text-[10px] font-semibold">{angka}</Text>
        </View>
      ) : null}
    </>
  );

  return (
    <ScrollView ref={baris} horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ flexGrow: 1 }} accessibilityRole="tablist">
      <View className="flex-row bg-card border-b border-border" style={{ flexGrow: 1 }}>
        {g.penanda ? <Animated.View pointerEvents="none" style={[g.penanda, { top: 0, bottom: -1, backgroundColor: colors.primary }]} /> : null}
        {tab.map((t, i) => (
          <Pressable key={i} onPress={() => onPilih(i)} onLayout={g.ukur(i)} accessibilityRole="tab" accessibilityState={{ selected: i === aktif }} style={{ flexGrow: 1, minWidth: width / tab.length }}
            className={`flex-row items-center justify-center gap-1.5 px-3 py-3 ${!g.siap && i === aktif ? "bg-primary" : ""}`}>
            {isi(t, !g.siap && i === aktif)}
            {g.siap ? (
              <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { opacity: g.terang(i) }]}>
                <View className="flex-1 flex-row items-center justify-center gap-1.5 px-3">{isi(t, true)}</View>
              </Animated.View>
            ) : null}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

/** Underlined tab row (class page, task page): same sliding highlight, drawn as a bar under the text. */
export function TabGaris({ tab, aktif, onPilih, warna, kelasTeks, kelasAktif, penuh = false }: {
  tab: string[]; aktif: number; onPilih: (indeks: number) => void;
  warna: string; kelasTeks: string; kelasAktif: string;
  /** Tabs share the whole width instead of sitting side by side from the left. */
  penuh?: boolean;
}) {
  const g = useTabGeser(tab.length, aktif);
  return (
    <View className="flex-row" style={penuh ? undefined : { alignSelf: "flex-start" }}>
      {tab.map((label, i) => (
        <Pressable key={i} onPress={() => onPilih(i)} onLayout={g.ukur(i)} accessibilityRole="tab" accessibilityState={{ selected: i === aktif }}
          className="items-center px-4 py-2.5" style={penuh ? { flex: 1 } : undefined}>
          <Text className={`text-sm font-medium ${!g.siap && i === aktif ? kelasAktif : kelasTeks}`}>{label}</Text>
          {g.siap ? (
            <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { opacity: g.terang(i) }]}>
              <View className="flex-1 items-center px-4 py-2.5"><Text className={`text-sm font-medium ${kelasAktif}`}>{label}</Text></View>
            </Animated.View>
          ) : null}
        </Pressable>
      ))}
      {g.penanda ? <Animated.View pointerEvents="none" style={[g.penanda, { bottom: 0, height: 3, backgroundColor: warna }]} /> : null}
      {!g.siap ? <View pointerEvents="none" style={{ position: "absolute", bottom: 0, height: 3, backgroundColor: warna, left: g.letak[aktif]?.x ?? 0, width: g.letak[aktif]?.w ?? 0 }} /> : null}
    </View>
  );
}

/** Content padding shared by the scrolling pages of a pager. */
export function useIsiHalaman() {
  const insets = useSafeAreaInsets();
  return { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 + insets.bottom, gap: 4 } as const;
}

export function Halaman({ children, ...props }: ScrollViewProps) {
  const isi = useIsiHalaman();
  return (
    <ScrollView className="flex-1" nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={isi} {...props}>
      {children}
    </ScrollView>
  );
}
