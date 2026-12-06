import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  CalendarClock,
  CreditCard,
  Gift,
  History,
  MapPin,
  Phone,
  Printer,
  Receipt,
  StickyNote,
  Truck,
  User,
} from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import { getOrderDetail } from "@/lib/admin/queries/orders";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_ORDER_TRANSITIONS,
  ORDER_SOURCE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_CODE_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/constants";
import { formatBDT, formatBDPhone, formatDateTime } from "@/lib/format";
import type { OrderSource, OrderStatus, PaymentCode, PaymentStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { OrderStatusControl } from "@/components/admin/orders/order-status-control";
import { OrderInternalNotes, OrderPaymentForm } from "@/components/admin/orders/order-manage-forms";
import { OrderCourierPanel } from "@/components/admin/orders/order-courier-panel";

export const metadata: Metadata = { title: "অর্ডার ডিটেইল" };
export const dynamic = "force-dynamic";

const REFERRAL_LOG_STATUS_LABELS: Record<string, { bn: string; tone: "warning" | "success" | "danger" }> = {
  PENDING: { bn: "অপেক্ষমাণ (ডেলিভারিতে ক্রেডিট হবে)", tone: "warning" },
  CREDITED: { bn: "ক্রেডিট সম্পন্ন", tone: "success" },
  CANCELLED: { bn: "বাতিল", tone: "danger" },
};

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff("/admin/orders");
  const canManage = hasPermission(staff, "orders.manage");
  const { id } = await params;
  const data = await getOrderDetail(id);

  if (!data.configured || !data.order) notFound();
  const order = data.order;

  const allowedNext = ALLOWED_ORDER_TRANSITIONS[order.status as OrderStatus] ?? [];

  // active couriers for the 1-click consignment panel
  const activeCouriers = await prisma.courierConfig
    .findMany({ where: { isActive: true }, select: { provider: true, name: true } })
    .catch(() => []);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-2 mb-1 text-muted-foreground">
            <Link href="/admin/orders">
              <ArrowLeft className="h-4 w-4" />
              সব অর্ডার
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-xl font-bold">{order.orderNumber}</h2>
            <Badge
              variant={
                order.status === "DELIVERED"
                  ? "success"
                  : order.status === "CANCELLED"
                    ? "destructive"
                    : order.status === "RETURNED"
                      ? "danger"
                      : order.status === "PENDING"
                        ? "warning"
                        : "secondary"
              }
            >
              {ORDER_STATUS_LABELS[order.status as OrderStatus]?.bn ?? order.status}
            </Badge>
            <Badge variant="outline" className="font-normal">
              {ORDER_SOURCE_LABELS[order.source as OrderSource]?.bn ?? order.source}
            </Badge>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="h-3.5 w-3.5" />
            অর্ডার: {formatDateTime(order.createdAt)}
            {order.deliveredAt && ` · ডেলিভারি: ${formatDateTime(order.deliveredAt)}`}
            {order.cancelledAt && ` · বাতিল: ${formatDateTime(order.cancelledAt)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" size="sm" asChild className="gap-1.5">
            <Link href={`/admin/orders/${order.id}/print?type=a4`} target="_blank" rel="noopener">
              <Printer className="h-4 w-4" />
              A4 ইনভয়েস
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild className="gap-1.5">
            <Link href={`/admin/orders/${order.id}/print?type=thermal`} target="_blank" rel="noopener">
              <Receipt className="h-4 w-4" />
              ৮০মিমি রিসিট
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* ── Left column (2/3) ── */}
        <div className="space-y-4 lg:col-span-2">
          {/* Items */}
          <Card className="border-cream-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold">অর্ডার আইটেম ({order.items.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y border-cream-200 bg-cream-50 text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2.5 font-semibold">পণ্য</th>
                      <th className="px-4 py-2.5 text-center font-semibold">পরিমাণ</th>
                      <th className="px-4 py-2.5 text-right font-semibold">দাম</th>
                      <th className="px-4 py-2.5 text-right font-semibold">মোট</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id} className="border-b border-cream-100">
                        <td className="px-4 py-2.5">
                          <p className="font-medium">{item.productName}</p>
                          {item.variantTitle && <p className="text-xs text-muted-foreground">{item.variantTitle}</p>}
                          {item.sku && (
                            <p className="font-mono text-[10px] text-muted-foreground" dir="ltr">
                              {item.sku}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">{item.quantity}</td>
                        <td className="px-4 py-2.5 text-right">{formatBDT(item.unitPrice)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold">{formatBDT(item.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end px-4 py-3">
                <dl className="w-full max-w-xs space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">সাবটোটাল</dt>
                    <dd>{formatBDT(order.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">ডেলিভারি ({order.deliveryZoneName})</dt>
                    <dd>{formatBDT(order.deliveryCharge)}</dd>
                  </div>
                  {order.discountAmount > 0 && (
                    <div className="flex justify-between text-forest-700">
                      <dt>কুপন {order.couponCode && `(${order.couponCode})`}</dt>
                      <dd>−{formatBDT(order.discountAmount)}</dd>
                    </div>
                  )}
                  {order.referralDiscount > 0 && (
                    <div className="flex justify-between text-forest-700">
                      <dt>রেফারেল ছাড়</dt>
                      <dd>−{formatBDT(order.referralDiscount)}</dd>
                    </div>
                  )}
                  {order.rewardDiscount > 0 && (
                    <div className="flex justify-between text-forest-700">
                      <dt>রিওয়ার্ড ব্যালেন্স</dt>
                      <dd>−{formatBDT(order.rewardDiscount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t-2 border-forest-700 pt-2 text-base font-bold">
                    <dt>সর্বমোট</dt>
                    <dd className="text-forest-800">{formatBDT(order.total)}</dd>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <dt>পরিশোধিত</dt>
                    <dd>{formatBDT(order.paidAmount)}</dd>
                  </div>
                </dl>
              </div>
            </CardContent>
          </Card>

          {/* Customer & delivery */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-cream-200">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                  <User className="h-4 w-4 text-forest-600" />
                  গ্রাহক
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-semibold">{order.customerName}</p>
                <p className="flex items-center gap-1.5 text-muted-foreground" dir="ltr">
                  <Phone className="h-3.5 w-3.5" />
                  {formatBDPhone(order.customerPhone)}
                </p>
                {order.customerEmail && <p className="text-muted-foreground">{order.customerEmail}</p>}
                {order.customerNote && (
                  <p className="rounded bg-gold-50 px-2.5 py-1.5 text-xs text-gold-900">
                    কাস্টমার নোট: {order.customerNote}
                  </p>
                )}
                {order.customer && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Badge variant="outline" className="text-[11px] font-normal">
                      {order.customer.totalOrders} অর্ডার
                    </Badge>
                    {order.customer.cancelledOrders > 0 && (
                      <Badge variant="danger" className="text-[11px] font-normal">
                        {order.customer.cancelledOrders} বাতিল
                      </Badge>
                    )}
                    {order.customerId && (
                      <Button variant="ghost" size="sm" asChild className="h-6 px-2 text-[11px] text-forest-700">
                        <Link href={`/admin/customers/${order.customerId}`}>CRM প্রোফাইল →</Link>
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-cream-200">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                  <Truck className="h-4 w-4 text-forest-600" />
                  ডেলিভারি ঠিকানা
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="flex items-start gap-1.5 text-muted-foreground">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {order.customerAddress}
                </p>
                <p className="text-xs text-muted-foreground">
                  এলাকা: <span className="font-medium text-foreground">{order.deliveryZoneName}</span> ·
                  চার্জ: {formatBDT(order.deliveryCharge)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Status history */}
          <Card className="border-cream-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                <History className="h-4 w-4 text-forest-600" />
                স্ট্যাটাস হিস্ট্রি
              </CardTitle>
            </CardHeader>
            <CardContent>
              {order.statusHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground">কোনো হিস্ট্রি নেই।</p>
              ) : (
                <ol className="space-y-3">
                  {order.statusHistory.map((h) => (
                    <li key={h.id} className="flex gap-3">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-forest-500" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px]">
                          {h.previousStatus && (
                            <>
                              <span className="text-muted-foreground">
                                {ORDER_STATUS_LABELS[h.previousStatus as OrderStatus]?.bn ?? h.previousStatus}
                              </span>
                              <span className="mx-1.5">→</span>
                            </>
                          )}
                          <span className="font-semibold">
                            {ORDER_STATUS_LABELS[h.newStatus as OrderStatus]?.bn ?? h.newStatus}
                          </span>
                          {h.changedByName && (
                            <span className="ml-2 text-xs text-muted-foreground">— {h.changedByName}</span>
                          )}
                        </p>
                        {h.note && <p className="mt-0.5 text-xs text-muted-foreground">{h.note}</p>}
                        <p className="text-[11px] text-muted-foreground">{formatDateTime(h.createdAt)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {/* Internal notes */}
          <Card className="border-cream-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                <StickyNote className="h-4 w-4 text-forest-600" />
                ইন্টার্নাল নোট
              </CardTitle>
            </CardHeader>
            <CardContent>
              <OrderInternalNotes orderId={order.id} initialNote={order.internalNote} canManage={canManage} />
            </CardContent>
          </Card>
        </div>

        {/* ── Right column (1/3) ── */}
        <div className="space-y-4">
          {/* Status workflow */}
          <Card className="border-forest-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                <BadgeCheck className="h-4 w-4 text-forest-600" />
                স্ট্যাটাস ওয়ার্কফ্লো
              </CardTitle>
            </CardHeader>
            <CardContent>
              <OrderStatusControl
                orderId={order.id}
                status={order.status as OrderStatus}
                allowedNext={allowedNext}
                canManage={canManage}
              />
            </CardContent>
          </Card>

          {/* Payment */}
          <Card className="border-cream-200">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                <CreditCard className="h-4 w-4 text-forest-600" />
                পেমেন্ট
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">মেথড</span>
                <span className="font-medium">
                  {order.paymentMethodCode
                    ? PAYMENT_CODE_LABELS[order.paymentMethodCode as PaymentCode]?.bn ?? order.paymentMethodCode
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">স্ট্যাটাস</span>
                <Badge
                  variant={order.paymentStatus === "PAID" ? "success" : order.paymentStatus === "PENDING" ? "warning" : "secondary"}
                  className="font-normal"
                >
                  {PAYMENT_STATUS_LABELS[order.paymentStatus as PaymentStatus]?.bn ?? order.paymentStatus}
                </Badge>
              </div>
              {order.paymentTrxId && (
                <p className="font-mono text-xs text-muted-foreground" dir="ltr">
                  TrxID: {order.paymentTrxId}
                  {order.paymentSenderNumber && ` · ${formatBDPhone(order.paymentSenderNumber)}`}
                </p>
              )}
              {canManage && (
                <>
                  <Separator />
                  <OrderPaymentForm
                    orderId={order.id}
                    currentStatus={order.paymentStatus as PaymentStatus}
                    paidAmount={order.paidAmount}
                    total={order.total}
                    trxId={order.paymentTrxId}
                    canManage={canManage}
                  />
                </>
              )}
            </CardContent>
          </Card>

          {/* Courier & tracking */}
          <OrderCourierPanel
            orderId={order.id}
            canManage={canManage}
            activeCouriers={activeCouriers.map((c) => ({ provider: c.provider, name: c.name }))}
            initial={{
              provider: order.courierConfig?.provider ?? null,
              providerName: order.courierConfig?.name ?? null,
              trackingCode: order.courierTrackingCode,
              consignmentId: order.courierConsignmentId,
              courierStatus: order.courierStatus,
              syncedAt: order.courierSyncedAt,
            }}
          />

          {/* Referral */}
          {order.referralCodeUsed && (
            <Card className="border-gold-200 bg-gold-50/40">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
                  <Gift className="h-4 w-4 text-gold-600" />
                  রেফারেল
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                <p>
                  কোড: <span className="font-mono font-bold">{order.referralCodeUsed}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  রেফারি ছাড়: {formatBDT(order.referralDiscount)}
                </p>
                {order.referralLog && (
                  <>
                    <div className="flex items-center gap-2 pt-1">
                      <Badge
                        variant={REFERRAL_LOG_STATUS_LABELS[order.referralLog.status]?.tone ?? "secondary"}
                        className="font-normal"
                      >
                        {REFERRAL_LOG_STATUS_LABELS[order.referralLog.status]?.bn ?? order.referralLog.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      বোনাস: {formatBDT(order.referralLog.rewardAmount || order.referralLog.rewardValue)}
                      {order.referralLog.creditedAt && ` · ${formatDateTime(order.referralLog.creditedAt)}`}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* Workflow legend */}
          <Card className="border-cream-200 bg-cream-50/60">
            <CardContent className="pt-4 text-[11px] leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground">অটোমেটেড সাইড-এফেক্ট</p>
              <p className="mt-1">
                <Banknote className="mr-1 inline h-3 w-3" />
                DELIVERED → রেফারার বোনাস ক্রেডিট + LTV আপডেট
              </p>
              <p>
                <Receipt className="mr-1 inline h-3 w-3" />
                CANCELLED / RETURNED → স্টক রিস্টোর (InventoryLog) + রিওয়ার্ড রিফান্ড + রেফারেল রিভার্স
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
