import React, { useMemo } from "react";
import { View, Text, ScrollView, FlatList } from "react-native";
import { Card } from "./ui/Card";
import { useThemeColors } from "../context/ThemeContext";

export interface MatrixRow { id: number; nama: string; harian: Record<string, string>; totals: { H: number; T: number; I: number; S: number; A: number }; }

const STATUS_BG: Record<string, string> = {
  H: "#ecfdf5", T: "#fffbeb", I: "#eff6ff", S: "#eff6ff", A: "#fef2f2", L: "#f4f4f5", M: "#fffbeb",
};
const STATUS_TEXT: Record<string, string> = {
  H: "#047857", T: "#b45309", I: "#1d4ed8", S: "#1d4ed8", A: "#b91c1c", L: "#71717a", M: "#b45309",
};
const TOTAL = ["H", "T", "I", "S", "A"] as const;
const CELL_W = 28;
const NAME_W = 130;
const NO_W = 28;
const ROW_H = 32;
// One Text per cell (no wrapping View): a class of 30 is already more than a thousand cells.
const SEL = { height: ROW_H - 1, textAlign: "center", textAlignVertical: "center" } as const;

const Baris = React.memo(function Baris({ row, nomor, hari, warnaAlfa }: { row: MatrixRow; nomor: number; hari: number[]; warnaAlfa: string }) {
  return (
    <View className="flex-row border-b border-border/50" style={{ height: ROW_H }}>
      <Text style={[SEL, { width: NO_W }]} className="text-xs text-muted-foreground">{nomor}</Text>
      <Text style={[SEL, { width: NAME_W, textAlign: "left" }]} className="px-2 text-xs text-foreground" numberOfLines={1}>{row.nama}</Text>
      {hari.map((d) => {
        const code = row.harian[String(d)] ?? "-";
        return <Text key={d} style={[SEL, { width: CELL_W, backgroundColor: STATUS_BG[code], color: STATUS_TEXT[code] ?? "#6E776F", fontSize: 10, fontWeight: code === "A" ? "700" : "400" }]}>{code}</Text>;
      })}
      {TOTAL.map((c) => (
        <Text key={c} style={[SEL, { width: CELL_W }, c === "A" ? { color: warnaAlfa } : null]} className={`text-xs text-foreground ${c === "H" || c === "A" ? "font-medium" : ""}`}>{row.totals[c]}</Text>
      ))}
    </View>
  );
});

// Monthly attendance grid. The whole table slides sideways (a frozen name column leaves too little room on small
// phones); only the day numbers stay on top while the rows scroll down.
export function MatriksKehadiran({ rows, daysInMonth }: { rows: MatrixRow[]; daysInMonth: number }) {
  const colors = useThemeColors();
  const hari = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);
  const lebar = NO_W + NAME_W + (daysInMonth + TOTAL.length) * CELL_W;

  return (
    <Card padding="none" className="flex-shrink">
      <ScrollView horizontal nestedScrollEnabled>
        <View style={{ width: lebar }}>
          <View className="flex-row bg-muted border-b border-border" style={{ height: ROW_H }}>
            <View style={{ width: NO_W }} className="items-center justify-center"><Text className="text-[10px] font-semibold text-foreground">No</Text></View>
            <View style={{ width: NAME_W }} className="px-2 justify-center"><Text className="text-xs font-semibold text-foreground">Nama</Text></View>
            {hari.map((d) => (
              <View key={d} style={{ width: CELL_W }} className="items-center justify-center"><Text className="text-[10px] text-muted-foreground">{d}</Text></View>
            ))}
            {TOTAL.map((c) => (
              <View key={c} style={{ width: CELL_W }} className="items-center justify-center"><Text className="text-[10px] font-semibold text-foreground">{c}</Text></View>
            ))}
          </View>

          <FlatList
            data={rows}
            nestedScrollEnabled
            keyExtractor={(row) => String(row.id)}
            getItemLayout={(_, i) => ({ length: ROW_H, offset: ROW_H * i, index: i })}
            initialNumToRender={16}
            maxToRenderPerBatch={8}
            windowSize={7}
            renderItem={({ item, index }) => <Baris row={item} nomor={index + 1} hari={hari} warnaAlfa={colors.destructive} />}
          />
        </View>
      </ScrollView>
    </Card>
  );
}
