import type { Metadata, Viewport } from "next";
import { Hind_Siliguri } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { APP_NAME, APP_NAME_EN } from "@/lib/constants";
import "./globals.css";

/**
 * Bangla + Latin typography — Hind Siliguri covers both beautifully.
 * Variable font token consumed by Tailwind (`font-sans`).
 */
const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-bengali",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} | ${APP_NAME_EN}`,
    template: `%s | ${APP_NAME}`,
  },
  description:
    "১০০% খাঁটি খেজুরের গুড়, সুন্দরবনের মধু, ঘানি ঘি ও অর্গানিক পণ্য — সারা বাংলাদেশে হোম ডেলিভারি। ক্যাশ অন ডেলিভারি সুবিধা।",
  keywords: [
    "খেজুরের গুড়",
    "পাটালি গুড়",
    "নলেন গুড়",
    "খাঁটি মধু",
    "সুন্দরবনের মধু",
    "গরুর ঘি",
    "অর্গানিক পণ্য",
    "khejur gur",
    "date palm jaggery",
    "organic food bangladesh",
  ],
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  openGraph: {
    type: "website",
    locale: "bn_BD",
    siteName: APP_NAME,
  },
};

export const viewport: Viewport = {
  themeColor: "#2a593d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="bn" className={hindSiliguri.variable} suppressHydrationWarning>
      <body className="min-h-screen flex flex-col">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
