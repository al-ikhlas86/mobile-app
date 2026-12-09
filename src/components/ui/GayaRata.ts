import { createContext } from "react";

// True inside a tabbed page: cards and the child picker go edge to edge, like the Berita feed.
export const GayaRata = createContext(false);
// Stays true inside the cards of such a page, so buttons and fields there are square-ish too.
export const GayaKotak = createContext(false);
