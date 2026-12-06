"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ClipboardList,
  Heart,
  Loader2,
  Menu,
  PackageSearch,
  Phone,
  Search,
  ShoppingBag,
  Store,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/shared/logo";
import { ProductImage } from "@/components/storefront/product-image";
import { useCartStore } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/store/hooks";
import { formatBDT } from "@/lib/format";
import type { StoreCategory } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

/**
 * Storefront header — announcement bar, sticky nav, live debounced product
 * search (desktop dropdown + mobile sheet), wishlist badge and cart drawer
 * trigger with live badge count.
 */

interface SearchResult {
  id: string;
  slug: string;
  nameBn: string;
  categoryName: string;
  regularPrice: number;
  salePrice: number | null;
  imageUrl: string | null;
  totalStock: number;
}

interface SiteHeaderProps {
  categories: StoreCategory[];
  announcementText: string;
  hotline: string;
}

export function SiteHeader({ categories, announcementText, hotline }: SiteHeaderProps) {
  const router = useRouter();
  const mounted = useMounted();

  const cartCount = useCartStore((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  const openCart = useCartStore((s) => s.openCart);
  const wishlistCount = useWishlistStore((s) => s.items.length);

  /* search state */
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runSearch = useCallback((q: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&limit=6`);
        const data = (await res.json()) as { products: SearchResult[] };
        setResults(data.products ?? []);
        setSearchOpen(true);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const submitSearch = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setSearchOpen(false);
    setMobileSearchOpen(false);
    router.push(`/shop?q=${encodeURIComponent(trimmed)}`);
  };

  const searchField = (
    <div className="relative w-full" ref={searchBoxRef}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          runSearch(e.target.value);
        }}
        onFocus={() => results.length > 0 && setSearchOpen(true)}
        onKeyDown={(e) => e.key === "Enter" && submitSearch(query)}
        placeholder="গুড়, মধু, ঘি খুঁজুন..."
        aria-label="পণ্য খুঁজুন"
        className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-9 text-sm shadow-sm outline-none transition focus:border-forest-500 focus:ring-1 focus:ring-forest-500"
      />
      {searching && (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      )}

      {/* live results dropdown */}
      {searchOpen && (query.trim().length >= 2) && (
        <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-lg border border-cream-200 bg-card shadow-lifted">
          {results.length === 0 ? (
            <p className="px-4 py-5 text-center text-sm text-muted-foreground">
              {searching ? "খোঁজা হচ্ছে..." : `“${query}” এর জন্য কিছু পাওয়া যায়নি`}
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {results.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/product/${p.slug}`}
                    onClick={() => {
                      setSearchOpen(false);
                      setMobileSearchOpen(false);
                      setQuery("");
                    }}
                    className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-cream-100"
                  >
                    <ProductImage src={p.imageUrl} alt={p.nameBn} seed={p.id} className="h-11 w-11 shrink-0 rounded-md" iconClassName="h-4 w-4" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{p.nameBn}</p>
                      <p className="text-[11px] text-muted-foreground">{p.categoryName}</p>
                    </div>
                    <span className="text-sm font-bold text-forest-800">
                      {formatBDT(p.salePrice && p.salePrice > 0 ? p.salePrice : p.regularPrice)}
                    </span>
                  </Link>
                </li>
              ))}
              <li className="border-t border-cream-200">
                <button
                  type="button"
                  onClick={() => submitSearch(query)}
                  className="w-full px-4 py-2.5 text-center text-sm font-semibold text-forest-700 hover:bg-cream-100"
                >
                  “{query}” এর সব ফলাফল দেখুন →
                </button>
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );

  const navLinkClass =
    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-semibold text-foreground/80 transition-colors hover:bg-cream-100 hover:text-forest-800";

  return (
    <header className="sticky top-0 z-50">
      {/* announcement bar */}
      <div className="bg-forest-800 px-4 py-1.5 text-center text-xs font-medium text-cream-100">
        {announcementText}
      </div>

      {/* main bar */}
      <div className="border-b border-cream-200/80 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="container flex h-16 items-center gap-3">
          {/* mobile menu */}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="মেনু">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 overflow-y-auto">
              <SheetHeader className="pb-2">
                <SheetTitle>
                  <Logo size="sm" />
                </SheetTitle>
              </SheetHeader>
              {/* mobile search */}
              <div className="px-4 pb-3">
                {mobileSearchOpen ? (
                  <div className="flex items-center gap-2">
                    {searchField}
                    <Button variant="ghost" size="icon" onClick={() => setMobileSearchOpen(false)} aria-label="বন্ধ করুন">
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" className="w-full justify-start gap-2 text-muted-foreground" onClick={() => setMobileSearchOpen(true)}>
                    <Search className="h-4 w-4" />
                    গুড়, মধু, ঘি খুঁজুন...
                  </Button>
                )}
              </div>
              <nav className="flex flex-col gap-1 px-2 pb-6">
                <Link href="/" className={navLinkClass}>
                  <Store className="h-4 w-4" /> হোম
                </Link>
                <Link href="/shop" className={navLinkClass}>
                  <ShoppingBag className="h-4 w-4" /> সব পণ্য
                </Link>
                {categories.map((cat) => (
                  <Link key={cat.id} href={`/category/${cat.slug}`} className={navLinkClass}>
                    {cat.nameBn}
                    {cat.children.length > 0 && (
                      <span className="ml-1 text-xs text-muted-foreground">({cat.children.map((c) => c.nameBn).join(", ")})</span>
                    )}
                  </Link>
                ))}
                <div className="my-2 border-t border-cream-200" />
                <Link href="/track-order" className={navLinkClass}>
                  <PackageSearch className="h-4 w-4" /> অর্ডার ট্র্যাক
                </Link>
                <Link href="/my-orders" className={navLinkClass}>
                  <ClipboardList className="h-4 w-4" /> আমার অর্ডার
                </Link>
                <a href={`tel:${hotline}`} className={navLinkClass}>
                  <Phone className="h-4 w-4" /> কল করুন {hotline}
                </a>
              </nav>
            </SheetContent>
          </Sheet>

          <Link href="/" aria-label="খাঁটি বাজার হোম">
            <Logo size="sm" showEnglish={false} />
          </Link>

          {/* desktop nav */}
          <nav className="ml-2 hidden items-center gap-0.5 lg:flex">
            <Link href="/" className={navLinkClass}>হোম</Link>
            <Link href="/shop" className={navLinkClass}>সব পণ্য</Link>
            <div className="group relative">
              <button type="button" className={cn(navLinkClass, "gap-1")}>
                ক্যাটাগরি
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <div className="invisible absolute left-0 top-full w-64 rounded-lg border border-cream-200 bg-card p-2 opacity-0 shadow-lifted transition-all group-hover:visible group-hover:opacity-100">
                {categories.map((cat) => (
                  <div key={cat.id}>
                    <Link
                      href={`/category/${cat.slug}`}
                      className="block rounded-md px-3 py-2 text-sm font-semibold hover:bg-cream-100"
                    >
                      {cat.nameBn}
                    </Link>
                    {cat.children.map((child) => (
                      <Link
                        key={child.id}
                        href={`/category/${child.slug}`}
                        className="block rounded-md px-6 py-1.5 text-xs text-muted-foreground hover:bg-cream-100 hover:text-foreground"
                      >
                        — {child.nameBn}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <Link href="/track-order" className={navLinkClass}>অর্ডার ট্র্যাক</Link>
            <Link href="/my-orders" className={navLinkClass}>আমার অর্ডার</Link>
          </nav>

          {/* desktop search */}
          <div className="mx-auto hidden w-full max-w-md md:block lg:ml-4 lg:mr-0">{searchField}</div>

          {/* actions */}
          <div className="ml-auto flex items-center gap-1 lg:ml-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileSearchOpen(true)}
              aria-label="খুঁজুন"
            >
              <Search className="h-5 w-5" />
            </Button>

            <Link
              href="/wishlist"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground/80 transition-colors hover:bg-cream-100 hover:text-forest-800"
              aria-label="উইশলিস্ট"
            >
              <Heart className="h-5 w-5" />
              {mounted && wishlistCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-terracotta-600 px-1 text-[10px] font-bold text-white">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => openCart("cart")}
              aria-label={`কার্ট (${cartCount} পিস)`}
            >
              <ShoppingBag className="h-5 w-5" />
              {mounted && cartCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-forest-700 px-1 text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* mobile inline search panel */}
      {mobileSearchOpen && (
        <div className="border-b border-cream-200 bg-background p-3 md:hidden">
          {searchField}
        </div>
      )}
    </header>
  );
}
