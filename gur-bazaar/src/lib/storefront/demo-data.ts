/**
 * Demo dataset — mirrors `prisma/seed.ts` one-to-one.
 * Used when DATABASE_URL / NEXT_PUBLIC_SUPABASE_URL are not configured so the
 * storefront renders fully in preview & first-run states. In production every
 * query in `lib/storefront/queries.ts` reads real Prisma data instead.
 */

import { normalizeLandingContent, type LandingContent } from "@/lib/landing-content";
import type {
  StoreBrand,
  StoreCampaign,
  StoreCategory,
  StorePaymentMethod,
  StoreProductCard,
  StoreProductDetail,
  StoreReview,
  StoreVariant,
  StoreZone,
} from "@/lib/storefront/types";

/* ────────────────────────────── Zones ─────────────────────────────── */

export const DEMO_ZONES: StoreZone[] = [
  { id: "demo-zone-inside", name: "Inside Dhaka", nameBn: "ঢাকার ভিতরে", charge: 60, estimatedDays: "১-২ দিন", freeDeliveryThreshold: null },
  { id: "demo-zone-sub", name: "Sub-Dhaka", nameBn: "ঢাকার পাশে", charge: 80, estimatedDays: "২-৩ দিন", freeDeliveryThreshold: null },
  { id: "demo-zone-outside", name: "Outside Dhaka", nameBn: "ঢাকার বাইরে", charge: 120, estimatedDays: "৩-৫ দিন", freeDeliveryThreshold: null },
];

/* ───────────────────────── Payment methods ────────────────────────── */

export const DEMO_PAYMENT_METHODS: StorePaymentMethod[] = [
  {
    id: "demo-pay-cod",
    code: "COD",
    name: "Cash on Delivery",
    nameBn: "ক্যাশ অন ডেলিভারি",
    instructions: "পণ্য হাতে পেয়ে ডেলিভারি ম্যানকে টাকা পরিশোধ করুন।",
    accountNumber: null,
    isOnline: false,
  },
  {
    id: "demo-pay-bkash",
    code: "BKASH",
    name: "bKash (Send Money)",
    nameBn: "বিকাশ (সেন্ড মানি)",
    instructions: "01712-345678 নম্বরে সেন্ড মানি করে TrxID নিচে লিখুন। (ডেমো নম্বর — অ্যাডমিন প্যানেলের Payment Methods থেকে আসল নম্বর সেট করুন)",
    accountNumber: "01712345678",
    isOnline: false,
  },
  {
    id: "demo-pay-nagad",
    code: "NAGAD",
    name: "Nagad (Send Money)",
    nameBn: "নগদ (সেন্ড মানি)",
    instructions: "01812-345678 নম্বরে সেন্ড মানি করে TrxID নিচে লিখুন। (ডেমো নম্বর)",
    accountNumber: "01812345678",
    isOnline: false,
  },
];

/* ─────────────────────────── Categories ───────────────────────────── */

export const DEMO_CATEGORIES: StoreCategory[] = [
  {
    id: "demo-cat-gur", name: "গুড়", nameBn: "খেজুরের গুড়", slug: "gur", imageUrl: null,
    description: "শীতের রসিকতা — খাঁটি খেজুর রস থেকে তৈরি পাটালি ও ঝোলা গুড়",
    sortOrder: 1,
    children: [
      { id: "demo-cat-patali", name: "পাটালি গুড়", nameBn: "পাটালি গুড়", slug: "patali-gur", imageUrl: null, description: "শক্ত পাটালি আকৃতির খেজুরের গুড়", sortOrder: 1, children: [] },
      { id: "demo-cat-jhola", name: "ঝোলা গুড়", nameBn: "ঝোলা গুড়", slug: "jhola-gur", imageUrl: null, description: "তরল/ঝোলা অবস্থার নলেন গুড়", sortOrder: 2, children: [] },
    ],
  },
  {
    id: "demo-cat-modhu", name: "মধু", nameBn: "খাঁটি মধু", slug: "modhu", imageUrl: null,
    description: "সুন্দরবন, লিচু ও সরিষা ফুলের ১০০% খাঁটি মধু",
    sortOrder: 2, children: [],
  },
  {
    id: "demo-cat-ghee", name: "ঘি", nameBn: "ঘানি ঘি", slug: "ghee", imageUrl: null,
    description: "ঐতিহ্যবাহী ঘানি পদ্ধতিতে তৈরি খাঁটি গরুর ঘি",
    sortOrder: 3, children: [],
  },
  {
    id: "demo-cat-organic", name: "অর্গানিক পণ্য", nameBn: "অর্গানিক পণ্য", slug: "organic-products", imageUrl: null,
    description: "ঘানি তেল, দেশি চালের গুঁড়া ও অন্যান্য অর্গানিক নিত্যপণ্য",
    sortOrder: 4, children: [],
  },
];

export const DEMO_BRANDS: StoreBrand[] = [
  { id: "demo-brand-kb", name: "খাঁটি বাজার", nameBn: "খাঁটি বাজার", slug: "khati-bazar", logoUrl: null },
  { id: "demo-brand-sundarban", name: "সুন্দরবন সংগ্রহ", nameBn: "সুন্দরবন সংগ্রহ", slug: "sundarban-collection", logoUrl: null },
  { id: "demo-brand-ghani", name: "ঘানি ঘর", nameBn: "ঘানি ঘর", slug: "ghani-ghor", logoUrl: null },
];

/* ────────────────────── Flash sale (rolling 10 days) ─────────────────────── */

export const DEMO_CAMPAIGN: StoreCampaign = {
  id: "demo-campaign-gur-mela",
  name: "শীতের গুড় মেলা",
  nameBn: "শীতের গুড় মেলা — সব গুড়ে ১০% ছাড়",
  slug: "shiter-gur-mela",
  discountType: "PERCENTAGE",
  discountValue: 10,
  startsAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  endsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
};

/* ─────────────────────────── Variants helper ──────────────────────────── */

function variantsOf(baseSku: string, productSlug: string, rows: { weight: string; regularPrice: number; salePrice: number | null; stockQty: number }[]): StoreVariant[] {
  return rows.map((v, idx) => ({
    id: `demo-var-${baseSku.toLowerCase()}-${v.weight.replace(/[^a-z0-9]/gi, "").toLowerCase()}`,
    sku: `${baseSku}-${v.weight.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()}`,
    title: `${v.weight.replace("gm", " গ্রাম").replace("kg", " কেজি").trim()}`,
    regularPrice: v.regularPrice,
    salePrice: v.salePrice,
    stockQty: v.stockQty,
    lowStockThreshold: 5,
    imageUrl: null,
    isDefault: idx === 0,
  }));
}

/* ────────────────────────────── Products ─────────────────────────────── */

function card(partial: Omit<StoreProductCard, "createdAt"> & { createdAt?: string }): StoreProductCard {
  return { createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(), ...partial };
}

export interface DemoProduct extends StoreProductDetail {
  campaignSlug: string | null;
  reviews: StoreReview[];
}

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

export const DEMO_PRODUCTS: DemoProduct[] = [
  {
    ...card({
      id: "demo-prod-patali",
      name: "Date Palm Patali Jaggery",
      nameBn: "খেজুরের পাটালি গুড়",
      slug: "khejurer-patali-gur",
      unit: "pcs",
      type: "VARIABLE",
      tags: ["শীতের পণ্য", "বেস্ট সেলার", "খেজুর রস"],
      ratingAvg: 4.8,
      ratingCount: 3,
      soldCount: 1240,
      regularPrice: 550,
      salePrice: 480,
      totalStock: 84,
      imageUrl: null,
      imageAlt: null,
      categoryName: "পাটালি গুড়",
      categorySlug: "patali-gur",
      brandName: "খাঁটি বাজার",
      isFeatured: true,
      isBestSeller: true,
    }),
    shortDescription: "শীতের ভোরে সংগৃহীত তাজা খেজুর রস থেকে চান্দপুরের দক্ষ গুড়-কারিগরদের হাতে তৈরি খাঁটি পাটালি গুড়।",
    description:
      "মধ্যযুগ থেকে বাংলার শীতের সবচেয়ে প্রিয় মিষ্টতা — খেজুরের পাটালি গুড়। প্রতি শীতে ব্রিকের শেষ রাত থেকে ভোর পর্যন্ত কষ্টার্জিতভাবে সংগ্রহ করা তাজা খেজুর রস প্রথমে খড়কুটো ছেঁকে পরিষ্কার করা হয়, তারপর মাটির হাঁড়িতে ধীস আঁচে ঘনীভূত করে পাটালি ঢালা হয়। কোনো চিনি, সাদা ময়লা বা কৃত্রিম রঙ নেই — শুধু খেজুর রসের সেই চিরচেনা ক্যারামেল সুগন্ধ। পায়েস, পিঠাপুলি, চিঁড়ে-মুড়কি কিংবা গরম ভাতে ঘি দিয়ে — যেভাবেই খান, শীতের স্মৃতি ফিরে আসবে।",
    metaDescription: "১০০% খাঁটি খেজুরের পাটালি গুড় — চান্দপুরের কারিগরদের হাতে তৈরি। সারা বাংলাদেশে হোম ডেলিভারি, ক্যাশ অন ডেলিভারি।",
    images: [],
    variants: variantsOf("KB-GUR-PAT", "khejurer-patali-gur", [
      { weight: "500gm", regularPrice: 550, salePrice: 480, stockQty: 42 },
      { weight: "1kg", regularPrice: 1000, salePrice: 850, stockQty: 28 },
      { weight: "2kg", regularPrice: 1950, salePrice: 1650, stockQty: 14 },
    ]),
    landing: normalizeLandingContent({
      heroHighlights: [
        { title: "ভোরের তাজা রস", desc: "প্রতিদিন ভোর ৪টায় সংগৃহীত খেজুর রস থেকেই দিনে দিনে গুড় তৈরি হয়।" },
        { title: "মাটির হাঁড়িতে কষা", desc: "ইন্ডাস্ট্রিয়াল পাত্র নয় — ঐতিহ্যবাহী মাটির হাঁড়িতে ধীস আঁচে কষানো।" },
        { title: "চিনি-মিশ্রণ মুক্ত", desc: "ল্যাব টেস্টে প্রমাণিত — কোনো চিনি বা কৃত্রিম মিষ্টি নেই।" },
      ],
      bulletBenefits: [
        "১০০% খাঁটি খেজুর রসের গুড় — ভেজাল মুক্ত",
        "প্রাকৃতিক ক্যারামেল রঙ ও সুগন্ধ — কোনো রাসায়নিক নেই",
        "প্রতিটি পাটালি শুঁকনো খড়-প্যাকে নিরাপদে মোড়ানো",
        "শীত মৌসুমের টাটকা স্টক — সারা বছর ভ্যাকুয়াম প্যাকে সতেজতা",
        "পিঠা, পায়েস, শর্বত, ভর্তপিঠা — সব রান্নায় আদর্শ",
      ],
      productionProcess: [
        "রাতের শেষ প্রহরে গাছ থেকে রস সংগ্রহ (টাপিং)",
        "খড়কুটো ফিল্টারে রস ছাঁকা ও পরিষ্কার করা",
        "মাটির হাঁড়িতে ৪-৫ ঘণ্টা ধীস আঁচে ঘনীভূত করা",
        "পাটালি ছাঁচে ঢেলে ঠান্ডা করে শক্ত করা",
        "খড়-প্যাকে মুড়িয়ে সাথে সাথে চালান",
      ],
      nutritionalBenefits: [
        "প্রাকৃতিক আয়রন ও খনিজের ভালো উৎস",
        "পরিমিত খাওয়ায় চিনির চেয়ে স্বাস্থ্যসম্মত বিকল্প",
        "শীতে শরীর উষ্ণ রাখতে সহায়ক",
      ],
      faqs: [
        { q: "গুড় কি ভেজাল নয় তা কীভাবে নিশ্চিত?", a: "আমরা নিজস্ব সংগ্রহ দল দিয়ে চান্দপুর ও ফরিদগঞ্জ অঞ্চলের নির্বাচিত গুড়-কারিগরদের কাছ থেকে সরাসরি সংগ্রহ করি এবং প্রতিটি ব্যাচ স্যাম্পল ল্যাব টেস্ট করাই।" },
        { q: "সারা বছর কি পাওয়া যাবে?", a: "খেজুর রসের মৌসুম ডিসেম্বর-ফেব্রুয়ারি। মৌসুমের স্টক ভ্যাকুয়াম প্যাকিংয়ে সারা বছর সরবরাহ রাখার চেষ্টা করি, তবে মৌসুমের গুড়ই সবচেয়ে সতেজ।" },
        { q: "ডেলিভারিতে গুড় ভেঙে যাবে তো?", a: "প্রতিটি পাটালি খড়-প্যাকে মোড়ানো হয় এবং বাবল-র‍্যাপে সুরক্ষিতভাবে পাঠানো হয়। ভাঙা পণ্য পেলে ছবি দিয়ে রিপ্লেসমেন্ট পাবেন।" },
      ],
    }),
    campaignSlug: "shiter-gur-mela",
    reviews: [
      { id: "demo-rv-1", customerName: "শারমিন আক্তার", rating: 5, title: "একদম গ্রামের হাঁড়ির গুড়!", comment: "একদম গ্রামের হাঁড়ির গুড়ের মতো! পিঠা বানানোর জন্য পারফেক্ট। প্যাকেজিংও খুব ভালো ছিল।", isVerifiedPurchase: true, createdAt: new Date(now - 6 * DAY).toISOString() },
      { id: "demo-rv-2", customerName: "তানভীর হাসান", rating: 5, title: "ঢাকায় এত খাঁটি গুড় আগে পাইনি", comment: "ঢাকায় এত খাঁটি পাটালি গুড় আগে পাইনি। সুগন্ধ নিলেই বুঝবেন আসল খেজুর রসের।", isVerifiedPurchase: true, createdAt: new Date(now - 12 * DAY).toISOString() },
      { id: "demo-rv-3", customerName: "রুমানা ইয়াসমিন", rating: 4, title: "দারুণ, তবে স্টক বছরজুড়ে থাকুক", comment: "কোয়ালিটি দারুণ, ডেলিভারি ২ দিনে পেয়েছি। চাই বছরজুড়ে স্টক থাকুক।", isVerifiedPurchase: true, createdAt: new Date(now - 20 * DAY).toISOString() },
    ],
  },
  {
    ...card({
      id: "demo-prod-jhola",
      name: "Nolen Jhola Liquid Jaggery",
      nameBn: "নলেন ঝোলা গুড়",
      slug: "nolen-jhola-gur",
      unit: "jar",
      type: "VARIABLE",
      tags: ["শীতের পণ্য", "তরল গুড়"],
      ratingAvg: 5,
      ratingCount: 1,
      soldCount: 640,
      regularPrice: 600,
      salePrice: 550,
      totalStock: 48,
      imageUrl: null,
      imageAlt: null,
      categoryName: "ঝোলা গুড়",
      categorySlug: "jhola-gur",
      brandName: "সুন্দরবন সংগ্রহ",
      isFeatured: true,
      isBestSeller: false,
    }),
    shortDescription: "ঝরঝরে তরল নলেন গুড় — গরম রুটি, পায়েস কিংবা দইয়ের জন্য অতুলনীয়। কাচের জারে সিলড।",
    description:
      "ঝোলা গুড় হলো খেজুর রসের সেই প্রথম ঘনীভবন — যখন রস কষে ঝরঝরে তরল সিরাপ হয়ে ওঠে, কিন্তু পাটালিতে ঢালার আগেই নামিয়ে ফেলা হয়। এতে রসের তাজা ভাব ও সুগন্ধ সবচেয়ে বেশি ধরে রাখা যায়। সুন্দরবন সংগ্রহের কারিগররা প্রতিদিন সকালের মধ্যে বোতলজাত করে শীতল পরিবহণে পাঠান। কাচের জারে সিল করা বলে মেসি বানানো, দই-ঘোলা, গরম রুটি কিংবা ঠান্ডা শর্বতে — সবখানে একই তাজা স্বাদ।",
    metaDescription: "ঝরঝরে তরল নলেন ঝোলা গুড় — কাচের জারে সিলড। খাঁটি খেজুর রসের প্রথম কষ। সারা দেশে ডেলিভারি।",
    images: [],
    variants: variantsOf("KB-GUR-JHL", "nolen-jhola-gur", [
      { weight: "500gm", regularPrice: 600, salePrice: 550, stockQty: 30 },
      { weight: "1kg", regularPrice: 1150, salePrice: 1050, stockQty: 18 },
    ]),
    landing: normalizeLandingContent({
      heroHighlights: [
        { title: "ঝরঝরে ফার্স্ট-কষ", desc: "পাটালি ঢালার আগেই নামানো হয় বলে রসের তাজা সুগন্ধ পুরোটা থাকে।" },
        { title: "কাচের জারে সিলড", desc: "ফুড-গ্রেড কাচের জারে হিট-সিল — লিক বা দুর্গন্ধের ঝুঁকি নেই।" },
        { title: "মৌসুমি লিমিটেড স্টক", desc: "শুধু শীতের মৌসুমে সীমিত পরিমাণে সরবরাহ হয়।" },
      ],
      bulletBenefits: [
        "১০০% তরল খেজুর রসের গুড় — চিনি বা জেল মেশানো নয়",
        "কাচের জারে এয়ারটাইট প্যাকিং — ফ্রিজে ৬ মাস ভালো থাকে",
        "পিঠা-পায়েস থেকে দই-মিষ্টান্ন — সব রান্নায় সহজে মেশে",
        "প্রতি ব্যাচে উৎপাদন তারিখ ছাপানো",
      ],
      faqs: [
        { q: "ঝোলা গুড় কীভাবে সংরক্ষণ করব?", a: "ফ্রিজে রাখলে ৪-৬ মাস পর্যন্ত ভালো থাকে। ব্যবহারের সময় শুকনো চামচ ব্যবহার করুন।" },
        { q: "সান্দেশ/মিষ্টি বানাতে ব্যবহার করা যাবে?", a: "অবশ্যই — তরল হওয়ায় মিষ্টির ঘোল ও স্যান্ডেশে খুব সহজে মিশে যায়।" },
      ],
    }),
    campaignSlug: "shiter-gur-mela",
    reviews: [
      { id: "demo-rv-4", customerName: "ফারহানা রহমান", rating: 5, title: "লিক-প্রুফ প্যাকেজিং", comment: "দই বানাতে ব্যবহার করেছি — সুপারব! জার প্যাকেজিং লিক-প্রুফ।", isVerifiedPurchase: true, createdAt: new Date(now - 9 * DAY).toISOString() },
    ],
  },
  {
    ...card({
      id: "demo-prod-modhu",
      name: "Pure Sundarban Wild Honey",
      nameBn: "সুন্দরবনের খাঁটি মধু",
      slug: "sundarban-khati-modhu",
      unit: "jar",
      type: "VARIABLE",
      tags: ["সুপারফুড", "মধু", "সুন্দরবন"],
      ratingAvg: 5,
      ratingCount: 2,
      soldCount: 890,
      regularPrice: 600,
      salePrice: 550,
      totalStock: 71,
      imageUrl: null,
      imageAlt: null,
      categoryName: "খাঁটি মধু",
      categorySlug: "modhu",
      brandName: "সুন্দরবন সংগ্রহ",
      isFeatured: true,
      isBestSeller: true,
    }),
    shortDescription: "সুন্দরবনের মৌজ্জী দলের সরাসরি সংগ্রহ — খাঁটি বন্য মধু, কোনো চিনি-মিশ্রণ নেই।",
    description:
      "সুন্দরবনের ম্যানগ্রোভ বনের খাল-ঘেরা মৌসমে মৌজ্জী (মধু সংগ্রাহক) দলগুলো বছরে মাত্র ২-৩ মাস বন্য মৌচাক থেকে মধু সংগ্রহ করে। খাল, বাঘ আর জোয়ার-ভাটার মধ্যে সংগ্রহ করা এই মধু হলো বাংলাদেশের সবচেয়ে দুর্লভ প্রাকৃতিক মিষ্টি। খাল-কাটা মধু ফিল্টার করে দেওয়া হয়, কোনো হিটিং বা প্রসেসিং নয় — তাই এতে মৌচাকের প্রাকৃতিক এনজাইম, পরাগ ও অ্যান্টিঅক্সিডেন্ট অটুট থাকে। বছরে সীমিত পরিমাণ সংগ্রহ হয় বলে স্টক শেষ হয়ে যাওয়া স্বাভাবিক।",
    metaDescription: "সুন্দরবনের মৌজ্জী দলের সংগৃহীত ১০০% বন্য মধু — র-মধু, ল্যাব টেস্টেড। সারা বাংলাদেশে হোম ডেলিভারি।",
    images: [],
    variants: variantsOf("KB-MDH-SUN", "sundarban-khati-modhu", [
      { weight: "250gm", regularPrice: 600, salePrice: 550, stockQty: 35 },
      { weight: "500gm", regularPrice: 1150, salePrice: 1050, stockQty: 24 },
      { weight: "1kg", regularPrice: 2200, salePrice: 1990, stockQty: 12 },
    ]),
    landing: normalizeLandingContent({
      heroHighlights: [
        { title: "মৌজ্জী সংগ্রহ", desc: "সুন্দরবনের লাইসেন্সপ্রাপ্ত মৌজ্জী দল থেকে সরাসরি কেনা — কোনো মাঝখানের ফড়িয়া নেই।" },
        { title: "র-মধু (Raw Honey)", desc: "কোনো হিটিং/প্রসেসিং নয় — প্রাকৃতিক এনজাইম অটুট।" },
        { title: "ল্যাব টেস্টেড", desc: "প্রতি ব্যাচে ময়েসচার ও চিনি-মিশ্রণ টেস্ট রিপোর্ট সংরক্ষিত।" },
      ],
      bulletBenefits: [
        "১০০% বন্য মধু — চিনি সিরাপ মেশানো নয়",
        "প্রাকৃতিক খনিজ, এনজাইম ও অ্যান্টিঅক্সিডেন্ট সমৃদ্ধ",
        "গলা ব্যথা, কাশি ও রোগ প্রতিরোধ ক্ষমতায় উপকারী (লোকজ ব্যবহার)",
        "কাচের জারে প্যাকিং — প্লাস্টিকের স্বাদ ঢোকার সম্ভাবনা নেই",
      ],
      nutritionalBenefits: [
        "প্রাকৃতিক শর্করা + অ্যামাইনো অ্যাসিড",
        "অ্যান্টিঅক্সিডেন্ট ফেনোলিক যৌগ",
        "প্রতি ১ চামচে ~৬৪ kcal শক্তি",
      ],
      faqs: [
        { q: "মধু জমাট বেঁধে গেলে কি ভেজাল?", a: "না — বরং এটি খাঁটি মধুর লক্ষণ। শীতে প্রাকৃতিক গ্লুকোজ ক্রিস্টালাইজ হলে জমাট বাঁধে। হালকা গরম পানিতে জার ডুবিয়ে রাখলে আবার তরল হয়।" },
        { q: "কীভাবে বুঝব চিনি মেশানো নয়?", a: "খাঁটি মধু পানিতে ফেললে জাল-এর মতো নিচে নামে ও ভেঙে পড়ে; ঘ্রাণ ফুলের। আমরা প্রতি ব্যাচের ল্যাব রিপোর্ট সংরক্ষণ করি।" },
        { q: "শিশুদের খাওয়ানো যাবে?", a: "১ বছরের কম বয়সী শিশুদের কোনো মধুই খাওয়ানো উচিত নয় (পিডিয়াট্রিক নির্দেশনা)।" },
      ],
    }),
    campaignSlug: null,
    reviews: [
      { id: "demo-rv-5", customerName: "মাহমুদুল করিম", rating: 5, title: "ঘ্রাণটাই আসল", comment: "ঘ্রাণটাই আসল — এই মধুর ফুলের গন্ধ নকল করা যায় না। নিয়মিত নিচ্ছি।", isVerifiedPurchase: true, createdAt: new Date(now - 15 * DAY).toISOString() },
      { id: "demo-rv-6", customerName: "নুসরাত জাহান", rating: 5, title: "সীজনাল মধুর স্বাদ অন্যরকম", comment: "সীজনাল মধুর স্বাদ অন্যরকম। দাম সামান্য বেশি লাগলেও মান অনুযায়ী সঠিক।", isVerifiedPurchase: true, createdAt: new Date(now - 25 * DAY).toISOString() },
    ],
  },
  {
    ...card({
      id: "demo-prod-ghee",
      name: "Traditional Ghani Cow Ghee",
      nameBn: "খাঁটি গরুর ঘি (ঘানি পদ্ধতি)",
      slug: "khati-gorur-ghi",
      unit: "jar",
      type: "VARIABLE",
      tags: ["ঘি", "ঘানি", "দেশি গরু"],
      ratingAvg: 5,
      ratingCount: 1,
      soldCount: 720,
      regularPrice: 550,
      salePrice: 499,
      totalStock: 79,
      imageUrl: null,
      imageAlt: null,
      categoryName: "ঘানি ঘি",
      categorySlug: "ghee",
      brandName: "ঘানি ঘর",
      isFeatured: false,
      isBestSeller: true,
    }),
    shortDescription: "দেশি গরুর দুধের সর থেকে কলুঘানি পদ্ধতিতে তৈরি সুগন্ধি ঘি — বিল্ড-গোল্ড রঙ, প্রাকৃতিক নাটি সুগন্ধ।",
    description:
      "কলুঘানি পদ্ধতিতে ঘি তৈরির নিয়ম: প্রথমে দেশি গরুর দুধ থেকে দই জাতীয় ঘোল তৈরি করে মাথনা/কলু দিয়ে মাখন বের করা হয়, তারপর কম আঁচে সেই মাখন কষিয়ে ঘি হয়। ফ্যাক্টরি-ক্রিম ঘি আর এই ঘির মধ্যে সুগন্ধ আর স্বাদের রাতদিন তফাত — প্রতি ব্যাচে সেই চেনা নাটি/ঘোলের সুগন্ধ হাঁচির মতো ছড়ায়। চিকন বাসমতী রঙের এই ঘি শিশু-খাবার, পিঠা, হালুয়া, পোলাও কিংবা গরম ভাতে — সবখানে সম্রাটের স্বাদ।",
    metaDescription: "কলুঘানি পদ্ধতিতে তৈরি খাঁটি দেশি গরুর ঘি — প্রাকৃতিক নাটি সুগন্ধ। সারা দেশে হোম ডেলিভারি।",
    images: [],
    variants: variantsOf("KB-GHI-COW", "khati-gorur-ghi", [
      { weight: "250gm", regularPrice: 550, salePrice: 499, stockQty: 38 },
      { weight: "500gm", regularPrice: 1050, salePrice: 949, stockQty: 26 },
      { weight: "1kg", regularPrice: 2050, salePrice: 1849, stockQty: 15 },
    ]),
    landing: normalizeLandingContent({
      heroHighlights: [
        { title: "কলুঘানি পদ্ধতি", desc: "মাথনা-কলু দিয়ে ঘোল থেকে মাখন, তারপর ধীস আঁচে কষানো — কোনো মেশিন-ক্রিম নয়।" },
        { title: "দেশি গরুর দুধ", desc: "স্থানীয় দেশি জাতের গরুর দুধ — প্রক্রিয়াজাত পাউডার দুধ নয়।" },
        { title: "নাটি সুগন্ধ গ্যারান্টি", desc: "খুললেই চেনা ঘোলের সুগন্ধ না পেলে রিটার্ন গ্রহণযোগ্য।" },
      ],
      bulletBenefits: [
        "১০০% দেশি গরুর দুধের সর থেকে তৈরি",
        "কোনো আর্টিফিশিয়াল কালার/ফ্লেভার নেই — প্রাকৃতিক গোল্ডেন রঙ",
        "গ্রানুলেশন টেক্সচার — হাতে ঘষলে দানা অনুভূত হয়",
        "গ্লাস জার প্যাকিং — দীর্ঘদিন সুগন্ধ ধরে রাখে",
      ],
      nutritionalBenefits: [
        "ফ্যাট-সলিউবল ভিটামিন A, D, E, K",
        "বিউটারিক অ্যাসিড — গাট-হেলথে উপকারী (গবেষণা ভিত্তিক)",
        "ল্যাকটোজ প্রায় শূন্য — দুধে-অ্যালার্জিদের জন্য সাধারণত উপযোগী",
      ],
      faqs: [
        { q: "ঘি জমে যাওয়া/তরল হওয়া স্বাভাবিক?", a: "তাপমাত্রায় ঘি জমে বা গলে — এটি সম্পূর্ণ স্বাভাবিক ও খাঁটির লক্ষণ।" },
        { q: "বাফেলো ঘি নাকি গরুর ঘি?", a: "এটি দেশি গরুর দুধের ঘি — রঙ হালকা সোনালি ও সুগন্ধ নাটি-জাতীয়।" },
      ],
    }),
    campaignSlug: null,
    reviews: [
      { id: "demo-rv-7", customerName: "আফসানা মিমি", rating: 5, title: "রান্নাঘর সুগন্ধে ভরে গেল!", comment: "খুলতেই পুরো রান্নাঘর সুগন্ধে ভরে গেল! এই নাটি গন্ধ বাজারের ঘিতে হয় না।", isVerifiedPurchase: true, createdAt: new Date(now - 30 * DAY).toISOString() },
    ],
  },
  {
    ...card({
      id: "demo-prod-mustard",
      name: "Cold-Pressed Mustard Oil 1L",
      nameBn: "ঘানি সরিষার তেল (১ লিটার)",
      slug: "ghani-sorisha-tel-1l",
      unit: "litre",
      type: "SIMPLE",
      tags: ["তেল", "কোল্ড প্রেসড"],
      ratingAvg: 0,
      ratingCount: 0,
      soldCount: 480,
      regularPrice: 420,
      salePrice: 385,
      totalStock: 45,
      imageUrl: null,
      imageAlt: null,
      categoryName: "অর্গানিক পণ্য",
      categorySlug: "organic-products",
      brandName: "ঘানি ঘর",
      isFeatured: false,
      isBestSeller: false,
    }),
    shortDescription: "কলুঘানিতে ঠান্ডা চাপ দিয়ে তৈরি খাঁটি সরিষার তেল — পাং-কাটা সুগন্ধ, রান্না ও মালিশ দুটোতেই আদর্শ।",
    description:
      "সরাসরি কৃষকের ফসল থেকে কলুঘানিতে (কোল্ড-প্রেস) চাপ দিয়ে তৈরি — কোনো রিফাইনিং, হিটিং বা সলভেন্ট নয়। সেই চেনা পাং-কাটা সুগন্ধ নাক কামড়ে ধরার মতো, যা রান্নায় স্বাদ বাড়ায় আর শীতে বডিখানি-মালিশে দারুণ। কাচ/পেট বোতলে সিলড প্যাকিং।",
    metaDescription: "ঘানিতে কোল্ড-প্রেসড খাঁটি সরিষার তেল ১ লিটার — পাং-কাটা সুগন্ধ। সারা দেশে ডেলিভারি।",
    images: [],
    variants: [],
    landing: normalizeLandingContent({
      heroHighlights: [
        { title: "কোল্ড-প্রেসড (ঘানি)", desc: "রিফাইন্ড তেল নয় — কলুঘানির ঠান্ডা চাপে বের করা, তেলের পুষ্টি অটুট।" },
        { title: "পাং-কাটা সুগন্ধ", desc: "এক ফোঁটাতেই চেনা যায় — সেই আসল সরিষার ঝাঁঝ।" },
      ],
      bulletBenefits: [
        "১০০% খাঁটি সরিষা বীজ থেকে কোল্ড-প্রেসড",
        "মনোআনস্যাচুরেটেড ফ্যাট সমৃদ্ধ",
        "রান্না, আচার ও শরীরচর্চার মালিশ — বহুমুখী ব্যবহার",
      ],
      faqs: [
        { q: "তেলে তলায় দানা জমে কি সমস্যা?", a: "আসল ঘানি তেলে হালকা তলানি জমা স্বাভাবিক — এটি ফিল্টার-না-করা খাঁটির লক্ষণ।" },
      ],
    }),
    campaignSlug: null,
    reviews: [],
  },
  {
    ...card({
      id: "demo-prod-riceflour",
      name: "Red Rice Flour 1kg",
      nameBn: "লাল চালের গুঁড়া (১ কেজি)",
      slug: "lal-chaler-gura-1kg",
      unit: "kg",
      type: "SIMPLE",
      tags: ["অর্গানিক", "চালের গুঁড়া"],
      ratingAvg: 0,
      ratingCount: 0,
      soldCount: 310,
      regularPrice: 160,
      salePrice: 140,
      totalStock: 60,
      imageUrl: null,
      imageAlt: null,
      categoryName: "অর্গানিক পণ্য",
      categorySlug: "organic-products",
      brandName: "খাঁটি বাজার",
      isFeatured: false,
      isBestSeller: false,
    }),
    shortDescription: "দেশি লাল চাল থেকে চাকি পেষাই পদ্ধতিতে তৈরি গুঁড়া — পিঠা ও রুটির জন্য পুষ্টিকর বিকল্প।",
    description:
      "পারগোনার দেশি লাল চাল (যেমন: পাইজাম, কালোজিরা জাত) থেকে ব্রান ধারণ করে পেষাই করা গুঁড়া — সাদা চালের গুঁড়ার চেয়ে ফাইবার ও খনিজ বেশি। চিটাই পিঠা, ভাপা পিঠা কিংবা মিক্সড রুটিতে দুর্দান্ত।",
    metaDescription: "দেশি লাল চালের চাকি-পেষাই গুঁড়া ১ কেজি — পিঠা ও রুটির পুষ্টিকর বিকল্প।",
    images: [],
    variants: [],
    landing: normalizeLandingContent({
      heroHighlights: [
        { title: "ব্রান সমৃদ্ধ", desc: "লাল চালের তুষ ধরে রাখা হয় — ফাইবার বেশি, ধীরে হজম হয়।" },
        { title: "ছোট মিল পেষাই", desc: "বড় ফ্যাক্টরি ব্লিচ/পলিশ নয় — স্থানীয় ছোট মিলে প্রক্রিয়াজাত।" },
      ],
      bulletBenefits: [
        "দেশি লাল চাল — পলিশ/ব্লিচ মুক্ত",
        "পিঠা, রুটি, হালুয়া — বহুমুখী ব্যবহার",
        "ফ্যামিলি প্যাক ১ কেজি",
      ],
      faqs: [
        { q: "গ্লুটেন ফ্রি?", a: "চালের গুঁড়া স্বাভাবিকভাবেই গ্লুটেন-মুক্ত; তবে প্যাকিং লাইনে গম প্রসেসও হয় — সিলিয়াক রোগীরা নোটিশ দেখে অর্ডার করুন।" },
      ],
    }),
    campaignSlug: null,
    reviews: [],
  },
];

/** Landing content of a demo product as LandingContent (already normalized). */
export function demoLanding(product: DemoProduct): LandingContent {
  return product.landing;
}

/* Fill card-level default variants for VARIABLE demo products (used by the
   product card's Add-to-Cart button). */
for (const p of DEMO_PRODUCTS) {
  if (p.type === "VARIABLE" && p.variants.length > 0) {
    const v = p.variants[0];
    p.defaultVariant = {
      id: v.id,
      sku: v.sku,
      title: v.title,
      unitPrice: v.salePrice ?? v.regularPrice,
      regularPrice: v.regularPrice,
      maxStock: v.stockQty,
      imageUrl: v.imageUrl,
    };
  }
}

/* ───────────────────────── Reviews (all products) ─────────────────────── */

export const DEMO_REVIEWS: StoreReview[] = DEMO_PRODUCTS.flatMap((p) =>
  p.reviews.map((r) => ({ ...r, productName: p.nameBn, productSlug: p.slug }))
).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
