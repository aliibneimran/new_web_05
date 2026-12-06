import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";

import { Logo } from "@/components/shared/logo";
import { Separator } from "@/components/ui/separator";
import { formatBDT } from "@/lib/format";
import type { StoreCategory, StorePaymentMethod } from "@/lib/storefront/types";
import type { PublicSettings } from "@/lib/storefront/settings";

/**
 * Storefront footer — brand story, quick links, category links, contact
 * (hotline / WhatsApp / email), payment method badges and legal strip.
 */

const SOCIAL_ICONS: Record<string, React.ReactNode> = {
  Facebook: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5h1.65V3.6c-.3-.04-1.3-.13-2.45-.13-2.4 0-4.05 1.47-4.05 4.15v2.28H7.5V13h2.7v8h3.3z" />
    </svg>
  ),
  Instagram: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={1.8} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1.1" className="fill-current stroke-none" />
    </svg>
  ),
  YouTube: (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z" />
    </svg>
  ),
};

interface SiteFooterProps {
  settings: PublicSettings;
  categories: StoreCategory[];
  paymentMethods: StorePaymentMethod[];
}

const QUICK_LINKS = [
  { href: "/shop", label: "সব পণ্য" },
  { href: "/wishlist", label: "উইশলিস্ট" },
  { href: "/track-order", label: "অর্ডার ট্র্যাকিং" },
  { href: "/my-orders", label: "আমার অর্ডার ও রেফারেল" },
  { href: "/login", label: "কাস্টমার লগইন" },
];

export function SiteFooter({ settings, categories, paymentMethods }: SiteFooterProps) {
  const whatsappLink = `https://wa.me/${settings.whatsappNumber.replace(/^\+/, "")}`;

  return (
    <footer className="border-t border-forest-900/20 bg-forest-950 text-cream-200">
      <div className="container grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-4">
        {/* brand */}
        <div className="space-y-4">
          <Logo variant="light" />
          <p className="text-sm leading-relaxed text-cream-300/90">{settings.tagline}</p>
          <div className="flex items-center gap-2">
            {settings.socialFacebook && (
              <a
                href={settings.socialFacebook}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-900 transition-colors hover:bg-forest-700"
              >
                {SOCIAL_ICONS.Facebook}
              </a>
            )}
            {settings.socialInstagram && (
              <a
                href={settings.socialInstagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-900 transition-colors hover:bg-forest-700"
              >
                {SOCIAL_ICONS.Instagram}
              </a>
            )}
            {settings.socialYoutube && (
              <a
                href={settings.socialYoutube}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-900 transition-colors hover:bg-forest-700"
              >
                {SOCIAL_ICONS.YouTube}
              </a>
            )}
          </div>
        </div>

        {/* quick links */}
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-gold-300">কুইক লিংক</h3>
          <ul className="space-y-2.5 text-sm">
            {QUICK_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-cream-200/90 transition-colors hover:text-gold-300">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* categories */}
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-gold-300">ক্যাটাগরি</h3>
          <ul className="space-y-2.5 text-sm">
            {categories.map((cat) => (
              <li key={cat.id}>
                <Link href={`/category/${cat.slug}`} className="text-cream-200/90 transition-colors hover:text-gold-300">
                  {cat.nameBn}
                </Link>
                {cat.children.length > 0 && (
                  <ul className="mt-1.5 space-y-1.5 pl-4">
                    {cat.children.slice(0, 3).map((child) => (
                      <li key={child.id}>
                        <Link href={`/category/${child.slug}`} className="text-xs text-cream-300/70 transition-colors hover:text-gold-300">
                          — {child.nameBn}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* contact */}
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-gold-300">যোগাযোগ</h3>
          <ul className="space-y-3 text-sm">
            <li>
              <a href={`tel:${settings.hotline}`} className="flex items-center gap-2.5 text-cream-200/90 hover:text-gold-300">
                <Phone className="h-4 w-4 shrink-0 text-gold-400" />
                হটলাইন: <strong>{settings.hotline}</strong>
              </a>
            </li>
            <li>
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 text-cream-200/90 hover:text-gold-300"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-gold-400" aria-hidden>
                  <path d="M12.04 2C6.58 2 2.19 6.39 2.19 11.85c0 1.74.46 3.45 1.32 4.95L2 22l5.34-1.4c1.45.79 3.08 1.21 4.7 1.21 5.46 0 9.85-4.39 9.85-9.85S17.5 2 12.04 2m0 1.7c4.54 0 8.15 3.61 8.15 8.15s-3.61 8.15-8.15 8.15c-1.45 0-2.87-.39-4.11-1.12l-.29-.17-3.05.8.81-2.98-.19-.31a8.06 8.06 0 0 1-1.24-4.37c0-4.54 3.61-8.15 8.07-8.15m-3.73 4.13c-.17 0-.44.06-.67.31-.23.25-.9.88-.9 2.14s.92 2.48 1.05 2.65c.12.17 1.8 2.85 4.42 3.88 2.17.85 2.61.68 3.08.63.46-.04 1.5-.61 1.72-1.21.21-.6.21-1.11.15-1.21-.06-.11-.23-.17-.48-.29-.25-.13-1.5-.74-1.73-.82-.23-.09-.4-.13-.56.12-.17.25-.65.82-.79.99-.15.17-.29.19-.54.06-.25-.12-1.06-.39-2.02-1.24-.74-.66-1.24-1.47-1.39-1.72-.14-.25-.02-.39.11-.52.11-.11.25-.29.37-.44.12-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.12-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.42z" />
                </svg>
                WhatsApp: {settings.hotline}
              </a>
            </li>
            <li>
              <a href={`mailto:${settings.supportEmail}`} className="flex items-center gap-2.5 text-cream-200/90 hover:text-gold-300">
                <Mail className="h-4 w-4 shrink-0 text-gold-400" />
                {settings.supportEmail}
              </a>
            </li>
            <li className="flex items-start gap-2.5 text-cream-200/90">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
              {settings.address}
            </li>
          </ul>
        </div>
      </div>

      <Separator className="bg-forest-900" />

      <div className="container flex flex-col items-center justify-between gap-3 py-5 text-xs text-cream-300/80 sm:flex-row">
        <p>© {new Date().getFullYear()} {settings.brandName} ({settings.brandNameEn}) — সব অধিকার সংরক্ষিত</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="mr-1 font-medium">পেমেন্ট:</span>
          {paymentMethods.map((m) => (
            <span key={m.id} className="rounded-md border border-forest-800 bg-forest-900 px-2 py-1 font-semibold">
              {m.nameBn ?? m.name}
            </span>
          ))}
          <span className="rounded-md border border-forest-800 bg-forest-900 px-2 py-1 font-semibold">
            {formatBDT(settings.freeDeliveryThreshold)}+ ফ্রি ডেলিভারি
          </span>
        </div>
      </div>
    </footer>
  );
}
