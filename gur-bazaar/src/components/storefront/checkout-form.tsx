"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BadgePercent,
  Banknote,
  Check,
  ChevronDown,
  Gift,
  Loader2,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/storefront/radio-group";
import { ProductImage } from "@/components/storefront/product-image";
import {
  lookupCustomerByPhone,
  placeOrder,
  validateCoupon,
  type PlaceOrderResult,
} from "@/lib/storefront/actions/orders";
import { formatBDT, isValidBDPhone, normalizeBDPhone } from "@/lib/format";
import { trackEvent, newEventId } from "@/lib/tracking/client";
import type { AppliedCoupon, CheckoutItem, StorePaymentMethod, StoreZone } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

/**
 * The ALL-IN-ONE Instant/Quick Order Form.
 * Rendered twice:
 *   • /product/[slug]#instant-checkout  (Instant Checkout, embedded — no /checkout page)
 *   • Cart Drawer "checkout" view       (Quick Checkout, embedded — no /checkout page)
 *
 * On submit it calls the atomic `placeOrder` server action (single Prisma
 * transaction: customer upsert + referral code + stock deduction + InventoryLog
 * + Order/OrderItems/History + coupon/referral/reward settlement).
 */

export interface ReferralRulesPreview {
  refereeDiscountType: "PERCENTAGE" | "FIXED";
  refereeDiscountValue: number;
  minOrder: number;
}

export interface CheckoutFormProps {
  items: CheckoutItem[];
  zones: StoreZone[];
  paymentMethods: StorePaymentMethod[];
  freeDeliveryThreshold: number;
  referralRules: ReferralRulesPreview;
  source: "instant" | "quick";
  compact?: boolean;
  onSuccess: (result: PlaceOrderResult & { orderNumber: string; phone: string }) => void;
  onCancel?: () => void;
}

const PAYMENT_ICON: Record<string, React.ReactNode> = {
  COD: <Banknote className="h-[1.15rem] w-[1.15rem] text-forest-700" />,
  BKASH: <Wallet className="h-[1.15rem] w-[1.15rem] text-terracotta-600" />,
  NAGAD: <Wallet className="h-[1.15rem] w-[1.15rem] text-gold-600" />,
  SSLCOMMERZ: <ShieldCheck className="h-[1.15rem] w-[1.15rem] text-forest-700" />,
};

export function CheckoutForm({
  items,
  zones,
  paymentMethods,
  freeDeliveryThreshold,
  referralRules,
  source,
  compact = false,
  onSuccess,
  onCancel,
}: CheckoutFormProps) {
  /* ── Customer fields ── */
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");

  /* ── Phone-based customer recognition ── */
  const [lookupState, setLookupState] = useState<"idle" | "loading" | "found" | "none">("idle");
  const [rewardBalance, setRewardBalance] = useState(0);
  const [redeemReward, setRedeemReward] = useState(false);
  const lookupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nameDirty = useRef(false);
  const addressDirty = useRef(false);

  /* ── Delivery zone ── */
  const [zoneId, setZoneId] = useState<string>(zones[0]?.id ?? "");
  const selectedZone = zones.find((z) => z.id === zoneId) ?? zones[0];

  /* ── Coupon ── */
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);

  /* ── Referral ── */
  const [referralCode, setReferralCode] = useState("");

  /* ── Payment ── */
  const [paymentCode, setPaymentCode] = useState<string>(paymentMethods[0]?.code ?? "COD");
  const [trxId, setTrxId] = useState("");
  const [senderNumber, setSenderNumber] = useState("");
  const selectedPayment = paymentMethods.find((m) => m.code === paymentCode);

  /* ── Submit ── */
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** InitiateCheckout fires once per form mount (both Instant & Quick Checkout) */
  const initiateFiredRef = useRef(false);
  const [showSummaryDetail, setShowSummaryDetail] = useState(false);

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [items]
  );

  const couponDiscount = coupon?.discountAmount ?? 0;
  const referralDiscount = useMemo(() => {
    if (!referralCode.trim()) return 0;
    if (subtotal < referralRules.minOrder) return 0;
    return referralRules.refereeDiscountType === "PERCENTAGE"
      ? Math.round((subtotal * referralRules.refereeDiscountValue) / 100)
      : referralRules.refereeDiscountValue;
  }, [referralCode, subtotal, referralRules]);

  const threshold = selectedZone?.freeDeliveryThreshold ?? freeDeliveryThreshold;
  const rawDelivery = selectedZone?.charge ?? 0;
  const deliveryCharge = subtotal >= threshold ? 0 : rawDelivery;

  const rewardDiscount = useMemo(() => {
    if (!redeemReward || rewardBalance <= 0) return 0;
    const remaining = subtotal - couponDiscount - referralDiscount;
    return Math.max(0, Math.min(rewardBalance, remaining));
  }, [redeemReward, rewardBalance, subtotal, couponDiscount, referralDiscount]);

  const total = Math.max(0, subtotal + deliveryCharge - couponDiscount - referralDiscount - rewardDiscount);
  const freeDeliveryRemaining = Math.max(0, threshold - subtotal);

  /* ── Debounced phone lookup (prefill + reward balance detection) ── */
  useEffect(() => {
    if (lookupTimer.current) clearTimeout(lookupTimer.current);
    const normalized = normalizeBDPhone(phone);
    if (!isValidBDPhone(phone) || !normalized) {
      setLookupState("idle");
      setRewardBalance(0);
      setRedeemReward(false);
      return;
    }
    lookupTimer.current = setTimeout(async () => {
      setLookupState("loading");
      try {
        const result = await lookupCustomerByPhone(normalized);
        if (result.found && !result.blocked) {
          setLookupState("found");
          setRewardBalance(result.rewardBalance ?? 0);
          if (!nameDirty.current && result.name) setName((current) => current || result.name!);
          if (!addressDirty.current && result.address) setAddress((current) => current || result.address!);
          toast.info("স্বাগতম! আপনার তথ্য অটো-ফিল করা হয়েছে।", {
            description: (result.rewardBalance ?? 0) > 0
              ? `রিওয়ার্ড ব্যালেন্স ${formatBDT(result.rewardBalance ?? 0)} — চেকআউটে ব্যবহার করুন।`
              : undefined,
          });
        } else {
          setLookupState(result.found ? "idle" : "none");
          setRewardBalance(0);
          setRedeemReward(false);
        }
      } catch {
        setLookupState("idle");
      }
    }, 500);
    return () => {
      if (lookupTimer.current) clearTimeout(lookupTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);

  /* ── Coupon apply ── */
  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) {
      toast.error("কুপন কোড লিখুন।");
      return;
    }
    setCouponChecking(true);
    try {
      const result = await validateCoupon(couponInput.trim(), subtotal);
      if (result.ok && result.coupon) {
        setCoupon(result.coupon);
        toast.success(`কুপন প্রয়োগ হয়েছে — ${formatBDT(result.coupon.discountAmount)} ছাড়!`);
      } else {
        setCoupon(null);
        toast.error(result.error ?? "কুপনটি প্রযোজ্য নয়।");
      }
    } finally {
      setCouponChecking(false);
    }
  };

  /* ── Submit ── */
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || name.trim().length < 3) return fail("সম্পূর্ণ নাম লিখুন।");
    const normalizedPhone = normalizeBDPhone(phone);
    if (!normalizedPhone) return fail("সঠিক মোবাইল নম্বর দিন (যেমন: 01712345678)।");
    if (!address.trim() || address.trim().length < 10) return fail("সম্পূর্ণ ঠিকানা লিখুন (থানা/উপজেলা সহ)।");
    if (!zoneId) return fail("ডেলিভারি এলাকা নির্বাচন করুন।");
    if ((paymentCode === "BKASH" || paymentCode === "NAGAD") && trxId.trim().length < 4) {
      return fail(`${paymentCode === "BKASH" ? "বিকাশ" : "নগদ"} TrxID লিখুন (SMS থেকে)।`);
    }

    setSubmitting(true);
    try {
      // Unified tracking: InitiateCheckout fires on the first successful
      // submit interaction (throttled per form mount); Purchase reuses the
      // SAME event_id — it goes to the pixel here and is guaranteed
      // server-side inside placeOrder via `trackingEventId`.
      const initiateFired = initiateFiredRef.current;
      const trackingEventId = newEventId();
      if (!initiateFired) {
        initiateFiredRef.current = true;
        trackEvent("InitiateCheckout", {
          value: items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
          currency: "BDT",
          contents: items.map((i) => ({
            id: i.sku ?? i.productId,
            quantity: i.quantity,
            item_price: i.unitPrice,
          })),
          content_ids: items.map((i) => i.sku ?? i.productId),
          content_type: "product",
          num_items: items.reduce((sum, i) => sum + i.quantity, 0),
        });
      }

      const result = await placeOrder({
        items: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
        customerName: name.trim(),
        phone: normalizedPhone,
        address: address.trim(),
        zoneId,
        paymentCode: paymentCode as "COD" | "BKASH" | "NAGAD" | "SSLCOMMERZ",
        paymentTrxId: trxId.trim() || null,
        paymentSenderNumber: senderNumber.trim() || null,
        couponCode: coupon?.code ?? null,
        referralCode: referralCode.trim() || null,
        redeemReward,
        customerNote: note.trim() || null,
        trackingEventId,
      });
      if (!result.ok || !result.orderNumber) {
        setError(result.error ?? "অর্ডার নেওয়া যায়নি — আবার চেষ্টা করুন।");
        toast.error(result.error ?? "অর্ডার নেওয়া যায়নি।");
        return;
      }

      // Client-side Purchase — server dispatch uses the same trackingEventId
      // inside placeOrder for Meta CAPI deduplication.
      trackEvent("Purchase", {
        value: result.total ?? 0,
        currency: "BDT",
        contents: items.map((i) => ({
          id: i.sku ?? i.productId,
          quantity: i.quantity,
          item_price: i.unitPrice,
        })),
        content_ids: items.map((i) => i.sku ?? i.productId),
        content_type: "product",
        num_items: items.reduce((sum, i) => sum + i.quantity, 0),
        order_id: result.orderNumber,
      }, { eventId: trackingEventId });

      onSuccess({ ...result, orderNumber: result.orderNumber, phone: normalizedPhone });
    } catch {
      setError("অপ্রত্যাশিত সমস্যা — আবার চেষ্টা করুন বা কল করুন।");
    } finally {
      setSubmitting(false);
    }
  };

  function fail(message: string) {
    setError(message);
    toast.error(message);
    return;
  }

  const manualPayment = paymentCode === "BKASH" || paymentCode === "NAGAD";

  return (
    <form onSubmit={handleSubmit} className={cn("flex flex-col gap-4", compact && "gap-3")}>
      {/* ── Items summary (compact in drawer) ── */}
      <div className="rounded-lg border border-cream-200 bg-cream-50/60 p-3">
        <div className={cn("space-y-2", items.length > 3 && "max-h-44 overflow-y-auto scrollbar-thin")}>
          {items.map((item) => (
            <div key={`${item.productId}-${item.variantId ?? "base"}`} className="flex items-center gap-2.5">
              <ProductImage
                src={item.imageUrl}
                alt={item.productName}
                seed={item.productId}
                className="h-10 w-10 shrink-0 rounded-md"
                iconClassName="h-4 w-4"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{item.productName}</p>
                {item.variantTitle && <p className="truncate text-[11px] text-muted-foreground">{item.variantTitle}</p>}
              </div>
              <div className="text-right">
                <p className="text-xs font-bold text-forest-800">{formatBDT(item.unitPrice * item.quantity)}</p>
                <p className="text-[11px] text-muted-foreground">× {item.quantity}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Customer info ── */}
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="co-name" className="text-sm font-semibold">
            আপনার নাম <span className="text-terracotta-600">*</span>
          </Label>
          <Input
            id="co-name"
            value={name}
            onChange={(e) => {
              nameDirty.current = true;
              setName(e.target.value);
            }}
            placeholder="যেমন: মোঃ রহিম উদ্দিন"
            autoComplete="name"
            required
            className="h-11 bg-card"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="co-phone" className="text-sm font-semibold">
            মোবাইল নম্বর <span className="text-terracotta-600">*</span>
          </Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="co-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              inputMode="numeric"
              autoComplete="tel"
              required
              className="h-11 bg-card pl-9"
            />
            {lookupState === "loading" && (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            )}
            {lookupState === "found" && (
              <Check className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-600" />
            )}
          </div>
          {lookupState === "found" && rewardBalance > 0 && (
            <div className="mt-1 flex items-start gap-2 rounded-lg border border-gold-200 bg-gold-50 p-2.5">
              <Checkbox
                id="co-redeem"
                checked={redeemReward}
                onCheckedChange={(v) => setRedeemReward(v === true)}
                className="mt-0.5"
              />
              <Label htmlFor="co-redeem" className="cursor-pointer text-xs leading-relaxed text-forest-900">
                <Gift className="mr-1 inline h-3.5 w-3.5 text-gold-600" />
                রিওয়ার্ড ব্যালেন্স <strong>{formatBDT(rewardBalance)}</strong> ব্যবহার করুন
                (এই অর্ডারে ছাড়: <strong>{formatBDT(rewardDiscount)}</strong>)
              </Label>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">
            অ্যাকাউন্ট খোলার দরকার নেই — নম্বর দিলেই অর্ডার নিব ও ট্র্যাক করতে পারবেন।
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="co-address" className="text-sm font-semibold">
            সম্পূর্ণ ঠিকানা <span className="text-terracotta-600">*</span>
          </Label>
          <Textarea
            id="co-address"
            value={address}
            onChange={(e) => {
              addressDirty.current = true;
              setAddress(e.target.value);
            }}
            placeholder="বাড়ি/ফ্ল্যাট, রোড, এলাকা, থানা/উপজেলা, জেলা"
            rows={compact ? 2 : 3}
            required
            className="resize-none bg-card"
          />
        </div>
      </div>

      {/* ── Delivery zone ── */}
      <div className="grid gap-1.5">
        <Label className="text-sm font-semibold">
          <MapPin className="mr-1 inline h-4 w-4 text-terracotta-600" />
          ডেলিভারি এলাকা <span className="text-terracotta-600">*</span>
        </Label>
        <RadioGroup value={zoneId} onValueChange={setZoneId} className="grid gap-2">
          {zones.map((zone) => {
            const zoneThreshold = zone.freeDeliveryThreshold ?? freeDeliveryThreshold;
            const freeHere = subtotal >= zoneThreshold;
            return (
              <label
                key={zone.id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors",
                  zoneId === zone.id ? "border-forest-600 bg-forest-50" : "border-cream-200 bg-card hover:border-cream-300"
                )}
              >
                <RadioGroupItem value={zone.id} id={`zone-${zone.id}`} />
                <div className="flex-1">
                  <p className="text-sm font-semibold">{zone.nameBn ?? zone.name}</p>
                  {zone.estimatedDays && <p className="text-[11px] text-muted-foreground">সময়: {zone.estimatedDays}</p>}
                </div>
                <span className={cn("text-sm font-bold", freeHere ? "text-forest-600" : "text-foreground")}>
                  {freeHere ? "ফ্রি" : formatBDT(zone.charge)}
                </span>
              </label>
            );
          })}
        </RadioGroup>
        {freeDeliveryRemaining > 0 && (
          <p className="text-[11px] font-medium text-terracotta-700">
            <Truck className="mr-1 inline h-3.5 w-3.5" />
            আরও {formatBDT(freeDeliveryRemaining)} এর পণ্য যোগ করলেই ফ্রি ডেলিভারি!
          </p>
        )}
        {freeDeliveryRemaining === 0 && (
          <p className="text-[11px] font-semibold text-forest-700">
            <Check className="mr-1 inline h-3.5 w-3.5" />
            অভিনন্দন! ডেলিভারি চার্জ ফ্রি 🎉
          </p>
        )}
      </div>

      {/* ── Coupon + Referral ── */}
      <div className="grid gap-3 rounded-lg border border-dashed border-cream-300 p-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="co-coupon" className="text-sm font-semibold">
            <BadgePercent className="mr-1 inline h-4 w-4 text-terracotta-600" />
            কুপন কোড
          </Label>
          {coupon ? (
            <div className="flex items-center justify-between rounded-md border border-forest-200 bg-forest-50 px-3 py-2">
              <span className="text-xs font-bold text-forest-800">
                {coupon.code} — {formatBDT(coupon.discountAmount)} ছাড়
              </span>
              <button
                type="button"
                onClick={() => setCoupon(null)}
                aria-label="কুপন সরান"
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input
                id="co-coupon"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="FIRST10"
                className="h-10 bg-card uppercase"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleApplyCoupon}
                disabled={couponChecking}
                className="h-10 shrink-0 px-3"
              >
                {couponChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : "প্রয়োগ"}
              </Button>
            </div>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="co-referral" className="text-sm font-semibold">
            <Gift className="mr-1 inline h-4 w-4 text-gold-600" />
            রেফারেল কোড (ঐচ্ছিক)
          </Label>
          <Input
            id="co-referral"
            value={referralCode}
            onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
            placeholder="KHATI-XX0000"
            className="h-10 bg-card uppercase"
          />
          {referralCode.trim() && subtotal >= referralRules.minOrder && (
            <p className="text-[11px] font-medium text-forest-700">
              বন্ধুর কোড ব্যবহারে ছাড় ≈ {formatBDT(referralDiscount)}
            </p>
          )}
          {referralCode.trim() && subtotal < referralRules.minOrder && (
            <p className="text-[11px] text-muted-foreground">
              রেফারেল ছাড়ের জন্য ন্যূনতম {formatBDT(referralRules.minOrder)} অর্ডার দরকার।
            </p>
          )}
        </div>
      </div>

      {/* ── Payment method ── */}
      <div className="grid gap-1.5">
        <Label className="text-sm font-semibold">
          <Wallet className="mr-1 inline h-4 w-4 text-terracotta-600" />
          পেমেন্ট পদ্ধতি <span className="text-terracotta-600">*</span>
        </Label>
        <RadioGroup value={paymentCode} onValueChange={setPaymentCode} className="grid gap-2 sm:grid-cols-2">
          {paymentMethods.map((method) => (
            <label
              key={method.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors",
                paymentCode === method.code
                  ? "border-forest-600 bg-forest-50"
                  : "border-cream-200 bg-card hover:border-cream-300",
                method.isOnline && "opacity-60"
              )}
            >
              <RadioGroupItem value={method.code} id={`pay-${method.code}`} disabled={method.isOnline} />
              <div className="flex-1">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  {PAYMENT_ICON[method.code]}
                  {method.nameBn ?? method.name}
                </p>
                {method.isOnline && <p className="text-[10px] text-muted-foreground">অনলাইন গেটওয়ে — শীঘ্রই</p>}
              </div>
            </label>
          ))}
        </RadioGroup>

        {manualPayment && selectedPayment && (
          <div className="mt-1 grid gap-2.5 rounded-lg border border-gold-200 bg-gold-50/70 p-3">
            <p className="text-xs leading-relaxed text-forest-900">
              <strong>নির্দেশনা:</strong> {selectedPayment.instructions ?? `${formatBDT(total)} সেন্ড মানি করুন ${selectedPayment.accountNumber ?? ""} নম্বরে, তারপর TrxID দিন।`}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="grid gap-1">
                <Label htmlFor="co-trx" className="text-xs font-semibold">
                  TrxID / ট্রানজেকশন আইডি <span className="text-terracotta-600">*</span>
                </Label>
                <Input
                  id="co-trx"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                  placeholder="যেমন: 8N7HK2M1"
                  className="h-10 bg-card uppercase"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="co-sender" className="text-xs font-semibold">
                  যে নম্বর থেকে পাঠিয়েছেন
                </Label>
                <Input
                  id="co-sender"
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  inputMode="numeric"
                  className="h-10 bg-card"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Order note ── */}
      <div className="grid gap-1.5">
        <Label htmlFor="co-note" className="text-sm font-semibold">
          অর্ডার নোট (ঐচ্ছিক)
        </Label>
        <Input
          id="co-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="যেমন: বিকাল ৫টার পরে ডেলিভারি দিন"
          className="h-10 bg-card"
        />
      </div>

      {/* ── Live order summary ── */}
      <div className="rounded-lg border border-cream-200 bg-card p-3">
        <button
          type="button"
          onClick={() => setShowSummaryDetail((v) => !v)}
          className="flex w-full items-center justify-between"
          aria-expanded={showSummaryDetail}
        >
          <span className="text-sm font-semibold">অর্ডার সামারি</span>
          <span className="flex items-center gap-1 text-sm font-bold text-forest-800">
            {formatBDT(total)}
            <ChevronDown className={cn("h-4 w-4 transition-transform", showSummaryDetail && "rotate-180")} />
          </span>
        </button>
        {showSummaryDetail && (
          <dl className="mt-2 space-y-1.5 border-t border-dashed border-cream-200 pt-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">পণ্যের মূল্য</dt>
              <dd className="font-semibold">{formatBDT(subtotal)}</dd>
            </div>
            {couponDiscount > 0 && (
              <div className="flex justify-between text-forest-700">
                <dt>কুপন ছাড় {coupon && `(${coupon.code})`}</dt>
                <dd className="font-semibold">−{formatBDT(couponDiscount)}</dd>
              </div>
            )}
            {referralDiscount > 0 && (
              <div className="flex justify-between text-forest-700">
                <dt>রেফারেল ছাড়</dt>
                <dd className="font-semibold">−{formatBDT(referralDiscount)}</dd>
              </div>
            )}
            {rewardDiscount > 0 && (
              <div className="flex justify-between text-forest-700">
                <dt>রিওয়ার্ড ব্যালেন্স</dt>
                <dd className="font-semibold">−{formatBDT(rewardDiscount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">
                ডেলিভারি {selectedZone && `(${selectedZone.nameBn ?? selectedZone.name})`}
              </dt>
              <dd className={cn("font-semibold", deliveryCharge === 0 && "text-forest-700")}>
                {deliveryCharge === 0 ? "ফ্রি" : formatBDT(deliveryCharge)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-cream-200 pt-1.5 text-sm">
              <dt className="font-bold">সর্বমোট</dt>
              <dd className="font-bold text-forest-800">{formatBDT(total)}</dd>
            </div>
          </dl>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      {/* ── 1-Click confirm ── */}
      <Button
        type="submit"
        size="lg"
        disabled={submitting || items.length === 0}
        className="h-14 gap-2 bg-terracotta-600 py-4 text-base font-bold shadow-lifted hover:bg-terracotta-700"
      >
        {submitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            অর্ডার প্রসেস হচ্ছে...
          </>
        ) : (
          <>
            <Lock className="h-5 w-5" />
            অর্ডার কনফার্ম করুন — {formatBDT(total)}
          </>
        )}
      </Button>
      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        কনফার্ম করলে আমাদের টিম কল দিয়ে অর্ডার নিশ্চিত করবে। ১০০% খাঁটি পণ্য না পেলে{" "}
        <Link href="/track-order" className="font-semibold text-forest-700 underline">
          টাকা ফেরত
        </Link>{" "}
        গ্যারান্টি।
      </p>

      {onCancel && (
        <Button type="button" variant="ghost" onClick={onCancel} className="self-center text-sm">
          ← কার্টে ফিরে যান
        </Button>
      )}
    </form>
  );
}
