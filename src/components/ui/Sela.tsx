import React, { useContext } from "react";
import { View } from "react-native";
import { GayaRata } from "./GayaRata";

// Jarak antarbaris FlatList. JANGAN pakai `gap` di contentContainerStyle: ruang pengganti baris yang tidak digambar (virtualisasi) dihitung
// tanpa gap, jadi daftar panjang membengkak dan bisa digulir terus ke ruang kosong.
export const Sela4 = () => <View style={{ height: 4 }} />;
// On boxed (edge to edge) screens every gap is thin, like a social feed.
const sela = (tinggi: number) => function Sela() {
  return <View style={{ height: useContext(GayaRata) ? 4 : tinggi }} />;
};
export const Sela8 = sela(8);
export const Sela10 = sela(10);
export const Sela12 = sela(12);
