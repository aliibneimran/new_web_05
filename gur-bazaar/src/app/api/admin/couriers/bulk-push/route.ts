import { NextRequest, NextResponse } from "next/server";
import type { CourierProvider } from "@prisma/client";

import { getStaffSession, hasPermission } from "@/lib/auth/rbac";
import { isDatabaseConfigured } from "@/lib/prisma";
import { bulkPushCourierAction } from "@/lib/admin/actions/couriers";

/**
 * POST /api/admin/couriers/bulk-push — bulk consignment creation.
 * Body: { provider: "STEADFAST"|"PATHAO"|"REDX", orderIds: string[] }  (≤25 ids)
 * Permission: couriers.manage
 */
export async function POST(request: NextRequest) {
  const staff = await getStaffSession();
  if (!staff) return NextResponse.json({ ok: false, error: "সেশন শেষ" }, { status: 401 });
  if (!hasPermission(staff, "couriers.manage")) {
    return NextResponse.json({ ok: false, error: "অনুমতি নেই — কুরিয়ার ব্যবস্থাপনা প্রয়োজন।" }, { status: 403 });
  }
  if (!isDatabaseConfigured()) return NextResponse.json({ ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" }, { status: 503 });

  let body: { provider?: string; orderIds?: string[] };
  try {
    body = (await request.json()) as { provider?: string; orderIds?: string[] };
  } catch {
    return NextResponse.json({ ok: false, error: "JSON body পার্স করা যায়নি।" }, { status: 400 });
  }

  const provider = (body.provider ?? "").toUpperCase() as CourierProvider;
  if (!["STEADFAST", "PATHAO", "REDX"].includes(provider)) {
    return NextResponse.json({ ok: false, error: "প্রোভাইডার STEADFAST / PATHAO / REDX হতে হবে।" }, { status: 400 });
  }
  if (!Array.isArray(body.orderIds) || body.orderIds.length === 0) {
    return NextResponse.json({ ok: false, error: "orderIds (array) প্রয়োজন।" }, { status: 400 });
  }

  const result = await bulkPushCourierAction({ provider, orderIds: body.orderIds.slice(0, 25) });
  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}
