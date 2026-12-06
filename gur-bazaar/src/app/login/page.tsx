import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Truck, BadgePercent } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { CustomerAuthForm } from "@/components/auth/customer-auth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "কাস্টমার লগইন",
  description: "খাঁটি বাজার কাস্টমার অ্যাকাউন্টে লগইন করুন — অর্ডার হিস্ট্রি, রেফারেল ব্যালেন্স ও উইশলিস্ট।",
};

const PERKS = [
  { icon: Truck, text: "অর্ডার ট্র্যাকিং ও ইনভয়েস ডাউনলোড" },
  { icon: BadgePercent, text: "রেফারেল রিওয়ার্ড ব্যালেন্স জমা ও রিডিম" },
  { icon: ShieldCheck, text: "উইশলিস্ট সব ডিভাইসে সিঙ্কড" },
];

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-hero-warm">
      <header className="container flex h-16 items-center justify-between">
        <Link href="/" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          হোমে ফিরে যান
        </Link>
      </header>

      <main className="container flex flex-1 items-center justify-center py-10">
        <div className="grid w-full max-w-4xl gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          {/* Brand side */}
          <div className="hidden lg:block">
            <h1 className="text-3xl font-bold leading-snug">
              স্বাগতম <span className="text-gradient-forest">খাঁটি বাজারে</span>
            </h1>
            <p className="mt-3 text-muted-foreground">
              লগইন করে আপনার অর্ডার হিস্ট্রি, ইউনিক রেফারেল কোড ও রিওয়ার্ড ব্যালেন্স দেখুন।
            </p>
            <ul className="mt-6 space-y-4">
              {PERKS.map((perk) => (
                <li key={perk.text} className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-forest-100 text-forest-700">
                    <perk.icon className="h-5 w-5" />
                  </span>
                  <span className="text-sm text-foreground/80">{perk.text}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Form side */}
          <Card className="shadow-lifted">
            <CardHeader className="pb-2">
              <CardTitle className="text-xl">কাস্টমার লগইন / রেজিস্টার</CardTitle>
              <CardDescription>ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন</CardDescription>
            </CardHeader>
            <CardContent>
              <CustomerAuthForm />
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
