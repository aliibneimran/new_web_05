"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

/**
 * Guest wishlist — persisted to localStorage.
 * Checkout is phone-first in Bangladesh e-commerce, so the wishlist is kept
 * client-side (works for anonymous visitors) instead of tying rows to a
 * Customer record. The header badge + /wishlist page read from this store.
 */

export interface WishlistItem {
  productId: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  regularPrice: number;
  salePrice: number | null;
  categoryName: string | null;
}

interface WishlistState {
  items: WishlistItem[];
  /** productId set — memo-free helper for O(1) lookups via has(). */
  toggle: (item: WishlistItem) => void;
  remove: (productId: string) => void;
  has: (productId: string) => boolean;
  clear: () => void;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      items: [],
      toggle: (item) => {
        const exists = get().items.some((i) => i.productId === item.productId);
        set({
          items: exists
            ? get().items.filter((i) => i.productId !== item.productId)
            : [...get().items, item],
        });
      },
      remove: (productId) =>
        set({ items: get().items.filter((i) => i.productId !== productId) }),
      has: (productId) => get().items.some((i) => i.productId === productId),
      clear: () => set({ items: [] }),
    }),
    {
      name: "khati-bazar-wishlist-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }) as WishlistState,
    }
  )
);
