import React, { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { muatKontakBantuan, bukaWhatsApp, bukaEmail, type KontakBantuan } from "../utils/bantuan";

// Tombol "Hubungi Admin": WhatsApp ke nomor CS, atau membuat email ke alamat CS. Tidak tampil bila Admin IT belum mengisi kontaknya.
// varian "tautan" = satu kalimat kecil (layar masuk); varian "daftar" = dua baris menu (Profil).
export function HubungiAdmin({ konteks, varian = "tautan" }: { konteks?: string; varian?: "tautan" | "daftar" }) {
  const [k, setK] = useState<KontakBantuan | null>(null);
  useEffect(() => { let hidup = true; void muatKontakBantuan().then((x) => { if (hidup) setK(x); }); return () => { hidup = false; }; }, []);
  if (!k || (!k.wa && !k.email)) return null;

  if (varian === "daftar") {
    return (
      <View>
        {k.wa ? (
          <Pressable onPress={() => bukaWhatsApp(k, konteks)} className="flex-row items-center justify-between gap-3 py-3 active:opacity-70">
            <Text className="text-sm font-medium text-foreground flex-1">Hubungi {k.nama} lewat WhatsApp</Text>
            <Text className="text-xs text-muted-foreground">+{k.wa}</Text>
          </Pressable>
        ) : null}
        {k.email ? (
          <Pressable onPress={() => bukaEmail(k, konteks)} className={`flex-row items-center justify-between gap-3 py-3 active:opacity-70 ${k.wa ? "border-t border-border" : ""}`}>
            <Text className="text-sm font-medium text-foreground flex-1">Kirim email ke {k.nama}</Text>
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>{k.email}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <Text className="text-center text-xs text-muted-foreground">
      Ada kendala? Hubungi Admin lewat{" "}
      {k.wa ? <Text className="text-primary font-semibold" onPress={() => bukaWhatsApp(k, konteks)}>WhatsApp</Text> : null}
      {k.wa && k.email ? " atau " : null}
      {k.email ? <Text className="text-primary font-semibold" onPress={() => bukaEmail(k, konteks)}>email</Text> : null}.
    </Text>
  );
}
