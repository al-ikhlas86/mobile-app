import React from "react";
import { GayaRata } from "./GayaRata";
import { LingkupGeser } from "./PanelGeser";
import { DiAtasTombolSistem } from "./AreaAman";

// Every menu follows the square "Berita" look (cards edge to edge); only the dashboard keeps its rounded cards.
const TANPA = new Set(["main", "dashboard", "login"]);
export function tataKotak({ route, children }: { route: { name: string }; children: React.ReactNode }) {
  // LingkupGeser: a screen's tab row and its pager find each other through it.
  return (
    <LingkupGeser>
      {TANPA.has(route.name) ? children : <GayaRata.Provider value>{children}</GayaRata.Provider>}
    </LingkupGeser>
  );
}

// Stack screens that have no bottom bar of their own also stop above the Android navigation buttons.
const URUS_SENDIRI = new Set(["main", "login"]);
export function tataLayarTumpuk(props: { route: { name: string }; children: React.ReactNode }) {
  const isi = tataKotak(props);
  return URUS_SENDIRI.has(props.route.name) ? isi : <DiAtasTombolSistem>{isi}</DiAtasTombolSistem>;
}
