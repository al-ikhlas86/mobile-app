import { useEffect, useState } from "react";

/** How many of `jumlah` items to draw now: a first screenful at once, the rest in small batches so opening stays smooth. */
export function useBertahap(jumlah: number, sekali = 12): number {
  const [batas, setBatas] = useState(sekali);
  useEffect(() => {
    if (batas >= jumlah) return;
    const t = setTimeout(() => setBatas((b) => b + sekali), 50);
    return () => clearTimeout(t);
  }, [batas, jumlah, sekali]);
  return batas;
}
