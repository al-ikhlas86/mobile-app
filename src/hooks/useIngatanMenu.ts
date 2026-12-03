import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getActiveSession } from "../services/authService";

// Padanan webview hooks/useIngatanMenu.ts: ada/tidaknya menu bersyarat diingat per akun supaya ikon tidak bergeser setiap kali layar dibuka.
const ingatan = new Map<string, boolean>();

export function useIngatanMenu(nama: string): [boolean, (nilai: boolean) => void] {
  const kunci = `alikhlas86_ada_${nama}_${getActiveSession()?.accountId ?? ""}`;
  const [, gambarUlang] = useState(0);
  useEffect(() => {
    if (ingatan.has(kunci)) return;
    AsyncStorage.getItem(kunci).then((v) => {
      if (v !== null && !ingatan.has(kunci)) { ingatan.set(kunci, v === "1"); gambarUlang((n) => n + 1); }
    }).catch(() => {});
  }, [kunci]);
  const simpan = useCallback((v: boolean) => {
    ingatan.set(kunci, v);
    void AsyncStorage.setItem(kunci, v ? "1" : "0").catch(() => {});
    gambarUlang((n) => n + 1);
  }, [kunci]);
  return [ingatan.get(kunci) ?? false, simpan];
}
