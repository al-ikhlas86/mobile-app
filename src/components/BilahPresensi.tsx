import React, { useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { LegacyScrollView as ScrollView } from "react-native-gesture-handler";
import { Calendar, ChevronDown, ChevronUp, Check, Search } from "lucide-react-native";
import { useThemeColors } from "../context/ThemeContext";
import { PanelKalender } from "./ui/SimpleCalendarPicker";

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

interface Props {
  tanggal: string; // "YYYY-MM-DD"
  onTanggal: (v: string) => void;
  cari: string;
  onCari: (v: string) => void;
  petunjukCari: string;
  kelas?: { nilai: string; pilihan: { value: string; label: string }[]; onPilih: (v: string) => void };
}

// One square strip: short date | search | class. The year is already in the green header above it.
// The calendar and class list open in the normal flow (not floating), so every row stays tappable inside a list header.
export function BilahPresensi({ tanggal, onTanggal, cari, onCari, petunjukCari, kelas }: Props) {
  const colors = useThemeColors();
  const [buka, setBuka] = useState<"tanggal" | "kelas" | null>(null);
  const [, bulan, hari] = tanggal.split("-").map(Number);
  const Panah = (aktif: boolean) => (aktif ? ChevronUp : ChevronDown);
  const PanahTanggal = Panah(buka === "tanggal");
  const PanahKelas = Panah(buka === "kelas");

  return (
    <View className="-mx-4">
      <View className="flex-row items-stretch bg-card border-y border-border" style={{ height: 46 }}>
        <Pressable onPress={() => setBuka(buka === "tanggal" ? null : "tanggal")} accessibilityLabel="Pilih tanggal" className="flex-row items-center px-3 border-r border-border" style={{ gap: 5 }}>
          <Calendar size={15} color={colors.mutedForeground} />
          <Text className="text-sm font-medium text-foreground">{hari} {BULAN[bulan - 1]}</Text>
          <PanahTanggal size={14} color={colors.mutedForeground} />
        </Pressable>
        <View className="flex-1 flex-row items-center px-3" style={{ gap: 6 }}>
          <Search size={16} color={colors.mutedForeground} />
          <TextInput value={cari} onChangeText={onCari} placeholder={petunjukCari} placeholderTextColor={colors.mutedForeground} onFocus={() => setBuka(null)} className="flex-1 text-sm text-foreground p-0" />
        </View>
        {kelas ? (
          <Pressable onPress={() => setBuka(buka === "kelas" ? null : "kelas")} accessibilityLabel="Pilih kelas" className="flex-row items-center px-2.5 border-l border-border" style={{ gap: 4, width: 136 }}>
            <Text numberOfLines={1} className="flex-1 text-sm font-medium text-foreground">{kelas.pilihan.find((o) => o.value === kelas.nilai)?.label ?? "Semua Kelas"}</Text>
            <PanahKelas size={14} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      {buka === "tanggal" ? (
        <View className="bg-card border-b border-border p-3">
          <PanelKalender value={tanggal} onChange={(v) => { onTanggal(v); setBuka(null); }} />
        </View>
      ) : null}
      {buka === "kelas" && kelas ? (
        <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled className="bg-card border-b border-border">
          {kelas.pilihan.map((o) => (
            <Pressable key={o.value} onPress={() => { kelas.onPilih(o.value); setBuka(null); }} className="flex-row items-center justify-between px-4 border-b border-border/50" style={{ height: 44 }}>
              <Text numberOfLines={1} className="flex-1 text-sm text-foreground">{o.label}</Text>
              {o.value === kelas.nilai ? <Check size={16} color={colors.primary} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
