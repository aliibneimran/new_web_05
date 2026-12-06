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

### Upcoming

- [ ] Storefront core — home, catalog, `/product/[slug]` landing renderer, embedded instant checkout, cart drawer (no `/checkout` route by design)
- [ ] Orders / wishlist / referral / order tracking
- [ ] Order management + POS, marketing engine, couriers (Steadfast/Pathao/RedX), payments config, reports, staff & settings, pixels/tracking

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
