import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView, type ScrollViewProps, useWindowDimensions } from "react-native";
import PagerView, { type PageScrollStateChangedNativeEvent, type PagerViewOnPageSelectedEvent } from "react-native-pager-view";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeColors } from "../../context/ThemeContext";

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
    return <KunciPanel.Provider value={kunci}>{children}</KunciPanel.Provider>;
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
    <PagerView
      ref={penggeser}
      initialPage={halamanAwal}
      offscreenPageLimit={1}
      scrollEnabled={!((hitung[aktif] ?? 0) > 0)}
      onPageSelected={saatPilih}
      onPageScrollStateChanged={saatStatus}
      style={ikutIsi ? { height: tinggi[aktif] ?? 320 } : { flex: 1 }}
    >
      {panel.map((isi, i) => (
        <View key={i} collapsable={false}>
          <View
            style={ikutIsi ? { minHeight: 320 } : { flex: 1 }}
            onLayout={ikutIsi ? (e) => { const h = e.nativeEvent.layout.height; setTinggi((t) => (t[i] === h ? t : { ...t, [i]: h })); } : undefined}
          >
            {i === aktif || (pusat !== null && Math.abs(i - pusat) <= 1) ? <Panel indeks={i} ubah={ubah} beku={bergerak}>{isi}</Panel> : null}
          </View>
        </View>
      ))}
    </PagerView>
  );
}

export interface TabItem {
  label: string;
  sub?: string;
  Icon?: React.ComponentType<{ size?: number; color?: string }>;
  angka?: number;
}

// Tab row in the Berita style: edge to edge, square, the active one filled.
export function TabRata({ tab, aktif, onPilih }: { tab: TabItem[]; aktif: number; onPilih: (indeks: number) => void }) {
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const baris = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const letak = useRef<number[]>([]);
  useEffect(() => {
    baris.current?.scrollTo({ x: Math.max(0, (letak.current[aktif] ?? 0) - 40), animated: true });
  }, [aktif]);
  return (
    <ScrollView ref={baris} horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ flexGrow: 1 }} accessibilityRole="tablist">
      {tab.map(({ label, sub, Icon, angka }, i) => {
        const nyala = i === aktif;
        return (
          <Pressable key={i} onPress={() => onPilih(i)} onLayout={(e) => { letak.current[i] = e.nativeEvent.layout.x; }} accessibilityRole="tab" accessibilityState={{ selected: nyala }} style={{ flexGrow: 1, minWidth: width / tab.length }}
            className={`flex-row items-center justify-center gap-1.5 px-3 py-3 border-b ${nyala ? "bg-primary border-primary" : "bg-card border-border"}`}>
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
          </Pressable>
        );
      })}
    </ScrollView>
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
