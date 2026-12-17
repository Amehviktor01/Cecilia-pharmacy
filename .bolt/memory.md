# Project memory

## Product intent & audience

- Cecilia Memorial Hospital Pharmacy Store: hospital drug inventory application for pharmacy/hospital staff, rebuilt in this workspace as a Vite-React app with Naira (₦) native currency from day one (original project code was unrecoverable; user chose option "2" = rebuild here).
- Features: dashboard (inventory value, sales, outstanding balances, estimated profit, 7-day revenue chart, low-stock/expiry alerts, recent activity); drug catalogue (add/edit, cost/selling price, margins, search, CSV/PDF export); procurement (purchase orders to suppliers, receiving updates stock + history); stock records (all movements with reasons and Naira value); dispensing point-of-sale cart (creates paid invoice, decrements stock); invoices & payments (create invoices, print Naira receipts, record cash/transfer/POS payments, track balances); financial reports (revenue, gross profit, margin, monthly revenue chart, revenue by drug, balance summary, CSV/PDF export).
- Seeded with five starter drugs (paracetamol, amoxicillin, Coartem, ORS, ibuprofen) so the app is immediately usable.

## Brand personality & voice

- Professional, trustworthy, clinical/healthcare tone appropriate for hospital operations software.

## Visual design & UX direction

- Vite-React, JSX, Tailwind CSS, lucide-react icons, `@/` path alias (per global instructions — not restated further).
- Currency handled by a single Naira formatting layer: ₦ symbol, NGN code, format like ₦10,000.00, applied uniformly across UI, charts, invoices, receipts, and CSV/PDF exports.
- App shell uses sidebar navigation; shared UI components reused across pages.

## Decisions, constraints & rationale

- Rebuilt fresh in this project with Naira as the only, native currency rather than patching a foreign codebase; no legacy records to convert.
- Data persists in the connected database (Supabase); payments support cash, transfer, POS.
- Build and typecheck pass; seed data exists so first load isn't empty.

## Open questions & assumptions

- Assumed ₦ is the only currency; no multi-currency support requested so far.
- Whether the rebuilt app matches all features/details of the original is unverified — awaiting user feedback after preview.
- Awaiting user adjustment requests now that the rebuild is previewable.