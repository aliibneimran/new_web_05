import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Database,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Leaf,
  PackageCheck,
} from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_NAME } from "@/lib/constants";

const PHASE_ONE_COMPLETED = [
  { icon: Database, title: "Prisma Schema (২৬ মডেল)", desc: "PostgreSQL/Supabase সম্পূর্ণ নরমালাইজড ডেটাবেজ স্কিমা" },
  { icon: ShieldCheck, title: "RBAC + Supabase Auth", desc: "Role/Permission গার্ড, অ্যাডমিন ও কাস্টমার লগইন ফ্লো" },
  { icon: PackageCheck, title: "Seed System", desc: "সুপার অ্যাডমিন, ক্যাটাগরি, ভ্যারিয়েন্টসহ স্যাম্পল পণ্য" },
  { icon: Truck, title: "Delivery Zones", desc: "ঢাকার ভিতরে ৳৬০ · পাশে ৳৮০ · বাইরে ৳১২০ কনফিগার" },
];

const UPCOMING = ["স্টোরফ্রন্ট ও প্রোডাক্ট পেজ", "ইনস্ট্যান্ট চেকআউট + কার্ট ড্রয়ার", "অ্যাডমিন ড্যাশবোর্ড ও POS", "মার্কেটিং ইঞ্জিন ও কুরিয়ার API"];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Announcement strip */}
      <div className="bg-forest-800 px-4 py-2 text-center text-xs font-medium text-cream-100 sm:text-sm">
        <span className="inline-flex items-center gap-2">
          <Leaf className="h-3.5 w-3.5 text-gold-300" />
          ১০০% খাঁটি পণ্য · ১,৫০০৳+ অর্ডারে ফ্রি ডেলিভারি · সারা দেশে ক্যাশ অন ডেলিভারি
        </span>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-cream-200/80 bg-background/90 backdrop-blur">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          <nav className="flex items-center gap-2 sm:gap-3">
            <Badge variant="warning" className="hidden sm:inline-flex">Phase 1 · Foundation</Badge>
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-sm font-medium shadow-sm hover:bg-accent"
            >
              কাস্টমার লগইন
            </Link>
            <Link
              href="/admin/login"
              className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-forest-800"
            >
              অ্যাডমিন
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-hero-warm border-b border-cream-200/70">
          <div className="container flex flex-col items-center gap-6 py-16 text-center sm:py-24">
            <Badge variant="success" className="px-4 py-1.5 text-sm">
              <Leaf className="h-4 w-4" />
              খাঁটি বাজার — অর্গানিক আর্টিজানাল ফুড প্ল্যাটফর্ম
            </Badge>
            <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              খেজুরের গুড়, খাঁটি মধু ও ঘানি ঘি <span className="text-gradient-forest">ই-কমার্স প্ল্যাটফর্ম</span>
            </h1>
            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
              Next.js 15 + Supabase + Prisma ভিত্তিক সম্পূর্ণ ফুল-স্ট্যাক সমাধান — ইনস্ট্যান্ট চেকআউট,
              POS, রেফারেল ইঞ্জিন ও মেটা কনভার্সন ট্র্যাকিংসহ।
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/admin/login"
                className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-forest-800"
              >
                অ্যাডমিন প্যানেল দেখুন
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center gap-2 rounded-md border border-input bg-card px-5 text-sm font-semibold shadow-sm transition-colors hover:bg-accent"
              >
                <ShoppingBag className="h-4 w-4" />
                কাস্টমার লগইন
              </Link>
            </div>
          </div>
        </section>

        {/* Phase 1 status */}
        <section className="container py-14 sm:py-16">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-bold sm:text-3xl">Phase 1 — Core Setup সম্পন্ন</h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              ফাউন্ডেশন, ডেটাবেজ স্কিমা, RBAC অথেনটিকেশন ও সিড সিস্টেম রেডি
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PHASE_ONE_COMPLETED.map((item) => (
              <Card key={item.title} className="border-cream-200">
                <CardHeader className="pb-3">
                  <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-forest-100 text-forest-700">
                    <item.icon className="h-5 w-5" />
                  </span>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-forest-600" />
                    {item.title}
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed">{item.desc}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>

          <Card className="mt-8 border-dashed border-cream-300 bg-cream-50/60">
            <CardHeader>
              <CardTitle className="text-lg">পরবর্তী ফেজসমূহ (Roadmap)</CardTitle>
              <CardDescription>নিচের মডিউলগুলো পরবর্তী ধাপে বিল্ড হবে</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {UPCOMING.map((item, i) => (
                <Badge key={item} variant="outline" className="px-3 py-1.5 text-sm font-medium">
                  <span className="mr-1 text-muted-foreground">{i + 2}.</span> {item}
                </Badge>
              ))}
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-cream-200 bg-cream-50">
        <div className="container flex flex-col items-center justify-between gap-3 py-6 text-sm text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} {APP_NAME} — সব অধিকার সংরক্ষিত</p>
          <p className="inline-flex items-center gap-1.5">
            Powered by
            <span className="font-semibold text-forest-700">Next.js · Supabase · Prisma</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
