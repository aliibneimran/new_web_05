/**
 * ============================================================================
 * Khati Bazar — Database Seed (idempotent, safe to re-run)
 * Run:  npm run db:seed        (Prisma CLI loads .env automatically)
 * ============================================================================
 * Creates:
 *  1. Granular permissions + system roles (Super Admin, Store Manager, ...)
 *  2. Super Admin user (Supabase Auth + User row)
 *  3. Attributes (Weight, Packaging) & values
 *  4. Brands, nested categories (গুড় / মধু / ঘি / অর্গানিক পণ্য)
 *  5. 6 sample organic products with weight variants, landing content,
 *     approved reviews, ratings and opening inventory logs
 *  6. Delivery zones (Inside Dhaka ৳60 / Sub-Dhaka ৳80 / Outside Dhaka ৳120)
 *  7. Payment methods (COD, bKash, Nagad, SSLCommerz)
 *  8. Default StoreSettings (brand, contact, referral rules, pixels)
 *  9. Sample coupons + an active flash-sale campaign
 * 10. Courier configs (Steadfast / Pathao / RedX — inactive until keys set)
 * ============================================================================
 */

import { PrismaClient } from "@prisma/client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const prisma = new PrismaClient();

/* ───────────────────────────── helpers ───────────────────────────── */

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function getServiceSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/* ─────────────────────── 1. Permissions & Roles ────────────────────── */

const PERMISSIONS: { key: string; module: string; action: string; nameBn: string; description: string }[] = [
  { key: "products.read", module: "products", action: "read", nameBn: "পণ্য দেখা", description: "View products & categories" },
  { key: "products.write", module: "products", action: "write", nameBn: "পণ্য পরিবর্তন", description: "Create/update/delete products, categories, brands, attributes" },
  { key: "inventory.read", module: "inventory", action: "read", nameBn: "স্টক দেখা", description: "View stock levels & inventory logs" },
  { key: "inventory.manage", module: "inventory", action: "manage", nameBn: "স্টক ব্যবস্থাপনা", description: "Stock adjustments, purchase, damage, return entries" },
  { key: "orders.read", module: "orders", action: "read", nameBn: "অর্ডার দেখা", description: "View online & POS orders" },
  { key: "orders.manage", module: "orders", action: "manage", nameBn: "অর্ডার ব্যবস্থাপনা", description: "Status updates, invoices, notes, courier push" },
  { key: "pos.access", module: "pos", action: "access", nameBn: "পিওএস ব্যবহার", description: "Use POS / manual order entry" },
  { key: "customers.read", module: "customers", action: "read", nameBn: "কাস্টমার দেখা", description: "View customer directory" },
  { key: "customers.manage", module: "customers", action: "manage", nameBn: "কাস্টমার ব্যবস্থাপনা", description: "Tags, blocking, reward adjustments" },
  { key: "marketing.read", module: "marketing", action: "read", nameBn: "মার্কেটিং দেখা", description: "View campaigns & coupons" },
  { key: "marketing.manage", module: "marketing", action: "manage", nameBn: "মার্কেটিং ব্যবস্থাপনা", description: "Campaigns, coupons, banners, referral rules" },
  { key: "couriers.manage", module: "couriers", action: "manage", nameBn: "কুরিয়ার ব্যবস্থাপনা", description: "Courier config, delivery zones, consignments" },
  { key: "payments.manage", module: "payments", action: "manage", nameBn: "পেমেন্ট ব্যবস্থাপনা", description: "Payment method configuration" },
  { key: "reports.view", module: "reports", action: "view", nameBn: "রিপোর্ট দেখা", description: "Reports & analytics, CSV export" },
  { key: "settings.manage", module: "settings", action: "manage", nameBn: "সেটিংস ব্যবস্থাপনা", description: "Store settings, scripts & pixels" },
  { key: "users.manage", module: "users", action: "manage", nameBn: "ইউজার ব্যবস্থাপনা", description: "Roles, staff users, activity logs" },
  { key: "tracking.read", module: "tracking", action: "read", nameBn: "ট্র্যাকিং লগ দেখা", description: "View tracking event logs" },
];

const ROLES: {
  name: string;
  nameBn: string;
  description: string;
  permissions: "*" | string[];
}[] = [
  { name: "SUPER_ADMIN", nameBn: "সুপার অ্যাডমিন", description: "সব মডিউলে সম্পূর্ণ প্রবেশাধিকার", permissions: "*" },
  {
    name: "STORE_MANAGER",
    nameBn: "স্টোর ম্যানেজার",
    description: "পণ্য, অর্ডার, মার্কেটিং ও রিপোর্ট ব্যবস্থাপনা (ইউজার ম্যানেজমেন্ট বাদে)",
    permissions: [
      "products.read", "products.write", "inventory.read", "inventory.manage",
      "orders.read", "orders.manage", "pos.access", "customers.read", "customers.manage",
      "marketing.read", "marketing.manage", "couriers.manage", "reports.view", "tracking.read",
    ],
  },
  {
    name: "ORDER_AGENT",
    nameBn: "অর্ডার এজেন্ট",
    description: "ফোন/মেসেঞ্জার/হোয়াটসঅ্যাপ অর্ডার গ্রহণ, POS ও অর্ডার স্ট্যাটাস আপডেট",
    permissions: ["products.read", "orders.read", "orders.manage", "pos.access", "customers.read", "reports.view"],
  },
  {
    name: "INVENTORY_MANAGER",
    nameBn: "ইনভেন্টরি ম্যানেজার",
    description: "স্টক, ক্রয় ও পণ্যের ক্যাটালগ তথ্য ব্যবস্থাপনা",
    permissions: ["products.read", "products.write", "inventory.read", "inventory.manage", "reports.view"],
  },
];

async function seedPermissionsAndRoles() {
  for (const p of PERMISSIONS) {
    const dbPermission = await prisma.permission.upsert({
      where: { key: p.key },
      create: p,
      update: { module: p.module, action: p.action, nameBn: p.nameBn, description: p.description },
    });
    permissionIdByKey.set(p.key, dbPermission.id);
  }
  console.log(`✓ Permissions: ${PERMISSIONS.length}`);

  for (const role of ROLES) {
    const dbRole = await prisma.role.upsert({
      where: { name: role.name },
      // only SUPER_ADMIN is a locked system role — the rest are editable templates
      create: { name: role.name, nameBn: role.nameBn, description: role.description, isSystem: role.name === "SUPER_ADMIN" },
      update: { nameBn: role.nameBn, description: role.description, isSystem: role.name === "SUPER_ADMIN" },
    });

    const keys = role.permissions === "*" ? PERMISSIONS.map((p) => p.key) : role.permissions;
    await prisma.rolePermission.deleteMany({ where: { roleId: dbRole.id } });
    await prisma.rolePermission.createMany({
      data: keys.map((key) => ({ roleId: dbRole.id, permissionId: keyToId(key) })),
    });
    console.log(`✓ Role: ${role.name} (${keys.length} permissions)`);
  }
}

// permission key → id map (populated during seeding)
const permissionIdByKey = new Map<string, string>();
function keyToId(key: string): string {
  const id = permissionIdByKey.get(key);
  if (!id) throw new Error(`Unknown permission key: ${key}`);
  return id;
}

/* ───────────────────────── 2. Super Admin ───────────────────────── */

async function seedSuperAdmin() {
  const email = (process.env.SEED_SUPER_ADMIN_EMAIL ?? "admin@khatibazar.com").toLowerCase();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD ?? "Admin@1234!";
  const name = process.env.SEED_SUPER_ADMIN_NAME ?? "সুপার অ্যাডমিন";
  const role = await prisma.role.findUnique({ where: { name: "SUPER_ADMIN" } });
  if (!role) throw new Error("SUPER_ADMIN role missing — run roles seed first");

  let supabaseUserId: string | null = null;
  const supabase = getServiceSupabase();

  if (supabase) {
    try {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, role: "SUPER_ADMIN" },
      });
      if (error) {
        if (error.message.includes("already been registered") || error.code === "email_exists") {
          const { data: list } = await supabase.auth.admin.listUsers({ perPage: 100 });
          const existing = list?.users?.find((u) => u.email?.toLowerCase() === email);
          supabaseUserId = existing?.id ?? null;
          console.log("• Supabase auth user already exists — linked");
        } else {
          console.warn(`⚠ Supabase auth user create failed: ${error.message} — continuing with DB-only user`);
        }
      } else {
        supabaseUserId = data.user?.id ?? null;
        console.log("✓ Supabase auth user created");
      }
    } catch (err) {
      console.warn(`⚠ Supabase admin API unavailable: ${err instanceof Error ? err.message : err}`);
    }
  } else {
    console.log("• SUPABASE_SERVICE_ROLE_KEY not set — creating DB-only user (auth link on first login)");
  }

  const admin = await prisma.user.upsert({
    where: { email },
    create: { email, name, roleId: role.id, supabaseUserId, isActive: true },
    update: { name, roleId: role.id, supabaseUserId: supabaseUserId ?? undefined, isActive: true },
  });
  console.log(`✓ Super Admin: ${admin.email} (password via SEED_SUPER_ADMIN_PASSWORD)`);
  return admin;
}

/* ─────────────────── 3. Attributes, Brands, Categories ─────────────────── */

async function seedTaxonomy() {
  // ── Attributes ──
  const weight = await prisma.attribute.upsert({
    where: { slug: "weight" },
    create: { name: "Weight", nameBn: "ওজন", slug: "weight", isVariantOption: true, isFilterable: true, isRequired: true, sortOrder: 1 },
    update: { nameBn: "ওজন", isVariantOption: true, isFilterable: true },
  });
  const packaging = await prisma.attribute.upsert({
    where: { slug: "packaging" },
    create: { name: "Packaging", nameBn: "প্যাকেজিং", slug: "packaging", isVariantOption: true, isFilterable: true, isRequired: false, sortOrder: 2 },
    update: {},
  });

  const weightValues: { value: string; valueBn: string; grams: number; sortOrder: number }[] = [
    { value: "250gm", valueBn: "২৫০ গ্রাম", grams: 250, sortOrder: 1 },
    { value: "500gm", valueBn: "৫০০ গ্রাম", grams: 500, sortOrder: 2 },
    { value: "1kg", valueBn: "১ কেজি", grams: 1000, sortOrder: 3 },
    { value: "2kg", valueBn: "২ কেজি", grams: 2000, sortOrder: 4 },
  ];
  const weightValueIds = new Map<string, string>();
  for (const v of weightValues) {
    const av = await prisma.attributeValue.upsert({
      where: { attributeId_value: { attributeId: weight.id, value: v.value } },
      create: { attributeId: weight.id, value: v.value, valueBn: v.valueBn, sortOrder: v.sortOrder },
      update: { valueBn: v.valueBn },
    });
    weightValueIds.set(v.value, av.id);
  }

  const packagingValues = [
    { value: "Glass Jar", valueBn: "কাচের জার", sortOrder: 1 },
    { value: "Pouch", valueBn: "পাউচ প্যাক", sortOrder: 2 },
    { value: "Plastic Jar", valueBn: "প্লাস্টিক জার", sortOrder: 3 },
  ];
  for (const v of packagingValues) {
    await prisma.attributeValue.upsert({
      where: { attributeId_value: { attributeId: packaging.id, value: v.value } },
      create: { attributeId: packaging.id, value: v.value, valueBn: v.valueBn, sortOrder: v.sortOrder },
      update: { valueBn: v.valueBn },
    });
  }
  console.log("✓ Attributes: Weight (4 values), Packaging (3 values)");

  // ── Brands ──
  const brandKb = await prisma.brand.upsert({
    where: { slug: "khati-bazar" },
    create: { name: "খাঁটি বাজার", nameBn: "খাঁটি বাজার", slug: "khati-bazar", description: "আমাদের নিজস্ব ব্র্যান্ড — সরাসরি উৎপাদকের কাছ থেকে সংগৃহীত" },
    update: {},
  });
  const brandSundarban = await prisma.brand.upsert({
    where: { slug: "sundarban-collection" },
    create: { name: "সুন্দরবন সংগ্রহ", nameBn: "সুন্দরবন সংগ্রহ", slug: "sundarban-collection", description: "সুন্দরবন অঞ্চলের মৌসুমি মধু ও গুড় সংগ্রহকারী প্রতিষ্ঠান" },
    update: {},
  });
  const brandGhani = await prisma.brand.upsert({
    where: { slug: "ghani-ghor" },
    create: { name: "ঘানি ঘর", nameBn: "ঘানি ঘর", slug: "ghani-ghor", description: "ঐতিহ্যবাহী কলুঘানি পদ্ধতিতে প্রক্রিয়াজাত পণ্য" },
    update: {},
  });
  console.log("✓ Brands: 3");

  // ── Categories (nested) ──
  const catGur = await prisma.category.upsert({
    where: { slug: "gur" },
    create: {
      name: "গুড়", nameBn: "খেজুরের গুড়", slug: "gur", sortOrder: 1,
      description: "শীতের রসিকতা — খাঁটি খেজুর রস থেকে তৈরি পাটালি ও ঝোলা গুড়",
      metaTitle: "খেজুরের গুড় অনলাইনে কিনুন | খাঁটি বাজার",
    },
    update: { nameBn: "খেজুরের গুড়" },
  });
  const catPatali = await prisma.category.upsert({
    where: { slug: "patali-gur" },
    create: { name: "পাটালি গুড়", nameBn: "পাটালি গুড়", slug: "patali-gur", parentId: catGur.id, sortOrder: 1, description: "শক্ত পাটালি আকৃতির খেজুরের গুড়" },
    update: { parentId: catGur.id },
  });
  const catJhola = await prisma.category.upsert({
    where: { slug: "jhola-gur" },
    create: { name: "ঝোলা গুড়", nameBn: "ঝোলা গুড়", slug: "jhola-gur", parentId: catGur.id, sortOrder: 2, description: "তরল/ঝোলা অবস্থার নলেন গুড়" },
    update: { parentId: catGur.id },
  });
  const catModhu = await prisma.category.upsert({
    where: { slug: "modhu" },
    create: { name: "মধু", nameBn: "খাঁটি মধু", slug: "modhu", sortOrder: 2, description: "সুন্দরবন, লিচু ও সরিষা ফুলের ১০০% খাঁটি মধু" },
    update: { nameBn: "খাঁটি মধু" },
  });
  const catGhee = await prisma.category.upsert({
    where: { slug: "ghee" },
    create: { name: "ঘি", nameBn: "ঘানি ঘি", slug: "ghee", sortOrder: 3, description: "ঐতিহ্যবাহী ঘানি পদ্ধতিতে তৈরি খাঁটি গরুর ঘি" },
    update: { nameBn: "ঘানি ঘি" },
  });
  const catOrganic = await prisma.category.upsert({
    where: { slug: "organic-products" },
    create: { name: "অর্গানিক পণ্য", nameBn: "অর্গানিক পণ্য", slug: "organic-products", sortOrder: 4, description: "ঘানি তেল, দেশি চালের গুঁড়া ও অন্যান্য অর্গানিক নিত্যপণ্য" },
    update: {},
  });
  console.log("✓ Categories: 4 top-level + 2 nested");

  return { weight, packaging, weightValueIds, brandKb, brandSundarban, brandGhani, catGur, catPatali, catJhola, catModhu, catGhee, catOrganic };
}

/* ─────────────────────── 4. Products & Variants ─────────────────────── */

interface LandingContent {
  heroHighlights: { title: string; desc: string }[];
  bulletBenefits: string[];
  trustPoints: { icon: string; title: string; desc: string }[];
  productionProcess: string[];
  nutritionalBenefits: string[];
  videoUrl: string | null;
  faqs: { q: string; a: string }[];
}

function landing(partial: Partial<LandingContent> & Pick<LandingContent, "heroHighlights" | "bulletBenefits" | "faqs">): LandingContent {
  return {
    trustPoints: [
      { icon: "shield-check", title: "১০০% পিওরিটি গ্যারান্টি", desc: "কোনো ভেজাল, কোনো মিশ্রণ নয় — নয়তো টাকা ফেরত।" },
      { icon: "truck", title: "দ্রুত ডেলিভারি", desc: "ঢাকায় ২৪-৪৮ ঘণ্টা, ঢাকার বাইরে ৪৮-৭২ ঘণ্টা।" },
      { icon: "wallet", title: "ক্যাশ অন ডেলিভারি", desc: "পণ্য হাতে পেয়ে মূল্য পরিশোধের সুবিধা।" },
    ],
    productionProcess: [],
    nutritionalBenefits: [],
    videoUrl: null,
    ...partial,
  };
}

interface VariantSeedSpec {
  weight: string; // weight value key (500gm / 1kg / 2kg)
  regularPrice: number;
  salePrice: number | null;
  costPrice: number;
  stockQty: number;
}

interface ProductSeedSpec {
  nameBn: string;
  name: string;
  slug: string;
  categoryId: string;
  brandId: string;
  sku: string;
  type: "SIMPLE" | "VARIABLE";
  unit: string;
  shortDescription: string;
  description: string;
  isFeatured?: boolean;
  isBestSeller?: boolean;
  tags: string[];
  soldCount: number;
  // simple product pricing
  simple?: { regularPrice: number; salePrice: number | null; costPrice: number; stockQty: number };
  variants?: VariantSeedSpec[];
  landing: LandingContent;
  reviews?: { name: string; phone: string; rating: number; comment: string }[];
}

async function seedProducts(
  taxonomy: Awaited<ReturnType<typeof seedTaxonomy>>
) {
  const { weightValueIds, catPatali, catJhola, catModhu, catGhee, catOrganic, brandKb, brandSundarban, brandGhani } = taxonomy;

  const products: ProductSeedSpec[] = [
    {
      nameBn: "খেজুরের পাটালি গুড়",
      name: "Date Palm Patali Jaggery",
      slug: "khejurer-patali-gur",
      categoryId: catPatali.id,
      brandId: brandKb.id,
      sku: "KB-GUR-PAT",
      type: "VARIABLE",
      unit: "pcs",
      shortDescription: "শীতের ভোরে সংগৃহীত তাজা খেজুর রস থেকে চান্দপুরের দক্ষ গুড়-কারিগরদের হাতে তৈরি খাঁটি পাটালি গুড়।",
      description:
        "মধ্যযুগ থেকে বাংলার শীতের সবচেয়ে প্রিয় মিষ্টতা — খেজুরের পাটালি গুড়। প্রতি শীতে ব্রিকের শেষ রাত থেকে ভোর পর্যন্ত কষ্টার্জিতভাবে সংগ্রহ করা তাজা খেজুর রস প্রথমে খড়কুটো ছেঁকে পরিষ্কার করা হয়, তারপর মাটির হাঁড়িতে ধীস আঁচে ঘনীভূত করে পাটালি ঢালা হয়। কোনো চিনি, সাদা ময়লা বা কৃত্রিম রঙ নেই — শুধু খেজুর রসের সেই চিরচেনা ক্যারামেল সুগন্ধ। পায়েস, পিঠাপুলি, চিঁড়ে-মুড়কি কিংবা গরম ভাতে ঘি দিয়ে — যেভাবেই খান, শীতের স্মৃতি ফিরে আসবে।",
      isFeatured: true,
      isBestSeller: true,
      tags: ["শীতের পণ্য", "বেস্ট সেলার", "খেজুর রস"],
      soldCount: 1240,
      variants: [
        { weight: "500gm", regularPrice: 550, salePrice: 480, costPrice: 360, stockQty: 42 },
        { weight: "1kg", regularPrice: 1000, salePrice: 850, costPrice: 640, stockQty: 28 },
        { weight: "2kg", regularPrice: 1950, salePrice: 1650, costPrice: 1240, stockQty: 14 },
      ],
      landing: landing({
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
      reviews: [
        { name: "শারমিন আক্তার", phone: "01711111111", rating: 5, comment: "একদম গ্রামের হাঁড়ির গুড়ের মতো! পিঠা বানানোর জন্য পারফেক্ট। প্যাকেজিংও খুব ভালো ছিল।" },
        { name: "তানভীর হাসান", phone: "01722222222", rating: 5, comment: "ঢাকায় এত খাঁটি পাটালি গুড় আগে পাইনি। সুগন্ধ নিলেই বুঝবেন আসল খেজুর রসের।" },
        { name: "রুমানা ইয়াসমিন", phone: "01733333333", rating: 4, comment: "কোয়ালিটি দারুণ, ডেলিভারি ২ দিনে পেয়েছি। চাই বছরজুড়ে স্টক থাকুক।" },
      ],
    },
    {
      nameBn: "নলেন ঝোলা গুড়",
      name: "Nolen Jhola Liquid Jaggery",
      slug: "nolen-jhola-gur",
      categoryId: catJhola.id,
      brandId: brandSundarban.id,
      sku: "KB-GUR-JHL",
      type: "VARIABLE",
      unit: "jar",
      shortDescription: "ঝরঝরে তরল নলেন গুড় — গরম রুটি, পায়েস কিংবা দইয়ের জন্য অতুলনীয়। কাচের জারে সিলড।",
      description:
        "ঝোলা গুড় হলো খেজুর রসের সেই প্রথম ঘনীভবন — যখন রস কষে ঝরঝরে তরল সিরাপ হয়ে ওঠে, কিন্তু পাটালিতে ঢালার আগেই নামিয়ে ফেলা হয়। এতে রসের তাজা ভাব ও সুগন্ধ সবচেয়ে বেশি ধরে রাখা যায়। সুন্দরবন সংগ্রহের কারিগররা প্রতিদিন সকালের মধ্যে বোতলজাত করে শীতল পরিবহণে পাঠান। কাচের জারে সিল করা বলে মেসি বানানো, দই-ঘোলা, গরম রুটি কিংবা ঠান্ডা শর্বতে — সবখানে একই তাজা স্বাদ।",
      isFeatured: true,
      tags: ["শীতের পণ্য", "তরল গুড়"],
      soldCount: 640,
      variants: [
        { weight: "500gm", regularPrice: 600, salePrice: 550, costPrice: 400, stockQty: 30 },
        { weight: "1kg", regularPrice: 1150, salePrice: 1050, costPrice: 760, stockQty: 18 },
      ],
      landing: landing({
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
      reviews: [
        { name: "ফারহানা রহমান", phone: "01744444444", rating: 5, comment: "দই বানাতে ব্যবহার করেছি — সুপারব! জার প্যাকেজিং লিক-প্রুফ।" },
      ],
    },
    {
      nameBn: "সুন্দরবনের খাঁটি মধু",
      name: "Pure Sundarban Wild Honey",
      slug: "sundarban-khati-modhu",
      categoryId: catModhu.id,
      brandId: brandSundarban.id,
      sku: "KB-MDH-SUN",
      type: "VARIABLE",
      unit: "jar",
      shortDescription: "সুন্দরবনের মৌজ্জী দলের সরাসরি সংগ্রহ — খাঁটি বন্য মধু, কোনো চিনি-মিশ্রণ নেই।",
      description:
        "সুন্দরবনের ম্যানগ্রোভ বনের কhal-ঘেরা মৌসমে মৌজ্জী (মধু সংগ্রাহক) দলগুলো বছরে মাত্র ২-৩ মাস বন্য মৌচাক থেকে মধু সংগ্রহ করে। খাল, বাঘ আর জোয়ার-ভাটার মধ্যে সংগ্রহ করা এই মধু হলো বাংলাদেশের সবচেয়ে দুর্লভ প্রাকৃতিক মিষ্টি। খাল-কাটা মধু ফিল্টার করে দেওয়া হয়, কোনো হিটিং বা প্রসেসিং নয় — তাই এতে মৌচাকের প্রাকৃতিক এনজাইম, পরাগ ও অ্যান্টিঅক্সিডেন্ট অটুট থাকে। বছরে সীমিত পরিমাণ সংগ্রহ হয় বলে স্টক শেষ হয়ে যাওয়া স্বাভাবিক।",
      isFeatured: true,
      isBestSeller: true,
      tags: ["সুপারফুড", "মধু", "সুন্দরবন"],
      soldCount: 890,
      variants: [
        { weight: "250gm", regularPrice: 600, salePrice: 550, costPrice: 380, stockQty: 35 },
        { weight: "500gm", regularPrice: 1150, salePrice: 1050, costPrice: 720, stockQty: 24 },
        { weight: "1kg", regularPrice: 2200, salePrice: 1990, costPrice: 1380, stockQty: 12 },
      ],
      landing: landing({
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
      reviews: [
        { name: "মাহমুদুল করিম", phone: "01755555555", rating: 5, comment: "ঘ্রাণটাই আসল — এই মধুর ফুলের গন্ধ নকল করা যায় না। নিয়মিত নিচ্ছি।" },
        { name: "নুসরাত জাহান", phone: "01766666666", rating: 5, comment: "সীজনাল মধুর স্বাদ অন্যরকম। দাম সামান্য বেশি লাগলেও মান অনুযায়ী সঠিক।" },
      ],
    },
    {
      nameBn: "খাঁটি গরুর ঘি (ঘানি পদ্ধতি)",
      name: "Traditional Ghani Cow Ghee",
      slug: "khati-gorur-ghi",
      categoryId: catGhee.id,
      brandId: brandGhani.id,
      sku: "KB-GHI-COW",
      type: "VARIABLE",
      unit: "jar",
      shortDescription: "দেশি গরুর দুধের সর থেকে কলুঘানি পদ্ধতিতে তৈরি সুগন্ধি ঘি — বিল্ড-গোল্ড রঙ, প্রাকৃতিক নাটি সুগন্ধ।",
      description:
        "কলুঘানি পদ্ধতিতে ঘি তৈরির নিয়ম: প্রথমে দেশি গরুর দুধ থেকে দই জাতীয় ঘোল তৈরি করে মাথনা/কলু দিয়ে মাখন বের করা হয়, তারপর কম আঁচে সেই মাখন কষিয়ে ঘি হয়। ফ্যাক্টরি-ক্রিম ঘি আর এই ঘির মধ্যে সুগন্ধ আর স্বাদের রাতদিন তফাত — প্রতি ব্যাচে সেই চেনা নাটি/ঘোলের সুগন্ধ হাঁচির মতো ছড়ায়। চিকন বাসমতী রঙের এই ঘি শিশু-খাবার, পিঠা, হালুয়া, পোলাও কিংবা গরম ভাতে — সবখানে সম্রাটের স্বাদ।",
      isBestSeller: true,
      tags: ["ঘি", "ঘানি", "দেশি গরু"],
      soldCount: 720,
      variants: [
        { weight: "250gm", regularPrice: 550, salePrice: 499, costPrice: 350, stockQty: 38 },
        { weight: "500gm", regularPrice: 1050, salePrice: 949, costPrice: 670, stockQty: 26 },
        { weight: "1kg", regularPrice: 2050, salePrice: 1849, costPrice: 1320, stockQty: 15 },
      ],
      landing: landing({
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
      reviews: [
        { name: "আফসানা মিমি", phone: "01777777777", rating: 5, comment: "খুলতেই পুরো রান্নাঘর সুগন্ধে ভরে গেল! এই নাটি গন্ধ বাজারের ঘিতে হয় না।" },
      ],
    },
    {
      nameBn: "ঘানি সরিষার তেল (১ লিটার)",
      name: "Cold-Pressed Mustard Oil 1L",
      slug: "ghani-sorisha-tel-1l",
      categoryId: catOrganic.id,
      brandId: brandGhani.id,
      sku: "KB-ORG-MST-1L",
      type: "SIMPLE",
      unit: "litre",
      shortDescription: "কলুঘানিতে ঠান্ডা চাপ দিয়ে তৈরি খাঁটি সরিষার তেল — পাং-কাটা সুগন্ধ, রান্না ও মালিশ দুটোতেই আদর্শ।",
      description:
        "সরাসরি কৃষকের ফসল থেকে কলুঘানিতে (কোল্ড-প্রেস) চাপ দিয়ে তৈরি — কোনো রিফাইনিং, হিটিং বা সলভেন্ট নয়। সেই চেনা পাং-কাটা সুগন্ধ নাক কামড়ে ধরার মতো, যা রান্নায় স্বাদ বাড়ায় আর শীতে বডিখানি-মালিশে দারুণ। কাচ/পেট বোতলে সিলড প্যাকিং।",
      tags: ["তেল", "কোল্ড প্রেসড"],
      soldCount: 480,
      simple: { regularPrice: 420, salePrice: 385, costPrice: 290, stockQty: 45 },
      landing: landing({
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
      reviews: [],
    },
    {
      nameBn: "লাল চালের গুঁড়া (১ কেজি)",
      name: "Red Rice Flour 1kg",
      slug: "lal-chaler-gura-1kg",
      categoryId: catOrganic.id,
      brandId: brandKb.id,
      sku: "KB-ORG-RCF-1KG",
      type: "SIMPLE",
      unit: "kg",
      shortDescription: "দেশি লাল চাল থেকে চাকি পেষাই পদ্ধতিতে তৈরি গুঁড়া — পিঠা ও রুটির জন্য পুষ্টিকর বিকল্প।",
      description:
        "পারগোনার দেশি লাল চাল (যেমন: পাইজাম, কালোজিরা জাত) থেকে ব্রান ধারণ করে পেষাই করা গুঁড়া — সাদা চালের গুঁড়ার চেয়ে ফাইবার ও খনিজ বেশি। চিটাই পিঠা, ভাপা পিঠা কিংবা মিক্সড রুটিতে দুর্দান্ত।",
      tags: ["অর্গানিক", "চালের গুঁড়া"],
      soldCount: 310,
      simple: { regularPrice: 160, salePrice: 140, costPrice: 95, stockQty: 60 },
      landing: landing({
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
      reviews: [],
    },
  ];

  let created = 0;
  for (const spec of products) {
    const product = await prisma.product.upsert({
      where: { slug: spec.slug },
      create: {
        name: spec.name,
        nameBn: spec.nameBn,
        slug: spec.slug,
        sku: spec.sku,
        type: spec.type,
        categoryId: spec.categoryId,
        brandId: spec.brandId,
        shortDescription: spec.shortDescription,
        description: spec.description,
        unit: spec.unit,
        regularPrice: spec.type === "SIMPLE" ? spec.simple!.regularPrice : spec.variants![0].regularPrice,
        salePrice: spec.type === "SIMPLE" ? (spec.simple!.salePrice ?? undefined) : (spec.variants![0].salePrice ?? undefined),
        costPrice: spec.type === "SIMPLE" ? spec.simple!.costPrice : spec.variants![0].costPrice,
        stockQty: spec.type === "SIMPLE" ? spec.simple!.stockQty : 0,
        lowStockThreshold: 5,
        isActive: true,
        isFeatured: spec.isFeatured ?? false,
        isBestSeller: spec.isBestSeller ?? false,
        tags: spec.tags,
        landingContent: spec.landing as never,
        metaTitle: `${spec.nameBn} — অনলাইনে কিনুন | খাঁটি বাজার`,
        metaDescription: spec.shortDescription,
        soldCount: spec.soldCount,
      },
      update: {
        shortDescription: spec.shortDescription,
        description: spec.description,
        isFeatured: spec.isFeatured ?? false,
        isBestSeller: spec.isBestSeller ?? false,
        landingContent: spec.landing as never,
      },
    });

    // attribute link (weight applies to every product here)
    const weightAttr = await prisma.attribute.findUnique({ where: { slug: "weight" } });
    if (weightAttr) {
      await prisma.productAttribute.upsert({
        where: { productId_attributeId: { productId: product.id, attributeId: weightAttr.id } },
        create: { productId: product.id, attributeId: weightAttr.id, isVariantOption: true, sortOrder: 1 },
        update: {},
      });
    }

    if (spec.type === "VARIABLE" && spec.variants) {
      for (const [idx, v] of spec.variants.entries()) {
        const suffix = v.weight.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        const variant = await prisma.productVariant.upsert({
          where: { sku: `${spec.sku}-${suffix}` },
          create: {
            productId: product.id,
            sku: `${spec.sku}-${suffix}`,
            title: `${spec.nameBn} — ${weightLabel(v.weight)}`,
            regularPrice: v.regularPrice,
            salePrice: v.salePrice ?? undefined,
            costPrice: v.costPrice,
            stockQty: v.stockQty,
            lowStockThreshold: 5,
            weightGrams: weightGrams(v.weight),
            isDefault: idx === 0,
            isActive: true,
          },
          update: {
            regularPrice: v.regularPrice,
            salePrice: v.salePrice ?? undefined,
            costPrice: v.costPrice,
            stockQty: v.stockQty,
            isDefault: idx === 0,
          },
        });

        // link variant → weight attribute value
        const avId = weightValueIds.get(v.weight);
        if (avId) {
          await prisma.variantValue.upsert({
            where: { variantId_attributeValueId: { variantId: variant.id, attributeValueId: avId } },
            create: { variantId: variant.id, attributeValueId: avId },
            update: {},
          });
        }

        // opening stock log
        const existingOpening = await prisma.inventoryLog.findFirst({
          where: { variantId: variant.id, type: "OPENING", referenceType: "SEED" },
        });
        if (!existingOpening) {
          await prisma.inventoryLog.create({
            data: {
              productId: product.id,
              variantId: variant.id,
              type: "OPENING",
              quantity: v.stockQty,
              stockAfter: v.stockQty,
              referenceType: "SEED",
              note: "সিড দ্বারা প্রাথমিক স্টক এন্ট্রি",
            },
          });
        }
      }

      // denormalized default pricing on the parent for list cards
      const first = spec.variants[0];
      await prisma.product.update({
        where: { id: product.id },
        data: {
          regularPrice: first.regularPrice,
          salePrice: first.salePrice ?? undefined,
          costPrice: first.costPrice,
        },
      });
    } else if (spec.type === "SIMPLE" && spec.simple) {
      const existingOpening = await prisma.inventoryLog.findFirst({
        where: { productId: product.id, variantId: null, type: "OPENING", referenceType: "SEED" },
      });
      if (!existingOpening) {
        await prisma.inventoryLog.create({
          data: {
            productId: product.id,
            type: "OPENING",
            quantity: spec.simple.stockQty,
            stockAfter: spec.simple.stockQty,
            referenceType: "SEED",
            note: "সিড দ্বারা প্রাথমিক স্টক এন্ট্রি",
          },
        });
      }
    }

    // approved reviews + rating aggregates
    if (spec.reviews?.length) {
      for (const r of spec.reviews) {
        const exists = await prisma.review.findFirst({
          where: { productId: product.id, customerPhone: r.phone },
        });
        if (!exists) {
          await prisma.review.create({
            data: {
              productId: product.id,
              customerName: r.name,
              customerPhone: r.phone,
              rating: r.rating,
              comment: r.comment,
              isApproved: true,
              isVerifiedPurchase: true,
            },
          });
        }
      }
      const agg = await prisma.review.aggregate({
        where: { productId: product.id, isApproved: true },
        _avg: { rating: true },
        _count: { rating: true },
      });
      await prisma.product.update({
        where: { id: product.id },
        data: {
          ratingAvg: Number((agg._avg.rating ?? 0).toFixed(2)),
          ratingCount: agg._count.rating,
        },
      });
    }

    created++;
    console.log(`✓ Product: ${spec.nameBn} (${spec.type}, ${spec.variants?.length ?? 1} variant)` );
  }
  console.log(`✓ Products seeded: ${created}`);
}

function weightLabel(weight: string): string {
  const labels: Record<string, string> = {
    "250gm": "২৫০ গ্রাম",
    "500gm": "৫০০ গ্রাম",
    "1kg": "১ কেজি",
    "2kg": "২ কেজি",
  };
  return labels[weight] ?? weight;
}

function weightGrams(weight: string): number {
  const grams: Record<string, number> = { "250gm": 250, "500gm": 500, "1kg": 1000, "2kg": 2000 };
  return grams[weight] ?? 0;
}

/* ───────────────── 5. Delivery Zones & Payment Methods ───────────────── */

async function seedOperations() {
  const zones = [
    { name: "Inside Dhaka", nameBn: "ঢাকার ভিতরে", charge: 60, estimatedDays: "২৪-৪৮ ঘণ্টা", sortOrder: 1 },
    { name: "Sub-Dhaka", nameBn: "ঢাকার পাশে (সাভার/কেরানীগঞ্জ/নারায়ণগঞ্জ)", charge: 80, estimatedDays: "৪৮ ঘণ্টা", sortOrder: 2 },
    { name: "Outside Dhaka", nameBn: "ঢাকার বাইরে", charge: 120, estimatedDays: "৪৮-৭২ ঘণ্টা", sortOrder: 3 },
  ];
  for (const z of zones) {
    const existing = await prisma.deliveryZone.findFirst({ where: { name: z.name } });
    if (existing) {
      await prisma.deliveryZone.update({ where: { id: existing.id }, data: z });
    } else {
      await prisma.deliveryZone.create({ data: z });
    }
  }
  console.log("✓ Delivery zones: 3 (60/80/120 BDT)");

  const methods = [
    {
      code: "COD" as const,
      name: "Cash on Delivery",
      nameBn: "ক্যাশ অন ডেলিভারি",
      instructions: "পণ্য হাতে পাওয়ার পর ডেলিভারি ম্যানকে মূল্য পরিশোধ করুন। সারা বাংলাদেশে প্রযোজ্য।",
      isOnline: false,
      isActive: true,
      sortOrder: 1,
    },
    {
      code: "BKASH" as const,
      name: "bKash (Send Money)",
      nameBn: "বিকাশ (সেন্ড মানি)",
      instructions: "১) 01712-345678 নম্বরে সেন্ড মানি করুন ২) ট্রানজেকশন আইডি (TrxID) ফর্মে দিন ৩) আমরা যাচাই করে অর্ডার কনফার্ম করব।",
      accountNumber: "01712345678",
      isOnline: false,
      isActive: true,
      sortOrder: 2,
      config: { mode: "manual", walletType: "personal" } as never,
    },
    {
      code: "NAGAD" as const,
      name: "Nagad (Send Money)",
      nameBn: "নগদ (সেন্ড মানি)",
      instructions: "১) 01712-345678 নম্বরে সেন্ড মানি করুন ২) TrxID ফর্মে দিন ৩) যাচাইয়ের পর কনফার্ম।",
      accountNumber: "01712345678",
      isOnline: false,
      isActive: true,
      sortOrder: 3,
      config: { mode: "manual" } as never,
    },
    {
      code: "SSLCOMMERZ" as const,
      name: "SSLCommerz (Cards / MFS)",
      nameBn: "এসএসএল কমার্জ (কার্ড/এমএফএস)",
      instructions: "কার্ড, বিকাশ, নগদ, রকেট সহ সব পেমেন্ট গেটওয়ে — নিরাপদ চেকআউট পেজে পরিশোধ করুন। (অ্যাডমিন কনফিগারেশনের পর সক্রিয় হবে)",
      isOnline: true,
      isActive: false,
      sortOrder: 4,
      config: { sandbox: true, storeId: "", storePassword: "" } as never,
    },
  ];
  for (const m of methods) {
    await prisma.paymentMethod.upsert({
      where: { code: m.code },
      create: m,
      update: { name: m.name, nameBn: m.nameBn, instructions: m.instructions, isActive: m.isActive, sortOrder: m.sortOrder },
    });
  }
  console.log("✓ Payment methods: COD, bKash, Nagad (active) + SSLCommerz (inactive)");

  const couriers = [
    {
      provider: "STEADFAST" as const,
      name: "Steadfast Courier",
      apiUrl: process.env.STEADFAST_BASE_URL ?? "https://portal.steadfast.com.bd/api/v1",
      apiKey: process.env.STEADFAST_API_KEY || null,
      secretKey: process.env.STEADFAST_SECRET_KEY || null,
    },
    {
      provider: "PATHAO" as const,
      name: "Pathao Courier",
      apiUrl: process.env.PATHAO_BASE_URL ?? "https://api-hermes.pathao.com",
      apiKey: process.env.PATHAO_CLIENT_ID || null,
      secretKey: process.env.PATHAO_CLIENT_SECRET || null,
    },
    {
      provider: "REDX" as const,
      name: "RedX Courier",
      apiUrl: process.env.REDX_BASE_URL ?? "https://openapi.redx.com.bd/v1.0.0",
      apiKey: process.env.REDX_API_KEY || null,
      secretKey: null,
    },
  ];
  for (const c of couriers) {
    await prisma.courierConfig.upsert({
      where: { provider: c.provider },
      create: { ...c, isActive: Boolean(c.apiKey) },
      update: { apiUrl: c.apiUrl },
    });
  }
  console.log("✓ Courier configs: Steadfast, Pathao, RedX (inactive until API keys set)");
}

/* ───────────────────────── 6. Store Settings ───────────────────────── */

async function seedStoreSettings() {
  const settings: { key: string; value: unknown; group: string; label: string }[] = [
    { key: "brand_name", value: "খাঁটি বাজার", group: "general", label: "ব্র্যান্ড নাম" },
    { key: "brand_name_en", value: "Khati Bazar", group: "general", label: "Brand Name (English)" },
    { key: "tagline", value: "গ্রামবাংলার খাঁটি স্বাদ, সরাসরি উৎপাদকের কাছ থেকে", group: "general", label: "ট্যাগলাইন" },
    { key: "hotline", value: "01712-345678", group: "contact", label: "হটলাইন" },
    { key: "whatsapp_number", value: "8801712345678", group: "contact", label: "WhatsApp নম্বর" },
    { key: "support_email", value: "support@khatibazar.com", group: "contact", label: "সাপোর্ট ইমেইল" },
    { key: "address", value: "বাড়ি ১২, রোড ৫, ধানমন্ডি, ঢাকা-১২০৫", group: "contact", label: "ঠিকানা" },
    { key: "announcement_text", value: "১,৫০০৳+ অর্ডারে ফ্রি ডেলিভারি! সারা দেশে ক্যাশ অন ডেলিভারি", group: "general", label: "অ্যানাউন্সমেন্ট বার" },
    { key: "free_delivery_threshold", value: 1500, group: "general", label: "ফ্রি ডেলিভারি থ্রেশহোল্ড (৳)" },
    { key: "social_facebook", value: "https://facebook.com/khatibazar", group: "social", label: "Facebook" },
    { key: "social_instagram", value: "https://instagram.com/khatibazar", group: "social", label: "Instagram" },
    { key: "social_youtube", value: "", group: "social", label: "YouTube" },
    { key: "social_tiktok", value: "", group: "social", label: "TikTok" },
    { key: "brand_story", value: "২০১৯ সালে চান্দপুরের এক গুড়-কারিগরের পরিবার থেকে যাত্রা শুরু — আজ সারা বাংলাদেশে ২০,০০০+ পরিবার খাঁটি বাজারের নির্ভরতা। আমরা মাঝখানের কোনো ফড়িয়া ছাড়াই সরাসরি উৎপাদকের কাছ থেকে সংগ্রহ করি।", group: "general", label: "ব্র্যান্ড স্টোরি" },
    // referral engine defaults
    { key: "referral_enabled", value: "true", group: "referral", label: "রেফারেল প্রোগ্রাম চালু (true/false)" },
    { key: "referrer_reward_type", value: "FIXED", group: "referral", label: "রেফারার রিওয়ার্ড টাইপ (PERCENTAGE/FIXED)" },
    { key: "referrer_reward_value", value: 50, group: "referral", label: "রেফারার রিওয়ার্ড পরিমাণ" },
    { key: "referee_discount_type", value: "PERCENTAGE", group: "referral", label: "রেফারি ডিসকাউন্ট টাইপ" },
    { key: "referee_discount_value", value: 5, group: "referral", label: "রেফারি ডিসকাউন্ট (%)" },
    { key: "referral_min_order", value: 500, group: "referral", label: "রেফারেলের ন্যূনতম অর্ডার (৳)" },
    // tracking & pixels (empty until admin configures)
    { key: "meta_pixel_id", value: "", group: "scripts", label: "Meta Pixel ID" },
    { key: "meta_capi_access_token", value: "", group: "scripts", label: "Meta CAPI Access Token" },
    { key: "meta_test_event_code", value: "", group: "scripts", label: "Meta Test Event Code" },
    { key: "ga4_measurement_id", value: "", group: "scripts", label: "GA4 Measurement ID" },
    { key: "ga4_api_secret", value: "", group: "scripts", label: "GA4 API Secret" },
    { key: "gtm_container_id", value: "", group: "scripts", label: "GTM Container ID" },
    { key: "tiktok_pixel_id", value: "", group: "scripts", label: "TikTok Pixel ID" },
    { key: "custom_head_scripts", value: "", group: "scripts", label: "Custom <head> Scripts" },
    { key: "custom_body_scripts", value: "", group: "scripts", label: "Custom <body> Scripts" },
  ];

  for (const s of settings) {
    await prisma.storeSetting.upsert({
      where: { key: s.key },
      create: { key: s.key, value: s.value as never, group: s.group, label: s.label },
      update: { group: s.group, label: s.label },
    });
  }
  console.log(`✓ Store settings: ${settings.length} keys`);
}

/* ──────────────────── 7. Coupons & Flash Campaign ──────────────────── */

async function seedMarketing(productSlugsForCampaign: string[]) {
  await prisma.coupon.upsert({
    where: { code: "FIRST10" },
    create: {
      code: "FIRST10",
      description: "প্রথম অর্ডারে ১০% ছাড় (সর্বোচ্চ ১০০৳)",
      discountType: "PERCENTAGE",
      value: 10,
      minOrderAmount: 500,
      maxDiscountAmount: 100,
      perUserLimit: 1,
      usageLimit: 1000,
      startsAt: new Date(),
      expiresAt: daysFromNow(90),
      isActive: true,
    },
    update: {},
  });
  await prisma.coupon.upsert({
    where: { code: "GUR50" },
    create: {
      code: "GUR50",
      description: "১,০০০৳+ গুড়ের অর্ডারে ৫০৳ ফ্ল্যাট ছাড়",
      discountType: "FIXED",
      value: 50,
      minOrderAmount: 1000,
      perUserLimit: 3,
      usageLimit: 500,
      startsAt: new Date(),
      expiresAt: daysFromNow(45),
      isActive: true,
    },
    update: {},
  });
  console.log("✓ Coupons: FIRST10, GUR50");

  const campaignSlug = "shiter-gur-mela";
  const products = await prisma.product.findMany({
    where: { slug: { in: productSlugsForCampaign } },
    select: { id: true },
  });
  await prisma.campaign.upsert({
    where: { slug: campaignSlug },
    create: {
      name: "শীতের গুড় মেলা",
      nameBn: "শীতের গুড় মেলা — সব গুড়ে ১০% ছাড়",
      slug: campaignSlug,
      type: "FLASH_SALE",
      discountType: "PERCENTAGE",
      discountValue: 10,
      startsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      endsAt: daysFromNow(10),
      isActive: true,
      campaignProducts: { create: products.map((p) => ({ productId: p.id })) },
    },
    update: {
      endsAt: daysFromNow(10),
      isActive: true,
      campaignProducts: {
        // refresh product set idempotently
        deleteMany: {},
        create: products.map((p) => ({ productId: p.id })),
      },
    },
  });
  console.log(`✓ Campaign: শীতের গুড় মেলা (${products.length} products, 10% off, ends ${daysFromNow(10).toISOString().slice(0, 10)})`);
}

/* ─────────────────────── 8. Sample customer ─────────────────────── */

async function seedSampleCustomer() {
  const customer = await prisma.customer.upsert({
    where: { phone: "01812345678" },
    create: {
      name: "রহিম উদ্দিন",
      phone: "01812345678",
      email: "rahim@example.com",
      address: "বাড়ি ২৪, লেন ৩, মিরপুর ডিওএইচএস, ঢাকা-১২১৬",
      zone: "Inside Dhaka",
      referralCode: "KHATI-RU5678",
      tags: ["REGULAR"],
      notes: "স্যাম্পল কাস্টমার (seed)",
    },
    update: { referralCode: "KHATI-RU5678" },
  });
  console.log(`✓ Sample customer: ${customer.name} (${customer.phone}, referral: ${customer.referralCode})`);
}

/* ─────────────────────────────── main ─────────────────────────────── */

async function main() {
  console.log("──── Khati Bazar seed: start ────");
  const t0 = Date.now();

  await seedPermissionsAndRoles();
  const admin = await seedSuperAdmin();
  const taxonomy = await seedTaxonomy();

  await seedProducts(taxonomy);
  await seedOperations();
  await seedStoreSettings();
  await seedMarketing(["khejurer-patali-gur", "nolen-jhola-gur"]);
  await seedSampleCustomer();

  await prisma.activityLog.create({
    data: {
      userId: admin.id,
      action: "SEED_EXECUTED",
      module: "system",
      description: "Database seed executed successfully",
      metadata: { durationMs: Date.now() - t0 },
    },
  });

  console.log(`──── Seed complete in ${Date.now() - t0}ms ────`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seed failed:", error);
    await prisma.$disconnect();
    process.exit(1);
  });
