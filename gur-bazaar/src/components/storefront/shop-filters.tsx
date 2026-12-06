"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Filter, RotateCcw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { formatBDT } from "@/lib/format";
import type { ShopFacets } from "@/lib/storefront/queries";
import { cn } from "@/lib/utils";

/**
 * URL-synced shop filters — category, brand, price range and attribute values
 * (e.g. weight) live in the querystring, so every filter state is shareable
 * and works with browser back/forward. Used on /shop and /category/[slug].
 */

const KNOWN_KEYS = ["q", "category", "brand", "min", "max", "sort", "page"] as const;

interface ShopFiltersProps {
  facets: ShopFacets;
  /** when set (category page) the category section is hidden */
  lockedCategory?: string;
}

export function ShopFilters({ facets, lockedCategory }: ShopFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentCategory = searchParams.get("category") ?? lockedCategory ?? "";
  const currentBrand = searchParams.get("brand") ?? "";
  const currentMin = searchParams.get("min") ?? "";
  const currentMax = searchParams.get("max") ?? "";

  const [minInput, setMinInput] = useState(currentMin);
  const [maxInput, setMaxInput] = useState(currentMax);
  const [mobileOpen, setMobileOpen] = useState(false);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }
      params.delete("page"); // filter change resets pagination
      const base = lockedCategory ? `/category/${lockedCategory}` : "/shop";
      router.push(`${base}?${params.toString()}`, { scroll: false });
    },
    [router, searchParams, lockedCategory]
  );

  /* attribute selections: attr-<slug>=value1,value2 */
  const selectedAttributes = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const [key, value] of searchParams.entries()) {
      if (key.startsWith("attr-")) {
        map.set(key, value.split(",").filter(Boolean));
      }
    }
    return map;
  }, [searchParams]);

  const toggleAttribute = (slug: string, value: string) => {
    const key = `attr-${slug}`;
    const values = selectedAttributes.get(key) ?? [];
    const next = values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
    updateParams({ [key]: next.length > 0 ? next.join(",") : null });
  };

  const toggleCategory = (slug: string) => {
    updateParams({ category: currentCategory === slug ? null : slug });
  };

  const toggleBrand = (slug: string) => {
    updateParams({ brand: currentBrand === slug ? null : slug });
  };

  const applyPrice = () => {
    updateParams({ min: minInput || null, max: maxInput || null });
  };

  const activeFilterCount =
    (currentBrand ? 1 : 0) +
    (currentMin || currentMax ? 1 : 0) +
    Array.from(selectedAttributes.values()).reduce((n, v) => n + v.length, 0) +
    (!lockedCategory && currentCategory ? 1 : 0);

  const hasActive = activeFilterCount > 0 || Boolean(searchParams.get("q"));

  const panel = (
    <div className="space-y-5">
      {/* categories (hidden when locked to a category page) */}
      {!lockedCategory && (
        <div>
          <h3 className="mb-2.5 text-sm font-bold">ক্যাটাগরি</h3>
          <ul className="space-y-1">
            {facets.categories.map((cat) => (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.slug)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                    currentCategory === cat.slug
                      ? "bg-forest-100 font-bold text-forest-800"
                      : "hover:bg-cream-100"
                  )}
                >
                  {cat.nameBn}
                </button>
                {cat.children.length > 0 && (
                  <ul className="ml-3 mt-0.5 space-y-0.5 border-l border-cream-200 pl-2">
                    {cat.children.map((child) => (
                      <li key={child.id}>
                        <button
                          type="button"
                          onClick={() => toggleCategory(child.slug)}
                          className={cn(
                            "w-full rounded-md px-2 py-1 text-left text-xs transition-colors",
                            currentCategory === child.slug
                              ? "bg-forest-100 font-bold text-forest-800"
                              : "text-muted-foreground hover:bg-cream-100 hover:text-foreground"
                          )}
                        >
                          {child.nameBn}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* brands */}
      <div>
        <h3 className="mb-2.5 text-sm font-bold">ব্র্যান্ড</h3>
        <ul className="space-y-1">
          {facets.brands.map((brand) => (
            <li key={brand.id}>
              <button
                type="button"
                onClick={() => toggleBrand(brand.slug)}
                className={cn(
                  "w-full rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                  currentBrand === brand.slug
                    ? "bg-forest-100 font-bold text-forest-800"
                    : "hover:bg-cream-100"
                )}
              >
                {brand.nameBn ?? brand.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* price range */}
      <div>
        <h3 className="mb-2.5 text-sm font-bold">মূল্য পরিসর</h3>
        <p className="mb-2 text-xs text-muted-foreground">
          {formatBDT(facets.priceMin)} — {formatBDT(facets.priceMax)}
        </p>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            inputMode="numeric"
            placeholder="সর্বনিম্ন"
            value={minInput}
            onChange={(e) => setMinInput(e.target.value)}
            className="no-spinner h-9"
            aria-label="সর্বনিম্ন মূল্য"
          />
          <span className="text-muted-foreground">—</span>
          <Input
            type="number"
            inputMode="numeric"
            placeholder="সর্বোচ্চ"
            value={maxInput}
            onChange={(e) => setMaxInput(e.target.value)}
            className="no-spinner h-9"
            aria-label="সর্বোচ্চ মূল্য"
          />
        </div>
        <Button size="sm" variant="outline" className="mt-2 w-full" onClick={applyPrice}>
          প্রয়োগ করুন
        </Button>
      </div>

      {/* attributes */}
      {facets.attributeGroups.map((group) => (
        <div key={group.slug}>
          <h3 className="mb-2.5 text-sm font-bold">{group.nameBn ?? group.name}</h3>
          <ul className="space-y-1.5">
            {group.values.map((value) => {
              const key = `attr-${group.slug}`;
              const checked = (selectedAttributes.get(key) ?? []).includes(value.value);
              return (
                <li key={value.value}>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleAttribute(group.slug, value.value)}
                      id={`attr-${group.slug}-${value.value}`}
                    />
                    <span className={cn(checked && "font-semibold text-forest-800")}>
                      {value.valueBn ?? value.value}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {/* clear all */}
      {hasActive && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full gap-1.5 text-destructive hover:text-destructive"
          onClick={() => {
            const params = new URLSearchParams();
            const q = searchParams.get("q");
            if (q) params.set("q", q);
            setMinInput("");
            setMaxInput("");
            router.push(`/shop?${params.toString()}`, { scroll: false });
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          সব ফিল্টার মুছুন
        </Button>
      )}
    </div>
  );

  return (
    <>
      {/* desktop sidebar */}
      <aside className="hidden lg:block">
        <div className="sticky top-32 rounded-xl border border-cream-200 bg-card p-4 shadow-soft">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold">
              <Filter className="h-4 w-4 text-terracotta-600" />
              ফিল্টার
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-terracotta-600 px-1.5 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </h2>
          </div>
          {panel}
        </div>
      </aside>

      {/* mobile filter sheet */}
      <div className="lg:hidden">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5">
              <Filter className="h-4 w-4" />
              ফিল্টার
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-terracotta-600 px-1.5 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-80 overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-1.5 text-base">
                <Filter className="h-4 w-4 text-terracotta-600" />
                ফিল্টার
              </SheetTitle>
              <SheetDescription className="text-xs">পছন্দমতো ফিল্টার করে খুঁজে নিন</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">{panel}</div>
          </SheetContent>
        </Sheet>
      </div>
    </>
  );
}

/** Sort dropdown — URL-synced (`?sort=`). */
export function ShopSortSelect({ lockedCategory }: { lockedCategory?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = searchParams.get("sort") ?? "new";

  const options: { value: string; label: string }[] = [
    { value: "new", label: "নতুন আগে" },
    { value: "popular", label: "জনপ্রিয়তা অনুযায়ী" },
    { value: "price-asc", label: "দাম: কম আগে" },
    { value: "price-desc", label: "দাম: বেশি আগে" },
    { value: "rating", label: "রেটিং অনুযায়ী" },
  ];

  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">সাজান:</span>
      <select
        value={current}
        onChange={(e) => {
          const params = new URLSearchParams(searchParams.toString());
          if (e.target.value === "new") params.delete("sort");
          else params.set("sort", e.target.value);
          params.delete("page");
          const base = lockedCategory ? `/category/${lockedCategory}` : "/shop";
          router.push(`${base}?${params.toString()}`, { scroll: false });
        }}
        className="h-9 rounded-md border border-input bg-card px-2.5 text-sm font-medium shadow-sm outline-none focus:border-forest-500"
        aria-label="সাজানোর নিয়ম"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Active filter chips row (shown above the grid). */
export function ActiveFilterChips({ lockedCategory }: { lockedCategory?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const chips: { key: string; label: string }[] = [];
  const q = searchParams.get("q");
  if (q) chips.push({ key: "q", label: `খোঁজা: ${q}` });
  const brand = searchParams.get("brand");
  if (brand) chips.push({ key: "brand", label: `ব্র্যান্ড: ${brand}` });
  const min = searchParams.get("min");
  const max = searchParams.get("max");
  if (min || max) chips.push({ key: "price", label: `মূল্য: ${min ?? "০"}৳ – ${max ?? "∞"}৳` });
  for (const [key, value] of searchParams.entries()) {
    if (key.startsWith("attr-")) {
      chips.push({ key, label: `${key.replace("attr-", "").replace("weight", "ওজন")}: ${value.split(",").join(", ")}` });
    }
  }

  if (chips.length === 0) return null;

  const removeChip = (key: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete(key);
    params.delete("page");
    const base = lockedCategory ? `/category/${lockedCategory}` : "/shop";
    router.push(`${base}?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => removeChip(chip.key)}
          className="inline-flex items-center gap-1 rounded-full border border-forest-200 bg-forest-50 px-3 py-1 text-xs font-semibold text-forest-800 hover:bg-forest-100"
        >
          {chip.label}
          <X className="h-3 w-3" />
        </button>
      ))}
    </div>
  );
}
