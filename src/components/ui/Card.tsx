import React, { useContext } from "react";
import { View, Pressable } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { GayaRata, GayaKotak } from "./GayaRata";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onPress?: () => void;
  padding?: "sm" | "md" | "lg" | "none";
}

const paddingMap = { none: "", sm: "p-2.5", md: "p-3.5", lg: "p-4" };

// Bayangan lembut hanya di mode terang (di latar gelap tidak terlihat); sama dengan versi web (src/styles/theme.css).
const BAYANGAN_TERANG = { boxShadow: "0 1px 2px rgba(23,32,27,0.10), 0 3px 10px rgba(23,32,27,0.08)" } as const;

export function Card({ children, className = "", onPress, padding = "md" }: CardProps) {
  const { isDark } = useTheme();
  // Inside a tabbed page a card spans the screen; cards sharing a row (flex-1, fixed width) keep their shape.
  const kotak = useContext(GayaKotak);
  const diHalamanKotak = useContext(GayaRata);
  const rata = diHalamanKotak && !/flex-1|w-\[/.test(className);
  const style = isDark || rata ? undefined : BAYANGAN_TERANG;
  const bentuk = rata ? "-mx-4 border-y" : kotak || diHalamanKotak ? "rounded-md border" : "rounded-2xl border";
  const classes = `bg-card ${bentuk} border-border ${paddingMap[padding]} ${className}`;
  const isi = rata ? <GayaKotak.Provider value><GayaRata.Provider value={false}>{children}</GayaRata.Provider></GayaKotak.Provider> : children;
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={style} className={`${classes} active:opacity-80`}>
        {isi}
      </Pressable>
    );
  }
  return <View style={style} className={classes}>{isi}</View>;
}
