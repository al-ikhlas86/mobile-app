import React from "react";
import { View } from "react-native";

// Jarak antarbaris FlatList. JANGAN pakai `gap` di contentContainerStyle: ruang pengganti baris yang tidak digambar (virtualisasi) dihitung
// tanpa gap, jadi daftar panjang membengkak dan bisa digulir terus ke ruang kosong.
export const Sela4 = () => <View style={{ height: 4 }} />;
export const Sela8 = () => <View style={{ height: 8 }} />;
export const Sela10 = () => <View style={{ height: 10 }} />;
export const Sela12 = () => <View style={{ height: 12 }} />;
