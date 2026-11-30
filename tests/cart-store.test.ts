import { beforeEach, describe, expect, it } from "vitest";
import {
  selectCartSubtotal,
  selectCartTotalQty,
  useCartStore,
} from "@/lib/store/cart";

describe("Zustand cart store", () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
  });

  it("adds items, increments duplicates, and computes subtotal & qty", () => {
    const store = useCartStore.getState();
    store.addItem({
      productId: "p1",
      slug: "kaos-biru",
      name: "Kaos Biru",
      price: 119000,
      image: "/products/kaos-biru.png",
      size: "M",
      availableSizes: ["S", "M", "L"],
      color: "Biru",
      availableColors: ["Biru"],
    });
    store.addItem({
      productId: "p1",
      slug: "kaos-biru",
      name: "Kaos Biru",
      price: 119000,
      image: "/products/kaos-biru.png",
      size: "M",
      availableSizes: ["S", "M", "L"],
      color: "Biru",
      availableColors: ["Biru"],
    });

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].qty).toBe(2);
    expect(selectCartTotalQty(items)).toBe(2);
    expect(selectCartSubtotal(items)).toBe(238000);
  });

  it("merges quantities when updating size onto an already existing size variant", () => {
    const store = useCartStore.getState();
    const base = {
      productId: "p1",
      slug: "hoodie-hitam",
      name: "Hoodie Hitam",
      price: 269000,
      image: "/products/hoodie-hitam.png",
      availableSizes: ["S", "M", "L"],
      color: "Hitam",
      availableColors: ["Hitam"],
    };

    store.addItem({ ...base, size: "S", qty: 1 });
    store.addItem({ ...base, size: "L", qty: 2 });

    useCartStore.getState().updateSize("p1", "S", "Hitam", "L");

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].size).toBe("L");
    expect(items[0].qty).toBe(3);
  });
});
