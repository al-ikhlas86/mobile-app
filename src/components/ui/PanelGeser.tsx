import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, type LayoutChangeEvent, type ScrollViewProps, useWindowDimensions } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useEvent, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import PagerView, { type PageScrollStateChangedNativeEvent, type PagerViewOnPageSelectedEvent } from "react-native-pager-view";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeColors } from "../../context/ThemeContext";
import TahanGeser from "../../../modules/geser-native";

const PagerAnimasi = Animated.createAnimatedComponent(PagerView);

// Links a tab row to the pager next to it (same screen, or same pager page for nested tabs) so the highlight follows the
// finger. The position is a Reanimated shared value written and read on the UI thread only. It must not go through
// JavaScript: with RN Animated a re-render in the middle of a swipe drew the previous position for a frame (2026-12-14).
interface Lingkup {
  posisi: SharedValue<number>; // page of the pager, fractional while moving
  jumlah: number; // pages of the pager feeding this scope, 0 = none
  atur: (n: number) => void;
  langganan: (f: () => void) => () => void;
}

function useLingkup(awal: number): Lingkup {
  const posisi = useSharedValue(awal);
  const [l] = useState(() => {
    const pendengar = new Set<() => void>();
    const baru: Lingkup = {
      posisi,
      jumlah: 0,
      atur: (n) => { if (baru.jumlah !== n) { baru.jumlah = n; pendengar.forEach((f) => f()); } },
      langganan: (f) => { pendengar.add(f); return () => { pendengar.delete(f); }; },
    };
    return baru;
  });
  return l;
}

const LingkupTab = createContext<Lingkup | null>(null);

export function LingkupGeser({ children }: { children: React.ReactNode }) {
  const l = useLingkup(0);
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
  const sendiri = useLingkup(aktif);
  const lingkup = luar ?? sendiri;
  const titik = lingkup.posisi;
  useLayoutEffect(() => {
    titik.value = posisi.current;
    lingkup.atur(panel.length);
    return () => lingkup.atur(0);
  }, [lingkup, titik, panel.length]);
  const saatGulir = useEvent<{ position: number; offset: number }>((e) => {
    "worklet";
    if (e.eventName.endsWith("onPageScroll")) titik.value = e.position + e.offset;
  }, ["onPageScroll"]);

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
      onPageScroll={saatGulir as any}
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

/** 1 on tab `i`, fading to 0 on its neighbours. */
function terangnya(posisi: number, i: number) {
  "worklet";
  return Math.max(0, 1 - Math.abs(posisi - i));
}

/**
 * Highlight that slides between tabs. Linked to the pager of the same scope when the counts match (follows the finger);
 * otherwise it glides to `aktif` by itself. `siap` is false until every tab has been measured.
 */
function useTabGeser(jumlah: number, aktif: number) {
  const luar = useContext(LingkupTab);
  const sendiri = useSharedValue(aktif);
  const langganan = useCallback((f: () => void) => (luar ? luar.langganan(f) : () => {}), [luar]);
  const terhubung = useSyncExternalStore(langganan, () => luar !== null && luar.jumlah === jumlah);
  const posisi = terhubung && luar ? luar.posisi : sendiri;
  useEffect(() => {
    if (posisi !== sendiri) return;
    sendiri.value = withTiming(aktif, { duration: 160 });
  }, [aktif, posisi, sendiri]);

  const [letak, setLetak] = useState<Record<number, { x: number; w: number }>>({});
  const ukur = useCallback((i: number) => (e: LayoutChangeEvent) => {
    const { x, width: w } = e.nativeEvent.layout;
    setLetak((d) => (d[i] && d[i].x === x && d[i].w === w ? d : { ...d, [i]: { x, w } }));
  }, []);

  const { siap, geser, skala } = useMemo(() => {
    const urut = Array.from({ length: jumlah }, (_, i) => i);
    const ada = jumlah > 1 && urut.every((i) => letak[i] && letak[i].w > 0);
    return {
      siap: ada,
      geser: ada ? urut.map((i) => letak[i].x + letak[i].w / 2 - LEBAR_PENANDA / 2) : [],
      skala: ada ? urut.map((i) => letak[i].w / LEBAR_PENANDA) : [],
    };
  }, [jumlah, letak]);

  const penanda = useAnimatedStyle(() => {
    if (!siap) return { opacity: 0, transform: [{ translateX: 0 }, { scaleX: 0 }] };
    const akhir = geser.length - 1;
    const p = Math.max(0, Math.min(posisi.value, akhir));
    const a = Math.floor(p);
    const b = Math.min(a + 1, akhir);
    const t = p - a;
    return { opacity: 1, transform: [{ translateX: geser[a] + (geser[b] - geser[a]) * t }, { scaleX: skala[a] + (skala[b] - skala[a]) * t }] };
  }, [siap, geser, skala, posisi]);

  return { siap, letak, ukur, posisi, penanda };
}

// One text layer whose colour follows the highlight: a second copy drawn on top used to wrap differently (2026-12-14).
function TeksGeser({ posisi, i, dari, ke, gaya, children }: {
  posisi: SharedValue<number>; i: number; dari: string; ke: string;
  gaya: object; children: React.ReactNode;
}) {
  const warna = useAnimatedStyle(() => ({ color: interpolateColor(terangnya(posisi.value, i), [0, 1], [dari, ke]) }), [posisi, i, dari, ke]);
  return <Animated.Text numberOfLines={1} style={[gaya, warna]}>{children}</Animated.Text>;
}

// Icons take their colour as a prop, so two of them cross-fade.
function IkonGeser({ posisi, i, Icon, dari, ke }: { posisi: SharedValue<number>; i: number; Icon: NonNullable<TabItem["Icon"]>; dari: string; ke: string }) {
  const biasa = useAnimatedStyle(() => ({ opacity: 1 - terangnya(posisi.value, i) }), [posisi, i]);
  const nyala = useAnimatedStyle(() => ({ opacity: terangnya(posisi.value, i) }), [posisi, i]);
  return (
    <View>
      <Animated.View style={biasa}><Icon size={15} color={dari} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, nyala]}><Icon size={15} color={ke} /></Animated.View>
    </View>
  );
}

// Sizes match NativeWind's native rem (14): text-sm, text-[10px].
const GAYA = StyleSheet.create({
  label: { fontSize: 12.25, lineHeight: 17.5, fontWeight: "600" },
  sub: { fontSize: 10 },
  garis: { fontSize: 12.25, lineHeight: 17.5, fontWeight: "500" },
});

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

  return (
    <ScrollView ref={baris} horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ flexGrow: 1 }} accessibilityRole="tablist">
      <View className="flex-row bg-card border-b border-border" style={{ flexGrow: 1 }}>
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, width: LEBAR_PENANDA, top: 0, bottom: -1, backgroundColor: colors.primary }, g.penanda]} />
        {tab.map(({ label, sub, Icon, angka }, i) => (
          <Pressable key={i} onPress={() => onPilih(i)} onLayout={g.ukur(i)} accessibilityRole="tab" accessibilityState={{ selected: i === aktif }} style={{ flexGrow: 1, minWidth: width / tab.length }}
            className={`flex-row items-center justify-center gap-1.5 px-3 py-3 ${!g.siap && i === aktif ? "bg-primary" : ""}`}>
            {Icon ? <IkonGeser posisi={g.posisi} i={i} Icon={Icon} dari={colors.mutedForeground} ke={colors.primaryForeground} /> : null}
            <View className="items-center">
              <TeksGeser posisi={g.posisi} i={i} dari={colors.foreground} ke={colors.primaryForeground} gaya={GAYA.label}>{label}</TeksGeser>
              {sub ? <TeksGeser posisi={g.posisi} i={i} dari={colors.mutedForeground} ke={colors.primaryForeground} gaya={GAYA.sub}>{sub}</TeksGeser> : null}
            </View>
            {angka ? (
              <View className="bg-amber-500 rounded-full min-w-[18px] h-[18px] px-1 items-center justify-center">
                <Text className="text-white text-[10px] font-semibold">{angka}</Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

/** Underlined tab row (class page, task page): same sliding highlight, drawn as a bar under the text. */
export function TabGaris({ tab, aktif, onPilih, warna, warnaTeks, warnaAktif, penuh = false }: {
  tab: string[]; aktif: number; onPilih: (indeks: number) => void;
  warna: string; warnaTeks: string; warnaAktif: string;
  /** Tabs share the whole width instead of sitting side by side from the left. */
  penuh?: boolean;
}) {
  const g = useTabGeser(tab.length, aktif);
  return (
    <View className="flex-row" style={penuh ? undefined : { alignSelf: "flex-start" }}>
      {tab.map((label, i) => (
        <Pressable key={i} onPress={() => onPilih(i)} onLayout={g.ukur(i)} accessibilityRole="tab" accessibilityState={{ selected: i === aktif }}
          className="items-center px-4 py-2.5" style={penuh ? { flex: 1 } : undefined}>
          <TeksGeser posisi={g.posisi} i={i} dari={warnaTeks} ke={warnaAktif} gaya={GAYA.garis}>{label}</TeksGeser>
        </Pressable>
      ))}
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, width: LEBAR_PENANDA, bottom: 0, height: 3, backgroundColor: warna }, g.penanda]} />
      {!g.siap ? <View pointerEvents="none" style={{ position: "absolute", bottom: 0, height: 3, backgroundColor: warna, left: g.letak[aktif]?.x ?? 0, width: g.letak[aktif]?.w ?? 0 }} /> : null}
    </View>
  );
}

/** Content padding shared by the scrolling pages of a pager. */
export function useIsiHalaman() {
  const insets = useSafeAreaInsets();
  return { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 + insets.bottom, gap: 4 } as const;
}

export function Halaman({ children, ...props }: ScrollViewProps & { ref?: React.Ref<React.ComponentRef<typeof ScrollView>> }) {
  const isi = useIsiHalaman();
  return (
    <ScrollView className="flex-1" nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={isi} {...props}>
      {children}
    </ScrollView>
  );
}
