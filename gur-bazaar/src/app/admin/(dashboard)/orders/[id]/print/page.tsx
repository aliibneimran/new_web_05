import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Leaf, MapPin, Phone, ShieldCheck } from "lucide-react";

import { requireStaff } from "@/lib/auth/rbac";
import { getOrderDetail } from "@/lib/admin/queries/orders";
import { getPublicSettings } from "@/lib/storefront/settings";
import {
  ORDER_SOURCE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_CODE_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/constants";
import { formatBDT, formatBDPhone, formatDateTime } from "@/lib/format";
import type { OrderSource, OrderStatus, PaymentCode, PaymentStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";

import { PrintTrigger } from "@/components/admin/orders/print-trigger";

/**
 * /admin/orders/[id]/print?type=a4|thermal — printable documents.
 *   a4      → full A4 money receipt / invoice
 *   thermal → 80mm POS receipt
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "প্রিন্ট",
  robots: { index: false, follow: false },
};

export default async function AdminOrderPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff("/admin/orders");
  const [{ id }, resolved] = await Promise.all([params, searchParams]);
  const type = (Array.isArray(resolved.type) ? resolved.type[0] : resolved.type) === "thermal" ? "thermal" : "a4";

  const [data, settings] = await Promise.all([getOrderDetail(id), getPublicSettings()]);
  if (!data.configured || !data.order) notFound();
  const order = data.order;

  const statusBn = ORDER_STATUS_LABELS[order.status as OrderStatus]?.bn ?? order.status;

  /* ───────────────────────────── thermal (80mm) ───────────────────────────── */
  if (type === "thermal") {
    return (
      <div className="min-h-screen bg-cream-100 px-4 py-8 print:min-h-0 print:bg-white print:px-0 print:py-0">
        <style>{`@media print { @page { size: 80mm auto; margin: 3mm; } body { -webkit-print-color-adjust: exact; } }`}</style>
        <div className="mx-auto w-[80mm]">
          <div className="mb-3 flex items-center justify-between print:hidden">
            <Button variant="ghost" size="sm" asChild className="text-muted-foreground">
              <Link href={`/admin/orders/${order.id}`}>
                <ArrowLeft className="h-4 w-4" /> অর্ডারে ফিরুন
              </Link>
            </Button>
            <PrintTrigger />
          </div>

          <div
            className="rounded border border-cream-300 bg-white px-3 py-4 font-mono text-[11px] leading-snug text-black shadow-sm print:rounded-none print:border-0 print:shadow-none"
            dir="ltr"
          >
            {/* header */}
            <div className="text-center">
              <p className="text-[14px] font-bold tracking-wide">{settings.brandName}</p>
              <p className="text-[10px] uppercase">{settings.brandNameEn}</p>
              <p className="text-[10px]">{settings.hotline}</p>
              <p className="text-[10px]">{settings.address}</p>
            </div>
            <div className="my-2 border-t border-dashed border-black/60" />
            <div className="flex justify-between text-[11px]">
              <span>{order.orderNumber}</span>
              <span>{formatDateTime(order.createdAt)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span>সোর্স: {ORDER_SOURCE_LABELS[order.source as OrderSource]?.en ?? order.source}</span>
              <span>{statusBn}</span>
            </div>
            <div className="my-2 border-t border-dashed border-black/60" />

            {/* customer */}
            <p className="font-bold">{order.customerName}</p>
            <p>{formatBDPhone(order.customerPhone)}</p>
            <p className="whitespace-pre-wrap">{order.customerAddress}</p>
            <p>জোন: {order.deliveryZoneName}</p>
            <div className="my-2 border-t border-dashed border-black/60" />

            {/* items */}
            <table className="w-full">
              <thead>
                <tr className="text-left text-[10px]">
                  <th className="pb-1">ITEM</th>
                  <th className="pb-1 text-center">QTY</th>
                  <th className="pb-1 text-right">AMT</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-0.5 pr-1 align-top">
                      <p className="truncate leading-tight">{item.productName}</p>
                      {item.variantTitle && <p className="text-[9px] leading-tight opacity-70">{item.variantTitle}</p>}
                      <p className="text-[9px] leading-tight opacity-70">
                        {item.quantity} × {formatBDT(item.unitPrice)}
                      </p>
                    </td>
                    <td className="py-0.5 text-center align-top">{item.quantity}</td>
                    <td className="py-0.5 text-right align-top">{formatBDT(item.subtotal)}</td>
                  </tr>
                ))}
                {order.items.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-1 text-center">—</td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="my-2 border-t border-dashed border-black/60" />

            {/* totals */}
            <div className="space-y-0.5">
              <Row label="SUBTOTAL" value={formatBDT(order.subtotal)} />
              <Row label={`DELIVERY (${order.deliveryZoneName})`} value={formatBDT(order.deliveryCharge)} />
              {order.discountAmount > 0 && (
                <Row label={`DISCOUNT${order.couponCode ? ` ${order.couponCode}` : ""}`} value={`-${formatBDT(order.discountAmount)}`} />
              )}
              {order.referralDiscount > 0 && <Row label="REFERRAL" value={`-${formatBDT(order.referralDiscount)}`} />}
              {order.rewardDiscount > 0 && <Row label="REWARD POINTS" value={`-${formatBDT(order.rewardDiscount)}`} />}
              <div className="my-1 border-t border-black/60" />
              <div className="flex justify-between text-[13px] font-bold">
                <span>TOTAL</span>
                <span>{formatBDT(order.total)}</span>
              </div>
              <Row
                label={order.paymentMethodCode ? PAYMENT_CODE_LABELS[order.paymentMethodCode as PaymentCode]?.en ?? order.paymentMethodCode : "PAYMENT"}
                value={PAYMENT_STATUS_LABELS[order.paymentStatus as PaymentStatus]?.en ?? order.paymentStatus}
              />
              {order.paidAmount > 0 && <Row label="PAID" value={formatBDT(order.paidAmount)} />}
              {order.paymentTrxId && <Row label="TRXID" value={order.paymentTrxId} />}
            </div>

            <div className="my-2 border-t border-dashed border-black/60" />
            <p className="text-center text-[10px]">{order.customerNote ? `নোট: ${order.customerNote}` : ""}</p>
            <p className="mt-1 text-center text-[10px] font-bold">ধন্যবাদ! আবার আসবেন ❤</p>
            <p className="mt-1 text-center text-[9px]">100% খাঁটি পণ্যের গ্যারান্টি</p>
            <p className="mt-2 text-center font-bold tracking-[0.2em]">{order.orderNumber}</p>
          </div>
        </div>
      </div>
    );
  }

  /* ─────────────────────────────── A4 invoice ─────────────────────────────── */
  return (
    <div className="min-h-screen bg-cream-100 px-4 py-8 print:bg-white print:px-0 print:py-0">
      <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body { -webkit-print-color-adjust: exact; } }`}</style>
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground">
            <Link href={`/admin/orders/${order.id}`}>
              <ArrowLeft className="h-4 w-4" /> অর্ডারে ফিরুন
            </Link>
          </Button>
          <PrintTrigger />
        </div>

        <div className="rounded-xl border border-cream-200 bg-white p-8 shadow-lifted print:rounded-none print:border-0 print:p-0 print:shadow-none">
          {/* header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-forest-700 pb-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-forest-700">
                <Leaf className="h-6 w-6 text-gold-300" />
              </span>
              <div>
                <p className="text-xl font-bold text-forest-900">{settings.brandName}</p>
                <p className="text-xs uppercase tracking-widest text-muted-foreground">{settings.brandNameEn}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <Phone className="h-3 w-3" /> {settings.hotline}
                </p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" /> {settings.address}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold uppercase tracking-wide text-forest-800">মানি রিসিট / ইনভয়েস</p>
              <p className="mt-1 font-mono text-sm font-bold">{order.orderNumber}</p>
              <p className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
              <p className="mt-1.5 inline-block rounded bg-cream-100 px-2 py-0.5 text-xs font-bold text-cream-900">
                {statusBn}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                সোর্স: {ORDER_SOURCE_LABELS[order.source as OrderSource]?.bn ?? order.source}
              </p>
            </div>
          </div>

          {/* parties */}
          <div className="grid gap-5 border-b border-dashed border-cream-300 py-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">গ্রাহক</p>
              <p className="mt-1.5 font-bold">{order.customerName}</p>
              <p className="text-sm text-muted-foreground">{order.customerAddress}</p>
              <p className="text-sm text-muted-foreground">মোবাইল: {formatBDPhone(order.customerPhone)}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">পেমেন্ট</p>
              <p className="mt-1.5 font-bold">
                {order.paymentMethodCode
                  ? PAYMENT_CODE_LABELS[order.paymentMethodCode as PaymentCode]?.bn ?? order.paymentMethodCode
                  : "—"}
              </p>
              <p className="text-sm text-muted-foreground">
                স্ট্যাটাস: {PAYMENT_STATUS_LABELS[order.paymentStatus as PaymentStatus]?.bn ?? order.paymentStatus}
              </p>
              {order.paymentTrxId && (
                <p className="font-mono text-xs text-muted-foreground">TrxID: {order.paymentTrxId}</p>
              )}
              <p className="text-sm text-muted-foreground">
                ডেলিভারি এলাকা: {order.deliveryZoneName} ({formatBDT(order.deliveryCharge)})
              </p>
            </div>
          </div>

          {/* items */}
          <table className="mt-5 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-forest-700 text-left">
                <th className="py-2.5 pr-2 font-bold">পণ্য</th>
                <th className="py-2.5 pr-2 text-center font-bold">পরিমাণ</th>
                <th className="py-2.5 pr-2 text-right font-bold">দাম</th>
                <th className="py-2.5 text-right font-bold">মোট</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-b border-dashed border-cream-200">
                  <td className="py-2.5 pr-2">
                    <p className="font-semibold">{item.productName}</p>
                    {item.variantTitle && <p className="text-xs text-muted-foreground">{item.variantTitle}</p>}
                    {item.sku && <p className="font-mono text-[10px] text-muted-foreground">{item.sku}</p>}
                  </td>
                  <td className="py-2.5 pr-2 text-center">{item.quantity}</td>
                  <td className="py-2.5 pr-2 text-right">{formatBDT(item.unitPrice)}</td>
                  <td className="py-2.5 text-right font-semibold">{formatBDT(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* totals */}
          <div className="mt-5 flex justify-end">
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
                  <dt>কুপন ছাড় {order.couponCode && `(${order.couponCode})`}</dt>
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

          {order.customerNote && (
            <p className="mt-4 rounded bg-cream-50 px-3 py-2 text-xs text-muted-foreground">
              <strong>নোট:</strong> {order.customerNote}
            </p>
          )}

          {/* footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-cream-300 pt-4 text-xs text-muted-foreground">
            <p className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-forest-600" />
              ১০০% খাঁটি পণ্যের গ্যারান্টি — সমস্যা হলে ৭ দিনের মধ্যে রিপ্লেসমেন্ট/রিফান্ড
            </p>
            <p>ধন্যবাদ {settings.brandName}-এ অর্ডারের জন্য!</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="opacity-80">{label}</span>
      <span>{value}</span>
    </div>
  );
}
