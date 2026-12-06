import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Gift, Megaphone, Tag } from "lucide-react";

import { requireStaff, hasPermission } from "@/lib/auth/rbac";
import {
  getCampaigns,
  getCoupons,
  getMarketingProductOptions,
  getReferralLogs,
  getReferralSettings,
} from "@/lib/admin/queries/marketing";
import { formatBDT, formatBDPhone, formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CampaignManager } from "@/components/admin/marketing/campaign-manager";
import { CouponManager } from "@/components/admin/marketing/coupon-manager";
import { ReferralSettingsForm } from "@/components/admin/marketing/referral-settings-form";

export const metadata: Metadata = { title: "মার্কেটিং ইঞ্জিন" };
export const dynamic = "force-dynamic";

const REFERRAL_LOG_STATUS: Record<string, { bn: string; tone: "warning" | "success" | "danger" }> = {
  PENDING: { bn: "অপেক্ষমাণ", tone: "warning" },
  CREDITED: { bn: "ক্রেডিট সম্পন্ন", tone: "success" },
  CANCELLED: { bn: "বাতিল", tone: "danger" },
};

interface PageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function AdminMarketingPage({ searchParams }: PageProps) {
  const staff = await requireStaff("/admin/marketing");
  const canManage = hasPermission(staff, "marketing.manage");
  const params = await searchParams;
  const activeTab = ["campaigns", "coupons", "referral"].includes(params.tab ?? "") ? params.tab! : "campaigns";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold sm:text-xl">মার্কেটিং ইঞ্জিন</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ফ্ল্যাশ সেল ক্যাম্পেইন, কুপন কোড ও রেফারেল প্রোগ্রাম — এক জায়গা থেকে।
          </p>
        </div>
        {!canManage && (
          <Badge variant="outline" className="font-normal">
            ভিউ-অনলি (marketing.manage পারমিশন নেই)
          </Badge>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { key: "campaigns", label: "ক্যাম্পেইন / ফ্ল্যাশ সেল", icon: Megaphone },
          { key: "coupons", label: "কুপন কোড", icon: Tag },
          { key: "referral", label: "রেফারেল প্রোগ্রাম", icon: Gift },
        ].map((tab) => (
          <Button key={tab.key} variant={activeTab === tab.key ? "default" : "outline"} size="sm" asChild className="gap-1.5">
            <Link href={`/admin/marketing?tab=${tab.key}`}>
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </Link>
          </Button>
        ))}
      </div>

      {activeTab === "campaigns" && <CampaignsTab canManage={canManage} />}
      {activeTab === "coupons" && <CouponsTab canManage={canManage} />}
      {activeTab === "referral" && <ReferralTab canManage={canManage} />}
    </div>
  );
}

/* ─────────────────────────────── tabs ─────────────────────────────── */

async function CampaignsTab({ canManage }: { canManage: boolean }) {
  const [{ configured, campaigns }, productOptions] = await Promise.all([
    getCampaigns(),
    getMarketingProductOptions(),
  ]);

  if (!configured) return <DbBanner />;

  return <CampaignManager campaigns={campaigns} productOptions={productOptions} canManage={canManage} />;
}

async function CouponsTab({ canManage }: { canManage: boolean }) {
  const { configured, coupons } = await getCoupons();
  if (!configured) return <DbBanner />;
  return <CouponManager coupons={coupons} canManage={canManage} />;
}

async function ReferralTab({ canManage }: { canManage: boolean }) {
  const [settings, logs] = await Promise.all([getReferralSettings(), getReferralLogs()]);

  if (!logs.configured) return <DbBanner />;

  const creditedTotal = logs.rows
    .filter((r) => r.status === "CREDITED")
    .reduce((sum, r) => sum + r.rewardAmount, 0);
  const pendingCount = logs.rows.filter((r) => r.status === "PENDING").length;

  return (
    <div className="space-y-4">
      <ReferralSettingsForm settings={settings} canManage={canManage} />

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="border-cream-200">
          <CardContent className="p-3">
            <p className="text-[11px] text-muted-foreground">মোট ক্রেডিটেড বোনাস</p>
            <p className="mt-1 text-lg font-bold text-forest-800">{formatBDT(creditedTotal)}</p>
          </CardContent>
        </Card>
        <Card className="border-cream-200">
          <CardContent className="p-3">
            <p className="text-[11px] text-muted-foreground">ডেলিভারির অপেক্ষমাণ</p>
            <p className="mt-1 text-lg font-bold text-gold-700">{pendingCount}টি</p>
          </CardContent>
        </Card>
        <Card className="border-cream-200">
          <CardContent className="p-3">
            <p className="text-[11px] text-muted-foreground">মোট রেফারেল রেকর্ড</p>
            <p className="mt-1 text-lg font-bold">{logs.rows.length}টি</p>
          </CardContent>
        </Card>
      </div>

      {/* ReferralLog table */}
      <Card className="border-cream-200">
        <CardContent className="p-0">
          {logs.rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              এখনো কোনো রেফারেল ব্যবহার হয়নি — গ্রাহকের রেফারেল কোড দিয়ে অর্ডার হলে এখানে দেখা যাবে।
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>অর্ডার</TableHead>
                    <TableHead>রেফারার</TableHead>
                    <TableHead>রেফারি</TableHead>
                    <TableHead>কোড</TableHead>
                    <TableHead className="text-right">বোনাস</TableHead>
                    <TableHead>স্ট্যাটাস</TableHead>
                    <TableHead className="hidden sm:table-cell">তারিখ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        {r.orderId ? (
                          <Link
                            href={`/admin/orders/${r.orderId}`}
                            className="font-mono text-[13px] font-bold text-forest-700 hover:underline"
                          >
                            {r.orderNumber ?? "—"}
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <p className="text-[13px]">{r.referrerName}</p>
                        <p className="text-[11px] text-muted-foreground" dir="ltr">{formatBDPhone(r.referrerPhone)}</p>
                      </TableCell>
                      <TableCell className="text-[13px]" dir="ltr">{formatBDPhone(r.refereePhone)}</TableCell>
                      <TableCell>
                        <span className="font-mono text-xs font-semibold text-forest-700">{r.referralCode}</span>
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        {r.status === "CREDITED" ? formatBDT(r.rewardAmount) : `প্রত্যাশিত ${formatBDT(r.rewardValue)}`}
                      </TableCell>
                      <TableCell>
                        <Badge variant={REFERRAL_LOG_STATUS[r.status]?.tone ?? "secondary"} className="font-normal">
                          {REFERRAL_LOG_STATUS[r.status]?.bn ?? r.status}
                        </Badge>
                        {r.creditedAt && (
                          <p className="mt-0.5 text-[10px] text-muted-foreground">{formatDateTime(r.creditedAt)}</p>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                        {formatDateTime(r.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DbBanner() {
  return (
    <div className="rounded-xl border border-gold-200 bg-gold-50 p-6 text-sm text-gold-900">
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4" />
        ডেটাবেজ কনফিগার করা হয়নি
      </p>
      <p className="mt-1">
        <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">.env.local</code> এ
        <code className="mx-1 rounded bg-gold-100 px-1.5 py-0.5">DATABASE_URL</code> সেট করে seed চালান।
      </p>
    </div>
  );
}
