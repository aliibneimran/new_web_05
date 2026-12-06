# খাঁটি বাজার (Khati Bazar) — Organic Artisanal Food E-Commerce Platform

Full-stack e-commerce platform for an organic artisanal food brand in Bangladesh selling **Khejur Gur (খেজুরের গুড়)**, **Pure Honey (খাঁটি মধু)**, **Ghee (ঘানি ঘি)** and organic groceries.

**Stack:** Next.js 15 (App Router, TypeScript) · Tailwind CSS + shadcn/ui · Prisma ORM · Supabase (PostgreSQL + Auth + Storage) · Zod · Recharts · Vercel-ready

---

## Phase Status

### Phase 1 — Foundation (done)

- [x] Next.js 15 App Router structure, warm-organic Tailwind design system, shadcn/ui base kit
- [x] Complete normalized Prisma schema — 28 models (RBAC, catalog, variants, orders, marketing, couriers, tracking)
- [x] `lib/prisma.ts` singleton (pgbouncer-safe) + Supabase browser/server/admin clients + Storage upload helper (`media` bucket)
- [x] RBAC guards (`requireStaff`, `requirePermission`) + session middleware + audit `ActivityLog`
- [x] `/admin/login` (staff) and `/login` (customer) — Supabase Auth, Zod-validated, Bangla-first UX
- [x] Idempotent seed: Super Admin, 4 system roles, 17 permissions, categories, 6 products with weight variants, zones, payment methods, settings, coupons, flash campaign

### Phase 2 — Admin Shell, Product Management, Landing Builder & Inventory (done)

- [x] `/admin` shell: permission-aware collapsible sidebar (desktop icon-rail + mobile Sheet), header, `(dashboard)` route group (`/admin/login` stays outside)
- [x] Admin overview dashboard: live Prisma KPIs (revenue/orders/customers/low-stock), Recharts revenue+orders chart (14d, Dhaka tz), order-source donut (30d), low-stock widget, recent orders
- [x] `/admin/categories` — CRUD, Supabase Storage image, 2-level parent→child nesting, guard rails (children/products block delete)
- [x] `/admin/brands` — CRUD with logo upload & website link
- [x] `/admin/attributes` — CRUD for attributes & values (Weight: 500gm/1kg/2kg), variant-usage protection
- [x] `/admin/products` — list with search/category/status(low)/pagination, active toggle, delete (order-records safe)
- [x] `/admin/products/new` & `/admin/products/[id]/edit` — tabbed form: general, multi-image uploader (alt text, primary, reorder), variant matrix generator (SKU/price/cost/stock/threshold/variant-image/default, bulk fill, combo-preserving regeneration), SEO
- [x] **Landing Page Content Builder** tab: hero highlights, bullet benefits, trust points (icon picker), purity/process steps, nutritional benefits, embedded video URL, FAQs → structured JSON on `Product.landingContent`
- [x] `/admin/inventory` — variant-level stock table (search + low/out filters), atomic restock modal (Purchase / Damage / Return / Manual correction → `prisma.$transaction` + `InventoryLog`), per-row history dialog, full movement-log tab with filters & pagination
- [x] `POST /api/admin/upload` — permission-gated multipart upload to `media` bucket

### Phase 3 — Complete Storefront & Zero-Checkout-Page Conversion Flow (done)

- [x] Storefront shell: sticky header (announcement bar, live debounced search with results dropdown, wishlist + cart badges, category dropdown, mobile Sheet menu), footer (links, contact, socials, payment badges), floating WhatsApp & Call buttons, `(storefront)` route group
- [x] Zustand cart (localStorage-persisted) + guest wishlist stores with hydration-safe badges
- [x] Home `/` — hero slider (DB banners or gradient defaults), trust badges, category showcase, **active flash-sale with live countdown**, category-wise product rows, customer reviews, brand story
- [x] **Product Card with dual CTA**: "কার্টে যোগ করুন" → cart + opens drawer · "অর্ডার করুন" → `/product/[slug]#instant-checkout`
- [x] `/shop` + `/category/[slug]` — URL-synced filters (category tree, brand, price range, attribute values e.g. weight), sort (new/popular/price/rating), pagination, empty states, filter chips, mobile filter Sheet
- [x] `/product/[slug]` ALL-IN-ONE page: interactive gallery, variant selector (live price/discount%/stock), quantity, wishlist, prefilled WhatsApp + direct Call, landing storytelling renderer (highlights/benefits/trust/process/nutrition/video/FAQs), verified reviews, related products, sticky mobile order bar, and the embedded **#instant-checkout form**
- [x] **Instant/Quick Checkout** (NO `/checkout` route anywhere): name + BD-phone validation with existing-customer auto-lookup (prefill + `rewardBalance` redemption checkbox), address, zone radios with charges, coupon apply (server-validated), referral code, manual bKash/Nagad TrxID fields, live order summary, 1-click confirm → **atomic Prisma transaction** (customer upsert + unique referral-code generation, race-safe variant/product stock decrement + `InventoryLog`, coupon consumption, `ReferralLog` PENDING until DELIVERED, `Order` + `OrderItems` + `OrderStatusHistory` with `KB-YYMMDD-NNNN` number) → thank-you modal with print-invoice link
- [x] Slide-over **Cart Drawer** with quantity steppers, free-delivery progress bar and an embedded **Quick Checkout** view (same form, compact)
- [x] `/wishlist` (localStorage wishlist resolved via `POST /api/wishlist`), `/track-order` (status timeline), `/my-orders` (phone-first order history, printable invoices, personal referral code 1-click copy, reward balance), `/invoice/[orderNumber]?phone=` (A4 print layout, phone-proof guarded)
- [x] `GET /api/search` — debounced header search endpoint (DB + demo fallback)
- [x] Graceful demo mode everywhere: storefront renders fully with seed-mirroring data when `DATABASE_URL` is not a PostgreSQL URL (preview/first-run), identical view-models

### Phase 4 — Admin Orders, POS, Customers & Marketing Engine (done)

- [x] `/admin/orders` — filterable data table: status tabs with live counts (7 statuses), Order Source filter (Website/POS/Call/Messenger/WhatsApp), Dhaka-timezone date range, search by order#/phone/name, pagination
- [x] `/admin/orders/[id]` — full detail view: **status workflow updater** (Pending→Confirmed→Packaging→Shipped→Delivered / Cancelled / Returned, terminal states enforced via `ALLOWED_ORDER_TRANSITIONS`), internal notes editor, payment status/paid-amount/TrxID editor, status-history timeline, referral summary card, printable **A4 invoice** & **80mm thermal POS receipt** (`/admin/orders/[id]/print?type=a4|thermal`)
- [x] **Critical status-change business logic** (single `prisma.$transaction` in `lib/admin/order-engine.ts`): CANCELLED/RETURNED → race-safe stock restore (variant + product rollup) with `InventoryLog` (`ORDER_CANCEL`/`RETURN`), redeemed reward-points refund, referral reversal (CREDITED → balance deduct, PENDING → CANCELLED) and DELIVERED-aggregate undo on return; DELIVERED → `Customer.rewardBalance` credit per referral rules + `ReferralLog` marked `CREDITED` + LTV/success counters + COD auto-`PAID`
- [x] `/admin/pos` — split-screen terminal: searchable product/variant grid (300 products, stock badges, click-to-add), right-side cart, **customer phone lookup** (auto-prefill, tags, LTV, redeemable `rewardBalance`), Order Source selector (POS/Call/Messenger/WhatsApp), Delivery Zone + charge override, coupon OR manual discount, reward redemption, payment method + TrxID + paid amount, walk-in "fulfill now" (DELIVERED + PAID, instant referral settlement) or CONFIRMED delivery order, success dialog with **instant 80mm receipt print** — whole checkout in one atomic transaction
- [x] `/admin/customers` + `/admin/customers/[id]` — directory with Total Orders, LTV, delivery-success vs cancel ratio + **fraud/risk badges** (LOW/MEDIUM/HIGH), CRM tags (VIP/Regular/Risky/Blacklisted/Wholesale), block toggle, notes, **manual reward-balance adjustment** (ADD/DEDUCT/SET with mandatory audit reason → `ActivityLog`), referral tree (referred-by, referred customers, earnings log), full order history
- [x] `/admin/marketing` — tabs for **Campaigns/Flash Sales** (create/edit/toggle/delete with product picker, drives home flash-sale section), **Coupons** (percentage/fixed/free-shipping, min order, max cap, usage & per-user limits, expiry), **Referral Program Settings** (enable/disable master switch stored in `StoreSetting`, referrer reward fixed/%, referee discount, min order value) + full `ReferralLog` table with credited/pending stats; storefront `placeOrder` now honours the enable switch
- [x] Admin sidebar nav activated for Orders/POS/Customers/Marketing (permission-filtered); RBAC enforced on every action (`orders.manage`, `pos.access`, `customers.read|manage`, `marketing.read|manage`)

### Upcoming

- [ ] Couriers (Steadfast/Pathao/RedX consignments), payments config, reports & analytics, staff & role management, store settings UI, Meta Pixel/GA4/GTM tracking admin

---

## Quick Start

### 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com) (any region close to BD, e.g. Singapore/Mumbai).
2. **Database → Connection string → URI:** copy the **Transaction pooler** URI (port `6543`) → `DATABASE_URL`. Append `?pgbouncer=true&connection_limit=1`.
3. Copy the **Direct connection** URI (port `5432`) → `DIRECT_URL` (used by migrations & seed).
4. **Project Settings → API:** copy Project URL → `NEXT_PUBLIC_SUPABASE_URL`, anon key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`, service role key → `SUPABASE_SERVICE_ROLE_KEY`.
5. **Storage:** create a **public bucket named `media`** (or run `ensureMediaBucket()` via a one-off admin script). Allow public read.

### 2. Configure env

```bash
cp .env.example .env.local   # fill in the values from step 1
```

> Never commit `.env.local`. All credentials come from env vars or the `StoreSetting` table — nothing is hardcoded.

### 3. Install, migrate, seed

```bash
npm install          # postinstall runs `prisma generate` automatically
npm run db:migrate   # creates tables (uses DIRECT_URL)
npm run db:seed      # idempotent seed — safe to re-run
```

Seed defaults (override via env):

| Variable | Default |
|---|---|
| `SEED_SUPER_ADMIN_EMAIL` | `admin@khatibazar.com` |
| `SEED_SUPER_ADMIN_PASSWORD` | `Admin@1234!` |
| `SEED_SUPER_ADMIN_NAME` | `সুপার অ্যাডমিন` |

> Change the password immediately after first login. The seed also creates the Supabase Auth user via the service-role key, so admin login works right away.

### 4. Run

```bash
npm run dev     # http://localhost:3000
```

- Storefront foundation: `/`
- Customer login: `/login`
- Admin panel (RBAC-protected): `/admin` → `/admin/login`

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build (Vercel-ready) |
| `npm run db:migrate` | Prisma migrate dev (DIRECT_URL) |
| `npm run db:migrate:deploy` | Migrate deploy (CI/CD) |
| `npm run db:push` | Quick schema push (prototyping) |
| `npm run db:seed` | Idempotent seed |
| `npm run db:studio` | Prisma Studio |

---

## Architecture Notes

- **No `/checkout` route exists by design** — checkout is embedded on `/product/[slug]` (Instant Checkout) and inside the slide-over Cart Drawer (Quick Checkout). Built in the storefront phase.
- **Inventory integrity:** every stock change goes through `adjustStock` / `saveProduct` inside `prisma.$transaction` with a signed `InventoryLog` row (`stockAfter` snapshot). VARIABLE products keep a denormalized `stockQty` rollup (sum of variants) on the product row.
- **Variant matching:** variants are diffed by sorted `attributeValueIds` combo, so regenerating the matrix preserves price/stock edits of unchanged combos.
- **Prisma transactions** wrap every order creation, inventory deduction and referral settlement (`dbTransaction` helper in `lib/prisma.ts`).
- **RBAC:** Supabase Auth = identity; `User` + `Role` + `Permission` rows = authorization. `requireStaff()` guards pages, `requirePermission()` guards server actions. Every admin action lands in `ActivityLog`.
- **Storage:** all images go to the public Supabase bucket `media` via `lib/supabase/storage.ts` (`uploadMedia`, `deleteMedia`, `getPublicUrl`, `ensureMediaBucket`).
- **Images:** `next.config.ts` whitelists `**.supabase.co` storage URLs for `next/image`.
- **Tracking (Phase 5):** shared `event_id` between Meta Pixel and CAPI for 100% deduplication; dispatches logged in `TrackingEventLog`.

## Project Structure

```
prisma/            schema.prisma (28 models) + seed.ts
src/
  app/
    admin/
      (dashboard)/   admin shell pages: dashboard, categories, brands,
                     attributes, products (+new/[id]/edit), inventory
      login/         staff login (outside the shell)
    api/admin/upload image upload → Supabase media bucket
  components/
    admin/           shell, dashboard charts, catalog managers,
                     product form (+variant editor, landing builder),
                     inventory stock table
    ui/              shadcn/ui base kit
    auth/            customer & admin auth forms
    shared/          logo & shared components
  lib/
    admin/           queries.ts (aggregations) + actions/ (server actions)
    prisma.ts        singleton + dbTransaction helper
    supabase/        client, server, admin, middleware, storage
    auth/            rbac guards + server actions
    validations/     Zod schemas (catalog, auth — Bangla messages)
    landing-content  landing JSON schema + normalizer
    format.ts        BDT/phone/date helpers
    constants.ts     statuses, RBAC catalogue, setting keys
  middleware.ts      Supabase session refresh + /admin gate
```
