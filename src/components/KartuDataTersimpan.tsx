import React, { useCallback, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { HardDrive } from "lucide-react-native";
import { Card } from "./ui/Card";
import { Button } from "./ui/Button";
import { useThemeColors } from "../context/ThemeContext";
import { BATAS, aturSimpanDiPerangkat, hapusSimpanan, muatSimpanan, simpanDiPerangkat, ukuranSimpanan } from "../services/simpananData";

const ukuranTeks = (byte: number) => (byte >= 1_000_000 ? `${(byte / 1_000_000).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(byte / 1000)} KB`);

/** Profil: pilihan menyimpan data layar di HP supaya menu yang pernah dibuka tampil seketika. */
export function KartuDataTersimpan({ adminIt }: { adminIt: boolean }) {
  const colors = useThemeColors();
  const [nyala, setNyala] = useState(simpanDiPerangkat());
  const [ukuran, setUkuran] = useState(ukuranSimpanan());
  const segarkan = useCallback(() => { setNyala(simpanDiPerangkat()); setUkuran(ukuranSimpanan()); }, []);
  useFocusEffect(useCallback(() => { void muatSimpanan().then(segarkan); }, [segarkan]));

  const ganti = async () => {
    const baru = !nyala;
    setNyala(baru);
    await aturSimpanDiPerangkat(baru);
    segarkan();
  };
  const aktif = nyala && !adminIt;

  return (
    <Card padding="md">
      <Text className="text-sm font-semibold text-foreground mb-3">Data Tersimpan</Text>
      <Pressable onPress={ganti} disabled={adminIt} className="flex-row items-center gap-3 py-1" accessibilityRole="switch" accessibilityState={{ checked: aktif, disabled: adminIt }}>
        <View className="w-8 h-8 rounded-md bg-emerald-50 dark:bg-emerald-900/10 items-center justify-center">
          <HardDrive size={16} color={colors.primary} />
        </View>
        <View className="flex-1">
          <Text className="text-sm font-medium text-foreground">Simpan data di HP</Text>
          <Text className="text-xs text-muted-foreground">
            {adminIt ? "Akun Admin IT tidak menyimpan data di HP demi keamanan." : aktif ? "Menu yang pernah dibuka langsung tampil, lalu diperbarui." : "Data hanya diingat selama aplikasi terbuka."}
          </Text>
        </View>
        <View className={`w-10 h-6 rounded-full px-0.5 justify-center ${aktif ? "bg-primary" : "bg-muted"}`}>
          <View className={`w-5 h-5 rounded-full bg-white ${aktif ? "self-end" : "self-start"}`} />
        </View>
      </Pressable>
      {aktif && (
        <View className="flex-row items-center gap-3 mt-3 pt-3 border-t border-border">
          <Text className="text-xs text-muted-foreground flex-1">Terpakai {ukuranTeks(ukuran)} dari paling banyak {ukuranTeks(BATAS.totalDiHp)}. Data lama terhapus sendiri.</Text>
          <Button size="sm" variant="outline" disabled={ukuran === 0} onPress={() => { hapusSimpanan(); setUkuran(0); }}>Hapus</Button>
        </View>
      )}
    </Card>
  );
}
