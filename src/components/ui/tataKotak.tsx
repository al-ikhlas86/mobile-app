import React from "react";
import { GayaRata } from "./GayaRata";

// Every menu follows the square "Berita" look (cards edge to edge); only the dashboard keeps its rounded cards.
const TANPA = new Set(["main", "dashboard", "login"]);
export function tataKotak({ route, children }: { route: { name: string }; children: React.ReactNode }) {
  return TANPA.has(route.name) ? <>{children}</> : <GayaRata.Provider value>{children}</GayaRata.Provider>;
}
