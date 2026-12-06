"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { updateOrderNotes, updateOrderPayment } from "@/lib/admin/actions/orders";
import { PAYMENT_STATUS_LABELS } from "@/lib/constants";
import { formatBDT } from "@/lib/format";
import type { PaymentStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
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

const EDITABLE_PAYMENT_STATUSES: PaymentStatus[] = ["PENDING", "ADVANCED", "PAID", "FAILED"];

export function OrderInternalNotes({ orderId, initialNote, canManage }: {
  orderId: string;
  initialNote: string | null;
  canManage: boolean;
}) {
  const [note, setNote] = useState(initialNote ?? "");
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const result = await updateOrderNotes({ orderId, internalNote: note });
      if (result.ok) toast.success("ইন্টার্নাল নোট সেভ হয়েছে।");
      else toast.error(result.error ?? "সেভ করা যায়নি।");
    });

  return (
    <div className="space-y-2">
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        maxLength={2000}
        disabled={!canManage}
        placeholder="ইন্টার্নাল নোট — শুধু স্টাফ দেখবে (যেমন: কাস্টমার বিকেলে ডেলিভারি চেয়েছেন)..."
      />
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={save} disabled={pending || !canManage} className="gap-1.5">
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          নোট সেভ করুন
        </Button>
      </div>
    </div>
  );
}

export function OrderPaymentForm({ orderId, currentStatus, paidAmount, total, trxId, canManage }: {
  orderId: string;
  currentStatus: PaymentStatus;
  paidAmount: number;
  total: number;
  trxId: string | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<PaymentStatus>(currentStatus);
  const [amount, setAmount] = useState(String(paidAmount || 0));
  const [trx, setTrx] = useState(trxId ?? "");
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const result = await updateOrderPayment({
        orderId,
        paymentStatus: status,
        paidAmount: Number(amount) || 0,
        paymentTrxId: trx || null,
      });
      if (result.ok) {
        toast.success("পেমেন্ট তথ্য আপডেট হয়েছে।");
        router.refresh();
      } else {
        toast.error(result.error ?? "আপডেট ব্যর্থ।");
      }
    });

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>পেমেন্ট স্ট্যাটাস</Label>
        <Select
          value={status}
          onValueChange={(v) => setStatus(v as PaymentStatus)}
          disabled={!canManage}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EDITABLE_PAYMENT_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {PAYMENT_STATUS_LABELS[s].bn}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>
          পরিশোধিত পরিমাণ <span className="text-xs text-muted-foreground">(মোট {formatBDT(total)})</span>
        </Label>
        <Input
          type="number"
          min={0}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={!canManage}
        />
      </div>
      <div className="space-y-1.5">
        <Label>TrxID (bKash/Nagad)</Label>
        <Input value={trx} onChange={(e) => setTrx(e.target.value)} disabled={!canManage} placeholder="8N7HK2M1" />
      </div>
      <Button size="sm" onClick={save} disabled={pending || !canManage} className="w-full gap-1.5">
        {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        পেমেন্ট আপডেট করুন
      </Button>
    </div>
  );
}
