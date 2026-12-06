import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { AdminAuthForm } from "@/components/auth/admin-auth-form";
import { isPreviewAuthMode } from "@/lib/auth/rbac";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "অ্যাডমিন লগইন",
  description: "খাঁটি বাজার অ্যাডমিন প্যানেল — স্টাফ লগইন",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  const previewMode = isPreviewAuthMode();
  return (
    <div className="flex min-h-screen flex-col bg-forest-deep">
      <header className="container flex h-16 items-center justify-between">
        <Logo variant="light" />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-cream-300 hover:text-cream-50"
        >
          <ArrowLeft className="h-4 w-4" />
          স্টোরফ্রন্ট
        </Link>
      </header>

      <main className="container flex flex-1 items-center justify-center py-10">
        <Card className="w-full max-w-md shadow-lifted">
          <CardHeader className="pb-2 text-center">
            <CardTitle className="text-xl">অ্যাডমিন প্যানেল</CardTitle>
            <CardDescription>স্টাফ অ্যাকাউন্ট দিয়ে লগইন করুন</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <AdminAuthForm previewMode={previewMode} />
            </Suspense>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
