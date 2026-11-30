"use client";

import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

import { SHIPPING_COST_FLAT } from "@/lib/format";

export { SHIPPING_COST_FLAT };

export interface CartItemData {
  productId: string;
  slug: string;
  name: string;
  price: number;
  image: string;
  size: string;
  availableSizes: string[];
  color: string;
  availableColors: string[];
  qty: number;
}

export function getCartItemKey(
  productId: string,
  size: string,
  color: string
): string {
  return `${productId}__${size}__${color}`;
}

export interface CartStoreState {
  items: CartItemData[];
  addItem: (item: Omit<CartItemData, "qty"> & { qty?: number }) => void;
  removeItem: (productId: string, size: string, color: string) => void;
  updateQty: (
    productId: string,
    size: string,
    color: string,
    qty: number
  ) => void;
  updateSize: (
    productId: string,
    oldSize: string,
    color: string,
    newSize: string
  ) => void;
  clearCart: () => void;
}

export function selectCartSubtotal(items: CartItemData[]): number {
  return items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

export function selectCartTotalQty(items: CartItemData[]): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

export const useCartStore = create<CartStoreState>()(
  persist(
    (set) => ({
      items: [],

      addItem: (incoming) =>
        set((state) => {
          const addQty = Math.max(1, Math.min(20, incoming.qty ?? 1));
          const key = getCartItemKey(
            incoming.productId,
            incoming.size,
            incoming.color
          );
          const idx = state.items.findIndex(
            (i) => getCartItemKey(i.productId, i.size, i.color) === key
          );

          if (idx >= 0) {
            const updated = [...state.items];
            updated[idx] = {
              ...updated[idx],
              qty: Math.min(20, updated[idx].qty + addQty),
            };
            return { items: updated };
          }

          return {
            items: [...state.items, { ...incoming, qty: addQty }],
          };
        }),

      removeItem: (productId, size, color) =>
        set((state) => {
          const key = getCartItemKey(productId, size, color);
          return {
            items: state.items.filter(
              (i) => getCartItemKey(i.productId, i.size, i.color) !== key
            ),
          };
        }),

      updateQty: (productId, size, color, qty) =>
        set((state) => {
          const key = getCartItemKey(productId, size, color);
          if (qty <= 0) {
            return {
              items: state.items.filter(
                (i) => getCartItemKey(i.productId, i.size, i.color) !== key
              ),
            };
          }
          const clamped = Math.min(20, Math.floor(qty));
          return {
            items: state.items.map((i) =>
              getCartItemKey(i.productId, i.size, i.color) === key
                ? { ...i, qty: clamped }
                : i
            ),
          };
        }),

      updateSize: (productId, oldSize, color, newSize) =>
        set((state) => {
          if (oldSize === newSize) return state;
          const oldKey = getCartItemKey(productId, oldSize, color);
          const newKey = getCartItemKey(productId, newSize, color);

          const sourceItem = state.items.find(
            (i) => getCartItemKey(i.productId, i.size, i.color) === oldKey
          );
          if (!sourceItem) return state;

          const existingTarget = state.items.find(
            (i) => getCartItemKey(i.productId, i.size, i.color) === newKey
          );

          if (existingTarget) {
            return {
              items: state.items
                .filter(
                  (i) => getCartItemKey(i.productId, i.size, i.color) !== oldKey
                )
                .map((i) =>
                  getCartItemKey(i.productId, i.size, i.color) === newKey
                    ? { ...i, qty: Math.min(20, i.qty + sourceItem.qty) }
                    : i
                ),
            };
          }

          return {
            items: state.items.map((i) =>
              getCartItemKey(i.productId, i.size, i.color) === oldKey
                ? { ...i, size: newSize }
                : i
            ),
          };
        }),

      clearCart: () => set({ items: [] }),
    }),
    {
      name: "cobain-cart",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? window.localStorage : noopStorage
      ),
    }
  )
);
