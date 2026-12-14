import React from "react";
import { GayaRata } from "./GayaRata";
import { LingkupGeser } from "./PanelGeser";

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
