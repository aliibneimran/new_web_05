"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, ShieldBan, ShieldCheck, Wallet } from "lucide-react";
import { toast } from "sonner";

import { adjustRewardBalance, updateCustomerCrm } from "@/lib/admin/actions/customers";
import { CUSTOMER_TAG_LABELS, CUSTOMER_TAG_OPTIONS, type CustomerTagOption } from "@/lib/validations/customers";
import { formatBDT } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface CustomerManagePanelProps {
  customer: {
    id: string;
    name: string;
    email: string | null;
    address: string | null;
    tags: string[];
    notes: string | null;
    isBlocked: boolean;
    rewardBalance: number;
  };
  canManage: boolean;
}

/** Tags / block / notes + manual reward-balance adjustment (customers.manage). */
export function CustomerManagePanel({ customer, canManage }: CustomerManagePanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [adjustPending, startAdjust] = useTransition();

  const [name, setName] = useState(customer.name);
  const [email, setEmail] = useState(customer.email ?? "");
  const [address, setAddress] = useState(customer.address ?? "");
  const [tags, setTags] = useState<CustomerTagOption[]>(
    (customer.tags as CustomerTagOption[]).filter((t) => CUSTOMER_TAG_OPTIONS.includes(t))
  );
  const [notes, setNotes] = useState(customer.notes ?? "");
  const [isBlocked, setIsBlocked] = useState(customer.isBlocked);

  const [mode, setMode] = useState<"ADD" | "DEDUCT" | "SET">("ADD");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  const saveProfile = () =>
    startTransition(async () => {
      const result = await updateCustomerCrm({
        customerId: customer.id,
        name,
        email: email || null,
        address: address || null,
        tags,
        notes: notes || null,
        isBlocked,
      });
      if (result.ok) {
        toast.success("CRM প্রোফাইল আপডেট হয়েছে।");
        router.refresh();
      } else {
        toast.error(result.error ?? "আপডেট ব্যর্থ।");
      }
    });

  const submitAdjust = () =>
    startAdjust(async () => {
      const result = await adjustRewardBalance({
        customerId: customer.id,
        mode,
        amount: Number(amount) || 0,
        reason,
      });
      if (result.ok) {
        toast.success(`নতুন ব্যালেন্স: ${formatBDT(result.newBalance ?? 0)}`);
        setAmount("");
        setReason("");
        router.refresh();
      } else {
        toast.error(result.error ?? "সমন্বয় ব্যর্থ।");
      }
    });

  const toggleTag = (tag: CustomerTagOption) =>
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));

  return (
    <div className="space-y-4">
      {/* Profile edit */}
      <Card className="border-cream-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold">CRM প্রোফাইল</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cust-name">নাম</Label>
              <Input id="cust-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canManage} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-email">ইমেইল</Label>
              <Input
                id="cust-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!canManage}
                dir="ltr"
                placeholder="optional"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cust-address">ঠিকানা</Label>
            <Textarea
              id="cust-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              disabled={!canManage}
            />
          </div>

          <div className="space-y-1.5">
            <Label>ট্যাগ</Label>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOMER_TAG_OPTIONS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    disabled={!canManage}
                    onClick={() => toggleTag(tag)}
                    className={cn(
                      "transition-all",
                      !active && "opacity-55 hover:opacity-100",
                      !canManage && "cursor-not-allowed"
                    )}
                    aria-pressed={active}
                  >
                    <Badge variant={CUSTOMER_TAG_LABELS[tag].tone} className={cn(active && "ring-2 ring-forest-500 ring-offset-1")}>
                      {CUSTOMER_TAG_LABELS[tag].bn}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-notes">অ্যাডমিন নোট</Label>
            <Textarea
              id="cust-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              disabled={!canManage}
              placeholder="যেমন: বড় অর্ডারে আগে থেকে কল করে..."
            />
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50/60 px-3 py-2 text-sm font-medium text-red-800">
            <Checkbox checked={isBlocked} onCheckedChange={(v) => setIsBlocked(v === true)} disabled={!canManage} />
            <ShieldBan className="h-4 w-4" />
            ব্লকড — এই নম্বরে অর্ডার গ্রহণ বন্ধ থাকবে
          </label>

          {canManage && (
            <Button onClick={saveProfile} disabled={pending} className="w-full gap-1.5">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              প্রোফাইল সেভ করুন
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Reward balance adjustment */}
      <Card className="border-gold-200">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between text-sm font-bold">
            <span className="flex items-center gap-1.5">
              <Wallet className="h-4 w-4 text-gold-600" />
              রিওয়ার্ড ব্যালেন্স
            </span>
            <span className="text-base font-bold text-forest-800">{formatBDT(customer.rewardBalance)}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {canManage ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>মোড</Label>
                  <Select value={mode} onValueChange={(v) => setMode(v as "ADD" | "DEDUCT" | "SET")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ADD">যোগ করুন (+)</SelectItem>
                      <SelectItem value="DEDUCT">কাটুন (−)</SelectItem>
                      <SelectItem value="SET">নির্দিষ্ট ব্যালেন্স সেট</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>পরিমাণ (৳)</Label>
                  <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adjust-reason">কারণ (অডিট লগে রাখা হবে) *</Label>
                <Input
                  id="adjust-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="যেমন: ডেলিভারি ব্যর্থতার কম্পেনসেশন"
                />
              </div>
              <Button
                onClick={submitAdjust}
                disabled={adjustPending || !reason.trim()}
                variant="outline"
                className="w-full gap-1.5 border-gold-300 hover:bg-gold-50"
              >
                {adjustPending && <Loader2 className="h-4 w-4 animate-spin" />}
                সমন্বয় করুন
              </Button>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              ব্যালেন্স সমন্বয়ের পারমিশন (customers.manage) আপনার রোলে নেই।
            </p>
          )}
        </CardContent>
      </Card>

      {canManage && !customer.isBlocked && (
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-forest-600" />
          গ্রাহক সক্রিয় অবস্থায় আছে — প্রতারণার প্রমাণ পেলে ব্লক করুন (অর্ডার গ্রহণ বন্ধ হবে)।
        </p>
      )}
    </div>
  );
}
