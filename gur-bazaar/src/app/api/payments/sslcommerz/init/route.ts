import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getStaffSession, getCustomerProfile } from "@/lib/auth/rbac";
import { resolveSslcommerzConfig } from "@/lib/admin/queries/payments";
import { logActivity } from "@/lib/auth/rbac";
import { courierFetch, courierJson } from "@/lib/couriers/types";

/**
 * POST /api/payments/sslcommerz/init
 * Body: { orderId } → starts an SSLCommerz session and returns { redirectUrl }.
 *
 * Auth: staff (orders.read) OR the customer who owns the order — "Pay Now"
 * from /my-orders. Order must be SSLCOMMERZ + not PAID.
 *
 * Zero hardcoded credentials: Store ID / Password come from PaymentMethod.config
 * (set in /admin/payments) with SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASSWORD
 * env fallback. Sandbox/live selected by config.sandbox (env fallback).
 */

interface SslInitResponse {
  GatewayPageURL?: string;
  sessionkey?: string;
  status?: string;
  failedreason?: string;
}

function callbackUrls(origin: string, orderId: string) {
  const base = `${origin}/api/payments/sslcommerz/callback`;
  return {
    success_url: `${base}?status=success&orderId=${encodeURIComponent(orderId)}`,
    fail_url: `${base}?status=failed&orderId=${encodeURIComponent(orderId)}`,
    cancel_url: `${base}?status=cancelled&orderId=${encodeURIComponent(orderId)}`,
  };
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" }, { status: 503 });
  }

  let body: { orderId?: string };
  try {
    body = (await request.json()) as { orderId?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "JSON body পার্স করা যায়নি।" }, { status: 400 });
  }
  if (!body.orderId) return NextResponse.json({ ok: false, error: "orderId প্রয়োজন।" }, { status: 400 });

  const order = await prisma.order.findUnique({
    where: { id: body.orderId },
    include: { items: { select: { productName: true } } },
  });
  if (!order) return NextResponse.json({ ok: false, error: "অর্ডার পাওয়া যায়নি।" }, { status: 404 });

  // ── authorization ──
  const staff = await getStaffSession();
  if (!staff) {
    const customer = await getCustomerProfile();
    const ownsOrder =
      customer &&
      (order.customerId === customer.id ||
        order.customerPhone === customer.phone ||
        (customer.email && order.customerEmail === customer.email));
    if (!ownsOrder) {
      return NextResponse.json({ ok: false, error: "এই অর্ডারের পেমেন্ট শুরু করার অনুমতি নেই।" }, { status: 403 });
    }
  }

  if (order.paymentMethodCode !== "SSLCOMMERZ") {
    return NextResponse.json({ ok: false, error: "এই অর্ডার SSLCommerz মেথডে তৈরি হয়নি।" }, { status: 422 });
  }
  if (order.paymentStatus === "PAID") {
    return NextResponse.json({ ok: false, error: "অর্ডারটি ইতিমধ্যে পরিশোধিত।" }, { status: 422 });
  }

  const method = await prisma.paymentMethod.findUnique({ where: { code: "SSLCOMMERZ" } });
  if (!method?.isActive) {
    return NextResponse.json({ ok: false, error: "SSLCommerz বর্তমানে নিষ্ক্রিয়।" }, { status: 422 });
  }
  const cfg = resolveSslcommerzConfig(method.config);
  if (!cfg) {
    return NextResponse.json(
      { ok: false, error: "SSLCommerz Store ID / Password কনফিগার করা হয়নি — /admin/payments দেখুন।" },
      { status: 422 }
    );
  }

  // absolute origin from request headers (works behind the preview gateway)
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const { success_url, fail_url, cancel_url } = callbackUrls(origin, order.id);
  const gatewayUrl = cfg.sandbox
    ? "https://sandbox.sslcommerz.com/gwprocess/v4/api.php"
    : "https://securepay.sslcommerz.com/gwprocess/v4/api.php";

  const form = new URLSearchParams({
    store_id: cfg.storeId,
    store_passwd: cfg.storePassword,
    total_amount: order.total.toFixed(2),
    currency: "BDT",
    tran_id: order.orderNumber,
    ...callbackUrlsAsParams(success_url, fail_url, cancel_url),
    cus_name: order.customerName,
    cus_email: order.customerEmail ?? `${order.customerPhone}@khatibazar.local`,
    cus_add1: order.customerAddress,
    cus_add2: "",
    cus_city: order.deliveryZoneName,
    cus_state: "",
    cus_postcode: "",
    cus_country: "Bangladesh",
    cus_phone: order.customerPhone,
    shipping_method: "NO",
    num_of_item: String(order.items.length),
    product_name: order.items.map((i) => i.productName).join(", ").slice(0, 250),
    product_category: "Organic Food",
    product_profile: "general",
    emi_option: "0",
  });

  try {
    const res = await courierFetch(gatewayUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: form.toString(),
    });
    const { data } = await courierJson<SslInitResponse>(res);
    if (!res.ok || !data?.GatewayPageURL) {
      return NextResponse.json(
        { ok: false, error: data?.failedreason ?? `SSLCommerz init ব্যর্থ (HTTP ${res.status})` },
        { status: 502 }
      );
    }

    await logActivity({
      userId: staff?.id ?? null,
      action: "SSLCOMMERZ_INIT",
      module: "payments",
      description: `${order.orderNumber} — SSLCommerz সেশন শুরু (৳${order.total})`,
      metadata: { orderId: order.id, sessionkey: data.sessionkey, tranId: order.orderNumber, sandbox: cfg.sandbox },
    });

    return NextResponse.json({ ok: true, redirectUrl: data.GatewayPageURL });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? `SSLCommerz: ${err.message}` : "SSLCommerz সংযোগ ব্যর্থ" },
      { status: 502 }
    );
  }
}

function callbackUrlsAsParams(successUrl: string, failUrl: string, cancelUrl: string) {
  return { success_url: successUrl, fail_url: failUrl, cancel_url: cancelUrl };
}
