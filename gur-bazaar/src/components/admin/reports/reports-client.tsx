"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Download, Loader2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { downloadCsv } from "@/lib/csv";
import { formatBDT, formatDate } from "@/lib/format";
import { ORDER_SOURCE_LABELS } from "@/lib/constants";
import type { ReportsData } from "@/lib/admin/queries/reports";

const SOURCE_COLORS = ["hsl(160 34% 36%)", "hsl(38 66% 56%)", "hsl(18 55% 52%)", "hsl(200 45% 55%)", "hsl(280 35% 60%)"];

function StatCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "positive" | "negative" }) {
  return (
    <Card className="border-cream-200">
      <CardContent className="p-4">
        <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
        <p className={`mt-1 text-lg font-bold ${tone === "positive" ? "text-forest-700" : tone === "negative" ? "text-terracotta-700" : ""}`}>
          {value}
        </p>
        {sub && <p className="mt-0.5 text-[10px] text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

function CsvButton({ filename, headers, rows, label }: { filename: string; headers: string[]; rows: (string | number | null)[][]; label: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="gap-1.5 text-xs"
      onClick={() => {
        downloadCsv(filename, headers, rows);
        toast.success(`${filename} ডাউনলোড হচ্ছে`);
      }}
    >
      <Download className="h-3.5 w-3.5" />
      {label}
    </Button>
  );
}

export function ReportsClient({ data }: { data: ReportsData }) {
  const router = useRouter();
  const [from, setFrom] = useState(data.range.from);
  const [to, setTo] = useState(data.range.to);
  const [applying, setApplying] = useState(false);

  function applyRange() {
    if (!from || !to) return;
    setApplying(true);
    router.push(`/admin/reports?from=${from}&to=${to}`);
    // range change re-renders the server component; release after nav
    setTimeout(() => setApplying(false), 1200);
  }

  const sourcePie = data.sources.map((s) => ({
    name: ORDER_SOURCE_LABELS[s.source as keyof typeof ORDER_SOURCE_LABELS]?.bn ?? s.source,
    value: s.count,
  }));

  return (
    <div className="space-y-5">
      {/* ── date range picker ── */}
      <Card className="border-cream-200">
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="report-from">শুরু</label>
            <Input id="report-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 w-[150px] text-xs" dir="ltr" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="report-to">শেষ</label>
            <Input id="report-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 w-[150px] text-xs" dir="ltr" />
          </div>
          <Button size="sm" className="gap-1.5" onClick={applyRange} disabled={applying}>
            {applying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarRange className="h-3.5 w-3.5" />}
            রেঞ্জ প্রয়োগ
          </Button>
          <p className="text-[11px] text-muted-foreground">
            {formatDate(data.range.from)} — {formatDate(data.range.to)} ({data.summary.orderCount} সক্রিয় অর্ডার)
          </p>
        </CardContent>
      </Card>

      {/* ── summary ── */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard label="নিট রেভিনিউ" value={formatBDT(data.summary.netRevenue)} sub="ডেলিভারি চার্জসহ" />
        <StatCard label="COGS" value={formatBDT(data.summary.cogs)} sub="পণ্য খরচ" />
        <StatCard label="গ্রস প্রফিট" value={formatBDT(data.summary.profit)} tone="positive" sub="রেভিনিউ − COGS" />
        <StatCard label="অর্ডার" value={String(data.summary.orderCount)} sub={`আইটেম ${data.summary.itemsSold}`} />
        <StatCard label="গড় অর্ডার ভ্যালু" value={formatBDT(Math.round(data.summary.avgOrderValue))} />
        <StatCard
          label="ডেলিভারি / বাতিল / ফেরত"
          value={`${data.summary.deliveredCount} / ${data.summary.cancelledCount} / ${data.summary.returnedCount}`}
        />
      </div>

      {/* ── sales & profit chart ── */}
      <Card className="border-cream-200">
        <CardHeader className="flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-sm font-bold">সেলস ও প্রফিট (রেভিনিউ vs COGS)</CardTitle>
            <CardDescription className="text-[11px]">দৈনিক রেভিনিউ, পণ্য খরচ ও অর্ডার সংখ্যা</CardDescription>
          </div>
          <CsvButton
            label="CSV"
            filename={`sales-profit-${data.range.from}_${data.range.to}.csv`}
            headers={["date", "revenue", "cogs", "orders"]}
            rows={data.daily.map((d) => [d.date, d.revenue, d.cogs, d.orders])}
          />
        </CardHeader>
        <CardContent>
          <div className="h-[280px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(36 22% 88%)" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(30 8% 42%)" }} minTickGap={20} />
                <YAxis yAxisId="money" tickLine={false} axisLine={false} width={58} tick={{ fontSize: 11, fill: "hsl(30 8% 42%)" }} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <YAxis yAxisId="orders" orientation="right" tickLine={false} axisLine={false} width={30} tick={{ fontSize: 11, fill: "hsl(30 8% 42%)" }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid hsl(36 22% 88%)", fontSize: 12 }}
                  formatter={(value, name) => {
                    if (name === "রেভিনিউ" || name === "COGS") return [formatBDT(Number(value)), name];
                    return [value, name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="orders" dataKey="orders" name="অর্ডার" fill="hsl(144 30% 55% / 0.3)" radius={[3, 3, 0, 0]} barSize={12} />
                <Line yAxisId="money" type="monotone" dataKey="revenue" name="রেভিনিউ" stroke="hsl(160 34% 36%)" strokeWidth={2.2} dot={false} />
                <Line yAxisId="money" type="monotone" dataKey="cogs" name="COGS" stroke="hsl(18 55% 52%)" strokeWidth={2} strokeDasharray="5 3" dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ── order sources ── */}
        <Card className="border-cream-200">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-bold">অর্ডার সোর্স</CardTitle>
              <CardDescription className="text-[11px]">ওয়েবসাইট / POS / কল / মেসেঞ্জার / হোয়াটসঅ্যাপ</CardDescription>
            </div>
            <CsvButton
              label="CSV"
              filename={`order-sources-${data.range.from}_${data.range.to}.csv`}
              headers={["source", "count", "revenue"]}
              rows={data.sources.map((s) => [s.source, s.count, s.revenue])}
            />
          </CardHeader>
          <CardContent>
            <div className="h-[220px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sourcePie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
                    {sourcePie.map((_, i) => (
                      <Cell key={i} fill={SOURCE_COLORS[i % SOURCE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid hsl(36 22% 88%)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 space-y-1">
              {data.sources.map((s) => (
                <div key={s.source} className="flex items-center justify-between text-xs">
                  <span className="font-medium">{ORDER_SOURCE_LABELS[s.source as keyof typeof ORDER_SOURCE_LABELS]?.bn ?? s.source}</span>
                  <span className="text-muted-foreground">
                    {s.count} অর্ডার · {formatBDT(s.revenue)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ── courier rates ── */}
        <Card className="border-cream-200">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-bold">কুরিয়ার সাকসেস / রিটার্ন রেট</CardTitle>
              <CardDescription className="text-[11px]">রেঞ্জে কুরিয়ারে যাওয়া অর্ডারের ভিত্তিতে</CardDescription>
            </div>
            <CsvButton
              label="CSV"
              filename={`courier-rates-${data.range.from}_${data.range.to}.csv`}
              headers={["courier", "total", "delivered", "returned", "inTransit", "successRate", "returnRate"]}
              rows={data.couriers.map((c) => [c.provider, c.total, c.delivered, c.returned, c.inTransit, `${c.successRate}%`, `${c.returnRate}%`])}
            />
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-cream-50">
                  <TableHead className="text-xs">কুরিয়ার</TableHead>
                  <TableHead className="text-center text-xs">মোট</TableHead>
                  <TableHead className="text-center text-xs">ডেলিভারি</TableHead>
                  <TableHead className="text-center text-xs">ফেরত</TableHead>
                  <TableHead className="text-center text-xs">সাকসেস</TableHead>
                  <TableHead className="text-center text-xs">রিটার্ন</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.couriers.map((c) => (
                  <TableRow key={c.provider}>
                    <TableCell className="font-medium">{c.provider}</TableCell>
                    <TableCell className="text-center">{c.total}</TableCell>
                    <TableCell className="text-center">{c.delivered}</TableCell>
                    <TableCell className="text-center">{c.returned}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant={c.successRate >= 85 ? "success" : c.successRate >= 70 ? "warning" : "destructive"} className="font-normal">
                        {c.successRate}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={c.returnRate <= 5 ? "success" : c.returnRate <= 15 ? "warning" : "destructive"} className="font-normal">
                        {c.returnRate}%
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {data.couriers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                      রেঞ্জে কুরিয়ারে পাঠানো অর্ডার নেই।
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* ── top products ── */}
      <Card className="border-cream-200">
        <CardHeader className="flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-sm font-bold">টপ প্রোডাক্ট</CardTitle>
            <CardDescription className="text-[11px]">রেভিনিউ অনুসারে শীর্ষ ১০</CardDescription>
          </div>
          <CsvButton
            label="CSV"
            filename={`top-products-${data.range.from}_${data.range.to}.csv`}
            headers={["product", "qty", "revenue", "profit"]}
            rows={data.topProducts.map((p) => [p.name, p.qty, p.revenue, p.profit])}
          />
        </CardHeader>
        <CardContent className="p-0">
          <div className="h-[240px] w-full px-4 pt-2" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topProducts} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(36 22% 88%)" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "hsl(30 8% 42%)" }} interval={0} height={54} angle={-16} textAnchor="end" />
                <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 11, fill: "hsl(30 8% 42%)" }} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid hsl(36 22% 88%)", fontSize: 12 }} formatter={(v) => formatBDT(Number(v))} />
                <Bar dataKey="revenue" name="রেভিনিউ" fill="hsl(160 34% 36%)" radius={[4, 4, 0, 0]} barSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="bg-cream-50">
                <TableHead className="text-xs">পণ্য</TableHead>
                <TableHead className="text-center text-xs">বিক্রি (পিস)</TableHead>
                <TableHead className="text-right text-xs">রেভিনিউ</TableHead>
                <TableHead className="text-right text-xs">প্রফিট</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.topProducts.map((p) => (
                <TableRow key={p.name}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-center">{p.qty}</TableCell>
                  <TableCell className="text-right">{formatBDT(p.revenue)}</TableCell>
                  <TableCell className="text-right text-forest-700">{formatBDT(p.profit)}</TableCell>
                </TableRow>
              ))}
              {data.topProducts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">রেঞ্জে বিক্রি নেই।</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ── inventory valuation ── */}
      <Card className="border-cream-200">
        <CardHeader className="flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-sm font-bold">ইনভেন্টরি ভ্যালুয়েশন</CardTitle>
            <CardDescription className="text-[11px]">
              {data.inventory.totalSkus} SKU · {data.inventory.totalUnits} ইউনিট · কস্ট ভ্যালু {formatBDT(data.inventory.stockValueCost)} · রিটেইল {formatBDT(data.inventory.stockValueRetail)} · লো-স্টক {data.inventory.lowStockCount}
            </CardDescription>
          </div>
          <CsvButton
            label="CSV"
            filename={`inventory-valuation-${data.range.to}.csv`}
            headers={["product", "variant", "sku", "stock", "costPrice", "retailPrice", "stockValueCost", "stockValueRetail"]}
            rows={data.inventory.rows.map((r) => [r.productName, r.variantTitle, r.sku, r.stockQty, r.costPrice, r.retailPrice, r.stockValueCost, r.stockValueRetail])}
          />
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-[300px] overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-cream-50">
                <TableRow>
                  <TableHead className="text-xs">পণ্য / ভ্যারিয়েন্ট</TableHead>
                  <TableHead className="text-xs">SKU</TableHead>
                  <TableHead className="text-center text-xs">স্টক</TableHead>
                  <TableHead className="text-right text-xs">কস্ট</TableHead>
                  <TableHead className="text-right text-xs">স্টক ভ্যালু (কস্ট)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.inventory.rows.map((r) => (
                  <TableRow key={r.sku}>
                    <TableCell>
                      <p className="text-[13px] font-medium">{r.productName}</p>
                      <p className="text-[11px] text-muted-foreground">{r.variantTitle}</p>
                    </TableCell>
                    <TableCell className="font-mono text-[11px]" dir="ltr">{r.sku}</TableCell>
                    <TableCell className="text-center">
                      <span className={r.stockQty <= 5 ? "font-semibold text-terracotta-700" : ""}>{r.stockQty}</span>
                    </TableCell>
                    <TableCell className="text-right text-xs">{formatBDT(r.costPrice)}</TableCell>
                    <TableCell className="text-right font-semibold">{formatBDT(r.stockValueCost)}</TableCell>
                  </TableRow>
                ))}
                {data.inventory.rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">স্টক নেই।</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* ── coupon & referral performance ── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-cream-200">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-bold">কুপন পারফরম্যান্স</CardTitle>
            <CsvButton
              label="CSV"
              filename={`coupons-${data.range.from}_${data.range.to}.csv`}
              headers={["code", "uses", "discountTotal", "revenue"]}
              rows={data.coupons.map((c) => [c.code, c.uses, c.discountTotal, c.revenue])}
            />
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-cream-50">
                  <TableHead className="text-xs">কোড</TableHead>
                  <TableHead className="text-center text-xs">ব্যবহার</TableHead>
                  <TableHead className="text-right text-xs">ছাড়</TableHead>
                  <TableHead className="text-right text-xs">রেভিনিউ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.coupons.map((c) => (
                  <TableRow key={c.code}>
                    <TableCell className="font-mono font-semibold" dir="ltr">{c.code}</TableCell>
                    <TableCell className="text-center">{c.uses}</TableCell>
                    <TableCell className="text-right text-terracotta-700">−{formatBDT(c.discountTotal)}</TableCell>
                    <TableCell className="text-right">{formatBDT(c.revenue)}</TableCell>
                  </TableRow>
                ))}
                {data.coupons.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">রেঞ্জে কুপন ব্যবহার হয়নি।</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="border-cream-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold">রেফারেল পারফরম্যান্স</CardTitle>
            <CardDescription className="text-[11px]">
              পেন্ডিং {data.referral.pending} · ক্রেডিটেড {data.referral.credited} · বাতিল {data.referral.cancelled} · মোট বোনাস {formatBDT(data.referral.totalRewards)}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-cream-50">
                  <TableHead className="text-xs">রেফারার</TableHead>
                  <TableHead className="text-xs">কোড</TableHead>
                  <TableHead className="text-center text-xs">সফল রেফারি</TableHead>
                  <TableHead className="text-right text-xs">বোনাস</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.referral.topReferrers.map((r) => (
                  <TableRow key={r.phone}>
                    <TableCell>
                      <p className="text-[13px] font-medium">{r.name}</p>
                      <p className="text-[11px] text-muted-foreground" dir="ltr">{r.phone}</p>
                    </TableCell>
                    <TableCell className="font-mono text-[11px]" dir="ltr">{r.code}</TableCell>
                    <TableCell className="text-center">{r.creditedCount}</TableCell>
                    <TableCell className="text-right text-forest-700">{formatBDT(r.creditedAmount)}</TableCell>
                  </TableRow>
                ))}
                {data.referral.topReferrers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">রেঞ্জে রেফারেল ক্রেডিট হয়নি।</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
