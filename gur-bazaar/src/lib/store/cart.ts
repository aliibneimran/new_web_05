"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import { trackEvent } from "@/lib/tracking/client";

/**
 * Global cart state — persisted to localStorage.
 *
 * Cart identity key: variantId when the product is VARIABLE, otherwise
 * productId (simple products). The drawer (Quick Checkout) and the product
 * page (Instant Checkout) both feed from / into this store.
 */

export interface CartItem {
  /** Cart line key: `variantId` for variable products, `productId` for simple. */
  productId: string;
  variantId: string | null;
  slug: string;
  name: string; // Bangla display name
  variantTitle: string | null;
  sku: string | null;
  /** Effective unit price (sale price when present, else regular). */
  unitPrice: number;
  regularPrice: number;
  imageUrl: string | null;
  quantity: number;
  maxStock: number;
}

export function cartLineKey(item: Pick<CartItem, "productId" | "variantId">): string {
  return item.variantId ?? item.productId;
}

export interface AddToCartInput extends Omit<CartItem, "quantity"> {
  quantity?: number;
}

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  /** "cart" = browse/manage items · "checkout" = Quick Checkout form view */
  view: "cart" | "checkout";
  addItem: (input: AddToCartInput) => { ok: boolean; reason?: string };
  setQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clear: () => void;
  openCart: (view?: "cart" | "checkout") => void;
  closeCart: () => void;
  toggleCart: () => void;
  setView: (view: "cart" | "checkout") => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      view: "cart",

      addItem: (input) => {
        const items = get().items;
        const key = cartLineKey(input);
        const existing = items.find((i) => cartLineKey(i) === key);
        const quantity = input.quantity ?? 1;

        if (input.maxStock <= 0) {
          return { ok: false, reason: "দুঃখিত! পণ্যটি বর্তমানে স্টক আউট।" };
        }

        if (existing) {
          const next = Math.min(existing.quantity + quantity, input.maxStock);
          if (next === existing.quantity) {
            return { ok: false, reason: `স্টকে মোট ${input.maxStock} পিস আছে।` };
          }
          set({
            items: items.map((i) => (cartLineKey(i) === key ? { ...i, quantity: next } : i)),
          });
        } else {
          set({
            items: [...items, { ...input, quantity: Math.min(quantity, input.maxStock) }],
          });
        }

        // Meta Pixel / GA4 / GTM + server CAPI — fired from the single cart
        // mutation point so product page & product cards stay consistent.
        trackEvent("AddToCart", {
          content_ids: [input.sku ?? input.productId],
          content_name: input.name,
          content_type: "product",
          value: input.unitPrice * quantity,
          currency: "BDT",
          contents: [{ id: input.sku ?? input.productId, quantity, item_price: input.unitPrice }],
          num_items: quantity,
        });

        return { ok: true };
      },

      setQuantity: (key, quantity) => {
        set({
          items: get()
            .items.map((i) =>
              cartLineKey(i) === key
                ? { ...i, quantity: Math.max(1, Math.min(quantity, i.maxStock || i.quantity)) }
                : i
            )
            .filter((i) => i.quantity > 0),
        });
      },

      removeItem: (key) => {
        set({ items: get().items.filter((i) => cartLineKey(i) !== key) });
      },

      clear: () => set({ items: [] }),

      openCart: (view = "cart") => set({ isOpen: true, view }),
      closeCart: () => set({ isOpen: false }),
      toggleCart: () => set((s) => ({ isOpen: !s.isOpen })),
      setView: (view) => set({ view }),
    }),
    {
      name: "khati-bazar-cart-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }) as CartState,
    }
  )
);

/* ── Derived helpers (plain functions — safe to call outside React) ── */

export function cartSubtotal(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
}

export function cartTotalQuantity(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.quantity, 0);
}

export function findCartItem(items: CartItem[], key: string): CartItem | undefined {
  return items.find((i) => cartLineKey(i) === key);
}
