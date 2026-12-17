# Cecilia Memorial Hospital Pharmacy Store

React + Vite pharmacy inventory workspace using Supabase for staff authentication and persistent records. Currency: Nigerian Naira (NGN).

## Modules
- Dashboard and drug catalogue
- Procurement and goods receiving
- Stock records and stock movements
- Dispensing with invoice/receipt records
- Manual counter payment records (cash, bank transfer, POS)
- Reports and exports

## Paystack
Paystack checkout, callbacks, webhooks and Edge Functions have been removed. The app does not initiate online payments. Manual counter payment recording remains available.

## Setup
1. Create a Supabase project.
2. Apply the SQL migrations in `supabase/migrations` in timestamp order.
3. Create staff accounts in Supabase Authentication; public sign-up is not enabled in the app.
4. Copy `.env.example` to `.env` and fill in the Supabase project URL and anon/publishable key.
5. Run `npm install`, then `npm run dev`.
6. Build with `npm run build`; deploy the generated `dist` directory to Cloudflare Pages.

Never place a Supabase service-role key in frontend environment variables.
