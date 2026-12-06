# Deploy to Vercel — Checklist (Khati Bazar)

Full-stack Next.js 15 (App Router) + Prisma + Supabase (PostgreSQL/Auth/Storage).
Follow the steps in order — every command runs from the project root
(`gur-bazaar/`).

---

## 0. Prerequisites

- [ ] A Supabase project (Database + Auth + Storage) created
- [ ] A Vercel account (Hobby or Pro) and the [Vercel CLI](https://vercel.com/docs/cli): `npm i -g vercel`
- [ ] Node 20+ locally

## 1. Supabase setup

1. **Database** — copy both connection strings from
   *Project Settings → Database → Connection string*:
   - Transaction Pooler (port **6543**, append `?pgbouncer=true&connection_limit=1`) → `DATABASE_URL`
   - Direct connection (port **5432**) → `DIRECT_URL`
2. **Auth** — enable **Email/Password** provider. Create the first staff user
   (email must match step 3's seed admin).
3. **Storage** — create a **public** bucket named `media`
   (product/category/banner uploads go to `media/<folder>/...`).

## 2. Environment variables (`.env.local` locally, Vercel → Settings → Environment Variables in production)

| Key | Value |
| --- | --- |
| `DATABASE_URL` | Supabase **pooler** URI (6543, pgbouncer) |
| `DIRECT_URL` | Supabase **direct** URI (5432) |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | service-role key (server-only: staff invites, storage uploads) |
| `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET` | `media` |
| `NEXT_PUBLIC_SITE_URL` | production URL (used by SSLCommerz callbacks) |
| `SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWORD` / `SSLCOMMERZ_SANDBOX` | optional env fallbacks (primary: /admin/payments) |
| `COURIER_WEBHOOK_SECRET` | optional fallback (primary: /admin/couriers) |
| `KB_PREVIEW_MODE` | **must stay unset / `0` in production** |
| `SEED_DEMO_DATA` | leave `0` in production |

Copy `.env.example` as the reference — every key is documented there.

## 3. Schema & seed (run once against Supabase)

```bash
npm install                 # postinstall runs `prisma generate`
npx prisma db push          # creates all tables from prisma/schema.prisma
npx prisma db seed          # roles, permissions, super admin, catalog,
                            # zones, payment methods, courier configs, settings
```

- Seeded Super Admin: `admin@khatibazar.com` (password from
  `SEED_SUPER_ADMIN_PASSWORD`) — the seed links it to the Supabase Auth user
  created in step 1.2 when `SUPABASE_SERVICE_ROLE_KEY` is set locally; otherwise
  it links on first login.
- Optional demo data (sample orders/banners/logs): `SEED_DEMO_DATA=1 npm run db:seed:demo`
  — **do not run in production**.

## 4. Verify locally before deploying

```bash
npm run build               # must finish with zero errors
npm run start               # smoke-test: storefront, /admin, checkout flow
```

## 5. Deploy to Vercel

```bash
vercel link                 # one-time
vercel env pull .env.production.local   # optional: review resolved vars
vercel --prod
```

Or connect the Git repo in the Vercel dashboard (auto-deploys on push).
`postinstall: prisma generate` already runs on Vercel — no extra build step.

## 6. Post-deploy configuration (in the app)

1. **/admin/payments** — save SSLCommerz Store ID/Password, activate, and point
   the gateway's callback URLs to:
   - `https://<domain>/api/payments/sslcommerz/callback`
2. **/admin/couriers** — save Steadfast/Pathao/RedX credentials, activate, and
   register the webhook in each courier panel:
   - `https://<domain>/api/webhooks/courier?provider=<steadfast|pathao|redx>`
   - header: `X-Webhook-Secret: <courier_webhook_secret set in the same page>`
3. **/admin/settings → ট্র্যাকিং ও স্ক্রিপ্ট** — enter Meta Pixel ID + CAPI token
   (+ test code while validating), GA4 Measurement ID + API Secret, GTM ID,
   TikTok Pixel. Use the **ট্র্যাকিং লগ** tab → "টেস্ট ইভেন্ট পাঠান" and check
   Meta Events Manager → Test Events.

## 7. Smoke test (production)

- [ ] Storefront home / shop / product pages render (images load from Supabase)
- [ ] Instant Checkout places an order → TrackingEventLog shows a Purchase row
      (Meta CAPI + GA4 MP) and the order appears in /admin/orders
- [ ] Courier push from an order → tracking code stored, status SHIPPED
- [ ] SSLCommerz sandbox payment → callback marks order PAID
- [ ] /admin/reports date-range + CSV export work
- [ ] Staff invited via /admin/users can log in with the right permissions

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Build error `Environment variable not found: DIRECT_URL` | Add `DIRECT_URL` to Vercel env vars |
| Admin redirects to login forever | Supabase URL/anon key missing on Vercel, or the staff `User` row is inactive |
| Images 400 in `/_next/image` | Storage URL host not matched by `images.remotePatterns` (extend in `next.config.ts`) |
| Tracking logs show `SKIPPED` | Pixel/CAPI or GA4 settings empty in /admin/settings |
| `PAGE_REVALIDATE` / stale prices | All DB-driven pages already export `force-dynamic` — do not cache order/API routes |
