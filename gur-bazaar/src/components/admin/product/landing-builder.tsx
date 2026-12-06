"use client";

import { Plus, Trash2, X } from "lucide-react";

import { TRUST_POINT_ICONS, type LandingContent, type LandingFaq, type LandingHeroHighlight, type LandingTrustPoint } from "@/lib/landing-content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

/**
 * Landing Page Content Builder — structured JSON sections rendered on the
 * storefront product landing page. Every list is a dynamic form array with
 * add / remove / reorder.
 */

interface LandingBuilderProps {
  value: LandingContent;
  onChange: (value: LandingContent) => void;
  disabled?: boolean;
}

function ArrayToolbar({
  title,
  hint,
  count,
  max,
  onAdd,
  disabled,
}: {
  title: string;
  hint?: string;
  count: number;
  max: number;
  onAdd: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onAdd}
        disabled={disabled || count >= max}
      >
        <Plus className="h-3.5 w-3.5" />
        যোগ করুন
        <span className="text-[10px] text-muted-foreground">
          {count}/{max}
        </span>
      </Button>
    </div>
  );
}

function RemoveButton({ onClick, title = "মুছে ফেলুন", disabled }: { onClick: () => void; title?: string; disabled?: boolean }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="iconSm"
      className="shrink-0 border-terracotta-200 text-terracotta-700 hover:bg-terracotta-100"
      title={title}
      onClick={onClick}
      disabled={disabled}
    >
      <Trash2 className="h-3.5 w-3.5" />
    </Button>
  );
}

function swap<T>(arr: T[], i: number, j: number): T[] {
  if (j < 0 || j >= arr.length) return arr;
  const next = [...arr];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function LandingBuilder({ value, onChange, disabled }: LandingBuilderProps) {
  const set = (patch: Partial<LandingContent>) => onChange({ ...value, ...patch });

  /* ── Hero Highlights ── */
  const addHighlight = () => set({ heroHighlights: [...value.heroHighlights, { title: "", desc: "" }] });
  const updateHighlight = (i: number, patch: Partial<LandingHeroHighlight>) =>
    set({ heroHighlights: value.heroHighlights.map((h, idx) => (idx === i ? { ...h, ...patch } : h)) });
  const removeHighlight = (i: number) =>
    set({ heroHighlights: value.heroHighlights.filter((_, idx) => idx !== i) });

  /* ── Bullet benefits ── */
  const addBenefit = () => set({ bulletBenefits: [...value.bulletBenefits, ""] });
  const updateBenefit = (i: number, text: string) =>
    set({ bulletBenefits: value.bulletBenefits.map((b, idx) => (idx === i ? text : b)) });
  const removeBenefit = (i: number) =>
    set({ bulletBenefits: value.bulletBenefits.filter((_, idx) => idx !== i) });

  /* ── Production process ── */
  const addStep = () => set({ productionProcess: [...value.productionProcess, ""] });
  const updateStep = (i: number, text: string) =>
    set({ productionProcess: value.productionProcess.map((s, idx) => (idx === i ? text : s)) });
  const removeStep = (i: number) =>
    set({ productionProcess: value.productionProcess.filter((_, idx) => idx !== i) });

  /* ── Nutritional benefits ── */
  const addNutrition = () => set({ nutritionalBenefits: [...value.nutritionalBenefits, ""] });
  const updateNutrition = (i: number, text: string) =>
    set({ nutritionalBenefits: value.nutritionalBenefits.map((n, idx) => (idx === i ? text : n)) });
  const removeNutrition = (i: number) =>
    set({ nutritionalBenefits: value.nutritionalBenefits.filter((_, idx) => idx !== i) });

  /* ── Trust points ── */
  const addTrust = () =>
    set({ trustPoints: [...value.trustPoints, { icon: "shield-check", title: "", desc: "" }] });
  const updateTrust = (i: number, patch: Partial<LandingTrustPoint>) =>
    set({ trustPoints: value.trustPoints.map((t, idx) => (idx === i ? { ...t, ...patch } : t)) });
  const removeTrust = (i: number) =>
    set({ trustPoints: value.trustPoints.filter((_, idx) => idx !== i) });

  /* ── FAQs ── */
  const addFaq = () => set({ faqs: [...value.faqs, { q: "", a: "" }] });
  const updateFaq = (i: number, patch: Partial<LandingFaq>) =>
    set({ faqs: value.faqs.map((f, idx) => (idx === i ? { ...f, ...patch } : f)) });
  const removeFaq = (i: number) => set({ faqs: value.faqs.filter((_, idx) => idx !== i) });

  return (
    <div className="space-y-6">
      {/* 1. Hero highlights */}
      <div className="rounded-xl border border-cream-200 p-4">
        <ArrayToolbar
          title="হিরো হাইলাইটস"
          hint="ল্যান্ডিং পেজের উপরে ৩টি বড় বুলেট — যেমন: ভোরের তাজা রস"
          count={value.heroHighlights.length}
          max={6}
          onAdd={addHighlight}
          disabled={disabled}
        />
        <div className="mt-3 space-y-3">
          {value.heroHighlights.length === 0 && (
            <p className="rounded-lg border border-dashed border-cream-300 bg-cream-50/60 px-3 py-3 text-center text-xs text-muted-foreground">
              কোনো হাইলাইট যোগ করা হয়নি
            </p>
          )}
          {value.heroHighlights.map((highlight, i) => (
            <div key={i} className="rounded-lg border border-cream-100 bg-cream-50/60 p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">#{i + 1}</span>
                <Input
                  value={highlight.title}
                  onChange={(e) => updateHighlight(i, { title: e.target.value })}
                  placeholder="শিরোনাম (ভোরের তাজা রস)"
                  className="flex-1"
                  disabled={disabled}
                />
                <div className="flex gap-1">
                  <Button type="button" variant="outline" size="iconSm" title="উপরে" onClick={() => set({ heroHighlights: swap(value.heroHighlights, i, i - 1) })} disabled={disabled || i === 0}>
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="iconSm"
                    title="নিচে"
                    onClick={() => set({ heroHighlights: swap(value.heroHighlights, i, i + 1) })}
                    disabled={disabled || i === value.heroHighlights.length - 1}
                  >
                    ↓
                  </Button>
                  <RemoveButton onClick={() => removeHighlight(i)} disabled={disabled} />
                </div>
              </div>
              <Textarea
                rows={2}
                value={highlight.desc}
                onChange={(e) => updateHighlight(i, { desc: e.target.value })}
                placeholder="বিবরণ (প্রতিদিন ভোর ৪টায় সংগৃহীত...)"
                className="mt-2"
                disabled={disabled}
              />
            </div>
          ))}
        </div>
      </div>

      {/* 2. Bullet benefits */}
      <div className="rounded-xl border border-cream-200 p-4">
        <ArrayToolbar
          title="পণ্যের উপকারিতা (বুলেট লিস্ট)"
          hint="যেমন: ১০০% খাঁটি — ভেজাল মুক্ত"
          count={value.bulletBenefits.length}
          max={12}
          onAdd={addBenefit}
          disabled={disabled}
        />
        <div className="mt-3 space-y-2">
          {value.bulletBenefits.map((benefit, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-100 text-[11px] font-bold text-forest-700">
                {i + 1}
              </span>
              <Input
                value={benefit}
                onChange={(e) => updateBenefit(i, e.target.value)}
                placeholder="উপকারিতা লিখুন..."
                className="flex-1"
                disabled={disabled}
              />
              <RemoveButton onClick={() => removeBenefit(i)} disabled={disabled} />
            </div>
          ))}
        </div>
      </div>

      {/* 3. Purity / process steps */}
      <div className="rounded-xl border border-cream-200 p-4">
        <ArrayToolbar
          title="খাঁটিত্ব / প্রসেস স্টেপ"
          hint="পিওরিটি প্রসেস — রস সংগ্রহ → ছাঁকা → কষা → প্যাকেজিং"
          count={value.productionProcess.length}
          max={10}
          onAdd={addStep}
          disabled={disabled}
        />
        <div className="mt-3 space-y-2">
          {value.productionProcess.map((step, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gold-100 text-[11px] font-bold text-gold-800">
                {i + 1}
              </span>
              <Input
                value={step}
                onChange={(e) => updateStep(i, e.target.value)}
                placeholder="প্রসেস স্টেপ লিখুন..."
                className="flex-1"
                disabled={disabled}
              />
              <RemoveButton onClick={() => removeStep(i)} disabled={disabled} />
            </div>
          ))}
        </div>
      </div>

      {/* 4. Trust points */}
      <div className="rounded-xl border border-cream-200 p-4">
        <ArrayToolbar
          title="ট্রাস্ট পয়েন্ট"
          hint="আইকনসহ আস্থার ব্যাজ — পিওরিটি গ্যারান্টি, দ্রুত ডেলিভারি, COD"
          count={value.trustPoints.length}
          max={6}
          onAdd={addTrust}
          disabled={disabled}
        />
        <div className="mt-3 space-y-3">
          {value.trustPoints.map((trust, i) => (
            <div key={i} className="grid gap-2 rounded-lg border border-cream-100 bg-cream-50/60 p-3 sm:grid-cols-[140px_1fr]">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">আইকন</Label>
                <Select value={trust.icon} onValueChange={(v) => updateTrust(i, { icon: v })} disabled={disabled}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TRUST_POINT_ICONS.map((icon) => (
                      <SelectItem key={icon} value={icon}>
                        {icon}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Input
                    value={trust.title}
                    onChange={(e) => updateTrust(i, { title: e.target.value })}
                    placeholder="শিরোনাম (১০০% পিওরিটি গ্যারান্টি)"
                    className="flex-1"
                    disabled={disabled}
                  />
                  <RemoveButton onClick={() => removeTrust(i)} disabled={disabled} />
                </div>
                <Input
                  value={trust.desc}
                  onChange={(e) => updateTrust(i, { desc: e.target.value })}
                  placeholder="সংক্ষিপ্ত বিবরণ"
                  disabled={disabled}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Nutritional benefits */}
      <div className="rounded-xl border border-cream-200 p-4">
        <ArrayToolbar
          title="পুষ্টিগুণ"
          hint="যেমন: প্রাকৃতিক আয়রন ও খনিজের ভালো উৎস"
          count={value.nutritionalBenefits.length}
          max={10}
          onAdd={addNutrition}
          disabled={disabled}
        />
        <div className="mt-3 space-y-2">
          {value.nutritionalBenefits.map((benefit, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-terracotta-100 text-[11px] font-bold text-terracotta-700">
                ✓
              </span>
              <Input
                value={benefit}
                onChange={(e) => updateNutrition(i, e.target.value)}
                placeholder="পুষ্টিগুণ লিখুন..."
                className="flex-1"
                disabled={disabled}
              />
              <RemoveButton onClick={() => removeNutrition(i)} disabled={disabled} />
            </div>
          ))}
        </div>
      </div>

      {/* 6. Video URL */}
      <div className="rounded-xl border border-cream-200 p-4">
        <div>
          <p className="text-sm font-semibold">ভিডিও এমবেড (YouTube / Facebook)</p>
          <p className="text-xs text-muted-foreground">
            ভিডিও লিংক দিলে ল্যান্ডিং পেজে এমবেড প্লেয়ার দেখানো হবে — যেমন https://www.youtube.com/watch?v=...
          </p>
        </div>
        <div className="relative mt-3">
          <Input
            dir="ltr"
            value={value.videoUrl ?? ""}
            onChange={(e) => set({ videoUrl: e.target.value.trim() || null })}
            placeholder="https://www.youtube.com/watch?v=..."
            className="pr-9 font-mono text-xs"
            disabled={disabled}
          />
          {value.videoUrl && (
            <button
              type="button"
              title="মুছুন"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-terracotta-600"
              onClick={() => set({ videoUrl: null })}
              disabled={disabled}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 7. FAQs */}
      <div className="rounded-xl border border-cream-200 p-4">
        <ArrayToolbar
          title="প্রশ্নোত্তর (FAQ)"
          hint="কাস্টমারের সাধারণ প্রশ্ন — ল্যান্ডিং পেজের নিচে অ্যাকর্ডিয়নে দেখা যাবে"
          count={value.faqs.length}
          max={15}
          onAdd={addFaq}
          disabled={disabled}
        />
        <div className="mt-3 space-y-3">
          {value.faqs.map((faq, i) => (
            <div key={i} className="rounded-lg border border-cream-100 bg-cream-50/60 p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">প্রশ্ন #{i + 1}</span>
                <Input
                  value={faq.q}
                  onChange={(e) => updateFaq(i, { q: e.target.value })}
                  placeholder="প্রশ্ন (গুড় কি ভেজাল নয় তা কীভাবে নিশ্চিত?)"
                  className="flex-1"
                  disabled={disabled}
                />
                <RemoveButton onClick={() => removeFaq(i)} disabled={disabled} />
              </div>
              <Textarea
                rows={2}
                value={faq.a}
                onChange={(e) => updateFaq(i, { a: e.target.value })}
                placeholder="উত্তর লিখুন..."
                className="mt-2"
                disabled={disabled}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
