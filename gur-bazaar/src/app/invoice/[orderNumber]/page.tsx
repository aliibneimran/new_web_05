import type { Metadata } from "next";
import Link from "next/link";
import { Leaf, MapPin, Phone, ShieldCheck } from "lucide-react";

import { InvoicePrintButton } from "@/components/storefront/invoice-print-button";
import { getPublicSettings } from "@/lib/storefront/settings";
import { getInvoiceOrder } from "@/lib/storefront/queries";
import { ORDER_STATUS_LABELS, PAYMENT_CODE_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import { formatBDT, formatBDPhone, formatDateTime } from "@/lib/format";
import type { OrderStatus, PaymentCode, PaymentStatus } from "@prisma/client";

/**
 * /invoice/[orderNumber]?phone=… — printable invoice.
 * Outside the storefront group: no header/footer, pure A4 print layout.
 * The `phone` query (full number or last-4) must match the order for access.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ইনভয়েস",
  robots: { index: false },
};

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ orderNumber }, resolved] = await Promise.all([params, searchParams]);
  const phoneProof = Array.isArray(resolved.phone) ? resolved.phone[0] : resolved.phone ?? "";
  const [order, settings] = await Promise.all([
    getInvoiceOrder(decodeURIComponent(orderNumber), phoneProof),
    getPublicSettings(),
  ]);

  if (!order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream-50 p-8 text-center">
        <p className="text-lg font-bold">ইনভয়েস খুঁজে পাওয়া যায়নি</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          লিংকটি ভুল হতে পারে বা ফোন নম্বর যাচাই মিলেনি। অর্ডার নম্বর ও সঠিক মোবাইল নম্বর দিয়ে আবার চেষ্টা করুন।
        </p>
        <Link href="/my-orders" className="rounded-md bg-forest-700 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800">
          আমার অর্ডার থেকে চেষ্টা করুন
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-100 px-4 py-8 print:bg-white print:px-0 print:py-0">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href="/my-orders" className="text-sm font-semibold text-forest-700 hover:underline">
            ← আমার অর্ডারে ফিরে যান
          </Link>
          <InvoicePrintButton />
        </div>

        {/* Invoice sheet */}
        <div className="rounded-xl border border-cream-200 bg-white p-8 shadow-lifted print:rounded-none print:border-0 print:p-0 print:shadow-none">
          {/* header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-forest-700 pb-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-forest-700 print:bg-forest-700">
                <Leaf className="h-6 w-6 text-gold-300" />
              </span>
              <div>
                <p className="text-xl font-bold text-forest-900">{settings.brandName}</p>
                <p className="text-xs uppercase tracking-widest text-muted-foreground">{settings.brandNameEn}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <Phone className="h-3 w-3" />
                  {settings.hotline}
                </p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" />
                  {settings.address}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold uppercase tracking-wide text-forest-800">ইনভয়েস / মানি রিসিট</p>
              <p className="mt-1 font-mono text-sm font-bold">{order.orderNumber}</p>
              <p className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
              <p className="mt-1.5 inline-block rounded bg-cream-100 px-2 py-0.5 text-xs font-bold text-cream-900">
                {ORDER_STATUS_LABELS[order.status as OrderStatus]?.bn ?? order.status}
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
              {order.paymentTrxId && <p className="font-mono text-xs text-muted-foreground">TrxID: {order.paymentTrxId}</p>}
              <p className="text-sm text-muted-foreground">ডেলিভারি এলাকা: {order.deliveryZoneName}</p>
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
              {order.items.map((item, i) => (
                <tr key={`${item.sku ?? item.productName}-${i}`} className="border-b border-dashed border-cream-200">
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
              ১০০% খাঁটি পণ্যের গ্যারান্টি — সমস্যা হলে ৭ দিনের মধ্যে জানালে রিপ্লেসমেন্ট/রিফান্ড
            </p>
            <p>ধন্যবাদ {settings.brandName}-এ অর্ডারের জন্য!</p>
          </div>
        </div>
      </div>
    </div>
  );
}
