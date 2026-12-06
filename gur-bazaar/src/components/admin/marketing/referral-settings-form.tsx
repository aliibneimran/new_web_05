"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { saveReferralSettings } from "@/lib/admin/actions/marketing";
import { formatBDT } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ReferralSettingsFormProps {
  settings: {
    enabled: boolean;
    referrerRewardType: "PERCENTAGE" | "FIXED";
    referrerRewardValue: number;
    refereeDiscountType: "PERCENTAGE" | "FIXED";
    refereeDiscountValue: number;
    minOrder: number;
  };
  canManage: boolean;
}

/** Referral program rules — stored in StoreSetting (group: referral). */
export function ReferralSettingsForm({ settings, canManage }: ReferralSettingsFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [referrerType, setReferrerType] = useState(settings.referrerRewardType);
  const [referrerValue, setReferrerValue] = useState(String(settings.referrerRewardValue));
  const [refereeType, setRefereeType] = useState(settings.refereeDiscountType);
  const [refereeValue, setRefereeValue] = useState(String(settings.refereeDiscountValue));
  const [minOrder, setMinOrder] = useState(String(settings.minOrder));

  const save = () =>
    startTransition(async () => {
      const result = await saveReferralSettings({
        enabled,
        referrerRewardType: referrerType,
        referrerRewardValue: Number(referrerValue) || 0,
        refereeDiscountType: refereeType,
        refereeDiscountValue: Number(refereeValue) || 0,
        minOrder: Number(minOrder) || 0,
      });
      if (result.ok) {
        toast.success("রেফারেল রুলস সেভ হয়েছে — নতুন অর্ডার থেকে কার্যকর।");
        router.refresh();
      } else {
        toast.error(result.error ?? "সেভ ব্যর্থ।");
      }
    });

  return (
    <Card className="border-cream-200">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
          <Gift className="h-4 w-4 text-forest-600" />
          রেফারেল প্রোগ্রাম রুলস
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="flex items-center gap-2 rounded-lg border border-forest-200 bg-forest-50 px-3 py-2.5 text-sm font-semibold text-forest-900">
          <Checkbox checked={enabled} onCheckedChange={(v) => setEnabled(v === true)} disabled={!canManage} />
          রেফারেল প্রোগ্রাম চালু — বন্ধ করলে নতুন অর্ডারে রেফারেল ছাড়/বোনাস আর প্রযোজ্য হবে না
        </label>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>রেফারার বোনাস টাইপ</Label>
            <Select value={referrerType} onValueChange={(v) => setReferrerType(v as "PERCENTAGE" | "FIXED")} disabled={!canManage}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="FIXED">ফিক্সড (৳)</SelectItem>
                <SelectItem value="PERCENTAGE">পার্সেন্টেজ (%)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>রেফারার বোনাস পরিমাণ</Label>
            <Input type="number" min={0} value={referrerValue} onChange={(e) => setReferrerValue(e.target.value)} disabled={!canManage} />
          </div>
          <div className="space-y-1.5">
            <Label>ন্যূনতম অর্ডার (৳)</Label>
            <Input type="number" min={0} value={minOrder} onChange={(e) => setMinOrder(e.target.value)} disabled={!canManage} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>রেফারি (নতুন গ্রাহক) ছাড় টাইপ</Label>
            <Select value={refereeType} onValueChange={(v) => setRefereeType(v as "PERCENTAGE" | "FIXED")} disabled={!canManage}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PERCENTAGE">পার্সেন্টেজ (%)</SelectItem>
                <SelectItem value="FIXED">ফিক্সড (৳)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>রেফারি ছাড় পরিমাণ</Label>
            <Input type="number" min={0} max={90} value={refereeValue} onChange={(e) => setRefereeValue(e.target.value)} disabled={!canManage} />
          </div>
        </div>

        <div className="rounded-lg bg-cream-50 px-3 py-2.5 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">বুঝে নিন:</p>
          <p className="mt-1">
            রেফারি অর্ডারের সময় {refereeType === "PERCENTAGE" ? `${refereeValue}%` : formatBDT(Number(refereeValue) || 0)} ইনস্ট্যান্ট ছাড় পাবে; অর্ডার
            DELIVERED হলে রেফারার রিওয়ার্ড ব্যালেন্সে{" "}
            <strong>{referrerType === "PERCENTAGE" ? `${referrerValue}%` : formatBDT(Number(referrerValue) || 0)}</strong> যোগ হবে
            (ন্যূনতম অর্ডার {formatBDT(Number(minOrder) || 0)})। বাতিল/রিটার্ন হলে বোনাস অটো-রিভার্স হয়।
          </p>
        </div>

        {canManage && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-forest-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-forest-800 disabled:opacity-60"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              রুলস সেভ করুন
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
