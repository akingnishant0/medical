# MediList — मेडिकल स्टोर, दवा होलसेलर, क्लिनिक, अस्पताल और एम्बुलेंस

**MediList** (medilist.in): "पास के मेडिकल, डॉक्टर और अस्पताल एक जगह" / "Nearby medical stores, doctors and hospitals in one place". A listing app: it does not sell medicines; customers see availability, hours and licences and contact the store or hospital directly.

Hindi-first (Devanagari, English toggle), mobile-first app for:

- **Medical stores / pharmacies:** stock, FEFO batches and expiry alerts, voice and counter billing, GST split, bill PDF, returns, purchase invoices, profit report, Schedule H / H1 per medicine, H1 register export, prescription uploads (behind flags), Marg / Busy / Tally CSV stock import.
- **Medical wholesalers:** licence 20B / 21B, GSTIN, photos and admin verification, rate lists, orders from medical stores, GST invoice.
- **Hospitals, clinics, labs:** OPD doctors, beds and facilities, emergency banner, OPD queue with walk-in tokens and printable Rx slip, appointments and lab sample-collection bookings (behind flags), clinic plans.
- **Ambulance services:** fleet, rate card, coverage.
- **Shared base:** vendor registration (mobile + OTP or email + password, category first), public shop page with permanent QR, buyer login, admin panel (verification, documents, payments, plans, modules, audit log), Supabase data layer with RLS.

This project was split out of Dukaan Yaar. Only the medical, wholesaler, hospital, clinic and ambulance parts were brought over; kirana / shopping, coupons, property, restaurant POS, school / coaching CRM, petrol pump, salon, gym, mandir and local services are not part of this app.

## Quick start (local demo mode, no paid services)

1. Copy `.env.example` to `.env.local` and fill in your own values (never commit it).
2. Install, test and run:

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000`. Without `DATABASE_URL` (or with `DEMO_MODE=true`) the app uses a local JSON store at `.data/medical.json`, seeded with medicines from `data/catalog-sample.csv`, two demo medical stores and two demo medical wholesalers (one 4-day-old stale rate that is hidden automatically).

## Supabase setup

1. Create a new Supabase project (region `ap-south-1` Mumbai is recommended). A new project keeps medical data apart from Dukaan Yaar.
2. Run every file in `supabase/migrations/` in name order, with the Supabase CLI (`supabase db push`) or with `psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f <file>`.
3. Optional RLS check (rolled-back transaction): `psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_isolation_test.sql`.
4. Seed only the master catalog into Supabase:
   ```bash
   DATA_BACKEND=supabase npm run seed:csv -- --csv data/catalog-sample.csv
   ```
5. Optional Jan Aushadhi generic medicines catalog: download the official product list as CSV and run
   ```bash
   npx tsx scripts/import-janaushadhi.ts --input data/janaushadhi-products.csv --output data/janaushadhi-catalog.sql
   ```
   then run the generated SQL file in the Supabase SQL editor.

## Environment variables (names only)

Set these in `.env.local` locally and in the Vercel project's Environment Variables for production. See `.env.example` for comments.

- Data: `DATA_BACKEND`, `DEMO_MODE`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`
- App: `NEXT_PUBLIC_APP_URL` (also used as the primary host by the custom-domain proxy)
- Admin: `ADMIN_SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `OPS_EMAIL`, `OPS_PASSWORD`, `FIELD_AGENT_EMAIL`, `FIELD_AGENT_PASSWORD`
- OTP: `OTP_PROVIDER`, `OTP_API_KEY`, `ENABLE_ADMIN_TEST_OTP`
- WhatsApp: `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_MORNING_TEMPLATE_NAME`, `WHATSAPP_OTP_TEMPLATE_NAME`, `WHATSAPP_OTP_TEMPLATE_LANG`, `WHATSAPP_OTP_INCLUDE_BUTTON`
- Cron: `CRON_SECRET`
- Voice / AI: `STT_PROVIDER`, `STT_API_KEY`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`
- Storage: `STORAGE_PROVIDER`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- Payments (manual UPI, no gateway): `PLATFORM_UPI_ID`, `PLATFORM_UPI_QR_URL`, `PLATFORM_MONTHLY_FEE_INR`
- Custom domains (optional): `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`, `CUSTOM_DOMAIN_CNAME_TARGET`, `CUSTOM_DOMAIN_A_RECORD`

### Feature flags (all off unless set to `"true"`)

`FEATURE_PRESCRIPTIONS`, `FEATURE_DOCTOR_DIRECTORY`, `FEATURE_H1_REGISTER`, `FEATURE_HEALTH_APPOINTMENTS`, `FEATURE_SERVICE_BOOKING` (lab sample collection), `FEATURE_PAID_PLANS`, `FEATURE_LEADS`, `FEATURE_SHOP_API`, `FEATURE_WHATSAPP_API`.

Before turning on H1 register, prescriptions or doctor features for real shops, check the Schedule H / H1 and doctor-registration rules with a pharmacist or lawyer.

## Public page templates (10 designs)

Every medical store, wholesaler, hospital, clinic, lab and ambulance picks one of 10 public page designs in its dashboard (and during registration): **Care Green**, **Clinic Blue**, **Premium Navy**, **Minimal White**, **24x7 Emergency**, **Herbal Leaf**, **Pulse Gradient**, **Rx Prescription**, **Bento Grid**, **Magazine Cover**. Each one changes the layout (hero, medicine / service list, section order), colours and heading font; licence and verification info is shown on all of them.

- Code: `src/lib/shop-themes.ts` (definitions), `src/components/storefront/` (layouts and picker).
- Shops store the choice in `onboarding_checklist.uiTheme` (no SQL needed). Wholesalers need `supabase/migrations/20261223000100_wholesaler_ui_theme.sql` (adds `wholesaler.ui_theme`) and `20261223000300_wholesaler_ui_theme_10.sql` (allows the 5 newer designs).
- Preview any design without saving: add `?design=care|clinic|trust|minimal|night|herbal|pulse|rx|bento|editorial` to `/s/[slug]` or `/w/[id]`.
- Old Dukaan Yaar theme ids still work (mapped to the closest new design).

## Main routes

- `/` — home: medicine-list search, 108 emergency strip, medical stores, hospitals & clinics, ambulance, doctors
- `/search` — medicine list search across nearby medical stores
- `/category/medical`, `/category/healthcare`, `/category/ambulance` — nearby listings
- `/doctors` — doctor directory (flag)
- `/s/[slug]`, `/q/[shopId]` — public shop page and permanent QR redirect
- `/vendor` — registration and login for medical stores, wholesalers, clinics, hospitals, ambulances
- `/shopkeeper` — store / hospital dashboard (billing, stock, expiry, H1, OPD, appointments)
- `/wholesaler` — wholesaler dashboard
- `/admin`, `/admin/controls` — admin and ops
- `/account`, `/privacy` — buyer login and DPDP data deletion

## Scripts

- `npm test` — all tests (`tsx --test tests/*.test.ts`)
- `npm run build` — production build
- `npm run seed:csv -- --csv <file>` — load a catalog CSV
- `npm run import:janaushadhi` — Jan Aushadhi CSV to SQL
- `npx tsx scripts/import-osm-up.ts --district <name>` — import pharmacies, hospitals, clinics and ambulance stations from OpenStreetMap as unclaimed listings
