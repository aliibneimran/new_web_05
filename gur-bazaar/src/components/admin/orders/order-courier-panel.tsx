"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCopy, ExternalLink, Loader2, RotateCw, Send, Truck } from "lucide-react";
import { toast } from "sonner";
import type { CourierProvider } from "@prisma/client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COURIER_LABELS } from "@/lib/couriers/types";
import { formatDateTime } from "@/lib/format";

const PROVIDERS: CourierProvider[] = ["STEADFAST", "PATHAO", "REDX"];

function portalUrl(provider: string, trackingCode: string): string {
  switch (provider) {
    case "STEADFAST":
      return `https://portal.steadfast.com.bd/track/${trackingCode}`;
    case "PATHAO":
      return `https://merchant.pathao.com/track/${trackingCode}`;
    case "REDX":
      return `https://app.redx.com.bd/parcel-tracking?tracking_id=${trackingCode}`;
    default:
      return "#";
  }
}

export interface OrderCourierState {
  provider: string | null;
  providerName: string | null;
  trackingCode: string | null;
  consignmentId: string | null;
  courierStatus: string | null;
  syncedAt: Date | string | null;
}

/**
 * 1-click courier consignment panel on /admin/orders/[id]:
 *  • pick an active courier → "কনসাইনমেন্ট তৈরি" (POST /api/admin/orders/[id]/courier)
 *  • stored tracking code with copy + portal deep-link
 *  • live status sync (PUT same route)
 */
export function OrderCourierPanel({
  orderId,
  canManage,
  activeCouriers,
  initial,
}: {
  orderId: string;
  canManage: boolean;
  activeCouriers: { provider: CourierProvider; name: string }[];
  initial: OrderCourierState;
}) {
  const router = useRouter();
  const [state, setState] = useState<OrderCourierState>(initial);
  const [provider, setProvider] = useState<CourierProvider | "">(initial.provider as CourierProvider | "" || "");
  const [busy, setBusy] = useState<"push" | "sync" | null>(null);
  const [, startTransition] = useTransition();

  const refresh = () => startTransition(() => router.refresh());

  async function handlePush() {
    if (!provider) {
      toast.error("কুরিয়ার নির্বাচন করুন।");
      return;
    }
    setBusy("push");
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/courier`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        trackingCode?: string;
        consignmentId?: string;
        courierStatus?: string;
      };
      if (json.ok) {
        toast.success(`কনসাইনমেন্ট তৈরি — ট্র্যাকিং: ${json.trackingCode}`);
        setState((prev) => ({
          ...prev,
          provider,
          providerName: COURIER_LABELS[provider].en,
          trackingCode: json.trackingCode ?? null,
          consignmentId: json.consignmentId ?? null,
          courierStatus: json.courierStatus ?? "Pickup Pending",
          syncedAt: new Date(),
        }));
        refresh();
      } else {
        toast.error(json.error ?? "কনসাইনমেন্ট তৈরি ব্যর্থ");
      }
    } catch {
      toast.error("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।");
    }
    setBusy(null);
  }

  async function handleSync() {
    setBusy("sync");
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/courier`, { method: "PUT" });
      const json = (await res.json()) as { ok: boolean; error?: string; courierStatus?: string };
      if (json.ok) {
        toast.success(json.courierStatus ? `কুরিয়ার স্ট্যাটাস: ${json.courierStatus}` : "সিঙ্ক সম্পন্ন");
        setState((prev) => ({ ...prev, courierStatus: json.courierStatus ?? prev.courierStatus, syncedAt: new Date() }));
        refresh();
      } else {
        toast.error(json.error ?? "সিঙ্ক ব্যর্থ");
      }
    } catch {
      toast.error("নেটওয়ার্ক সমস্যা");
    }
    setBusy(null);
  }

  return (
    <Card className="border-cream-200">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
          <Truck className="h-4 w-4 text-forest-600" />
          কুরিয়ার ও ট্র্যাকিং
        </CardTitle>
        <CardDescription className="text-[11px]">১-ক্লিক কনসাইনমেন্ট — স্ট্যাটাস অটো SHIPPED হবে</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {state.trackingCode ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">কুরিয়ার</span>
              <span className="font-medium">{state.providerName ?? "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">ট্র্যাকিং কোড</span>
              <span className="inline-flex items-center gap-1.5">
                <code className="rounded bg-cream-100 px-2 py-0.5 font-mono text-xs font-bold" dir="ltr">
                  {state.trackingCode}
                </code>
                <Button
                  variant="ghost"
                  size="iconSm"
                  title="কপি"
                  onClick={() => {
                    void navigator.clipboard.writeText(state.trackingCode ?? "");
                    toast.success("কপি হয়েছে");
                  }}
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="iconSm"
                  title="কুরিয়ার পোর্টালে ট্র্যাক করুন"
                  asChild
                >
                  <a href={portalUrl(state.provider ?? "", state.trackingCode)} target="_blank" rel="noopener">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">কুরিয়ার স্ট্যাটাস</span>
              <Badge variant={state.courierStatus?.toLowerCase().includes("deliver") ? "success" : "secondary"} className="font-normal text-[11px]">
                {state.courierStatus ?? "—"}
              </Badge>
            </div>
            {state.syncedAt && (
              <p className="text-[10px] text-muted-foreground">সর্বশেষ সিঙ্ক: {formatDateTime(state.syncedAt)}</p>
            )}
            {canManage && activeCouriers.length > 0 && (
              <Button variant="outline" size="sm" className="w-full gap-1.5" disabled={busy !== null} onClick={() => void handleSync()}>
                {busy === "sync" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCw className="h-3.5 w-3.5" />}
                স্ট্যাটাস সিঙ্ক
              </Button>
            )}
          </div>
        ) : canManage ? (
          <>
            {activeCouriers.length === 0 ? (
              <p className="rounded-md bg-gold-50 px-2.5 py-2 text-[11px] leading-relaxed text-gold-900">
                কোনো সক্রিয় কুরিয়ার নেই — <b>/admin/couriers</b> এ গিয়ে স্টেডফাস্ট/পাঠাও/রেডএক্স কনফিগার করুন।
              </p>
            ) : (
              <>
                <Select value={provider} onValueChange={(v) => setProvider(v as CourierProvider)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="কুরিয়ার নির্বাচন" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeCouriers.map((c) => (
                      <SelectItem key={c.provider} value={c.provider}>
                        {COURIER_LABELS[c.provider].bn}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" className="w-full gap-1.5" disabled={busy !== null || !provider} onClick={() => void handlePush()}>
                  {busy === "push" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  কনসাইনমেন্ট তৈরি করুন
                </Button>
              </>
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">কুরিয়ারে পাঠানো হয়নি।</p>
        )}
        <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <CheckCircle2 className="h-3 w-3" />
          ওয়েবহুক এলে স্ট্যাটাস অটো-আপডেট হয় (/api/webhooks/courier)
        </p>
      </CardContent>
    </Card>
  );
}
