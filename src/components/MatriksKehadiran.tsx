import React from "react";
import { View, Text, ScrollView } from "react-native";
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

// Monthly attendance grid. The whole table slides sideways (a frozen name column leaves too little room on small
// phones); only the day numbers stay on top while the rows scroll down.
export function MatriksKehadiran({ rows, daysInMonth }: { rows: MatrixRow[]; daysInMonth: number }) {
  const colors = useThemeColors();
  const hari = Array.from({ length: daysInMonth }, (_, i) => i + 1);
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

          <ScrollView nestedScrollEnabled>
            {rows.map((row, i) => (
              <View key={row.id} className="flex-row border-b border-border/50" style={{ height: ROW_H }}>
                <View style={{ width: NO_W }} className="items-center justify-center"><Text className="text-xs text-muted-foreground">{i + 1}</Text></View>
                <View style={{ width: NAME_W }} className="px-2 justify-center"><Text className="text-xs text-foreground" numberOfLines={1}>{row.nama}</Text></View>
                {hari.map((d) => {
                  const code = row.harian[String(d)] ?? "-";
                  return (
                    <View key={d} style={{ width: CELL_W, backgroundColor: STATUS_BG[code] }} className="items-center justify-center">
                      <Text style={{ color: STATUS_TEXT[code] ?? "#6E776F", fontSize: 10, fontWeight: code === "A" ? "700" : "400" }}>{code}</Text>
                    </View>
                  );
                })}
                {TOTAL.map((c) => (
                  <View key={c} style={{ width: CELL_W }} className="items-center justify-center">
                    <Text className={`text-xs text-foreground ${c === "H" || c === "A" ? "font-medium" : ""}`} style={c === "A" ? { color: colors.destructive } : undefined}>{row.totals[c]}</Text>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </ScrollView>
    </Card>
  );
}
