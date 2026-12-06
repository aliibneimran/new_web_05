"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Link2,
  Loader2,
  PackageCheck,
  Plus,
  RotateCw,
  Save,
  ShieldQuestion,
  Trash2,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { CourierProvider } from "@prisma/client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { COURIER_LABELS } from "@/lib/couriers/types";
import { formatBDT, formatDateTime } from "@/lib/format";
import {
  bulkPushCourierAction,
  deleteDeliveryZoneAction,
  saveCourierConfigAction,
  saveDeliveryZoneAction,
  testCourierConnectionAction,
  toggleCourierAction,
  type DeliveryZoneInput,
} from "@/lib/admin/actions/couriers";
import type { CourierCard, CourierPageData, PendingConsignmentRow } from "@/lib/admin/queries/couriers";

const PROVIDERS: CourierProvider[] = ["STEADFAST", "PATHAO", "REDX"];

/* ───────────────────────── courier config cards ──────────────────────── */

function providerFieldHelp(provider: CourierProvider): string {
  switch (provider) {
    case "STEADFAST":
      return "portal.steadfast.com.bd → API সেকশন থেকে API Key ও Secret Key নিন।";
    case "PATHAO":
      return "Pathao Courier Merchant Panel → API থেকে Client ID, Client Secret ও Refresh Token নিন; Store ID এক্সট্রা কনফিগে।";
    case "REDX":
      return "RedX Merchant Panel → API Token নিন; এক্সট্রা কনফিগে defaultAreaId ও areaIdByZone দিন।";
  }
}

interface ConfigFormState {
  apiUrl: string;
  apiKey: string;
  secretKey: string;
  extraJson: string;
  isActive: boolean;
}

function initConfigState(card: CourierCard): ConfigFormState {
  return {
    apiUrl: card.apiUrl,
    // secrets are never echoed — empty means "keep stored value"
    apiKey: "",
    secretKey: "",
    extraJson: Object.keys(card.extraConfig).length > 0 ? JSON.stringify(card.extraConfig, null, 2) : "",
    isActive: card.isActive,
  };
}

const SECRET_PLACEHOLDER: Record<string, string> = {
  STEADFAST: "নতুন API Key (খালি = আগেরটি রাখুন)",
  PATHAO: "নতুন Client ID (খালি = আগেরটি রাখুন)",
  REDX: "নতুন API Token (খালি = আগেরটি রাখুন)",
};
const SECRET2_LABEL: Record<string, string> = {
  STEADFAST: "Secret Key",
  PATHAO: "Client Secret",
  REDX: "",
};

export function CourierConfigCards({ couriers, canManage }: { couriers: CourierCard[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [forms, setForms] = useState<Record<string, ConfigFormState>>(
    Object.fromEntries(couriers.map((c) => [c.provider, initConfigState(c)]))
  );
  const [busy, setBusy] = useState<string | null>(null);

  const setField = (provider: string, patch: Partial<ConfigFormState>) =>
    setForms((prev) => ({ ...prev, [provider]: { ...prev[provider], ...patch } }));

  async function handleSave(provider: CourierProvider) {
    setBusy(provider);
    const form = forms[provider];
    const result = await saveCourierConfigAction({
      provider,
      apiUrl: form.apiUrl,
      apiKey: form.apiKey,
      secretKey: form.secretKey,
      extraJson: form.extraJson,
      isActive: form.isActive,
    });
    result.ok ? toast.success(result.message ?? "সংরক্ষিত") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
    setBusy(null);
  }

  async function handleTest(provider: CourierProvider) {
    setBusy(`${provider}-test`);
    const result = await testCourierConnectionAction(provider);
    result.ok ? toast.success(result.message ?? "সংযোগ সফল") : toast.error(result.error ?? result.message ?? "ব্যর্থ");
    setBusy(null);
  }

  async function handleToggle(provider: CourierProvider, value: boolean) {
    const result = await toggleCourierAction(provider, value);
    result.ok ? toast.success(result.message ?? "আপডেট") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {couriers.map((card) => {
        const form = forms[card.provider] ?? initConfigState(card);
        return (
          <Card key={card.provider} className={card.isActive ? "border-forest-300" : "border-cream-200"}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm font-bold">
                  <Truck className="h-4 w-4 text-forest-600" />
                  {COURIER_LABELS[card.provider].bn}
                  <span className="text-[11px] font-normal text-muted-foreground">{COURIER_LABELS[card.provider].en}</span>
                </CardTitle>
                {canManage && (
                  <Switch
                    checked={form.isActive}
                    onCheckedChange={(v) => {
                      setField(card.provider, { isActive: v });
                      void handleToggle(card.provider, v);
                    }}
                    aria-label={`${COURIER_LABELS[card.provider].bn} সক্রিয়`}
                  />
                )}
              </div>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${card.isActive ? "border-forest-200 bg-forest-100 text-forest-800" : "border-cream-200 bg-cream-100 text-cream-800"}`}>
            {card.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
          </span>
          <span className="inline-flex items-center rounded-full border border-cream-200 bg-card px-2 py-0.5 text-[10px] font-normal">
            {card.consignmentCount} কনসাইনমেন্ট
          </span>
          {card.apiKey && (
            <span className="inline-flex items-center rounded-full border border-cream-200 bg-card px-2 py-0.5 text-[10px] font-normal text-forest-700">
              <CheckCircle2 className="mr-0.5 h-3 w-3" /> API key সেট
            </span>
          )}
        </p>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="rounded-md bg-cream-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
                {providerFieldHelp(card.provider)}
              </p>

              <div className="space-y-1.5">
                <Label className="text-xs">API Base URL</Label>
                <Input
                  value={form.apiUrl}
                  disabled={!canManage}
                  dir="ltr"
                  className="h-8 text-xs"
                  onChange={(e) => setField(card.provider, { apiUrl: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {card.provider === "REDX" ? "API Token" : card.provider === "PATHAO" ? "Client ID" : "API Key"}
                  {card.apiKey && <span className="ml-1.5 text-[10px] text-forest-700">• সংরক্ষিত আছে</span>}
                </Label>
                <Input
                  type="password"
                  value={form.apiKey}
                  disabled={!canManage}
                  placeholder={SECRET_PLACEHOLDER[card.provider]}
                  dir="ltr"
                  className="h-8 text-xs"
                  onChange={(e) => setField(card.provider, { apiKey: e.target.value })}
                />
              </div>

              {SECRET2_LABEL[card.provider] && (
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {SECRET2_LABEL[card.provider]}
                    {card.secretKey && <span className="ml-1.5 text-[10px] text-forest-700">• সংরক্ষিত আছে</span>}
                  </Label>
                  <Input
                    type="password"
                    value={form.secretKey}
                    disabled={!canManage}
                    placeholder="নতুন ভ্যালু (খালি = আগেরটি রাখুন)"
                    dir="ltr"
                    className="h-8 text-xs"
                    onChange={(e) => setField(card.provider, { secretKey: e.target.value })}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">
                  এক্সট্রা কনফিগ (JSON)
                  {card.provider === "PATHAO" && " — refreshToken, storeId"}
                  {card.provider === "REDX" && " — defaultAreaId, areaIdByZone, parcelType"}
                </Label>
                <Textarea
                  value={form.extraJson}
                  disabled={!canManage}
                  rows={3}
                  dir="ltr"
                  className="font-mono text-[11px]"
                  placeholder='{"storeId": "12345"}'
                  onChange={(e) => setField(card.provider, { extraJson: e.target.value })}
                />
              </div>

              {canManage && (
                <div className="flex gap-2 pt-1">
                  <Button size="sm" className="flex-1 gap-1.5" disabled={busy !== null || pending} onClick={() => void handleSave(card.provider)}>
                    {busy === card.provider ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    সেভ
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1" disabled={busy !== null} onClick={() => void handleTest(card.provider)}>
                    {busy === `${card.provider}-test` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldQuestion className="h-3.5 w-3.5" />}
                    সংযোগ পরীক্ষা
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/* ───────────────────────── delivery zones manager ────────────────────── */

interface ZoneFormState {
  id?: string;
  name: string;
  nameBn: string;
  charge: string;
  freeDeliveryThreshold: string;
  estimatedDays: string;
  sortOrder: string;
  isActive: boolean;
}

const EMPTY_ZONE: ZoneFormState = { name: "", nameBn: "", charge: "", freeDeliveryThreshold: "", estimatedDays: "", sortOrder: "0", isActive: true };

export function DeliveryZoneManager({ zones, canManage }: { zones: CourierPageData["zones"]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ZoneFormState>(EMPTY_ZONE);
  const [saving, setSaving] = useState(false);
  const [, startTransition] = useTransition();

  function openEdit(zone: CourierPageData["zones"][number]) {
    setForm({
      id: zone.id,
      name: zone.name,
      nameBn: zone.nameBn ?? "",
      charge: String(zone.charge),
      freeDeliveryThreshold: zone.freeDeliveryThreshold ? String(zone.freeDeliveryThreshold) : "",
      estimatedDays: zone.estimatedDays ?? "",
      sortOrder: String(zone.sortOrder),
      isActive: zone.isActive,
    });
    setOpen(true);
  }

  async function handleSave() {
    const charge = Number(form.charge);
    if (!form.name.trim() || !Number.isFinite(charge)) {
      toast.error("নাম ও সঠিক চার্জ দিন।");
      return;
    }
    setSaving(true);
    const payload: DeliveryZoneInput = {
      id: form.id,
      name: form.name,
      nameBn: form.nameBn,
      charge,
      freeDeliveryThreshold: form.freeDeliveryThreshold ? Number(form.freeDeliveryThreshold) : null,
      estimatedDays: form.estimatedDays,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive,
    };
    const result = await saveDeliveryZoneAction(payload);
    result.ok ? toast.success(result.message ?? "সংরক্ষিত") : toast.error(result.error);
    if (result.ok) {
      setOpen(false);
      setForm(EMPTY_ZONE);
      startTransition(() => router.refresh());
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    const result = await deleteDeliveryZoneAction(id);
    result.ok ? toast.success(result.message ?? "ডিলিট") : toast.error(result.error);
    if (result.ok) startTransition(() => router.refresh());
  }

  return (
    <Card className="border-cream-200">
      <CardHeader className="flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="text-sm font-bold">ডেলিভারি জোন ও চার্জ</CardTitle>
          <CardDescription className="text-[11px]">স্টোরফ্রন্ট চেকআউট এখান থেকেই চার্জ নেয়</CardDescription>
        </div>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  setForm(EMPTY_ZONE);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> নতুন জোন
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{form.id ? "জোন সম্পাদনা" : "নতুন ডেলিভারি জোন"}</DialogTitle>
                <DialogDescription>জোনের নাম, চার্জ ও আনুমানিক সময় দিন।</DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">নাম (EN)</Label>
                    <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Inside Dhaka" dir="ltr" className="h-8" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">নাম (বাংলা)</Label>
                    <Input value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} placeholder="ঢাকার ভিতরে" className="h-8" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">চার্জ (৳)</Label>
                    <Input type="number" min="0" value={form.charge} onChange={(e) => setForm({ ...form, charge: e.target.value })} className="h-8" dir="ltr" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">ফ্রি ডেলিভারি (৳)</Label>
                    <Input type="number" min="0" value={form.freeDeliveryThreshold} onChange={(e) => setForm({ ...form, freeDeliveryThreshold: e.target.value })} placeholder="ঐচ্ছিক" className="h-8" dir="ltr" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">ক্রম</Label>
                    <Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className="h-8" dir="ltr" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">আনুমানিক সময়</Label>
                  <Input value={form.estimatedDays} onChange={(e) => setForm({ ...form, estimatedDays: e.target.value })} placeholder="২৪-৪৮ ঘণ্টা" className="h-8" />
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} id="zone-active" />
                  <Label htmlFor="zone-active" className="text-xs">সক্রিয়</Label>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => setOpen(false)}>বাতিল</Button>
                <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} সংরক্ষণ
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-cream-50">
              <TableHead className="text-xs">জোন</TableHead>
              <TableHead className="text-xs">চার্জ</TableHead>
              <TableHead className="text-xs">আনুমানিক সময়</TableHead>
              <TableHead className="text-center text-xs">অর্ডার</TableHead>
              <TableHead className="text-center text-xs">স্ট্যাটাস</TableHead>
              {canManage && <TableHead className="text-right text-xs">অ্যাকশন</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {zones.map((zone) => (
              <TableRow key={zone.id}>
                <TableCell>
                  <p className="font-medium">{zone.nameBn ?? zone.name}</p>
                  <p className="text-[11px] text-muted-foreground" dir="ltr">{zone.name}</p>
                </TableCell>
                <TableCell className="font-semibold">{formatBDT(zone.charge)}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{zone.estimatedDays ?? "—"}</TableCell>
                <TableCell className="text-center text-xs">{zone.orderCount}</TableCell>
                <TableCell className="text-center">
                  <Badge variant={zone.isActive ? "success" : "secondary"} className="font-normal">
                    {zone.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"}
                  </Badge>
                </TableCell>
                {canManage && (
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => openEdit(zone)}>
                        সম্পাদনা
                      </Button>
                      <Button
                        variant="outline"
                        size="iconSm"
                        className="border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
                        onClick={() => void handleDelete(zone.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {zones.length === 0 && (
              <TableRow>
                <TableCell colSpan={canManage ? 6 : 5} className="py-8 text-center text-sm text-muted-foreground">
                  কোনো জোন নেই।
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ─────────────────────────── bulk consignment push ───────────────────── */

export function BulkPushPanel({ orders, canManage }: { orders: PendingConsignmentRow[]; canManage: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [provider, setProvider] = useState<CourierProvider>("STEADFAST");
  const [pushing, setPushing] = useState(false);
  const [result, setResult] = useState<{ pushed: number; failed: number; details: string[] } | null>(null);
  const [, startTransition] = useTransition();

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allSelected = orders.length > 0 && selected.size === orders.length;

  async function handlePush() {
    if (selected.size === 0) {
      toast.error("অর্ডার সিলেক্ট করুন।");
      return;
    }
    setPushing(true);
    const response = await bulkPushCourierAction({ provider, orderIds: [...selected] });
    setResult({ pushed: response.pushed, failed: response.failed, details: response.details });
    response.ok ? toast.success(response.message ?? "পাঠানো হয়েছে") : toast.error(response.error ?? "ব্যর্থ");
    if (response.pushed > 0) {
      setSelected(new Set());
      startTransition(() => router.refresh());
    }
    setPushing(false);
  }

  return (
    <Card className="border-cream-200">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
          <PackageCheck className="h-4 w-4 text-forest-600" />
          বাল্ক কুরিয়ার পুশ
        </CardTitle>
        <CardDescription className="text-[11px]">
          পেন্ডিং/কনফার্মড/প্যাকেজিং অর্ডার এক ক্লিকে কুরিয়ারে — স্ট্যাটাস অটো SHIPPED হবে (সর্বোচ্চ ২৫/ব্যাচ)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={provider} onValueChange={(v) => setProvider(v as CourierProvider)} disabled={!canManage || pushing}>
            <SelectTrigger className="h-8 w-[180px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROVIDERS.map((p) => (
                <SelectItem key={p} value={p}>{COURIER_LABELS[p].bn}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            disabled={orders.length === 0}
            onClick={() => setSelected(allSelected ? new Set() : new Set(orders.map((o) => o.id)))}
          >
            {allSelected ? "সিলেক্ট সরান" : "সবাই সিলেক্ট"}
          </Button>
          <Button size="sm" className="gap-1.5" disabled={!canManage || pushing || selected.size === 0} onClick={() => void handlePush()}>
            {pushing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
            {selected.size > 0 ? `${selected.size}টি অর্ডার পাঠান` : "কুরিয়ারে পাঠান"}
          </Button>
        </div>

        {result && (
          <div className="rounded-lg border border-cream-200 bg-cream-50 p-3 text-xs">
            <p className="font-semibold">
              সফল: {result.pushed} · ব্যর্থ: {result.failed}
            </p>
            <ul className="mt-1.5 max-h-28 space-y-0.5 overflow-y-auto text-[11px] text-muted-foreground" dir="auto">
              {result.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="max-h-[320px] overflow-y-auto rounded-lg border border-cream-100">
          <Table>
            <TableHeader className="sticky top-0 bg-cream-50">
              <TableRow>
                <TableHead className="w-8 text-xs"> </TableHead>
                <TableHead className="text-xs">অর্ডার</TableHead>
                <TableHead className="text-xs">গ্রাহক</TableHead>
                <TableHead className="text-xs">জোন</TableHead>
                <TableHead className="text-right text-xs">COD</TableHead>
                <TableHead className="text-center text-xs">স্ট্যাটাস</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Checkbox checked={selected.has(o.id)} onCheckedChange={() => toggle(o.id)} disabled={!canManage || pushing} />
                  </TableCell>
                  <TableCell>
                    <p className="font-mono text-xs font-semibold" dir="ltr">{o.orderNumber}</p>
                    <p className="text-[10px] text-muted-foreground">{formatDateTime(o.createdAt)}</p>
                  </TableCell>
                  <TableCell className="text-xs">
                    <p className="font-medium">{o.customerName}</p>
                    <p className="text-muted-foreground" dir="ltr">{o.customerPhone}</p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{o.deliveryZoneName}</TableCell>
                  <TableCell className="text-right text-xs font-semibold">{formatBDT(Math.max(0, o.total - o.paidAmount))}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant="warning" className="font-normal text-[10px]">{o.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
              {orders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                    বাল্ক পুশের জন্য কোনো অর্ডার নেই — সব পাঠানো হয়ে গেছে।
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

/* ─────────────────────────── webhook info card ───────────────────────── */

export function CourierWebhookCard({ webhookUrl, secretSet }: { webhookUrl: string | null; secretSet: boolean }) {
  // Set after hydration to avoid an SSR/client mismatch on window.location.origin
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text);
    toast.success("কপি হয়েছে");
  };

  return (
    <Card className="border-cream-200 bg-cream-50/60">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5 text-sm font-bold">
          <Link2 className="h-4 w-4 text-forest-600" />
          কুরিয়ার ওয়েবহুক (লাইভ স্ট্যাটাস সিঙ্ক)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
        <p>
          কুরিয়ার প্যানেলে এই URL রেজিস্টার করুন — ডেলিভারি/রিটার্ন ইভেন্ট এলে অর্ডার স্ট্যাটাস অটো-আপডেট হবে:
        </p>
        <div className="flex items-center gap-1.5">
          <code className="flex-1 truncate rounded bg-card px-2 py-1.5 font-mono text-[11px]" dir="ltr">
            {origin}
            {webhookUrl ?? "/api/webhooks/courier"}?provider=steadfast
          </code>
          <Button variant="outline" size="iconSm" onClick={() => copy(`${origin}${webhookUrl ?? "/api/webhooks/courier"}`)}>
            <ClipboardCopy className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${secretSet ? "border-forest-200 bg-forest-100 text-forest-800" : "border-gold-200 bg-gold-100 text-gold-800"}`}>
            {secretSet ? "সিক্রেট সেট" : "সিক্রেট সেট করা হয়নি"}
          </span>
          হেডার <code className="rounded bg-card px-1 font-mono text-[10px]" dir="ltr">X-Webhook-Secret</code> — সিক্রেট কাস্টম ফিল্ডে সেভ করুন।
        </div>
      </CardContent>
    </Card>
  );
}

/* ─────────────────────── recent consignments (client) ─────────────────── */

export function RecentConsignments({
  rows,
}: {
  rows: {
    id: string;
    orderNumber: string;
    customerName: string;
    courierTrackingCode: string | null;
    courierStatus: string | null;
    courierSyncedAt: Date | null;
    status: string;
    provider: string | null;
    providerName: string | null;
  }[];
}) {
  const [, startTransition] = useTransition();
  const router = useRouter();
  const [syncing, setSyncing] = useState<string | null>(null);

  async function handleSync(orderId: string) {
    setSyncing(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/courier`, { method: "PUT" });
      const json = (await res.json()) as { ok: boolean; error?: string; courierStatus?: string };
      json.ok
        ? toast.success(`সিঙ্ক সম্পন্ন${json.courierStatus ? ` — ${json.courierStatus}` : ""}`)
        : toast.error(json.error ?? "সিঙ্ক ব্যর্থ");
      startTransition(() => router.refresh());
    } catch {
      toast.error("নেটওয়ার্ক সমস্যা");
    }
    setSyncing(null);
  }

  if (rows.length === 0) {
    return (
      <Card className="border-cream-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold">সাম্প্রতিক কনসাইনমেন্ট</CardTitle>
        </CardHeader>
        <CardContent className="pb-5 text-center text-sm text-muted-foreground">কোনো কনসাইনমেন্ট নেই।</CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-cream-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-bold">সাম্প্রতিক কনসাইনমেন্ট</CardTitle>
        <CardDescription className="text-[11px]">ট্র্যাকিং কোড ক্লিক করলে কুরিয়ার পোর্টাল খুলবে</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-cream-50">
              <TableHead className="text-xs">অর্ডার</TableHead>
              <TableHead className="text-xs">কুরিয়ার</TableHead>
              <TableHead className="text-xs">ট্র্যাকিং</TableHead>
              <TableHead className="text-xs">কুরিয়ার স্ট্যাটাস</TableHead>
              <TableHead className="text-right text-xs">সিঙ্ক</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <p className="font-mono text-xs font-semibold" dir="ltr">{row.orderNumber}</p>
                  <p className="text-[10px] text-muted-foreground">{row.customerName}</p>
                </TableCell>
                <TableCell className="text-xs">{row.providerName ?? "—"}</TableCell>
                <TableCell className="text-xs" dir="ltr">
                  {row.courierTrackingCode}
                </TableCell>
                <TableCell className="text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    {row.status === "DELIVERED" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-forest-600" />
                    ) : row.status === "RETURNED" ? (
                      <XCircle className="h-3.5 w-3.5 text-terracotta-600" />
                    ) : (
                      <RotateCw className="h-3 w-3 text-gold-600" />
                    )}
                    {row.courierStatus ?? "—"}
                  </span>
                  {row.courierSyncedAt && (
                    <p className="text-[10px] text-muted-foreground">{formatDateTime(row.courierSyncedAt)}</p>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[11px]" disabled={syncing !== null} onClick={() => void handleSync(row.id)}>
                    {syncing === row.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCw className="h-3 w-3" />}
                    সিঙ্ক
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/** External tracking portal link helper (shared with the order panel). */
export function courierPortalUrl(provider: string, trackingCode: string): string {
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

export { ExternalLink as CourierExternalLinkIcon };
