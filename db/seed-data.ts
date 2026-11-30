import type { Product, ProductCategory } from "./schema";

export interface SeedProductInput {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ProductCategory;
  price: number;
  images: string[];
  tryOnImage: string;
  tryOnPrompt: string;
  sizes: string[];
  colors: string[];
  badge: string | null;
  isActive: boolean;
}

export const SEED_PRODUCTS: SeedProductInput[] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    slug: "kaos-polo-biru",
    name: "Kaos Polo Biru",
    description:
      "Polo shirt piqué katun breathable warna biru navy dengan potongan rapi untuk gaya smart-casual harian.",
    category: "atasan",
    price: 169000,
    images: ["garments/kaos-polo-biru.png"],
    tryOnImage: "garments/kaos-polo-biru.png",
    tryOnPrompt:
      "Substitute the current top with a navy blue collared polo shirt with a small white chest emblem",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Biru Navy"],
    badge: "Populer",
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    slug: "kaos-biru",
    name: "Kaos Biru Essential",
    description:
      "Kaos katun combed 24s super lembut dengan warna biru klasik, ringan dan adem dipakai seharian.",
    category: "atasan",
    price: 119000,
    images: ["garments/kaos-biru.png"],
    tryOnImage: "garments/kaos-biru.png",
    tryOnPrompt:
      "Substitute the current top with a navy blue short-sleeve crew neck cotton t-shirt",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Biru Navy"],
    badge: null,
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    slug: "hoodie-hitam",
    name: "Hoodie Hitam Zip-Up",
    description:
      "Hoodie fleece tebal warna hitam pekat dengan resleting depan dan saku samping, cocok buat nongkrong malam.",
    category: "outer",
    price: 269000,
    images: ["garments/hoodie-hitam.png"],
    tryOnImage: "garments/hoodie-hitam.png",
    tryOnPrompt:
      "Substitute the current top with a black zip-up fleece hoodie sweatshirt with hood",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Hitam"],
    badge: "Terlaris",
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    slug: "jas-hujan-kuning",
    name: "Jas Hujan Kuning Urban",
    description:
      "Jaket waterproof kuning cerah ber-hoodie yang tahan angin dan hujan ringan, tetap stylish saat mendung.",
    category: "outer",
    price: 299000,
    images: ["garments/jas-hujan-kuning.png"],
    tryOnImage: "garments/jas-hujan-kuning.png",
    tryOnPrompt:
      "Substitute the current top with a bright yellow waterproof hooded rain jacket with front zipper",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Kuning"],
    badge: "Populer",
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    slug: "blazer-biru-dasi",
    name: "Blazer Biru + Dasi",
    description:
      "Set blazer formal navy tailored dipadukan dengan kemeja biru muda dan dasi navy, siap untuk presentasi atau acara spesial.",
    category: "outer",
    price: 449000,
    images: ["garments/blazer-biru-dasi.png"],
    tryOnImage: "garments/blazer-biru-dasi.png",
    tryOnPrompt:
      "Substitute the current top with a tailored navy blue blazer worn over a light blue dress shirt and navy tie",
    sizes: ["M", "L", "XL"],
    colors: ["Biru Navy"],
    badge: "Eksklusif",
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000006",
    slug: "crewneck-abu",
    name: "Crewneck Abu Minimalis",
    description:
      "Sweatshirt crewneck abu heather potongan relaxed fit dengan bahan baby terry hangat dan nyaman.",
    category: "atasan",
    price: 219000,
    images: ["garments/crewneck-abu.png"],
    tryOnImage: "garments/crewneck-abu.png",
    tryOnPrompt:
      "Substitute the current top with a heather grey long-sleeve crewneck sweatshirt with bold graphic print on the chest",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Abu-abu"],
    badge: null,
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000007",
    slug: "baby-tee-pink",
    name: "Baby Tee Pink Pastel",
    description:
      "Baby tee rib-knit warna pink pastel lembut dengan potongan crop pas badan, manis dipadukan dengan denim atau rok.",
    category: "atasan",
    price: 129000,
    images: ["garments/baby-tee-pink.png"],
    tryOnImage: "garments/baby-tee-pink.png",
    tryOnPrompt:
      "Substitute the current top with a fitted pastel pink ribbed cotton short-sleeve baby tee t-shirt",
    sizes: ["S", "M", "L"],
    colors: ["Pink Pastel"],
    badge: "Baru",
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000008",
    slug: "jersey-retro-hijau",
    name: "Jersey Retro Hijau",
    description:
      "Jersey blokecore vintage warna hijau emerald dengan list kerah V-neck putih-kuning dan bahan dry-fit adem.",
    category: "atasan",
    price: 189000,
    images: ["garments/jersey-retro-hijau.png"],
    tryOnImage: "garments/jersey-retro-hijau.png",
    tryOnPrompt:
      "Substitute the current top with a vintage emerald green short-sleeve retro football jersey with white V-neck collar and classic vertical stripes",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Hijau Emerald"],
    badge: "Baru",
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000009",
    slug: "kemeja-batik",
    name: "Kemeja Batik Modern",
    description:
      "Kemeja batik katun primis motif parang kontemporer bernuansa cokelat sogan dan navy, rapi untuk kantor maupun kondangan.",
    category: "atasan",
    price: 249000,
    images: ["garments/kemeja-batik.png"],
    tryOnImage: "garments/kemeja-batik.png",
    tryOnPrompt:
      "Substitute the current top with an Indonesian brown and navy patterned batik short-sleeve collared button-up shirt",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Cokelat Sogan"],
    badge: "Populer",
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000010",
    slug: "topi-hitam",
    name: "Topi Hitam Baseball",
    description:
      "Topi baseball twill katun warna hitam klasik dengan strap belakang adjustable, melengkapi outfit kasualmu.",
    category: "topi",
    price: 89000,
    images: ["garments/topi-hitam.png"],
    tryOnImage: "garments/topi-hitam.png",
    tryOnPrompt:
      "Substitute the current headwear with a black cotton baseball cap with embroidered front emblem",
    sizes: ["All Size"],
    colors: ["Hitam"],
    badge: null,
    isActive: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000011",
    slug: "beanie-biru",
    name: "Beanie Biru Rajut",
    description:
      "Kupluk rajut lembut warna biru navy dengan lipatan rib elastis, hangat dan nyaman untuk cuaca dingin.",
    category: "topi",
    price: 99000,
    images: ["garments/beanie-biru.png"],
    tryOnImage: "garments/beanie-biru.png",
    tryOnPrompt:
      "Substitute the current headwear with a navy blue ribbed knit beanie hat with folded cuff",
    sizes: ["All Size"],
    colors: ["Biru Navy"],
    badge: "Baru",
    isActive: true,
  },
];

export function getFallbackSeedProducts(): Product[] {
  const now = new Date("2026-01-01T00:00:00Z");
  return SEED_PRODUCTS.map((item) => ({
    ...item,
    createdAt: now,
  }));
}
