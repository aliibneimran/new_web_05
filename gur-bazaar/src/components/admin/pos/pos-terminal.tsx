"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Banknote,
  Loader2,
  Minus,
  Package,
  Phone,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  UserPlus,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { posLookupCustomer, submitPosOrder } from "@/lib/admin/actions/pos";
import type { PosProduct, PosZone, PosPaymentMethod } from "@/lib/admin/queries/pos";
import { POS_SOURCES } from "@/lib/validations/orders";
import { PAYMENT_CODE_LABELS, ORDER_SOURCE_LABELS } from "@/lib/constants";
import { formatBDT, formatBDPhone } from "@/lib/format";
import type { OrderSource, PaymentCode } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface CartLine {
  key: string;
  productId: string;
  variantId: string | null;
  productName: string;
  variantTitle: string | null;
  unitPrice: number;
  quantity: number;
}

interface FoundCustomer {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  zone: string | null;
  rewardBalance: number;
  referralCode: string | null;
  tags: string[];
  totalOrders: number;
  totalSpent: number;
  isBlocked: boolean;
}

interface PosTerminalProps {
  products: PosProduct[];
  zones: PosZone[];
  paymentMethods: PosPaymentMethod[];
}

const SOURCE_HINTS: Record<string, string> = {
  POS: "দোকান কাউন্টার সেল",
  CALL: "ফোনে অর্ডার নিন",
  MESSENGER: "মেসেঞ্জার চ্যাট অর্ডার",
  WHATSAPP: "হোয়াটসঅ্যাপ অর্ডার",
};

export function PosTerminal({ products, zones, paymentMethods }: PosTerminalProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [lookupPending, startLookup] = useTransition();

  /* ── left: product grid ── */
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 60);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.nameBn.includes(q) ||
          (p.sku ?? "").toLowerCase().includes(q) ||
          p.variants.some((v) => v.sku.toLowerCase().includes(q))
      )
      .slice(0, 60);
  }, [products, query]);

  /* ── right: cart & checkout ── */
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [found, setFound] = useState<FoundCustomer | null>(null);
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [chargeOverride, setChargeOverride] = useState<string>("");
  const [source, setSource] = useState<(typeof POS_SOURCES)[number]>("POS");
  const [fulfillNow, setFulfillNow] = useState(true);
  const [couponCode, setCouponCode] = useState("");
  const [manualDiscount, setManualDiscount] = useState("");
  const [redeemReward, setRedeemReward] = useState(false);
  const [paymentCode, setPaymentCode] = useState<PaymentCode>("COD");
  const [paidAmount, setPaidAmount] = useState("");
  const [trxId, setTrxId] = useState("");
  const [note, setNote] = useState("");
  const [success, setSuccess] = useState<{ orderNumber: string; total: number; printUrl: string } | null>(null);

  const zone = zones.find((z) => z.id === zoneId);
  const deliveryCharge = chargeOverride !== "" ? Math.max(0, Number(chargeOverride) || 0) : zone?.charge ?? 0;

  const subtotal = cart.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const manualDiscountNum = Math.min(Number(manualDiscount) || 0, subtotal);
  const rewardDiscount = redeemReward && found ? Math.min(found.rewardBalance, Math.max(0, subtotal + deliveryCharge - manualDiscountNum)) : 0;
  const total = Math.max(0, subtotal + deliveryCharge - manualDiscountNum - rewardDiscount);

  /* ── cart ops ── */
  const addToCart = (product: PosProduct, variantId: string | null) => {
    let title: string | null;
    let unitPrice: number;
    let key: string;

    if (variantId) {
      const variant = product.variants.find((v) => v.id === variantId);
      if (!variant) return;
      if (variant.stockQty <= 0) {
        toast.error(`"${product.nameBn} — ${variant.title}" স্টক শেষ।`);
        return;
      }
      title = variant.title;
      unitPrice = variant.salePrice ?? variant.regularPrice;
      key = `${product.id}:${variantId}`;
    } else {
      if (product.stockQty <= 0) {
        toast.error(`"${product.nameBn}" স্টক শেষ।`);
        return;
      }
      title = null;
      unitPrice = product.salePrice ?? product.regularPrice;
      key = `${product.id}:simple`;
    }

    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          variantId,
          productName: product.nameBn,
          variantTitle: title,
          unitPrice,
          quantity: 1,
        },
      ];
    });
  };

  const changeQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: Math.max(0, l.quantity + delta) } : l))
        .filter((l) => l.quantity > 0)
    );
  };

  /* ── customer lookup ── */
  const lookup = () => {
    if (!phone.trim()) {
      toast.error("ফোন নম্বর লিখুন।");
      return;
    }
    startLookup(async () => {
      const result = await posLookupCustomer(phone);
      if (!result.found) {
        setFound(null);
        toast.info("নতুন গ্রাহক — অর্ডারের সাথে প্রোফাইল তৈরি হবে।");
        return;
      }
      if (result.blocked || result.customer?.isBlocked) {
        setFound(null);
        toast.error("এই গ্রাহক ব্লক করা আছে — CRM এ চেক করুন।");
        return;
      }
      if (result.customer) {
        const cust = result.customer;
        setFound(cust);
        if (cust.name) setCustomerName((prev) => prev || cust.name);
        if (cust.address) setAddress((prev) => prev || cust.address || "");
        const matchedZone = zones.find((z) => z.name === cust.zone);
        if (matchedZone) setZoneId(matchedZone.id);
        toast.success(`গ্রাহক পাওয়া গেছে: ${cust.name} · ${cust.totalOrders} অর্ডার`);
      }
    });
  };

  /* ── submit ── */
  const submit = () => {
    if (cart.length === 0) {
      toast.error("কার্ট খালি — পণ্য যোগ করুন।");
      return;
    }
    if (!customerName.trim() || customerName.trim().length < 2) {
      toast.error("গ্রাহকের নাম লিখুন।");
      return;
    }
    if (!/^\d+$/.test(phone.replace(/\D/g, "")) || phone.replace(/\D/g, "").length < 10) {
      toast.error("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।");
      return;
    }
    if (!zoneId) {
      toast.error("ডেলিভারি এলাকা নির্বাচন করুন।");
      return;
    }
    if (couponCode.trim() && manualDiscount && Number(manualDiscount) > 0) {
      toast.error("কুপন ও ম্যানুয়াল ডিসকাউন্ট একসাথে দেওয়া যাবে না।");
      return;
    }

    startTransition(async () => {
      const result = await submitPosOrder({
        items: cart.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity })),
        customerName: customerName.trim(),
        phone: phone.trim(),
        customerAddress: address.trim() || null,
        zoneId,
        source,
        couponCode: couponCode.trim() || null,
        manualDiscount: Number(manualDiscount) || 0,
        redeemReward,
        paymentCode,
        paidAmount: Number(paidAmount) || 0,
        paymentTrxId: trxId.trim() || null,
        fulfillNow,
        deliveryChargeOverride: chargeOverride !== "" ? Number(chargeOverride) : null,
        note: note.trim() || null,
      });
      if (result.ok && result.orderNumber) {
        setSuccess({
          orderNumber: result.orderNumber,
          total: result.total ?? total,
          printUrl: result.printUrl ?? "#",
        });
        setCart([]);
        setCustomerName("");
        setPhone("");
        setAddress("");
        setFound(null);
        setCouponCode("");
        setManualDiscount("");
        setPaidAmount("");
        setTrxId("");
        setNote("");
        setRedeemReward(false);
        router.refresh();
      } else {
        toast.error(result.error ?? "অর্ডার নেওয়া যায়নি।");
      }
    });
  };

  const resetAll = () => {
    setCart([]);
    setCustomerName("");
    setPhone("");
    setAddress("");
    setFound(null);
    setCouponCode("");
    setManualDiscount("");
    setPaidAmount("");
    setTrxId("");
    setNote("");
    setRedeemReward(false);
    setSuccess(null);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_420px] xl:grid-cols-[1fr_460px]">
      {/* ──────────────── LEFT: product grid ──────────────── */}
      <Card className="order-2 border-cream-200 lg:order-1">
        <CardContent className="p-0">
          <div className="sticky top-16 z-10 border-b border-cream-200 bg-card p-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="পণ্য / ভ্যারিয়েন্ট / SKU খুঁজুন..."
                className="pl-8"
                autoFocus
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14">
              <Package className="h-10 w-10 text-cream-300" />
              <p className="text-sm text-muted-foreground">কোনো পণ্য মেলেনি।</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 xl:grid-cols-4">
              {filtered.map((p) => {
                const outOfStock = p.type === "SIMPLE" ? p.stockQty <= 0 : p.variants.every((v) => v.stockQty <= 0);
                const expanded = expandedId === p.id;
                return (
                  <div
                    key={p.id}
                    className={cn(
                      "rounded-xl border bg-white transition-shadow hover:shadow-soft",
                      outOfStock ? "border-cream-200 opacity-60" : "border-cream-200"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => (p.type === "VARIABLE" ? setExpandedId(expanded ? null : p.id) : addToCart(p, null))}
                      disabled={outOfStock}
                      className="block w-full text-left"
                    >
                      <div className="relative flex h-20 items-center justify-center overflow-hidden rounded-t-xl bg-cream-100">
                        {p.imageUrl ? (
                          <Image src={p.imageUrl} alt={p.nameBn} fill sizes="200px" className="object-cover" />
                        ) : (
                          <Package className="h-8 w-8 text-cream-300" />
                        )}
                        {outOfStock && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-bold text-white">
                            স্টক শেষ
                          </span>
                        )}
                      </div>
                      <div className="px-2.5 pb-2.5 pt-2">
                        <p className="truncate text-[13px] font-semibold leading-tight">{p.nameBn}</p>
                        <p className="mt-0.5 flex items-center justify-between">
                          <span className="font-bold text-forest-700">
                            {formatBDT(p.salePrice ?? p.regularPrice)}
                          </span>
                          {p.type === "VARIABLE" ? (
                            <span className="text-[10px] text-muted-foreground">{p.variants.length} সাইজ</span>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">স্টক {p.stockQty}</span>
                          )}
                        </p>
                      </div>
                    </button>

                    {/* variant picker */}
                    {p.type === "VARIABLE" && expanded && (
                      <div className="space-y-1 border-t border-cream-200 p-2">
                        {p.variants.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => addToCart(p, v.id)}
                            disabled={v.stockQty <= 0}
                            className={cn(
                              "flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-xs transition-colors",
                              v.stockQty > 0
                                ? "border-cream-200 hover:border-forest-400 hover:bg-forest-50"
                                : "cursor-not-allowed border-cream-100 opacity-50"
                            )}
                          >
                            <span className="font-medium">{v.title}</span>
                            <span className="text-right">
                              <span className="font-bold text-forest-700">
                                {formatBDT(v.salePrice ?? v.regularPrice)}
                              </span>
                              <span className="block text-[10px] text-muted-foreground">স্টক {v.stockQty}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ──────────────── RIGHT: cart + checkout ──────────────── */}
      <div className="order-1 space-y-3 lg:order-2 lg:sticky lg:top-20 lg:self-start">
        {/* Cart */}
        <Card className="border-cream-200">
          <CardContent className="space-y-2.5 p-3">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-bold">
                <ShoppingBag className="h-4 w-4 text-forest-600" />
                কার্ট ({cart.length})
              </p>
              {cart.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setCart([])} className="h-6 px-2 text-[11px] text-red-600">
                  খালি করুন
                </Button>
              )}
            </div>

            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                বাম পাশ থেকে পণ্যে ক্লিক করে কার্টে যোগ করুন
              </p>
            ) : (
              <ul className="space-y-1.5">
                {cart.map((l) => (
                  <li key={l.key} className="flex items-center gap-2 rounded-lg border border-cream-200 bg-cream-50/60 px-2 py-1.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{l.productName}</p>
                      {l.variantTitle && <p className="text-[10px] text-muted-foreground">{l.variantTitle}</p>}
                      <p className="text-[10px] text-muted-foreground">{formatBDT(l.unitPrice)} × {l.quantity}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => changeQty(l.key, -1)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-6 text-center text-xs font-bold">{l.quantity}</span>
                      <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => changeQty(l.key, 1)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-red-500 hover:text-red-700"
                        onClick={() => setCart((prev) => prev.filter((x) => x.key !== l.key))}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                    <p className="w-14 text-right text-xs font-bold">{formatBDT(l.unitPrice * l.quantity)}</p>
                  </li>
                ))}
              </ul>
            )}

            {/* Summary */}
            <div className="space-y-1 border-t border-dashed border-cream-300 pt-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">সাবটোটাল</span>
                <span className="font-semibold">{formatBDT(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">ডেলিভারি {zone ? `(${zone.name})` : ""}</span>
                <span className="font-semibold">{formatBDT(deliveryCharge)}</span>
              </div>
              {manualDiscountNum > 0 && (
                <div className="flex justify-between text-forest-700">
                  <span>ম্যানুয়াল ডিসকাউন্ট</span>
                  <span>−{formatBDT(manualDiscountNum)}</span>
                </div>
              )}
              {rewardDiscount > 0 && (
                <div className="flex justify-between text-forest-700">
                  <span>রিওয়ার্ড ব্যালেন্স</span>
                  <span>−{formatBDT(rewardDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-forest-700 pt-1.5 text-sm font-bold">
                <span>সর্বমোট</span>
                <span className="text-forest-800">{formatBDT(total)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Customer */}
        <Card className="border-cream-200">
          <CardContent className="space-y-2.5 p-3">
            <p className="flex items-center gap-1.5 text-sm font-bold">
              <UserPlus className="h-4 w-4 text-forest-600" />
              গ্রাহক
            </p>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Phone className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => phone.trim() && !found && lookup()}
                  onKeyDown={(e) => e.key === "Enter" && lookup()}
                  placeholder="01XXXXXXXXX"
                  className="pl-8"
                  dir="ltr"
                />
              </div>
              <Button variant="outline" size="sm" onClick={lookup} disabled={lookupPending} className="gap-1">
                {lookupPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                খুঁজুন
              </Button>
            </div>

            {found && (
              <div className="rounded-lg border border-forest-200 bg-forest-50 p-2.5 text-xs">
                <p className="font-bold">{found.name}</p>
                <p className="text-muted-foreground" dir="ltr">
                  {formatBDPhone(found.phone)} · {found.totalOrders} অর্ডার · LTV {formatBDT(found.totalSpent)}
                </p>
                {found.tags.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {found.tags.map((t) => (
                      <Badge key={t} variant={t === "VIP" ? "gold" : t === "RISKY" ? "danger" : "secondary"} className="px-1.5 py-0 text-[10px]">
                        {t}
                      </Badge>
                    ))}
                  </div>
                )}
                {found.rewardBalance > 0 && (
                  <p className="mt-1.5 flex items-center gap-1 font-semibold text-forest-700">
                    <Wallet className="h-3.5 w-3.5" />
                    রিওয়ার্ড ব্যালেন্স: {formatBDT(found.rewardBalance)}
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">নাম *</Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="গ্রাহকের নাম" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ডেলিভারি এলাকা *</Label>
                <Select value={zoneId} onValueChange={setZoneId}>
                  <SelectTrigger>
                    <SelectValue placeholder="নির্বাচন" />
                  </SelectTrigger>
                  <SelectContent>
                    {zones.map((z) => (
                      <SelectItem key={z.id} value={z.id}>
                        {z.nameBn ?? z.name} ({formatBDT(z.charge)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">ঠিকানা</Label>
              <Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} placeholder="সম্পূর্ণ ঠিকানা" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">
                ডেলিভারি চার্জ ওভাররাইড (৳) <span className="text-muted-foreground">— খালি রাখলে জোন চার্জ</span>
              </Label>
              <Input
                type="number"
                min={0}
                value={chargeOverride}
                onChange={(e) => setChargeOverride(e.target.value)}
                placeholder={zone ? String(zone.charge) : "0"}
              />
            </div>
          </CardContent>
        </Card>

        {/* Discount + payment */}
        <Card className="border-cream-200">
          <CardContent className="space-y-2.5 p-3">
            <p className="flex items-center gap-1.5 text-sm font-bold">
              <Banknote className="h-4 w-4 text-forest-600" />
              ডিসকাউন্ট ও পেমেন্ট
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">কুপন কোড</Label>
                <Input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="FIRST10"
                  dir="ltr"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ম্যানুয়াল ডিসকাউন্ট (৳)</Label>
                <Input
                  type="number"
                  min={0}
                  value={manualDiscount}
                  onChange={(e) => setManualDiscount(e.target.value)}
                  placeholder="0"
                  disabled={Boolean(couponCode.trim())}
                />
              </div>
            </div>

            {found && found.rewardBalance > 0 && (
              <label className="flex items-center gap-2 rounded-lg border border-gold-200 bg-gold-50 px-2.5 py-2 text-xs font-medium">
                <Checkbox
                  checked={redeemReward}
                  onCheckedChange={(v) => setRedeemReward(v === true)}
                />
                রিওয়ার্ড ব্যালেন্স {formatBDT(found.rewardBalance)} কাটুন (সর্বোচ্চ)
              </label>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">পেমেন্ট মেথড *</Label>
                <Select value={paymentCode} onValueChange={(v) => setPaymentCode(v as PaymentCode)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentMethods.map((m) => (
                      <SelectItem key={m.code} value={m.code}>
                        {m.nameBn ?? m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">পরিশোধিত (৳)</Label>
                <Input
                  type="number"
                  min={0}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>
            {(paymentCode === "BKASH" || paymentCode === "NAGAD") && (
              <div className="space-y-1">
                <Label className="text-xs">TrxID ({PAYMENT_CODE_LABELS[paymentCode].bn})</Label>
                <Input value={trxId} onChange={(e) => setTrxId(e.target.value)} dir="ltr" placeholder="ঐচ্ছিক" />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Source + submit */}
        <Card className="border-forest-200">
          <CardContent className="space-y-2.5 p-3">
            <p className="flex items-center gap-1.5 text-sm font-bold">
              <Store className="h-4 w-4 text-forest-600" />
              অর্ডার সোর্স
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {POS_SOURCES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSource(s);
                    setFulfillNow(s === "POS");
                  }}
                  title={SOURCE_HINTS[s]}
                  className={cn(
                    "rounded-lg border px-1 py-2 text-[11px] font-semibold transition-colors",
                    source === s
                      ? "border-forest-600 bg-forest-600 text-white"
                      : "border-cream-200 bg-card hover:border-forest-400"
                  )}
                >
                  {ORDER_SOURCE_LABELS[s as OrderSource].bn.replace(" (দোকান)", "")}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-medium">
              <Checkbox checked={fulfillNow} onCheckedChange={(v) => setFulfillNow(v === true)} />
              সাথে সাথে সম্পন্ন (দোকান সেল / হাতে হাতে ডেলিভারি — DELIVERED হিসেবে রেকর্ড হবে)
            </label>
            <div className="space-y-1">
              <Label className="text-xs">নোট</Label>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ঐচ্ছিক — যেমন: বিকেলে ডেলিভারি" />
            </div>
            <Button onClick={submit} disabled={pending || cart.length === 0} className="w-full gap-2 py-2.5 text-sm font-bold">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              অর্ডার কনফার্ম করুন · {formatBDT(total)}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Success dialog */}
      <Dialog open={success !== null} onOpenChange={(open) => !open && resetAll()}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BadgeCheck className="h-5 w-5 text-forest-600" />
              অর্ডার সম্পন্ন!
            </DialogTitle>
            <DialogDescription>
              {success?.orderNumber} · মোট {success ? formatBDT(success.total) : ""}
              {fulfillNow ? " — স্টক কাটা ও রেফারেল/রিওয়ার্ড সেটেলমেন্ট সম্পন্ন।" : " — স্টক কাটা সম্পন্ন, CONFIRMED অবস্থায় অর্ডার লিস্টে আছে।"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={resetAll}>
              নতুন অর্ডার
            </Button>
            {success && (
              <Button asChild className="gap-1.5">
                <a href={success.printUrl} target="_blank" rel="noopener">
                  <Printer className="h-4 w-4" />
                  রিসিট প্রিন্ট
                </a>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
