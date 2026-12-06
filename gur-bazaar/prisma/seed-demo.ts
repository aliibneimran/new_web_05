/* ============================================================
   Phase 5 demo data — realistic orders, referral chain, banners
   and activity logs so reports / couriers / users pages have
   live-looking data in the sandbox preview.

   Gated: only runs when SEED_DEMO_DATA=1
   Idempotent: skips when orders already exist.

   Usage: npm run db:seed:demo
   ============================================================ */
import "dotenv/config";
import { PrismaClient, type OrderSource, type OrderStatus, type PaymentCode, type PaymentStatus } from "@prisma/client";

const prisma = new PrismaClient();

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const daysAgo = (d: number, hourJitter = 0) => new Date(now - d * DAY - hourJitter * 60 * 60 * 1000);

const DEMO_CUSTOMERS = [
  { name: "রহিম উদ্দিন", phone: "01812345678", address: "বাড়ি ৪২, রোড ৭, ধানমন্ডি, ঢাকা", tags: ["VIP", "REGULAR"] },
  { name: "ফাতেমা বেগম", phone: "01812345679", address: "সেক্টর ১১, উত্তরা, ঢাকা", tags: ["REGULAR"] },
  { name: "কামরুল হাসান", phone: "01812345680", address: "জিন্দাবাজার শাহবাগ, ঢাকা", tags: ["RISKY"] },
  { name: "নুসরাত জাহান", phone: "01812345681", address: "খুলনা সদর, খুলনা", tags: ["REGULAR"] },
  { name: "সাইফুল ইসলাম", phone: "01812345682", address: "চান্দপুর সদর, চান্দপুর", tags: ["NEW"] },
];

interface DemoOrderSpec {
  customerIdx: number;
  source: OrderSource;
  status: OrderStatus;
  payment: PaymentCode;
  daysAgo: number;
  courier?: "STEADFAST" | "PATHAO" | "REDX";
  couponCode?: string;
  referral?: { code: string; status: "PENDING" | "CREDITED" | "CANCELLED"; credited?: boolean };
  zoneIdx: number;
}

const DEMO_ORDERS: DemoOrderSpec[] = [
  { customerIdx: 0, source: "WEBSITE", status: "DELIVERED", payment: "COD", daysAgo: 28, courier: "STEADFAST", zoneIdx: 0 },
  { customerIdx: 1, source: "WEBSITE", status: "DELIVERED", payment: "BKASH", daysAgo: 25, couponCode: "FIRST10", zoneIdx: 0 },
  { customerIdx: 2, source: "POS", status: "DELIVERED", payment: "COD", daysAgo: 22, zoneIdx: 1 },
  { customerIdx: 3, source: "CALL", status: "DELIVERED", payment: "NAGAD", daysAgo: 20, courier: "PATHAO", zoneIdx: 2 },
  { customerIdx: 0, source: "WEBSITE", status: "DELIVERED", payment: "COD", daysAgo: 18, courier: "STEADFAST", zoneIdx: 0 },
  { customerIdx: 4, source: "WEBSITE", status: "DELIVERED", payment: "COD", daysAgo: 16, referral: { code: "KHATI-RU5678", status: "CREDITED", credited: true }, zoneIdx: 2 },
  { customerIdx: 1, source: "MESSENGER", status: "DELIVERED", payment: "SSLCOMMERZ", daysAgo: 14, zoneIdx: 0 },
  { customerIdx: 2, source: "POS", status: "DELIVERED", payment: "COD", daysAgo: 12, zoneIdx: 1 },
  { customerIdx: 3, source: "WHATSAPP", status: "DELIVERED", payment: "COD", daysAgo: 10, courier: "REDX", zoneIdx: 2 },
  { customerIdx: 0, source: "WEBSITE", status: "SHIPPED", payment: "COD", daysAgo: 3, courier: "STEADFAST", referral: { code: "KHATI-RU5678", status: "PENDING" }, zoneIdx: 0 },
  { customerIdx: 1, source: "WEBSITE", status: "SHIPPED", payment: "BKASH", daysAgo: 4, courier: "PATHAO", zoneIdx: 0 },
  { customerIdx: 4, source: "CALL", status: "SHIPPED", payment: "COD", daysAgo: 2, courier: "REDX", zoneIdx: 2 },
  { customerIdx: 2, source: "POS", status: "PACKAGING", payment: "COD", daysAgo: 1, zoneIdx: 1 },
  { customerIdx: 3, source: "WEBSITE", status: "PACKAGING", payment: "NAGAD", daysAgo: 1, couponCode: "GUR50", referral: { code: "KHATI-RU5678", status: "PENDING" }, zoneIdx: 2 },
  { customerIdx: 0, source: "WEBSITE", status: "CONFIRMED", payment: "COD", daysAgo: 0, zoneIdx: 0 },
  { customerIdx: 1, source: "MESSENGER", status: "CONFIRMED", payment: "BKASH", daysAgo: 0, zoneIdx: 0 },
  { customerIdx: 2, source: "WEBSITE", status: "PENDING", payment: "COD", daysAgo: 0, zoneIdx: 1 },
  { customerIdx: 4, source: "WEBSITE", status: "PENDING", payment: "SSLCOMMERZ", daysAgo: 0, zoneIdx: 2 },
  { customerIdx: 2, source: "POS", status: "CANCELLED", payment: "COD", daysAgo: 8, zoneIdx: 1 },
  { customerIdx: 3, source: "WEBSITE", status: "RETURNED", payment: "COD", daysAgo: 9, courier: "STEADFAST", zoneIdx: 2 },
];

const STATUS_HISTORY: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [],
  CONFIRMED: ["PENDING"],
  PACKAGING: ["PENDING", "CONFIRMED"],
  SHIPPED: ["PENDING", "CONFIRMED", "PACKAGING"],
  DELIVERED: ["PENDING", "CONFIRMED", "PACKAGING", "SHIPPED"],
  CANCELLED: ["PENDING"],
  RETURNED: ["PENDING", "CONFIRMED", "PACKAGING", "SHIPPED", "DELIVERED"],
};

async function seedDemo() {
  if (process.env.SEED_DEMO_DATA !== "1") {
    console.log("• SEED_DEMO_DATA=1 নেই — ডেমো অর্ডার স্কিপ করা হলো");
    return;
  }
  const existing = await prisma.order.count();
  if (existing > 0) {
    console.log(`• ${existing} অর্ডার আছে — ডেমো অর্ডার স্কিপ করা হলো (idempotent)`);
    return;
  }

  /* ── customers ── */
  const zoneRows = await prisma.deliveryZone.findMany({ orderBy: { sortOrder: "asc" } });
  const customers: { id: string; name: string; phone: string; address: string | null }[] = [];
  for (const c of DEMO_CUSTOMERS) {
    const row = await prisma.customer.upsert({
      where: { phone: c.phone },
      create: { ...c, email: null, referralCode: null },
      update: { tags: c.tags },
    });
    customers.push(row);
  }
  // referral tree: customers 1..4 referred by customer 0 (রহিম উদ্দিন)
  await prisma.customer.update({ where: { id: customers[1].id }, data: { referredById: customers[0].id } });
  await prisma.customer.update({ where: { id: customers[4].id }, data: { referredById: customers[0].id } });

  /* ── products / variants ── */
  const variants = await prisma.productVariant.findMany({
    where: { isActive: true },
    include: { product: { select: { id: true, name: true, nameBn: true } } },
  });
  if (variants.length === 0) throw new Error("No variants found — run the main seed first");
  const courierRows = await prisma.courierConfig.findMany();
  const courierByProvider = new Map(courierRows.map((c) => [c.provider, c]));

  /* ── orders ── */
  let seq = 1;
  for (const spec of DEMO_ORDERS) {
    const customer = customers[spec.customerIdx];
    const zone = zoneRows[spec.zoneIdx] ?? zoneRows[0];
    const created = daysAgo(spec.daysAgo, seq);
    const orderNumber = `KB-${created.toISOString().slice(2, 10).replace(/-/g, "")}-${String(seq).padStart(4, "0")}`;

    // 1–2 line items
    const picked = [variants[(seq * 3) % variants.length], variants[(seq * 5 + 1) % variants.length]].filter(
      (v, i, arr) => arr.findIndex((x) => x.id === v.id) === i
    );
    const items = picked.slice(0, seq % 3 === 0 ? 2 : 1).map((v) => {
      const qty = 1 + (seq % 2);
      const unit = v.salePrice ?? v.regularPrice;
      return {
        productId: v.productId,
        variantId: v.id,
        productName: v.product.nameBn,
        variantTitle: v.title,
        sku: v.sku,
        unitPrice: unit,
        costPrice: v.costPrice ?? Math.round(unit * 0.72),
        quantity: qty,
        subtotal: unit * qty,
      };
    });
    const subtotal = items.reduce((s, i) => s + i.subtotal, 0);

    let couponId: string | null = null;
    let couponCode: string | null = null;
    let discountAmount = 0;
    if (spec.couponCode) {
      const coupon = await prisma.coupon.findUnique({ where: { code: spec.couponCode } });
      if (coupon) {
        couponId = coupon.id;
        couponCode = coupon.code;
        discountAmount = coupon.discountType === "PERCENTAGE" ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
        discountAmount = Math.min(discountAmount, subtotal);
      }
    }

    const deliveryCharge = zone.charge;
    const referralDiscount = spec.referral && spec.status !== "CANCELLED" ? Math.round(subtotal * 0.05) : 0;
    const total = subtotal + deliveryCharge - discountAmount - referralDiscount;
    const paidUpfront = spec.payment !== "COD";
    const paymentStatus: PaymentStatus =
      spec.status === "DELIVERED" ? "PAID"
      : spec.status === "RETURNED" ? "REFUNDED"
      : spec.status === "CANCELLED" ? (paidUpfront ? "REFUNDED" : "PENDING")
      : paidUpfront ? "PAID" : "PENDING";
    const courierRow = spec.courier ? courierByProvider.get(spec.courier) : undefined;
    const hasCourier = Boolean(courierRow && (spec.status === "SHIPPED" || spec.status === "DELIVERED" || spec.status === "RETURNED"));
    const chain = STATUS_HISTORY[spec.status];
    const dayOffset = Math.max(spec.daysAgo, 0);

    const order = await prisma.order.create({
      data: {
        orderNumber,
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        customerAddress: customer.address ?? "ঢাকা, বাংলাদেশ",
        deliveryZoneId: zone.id,
        deliveryZoneName: zone.name,
        deliveryCharge,
        subtotal,
        discountAmount,
        couponId,
        couponCode,
        referralCodeUsed: spec.referral?.code ?? null,
        referralDiscount,
        total,
        paidAmount: paymentStatus === "PAID" || paymentStatus === "REFUNDED" ? total : 0,
        paymentMethodCode: spec.payment,
        paymentStatus,
        status: spec.status,
        source: spec.source,
        courierConfigId: hasCourier ? courierRow!.id : null,
        courierTrackingCode: hasCourier ? `${spec.courier === "PATHAO" ? "P" : spec.courier === "REDX" ? "RX" : "SF"}${100000 + seq * 37}` : null,
        courierConsignmentId: hasCourier ? `CNS-${Date.now()}-${seq}` : null,
        courierSyncedAt: hasCourier ? daysAgo(Math.max(dayOffset - 1, 0)) : null,
        deliveredAt: spec.status === "DELIVERED" ? daysAgo(Math.max(dayOffset - 2, 0)) : null,
        cancelledAt: spec.status === "CANCELLED" || spec.status === "RETURNED" ? daysAgo(Math.max(dayOffset - 1, 0)) : null,
        customerNote: seq % 5 === 0 ? "সকালে ডেলিভারি দিলে ভালো হয়" : null,
        internalNote: spec.status === "RETURNED" ? "কাস্টমার পণ্য ফেরত দিয়েছে — প্যাকেজিং ঠিক ছিল, স্বাদ পছন্দ হয়নি" : null,
        createdAt: created,
        updatedAt: created,
        items: { create: items },
        statusHistory: {
          create: [
            ...chain.map((st, i) => ({
              previousStatus: i === 0 ? null : chain[i - 1],
              newStatus: st,
              createdAt: daysAgo(Math.max(dayOffset - i, 0), seq + i),
            })),
            { previousStatus: chain[chain.length - 1] ?? null, newStatus: spec.status, createdAt: created },
          ],
        },
      },
    });

    // customer aggregates mirror the engine rules
    if (spec.status === "DELIVERED") {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { successfulOrders: { increment: 1 }, totalSpent: { increment: total }, totalOrders: { increment: 1 } },
      });
    } else if (spec.status === "CANCELLED") {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { cancelledOrders: { increment: 1 }, totalOrders: { increment: 1 } },
      });
    } else if (spec.status !== "RETURNED") {
      await prisma.customer.update({ where: { id: customer.id }, data: { totalOrders: { increment: 1 } } });
    }

    // referral logs
    if (spec.referral) {
      const referrer = await prisma.customer.findUnique({ where: { referralCode: spec.referral.code } });
      if (referrer) {
        await prisma.referralLog.create({
          data: {
            orderId: order.id,
            referrerCustomerId: referrer.id,
            refereeCustomerId: customer.id,
            refereePhone: customer.phone,
            referralCode: spec.referral.code,
            rewardType: "FIXED",
            rewardValue: 50,
            rewardAmount: spec.referral.status === "CREDITED" ? 50 : 0,
            status: spec.referral.status,
            creditedAt: spec.referral.status === "CREDITED" ? daysAgo(Math.max(dayOffset - 2, 0)) : null,
            createdAt: created,
          },
        });
        if (spec.referral.status === "CREDITED") {
          await prisma.customer.update({
            where: { id: referrer.id },
            data: { rewardBalance: { increment: 50 } },
          });
        }
      }
    }

    // coupon usage
    if (couponId) {
      await prisma.coupon.update({ where: { id: couponId }, data: { usedCount: { increment: 1 } } });
    }

    seq += 1;
  }
  console.log(`✓ Demo orders: ${seq - 1} (sources/statuses/couriers mixed)`);

  /* ── banners (SVG assets in /public/images/banners) ── */
  const banners = [
    {
      title: "শীতের নতুন খেজুরের গুড় এসেছে",
      titleBn: "শীতের নতুন খেজুরের গুড় এসেছে",
      subtitle: "চান্দপুরের খেজুর রস থেকে তৈরি ১০০% খাঁটি পাটালি ও ঝোলা গুড়",
      imageUrl: "/images/banners/winter-gur.svg",
      linkUrl: "/category/gur",
      position: "HERO" as const,
      sortOrder: 1,
    },
    {
      title: "১,৫০০৳+ অর্ডারে ফ্রি ডেলিভারি",
      titleBn: "১,৫০০৳+ অর্ডারে ফ্রি ডেলিভারি",
      subtitle: "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি — সুন্দরবনের মধু ও ঘানি ঘি অর্ডার করুন",
      imageUrl: "/images/banners/free-delivery.svg",
      linkUrl: "/shop",
      position: "HERO" as const,
      sortOrder: 2,
    },
  ];
  if ((await prisma.banner.count()) === 0) {
    for (const b of banners) await prisma.banner.create({ data: b });
    console.log("✓ Banners: 2 hero banners");
  }

  /* ── activity logs (staff audit trail) ── */
  const admin = await prisma.user.findFirst({ where: { role: { name: "SUPER_ADMIN" } } });
  if (admin) {
    const logs = [
      { action: "ORDER_STATUS_UPDATE", module: "orders", description: "KB-261112-0004: PACKAGING → SHIPPED", days: 3 },
      { action: "COURIER_CONSIGNMENT_CREATE", module: "couriers", description: "Steadfast কনসাইনমেন্ট তৈরি — SF100074", days: 3 },
      { action: "PRODUCT_UPDATE", module: "products", description: "সুন্দরবনের খাঁটি মধু — মূল্য আপডেট", days: 5 },
      { action: "INVENTORY_ADJUSTMENT", module: "inventory", description: "নলেন ঝোলা গুড় ৫০০গ্রাম — ১২ পিস রিস্টক", days: 6 },
      { action: "COUPON_CREATE", module: "marketing", description: "কুপন GUR50 তৈরি", days: 7 },
      { action: "SETTINGS_UPDATE", module: "settings", description: "Meta Pixel ID কনফিগার করা হয়েছে", days: 8 },
      { action: "PAYMENT_METHOD_UPDATE", module: "payments", description: "SSLCommerz sandbox মোড চালু", days: 9 },
      { action: "ADMIN_LOGIN", module: "auth", description: "সুপার অ্যাডমিন logged in", days: 10 },
    ];
    for (const l of logs) {
      await prisma.activityLog.create({
        data: {
          userId: admin.id,
          action: l.action,
          module: l.module,
          description: l.description,
          createdAt: daysAgo(l.days),
          ipAddress: "103.108.144.22",
          userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0",
        },
      });
    }
    console.log("✓ Activity logs: 8 entries");
  }
}

seedDemo()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
