import { NextRequest, NextResponse } from "next/server";
import type { CourierProvider } from "@prisma/client";

import { getStaffSession, hasPermission } from "@/lib/auth/rbac";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { pushOrderToCourier, syncOrderCourierStatus } from "@/lib/admin/courier-service";

/**
 * POST /api/admin/orders/[id]/courier
 *   1-click consignment creation — body: { provider: "STEADFAST"|"PATHAO"|"REDX" }
 *   → 200 { ok, trackingCode, consignmentId, courierStatus, finalOrderStatus }
 *
 * GET /api/admin/orders/[id]/courier
 *   stored consignment info for the order (tracking code, provider, status).
 *
 * Permission: orders.manage
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaffSession();
  if (!staff) {
    return NextResponse.json({ ok: false, error: "সেশন শেষ — আবার লগইন করুন।" }, { status: 401 });
  }
  if (!hasPermission(staff, "orders.manage")) {
    return NextResponse.json({ ok: false, error: "অনুমতি নেই — অর্ডার ব্যবস্থাপনা প্রয়োজন।" }, { status: 403 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" }, { status: 503 });
  }

  const { id } = await params;
  let body: { provider?: string };
  try {
    body = (await request.json()) as { provider?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "JSON body পার্স করা যায়নি।" }, { status: 400 });
  }

  const provider = (body.provider ?? "").toUpperCase() as CourierProvider;
  if (!["STEADFAST", "PATHAO", "REDX"].includes(provider)) {
    return NextResponse.json({ ok: false, error: "প্রোভাইডার STEADFAST / PATHAO / REDX হতে হবে।" }, { status: 400 });
  }

  const result = await pushOrderToCourier({
    orderId: id,
    provider,
    staffUserId: staff.id,
    staffName: staff.name,
    source: "api",
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaffSession();
  if (!staff) return NextResponse.json({ ok: false, error: "সেশন শেষ" }, { status: 401 });
  if (!hasPermission(staff, "orders.read")) {
    return NextResponse.json({ ok: false, error: "অনুমতি নেই" }, { status: 403 });
  }
  if (!isDatabaseConfigured()) return NextResponse.json({ ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" }, { status: 503 });

  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      orderNumber: true,
      courierConfigId: true,
      courierTrackingCode: true,
      courierConsignmentId: true,
      courierStatus: true,
      courierSyncedAt: true,
      courierConfig: { select: { provider: true, name: true } },
    },
  });
  if (!order) return NextResponse.json({ ok: false, error: "অর্ডার পাওয়া যায়নি।" }, { status: 404 });
  return NextResponse.json({ ok: true, courier: order });
}

/**
 * PUT /api/admin/orders/[id]/courier — live status sync for this order's
 * consignment (pull from courier API, store courierStatus + history note).
 */
export async function PUT(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaffSession();
  if (!staff) return NextResponse.json({ ok: false, error: "সেশন শেষ" }, { status: 401 });
  if (!hasPermission(staff, "orders.manage")) {
    return NextResponse.json({ ok: false, error: "অনুমতি নেই" }, { status: 403 });
  }
  if (!isDatabaseConfigured()) return NextResponse.json({ ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" }, { status: 503 });

  const { id } = await params;
  const result = await syncOrderCourierStatus(id, staff.id);
  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}
