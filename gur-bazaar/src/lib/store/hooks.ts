"use client";

import { useEffect, useState } from "react";

/**
 * True only after the component has mounted on the client.
 * Used to guard persisted Zustand state (cart/wishlist) against SSR
 * hydration mismatches — badges render after mount with real counts.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
