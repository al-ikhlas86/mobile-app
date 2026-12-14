import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView, type NativeSyntheticEvent, type NativeScrollEvent, type ScrollViewProps, useWindowDimensions } from "react-native";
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

function Panel({ indeks, ubah, children }: { indeks: number; ubah: (i: number, n: number) => void; children: React.ReactNode }) {
  const kunci = useCallback((n: number) => ubah(indeks, n), [indeks, ubah]);
  return <KunciPanel.Provider value={kunci}>{children}</KunciPanel.Provider>;
}

interface Props {
  aktif: number;
  onPilih: (indeks: number) => void;
  panel: React.ReactNode[];
  /** For a pager that sits inside a vertical ScrollView: as tall as the visible page. */
  ikutIsi?: boolean;
}

// Swipeable tab pages that follow the finger. Only the open page and its neighbours are mounted.
export function PanelGeser({ aktif, onPilih, panel, ikutIsi = false }: Props) {
  const penggeser = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [lebar, setLebar] = useState(0);
  const [tinggi, setTinggi] = useState<Record<number, number>>({});
  const [hitung, setHitung] = useState<Record<number, number>>({});
  const ubah = useCallback((i: number, n: number) => setHitung((h) => ({ ...h, [i]: (h[i] ?? 0) + n })), []);
  const posisi = useRef(aktif);
  // Page selection may only come from the user's finger. Programmatic scrolls (tab tap, first layout) never change the
  // selection, so a scroll event can never write back to `aktif` and start a left-right feedback loop (reported on
  // Notifikasi, 2026-12-14).
  const dariJari = useRef(false);
  const lepasJari = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (lepasJari.current) clearTimeout(lepasJari.current); }, []);

  useEffect(() => {
    if (!lebar || posisi.current === aktif) return;
    posisi.current = aktif;
    dariJari.current = false; // a tab tap overrides a finger gesture that is still settling
    penggeser.current?.scrollTo({ x: aktif * lebar, animated: true });
  }, [aktif, lebar]);
  // Initial / re-measured position. Done from onContentSizeChange (content is laid out by then); a scrollTo straight
  // after the first mount is ignored on Android because the content is still 0 wide. The old `contentOffset` prop did
  // this job but re-applied itself on every tab change, so it is gone.
  const perluAwal = useRef(true);
  useEffect(() => { perluAwal.current = true; }, [lebar]);
  function isiTerukur() {
    if (!perluAwal.current || !lebar) return;
    perluAwal.current = false;
    penggeser.current?.scrollTo({ x: posisi.current * lebar, animated: false });
  }

  function pilihDariX(x: number) {
    if (!lebar) return;
    const i = Math.round(x / lebar);
    if (i === posisi.current || i < 0 || i >= panel.length) return;
    posisi.current = i;
    onPilih(i);
  }
  function saatGeser(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (dariJari.current) pilihDariX(e.nativeEvent.contentOffset.x);
  }
  function selesaiGeser(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!dariJari.current) return;
    pilihDariX(e.nativeEvent.contentOffset.x);
    dariJari.current = false;
  }
  function jariDiangkat() {
    // Without momentum (released exactly on a page) there is no momentum-end event: stop listening shortly after.
    if (lepasJari.current) clearTimeout(lepasJari.current);
    lepasJari.current = setTimeout(() => { dariJari.current = false; }, 700);
  }

  return (
    <View className={ikutIsi ? "" : "flex-1"} onLayout={(e) => setLebar(e.nativeEvent.layout.width)}>
      {lebar > 0 ? (
        <ScrollView
          ref={penggeser}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          scrollEnabled={!((hitung[aktif] ?? 0) > 0)}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onContentSizeChange={isiTerukur}
          onScroll={saatGeser}
          onScrollBeginDrag={() => { if (lepasJari.current) clearTimeout(lepasJari.current); dariJari.current = true; }}
          onScrollEndDrag={jariDiangkat}
          onMomentumScrollEnd={selesaiGeser}
          style={ikutIsi ? { height: tinggi[aktif], flexGrow: 0 } : { flex: 1 }}
          contentContainerStyle={ikutIsi ? { alignItems: "flex-start" } : undefined}
        >
          {panel.map((isi, i) => (
            <View key={i} style={{ width: lebar }}>
              <View
                style={ikutIsi ? { minHeight: 320 } : { flex: 1 }}
                onLayout={ikutIsi ? (e) => { const h = e.nativeEvent.layout.height; setTinggi((t) => (t[i] === h ? t : { ...t, [i]: h })); } : undefined}
              >
                {Math.abs(i - aktif) <= 1 ? <Panel indeks={i} ubah={ubah}>{isi}</Panel> : null}
              </View>
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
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
    <ScrollView ref={baris} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ flexGrow: 1 }} accessibilityRole="tablist">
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
