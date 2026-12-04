import React, { useEffect, useState } from "react";
import { DeviceEventEmitter, Text, View } from "react-native";

// Muncul hanya bila layar menampilkan data simpanan karena server tidak bisa dihubungi (services/simpananData.ts).
export function SpandukLuring() {
  const [luring, setLuring] = useState(false);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener("data-luring", setLuring);
    return () => sub.remove();
  }, []);
  if (!luring) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 110, alignItems: "center", zIndex: 60 }}>
      <Text style={{ backgroundColor: "#b45309", color: "#fff", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, overflow: "hidden", fontSize: 12, fontWeight: "600" }}>
        Tidak ada internet: data terakhir
      </Text>
    </View>
  );
}
