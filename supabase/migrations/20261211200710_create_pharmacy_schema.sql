/*
# Cecilia Memorial Hospital Pharmacy Store - initial schema

1. Plain-English summary
   Creates the core tables for a hospital pharmacy inventory and finance app.
   All money columns are stored as plain numbers (numeric), in Nigerian Naira (NGN).
   Currency is a presentation concern only (the app formats values as ₦), so the
   database stores amounts without any currency symbol.

2. New Tables
   - `drugs`: the drug catalogue. name, category, unit, cost price, selling price,
     reorder level, expiry date, current stock quantity.
   - `procurement_orders`: purchase orders from suppliers. supplier name, order date,
     status (pending/received/cancelled), total cost.
   - `procurement_items`: line items on a procurement order. drug, quantity, unit cost.
   - `stock_movements`: every stock change record (receive, dispense, adjustment)
     with quantity change and reason.
   - `invoices`: sales invoices to patients/departments. invoice number, patient,
     status (unpaid/partial/paid), totals.
   - `invoice_items`: line items on an invoice. drug, quantity, unit price.
   - `payments`: payments received against invoices. amount, method, reference.

3. Security
   - RLS enabled on every table.
   - This is a single-tenant internal hospital tool with no sign-in, so policies
     allow anon + authenticated CRUD (intentionally shared data).
   - Grants to anon + authenticated for SELECT/INSERT/UPDATE/DELETE.

4. Notes
   - No currency column: all amounts are Naira by convention, formatted in the app.
   - Quantities are integers; money is numeric(14,2).
*/

CREATE TABLE IF NOT EXISTS drugs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  unit text NOT NULL DEFAULT 'unit',
  cost_price numeric(14,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  selling_price numeric(14,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  stock_qty integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reorder_level integer NOT NULL DEFAULT 10 CHECK (reorder_level >= 0),
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS procurement_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','received','cancelled')),
  order_date date NOT NULL DEFAULT CURRENT_DATE,
  received_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS procurement_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES procurement_orders(id) ON DELETE CASCADE,
  drug_id uuid REFERENCES drugs(id) ON DELETE SET NULL,
  drug_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_cost numeric(14,2) NOT NULL CHECK (unit_cost >= 0)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drug_id uuid REFERENCES drugs(id) ON DELETE SET NULL,
  drug_name text NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('receive','dispense','adjustment')),
  quantity integer NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  patient_name text NOT NULL,
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partial','paid')),
  subtotal numeric(14,2) NOT NULL DEFAULT 0,
  amount_paid numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  drug_id uuid REFERENCES drugs(id) ON DELETE SET NULL,
  drug_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0)
);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  method text NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','transfer','pos')),
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE drugs ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON drugs, procurement_orders, procurement_items, stock_movements, invoices, invoice_items, payments TO anon, authenticated;

DROP POLICY IF EXISTS "drugs_select" ON drugs;
CREATE POLICY "drugs_select" ON drugs FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "drugs_insert" ON drugs;
CREATE POLICY "drugs_insert" ON drugs FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "drugs_update" ON drugs;
CREATE POLICY "drugs_update" ON drugs FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "drugs_delete" ON drugs;
CREATE POLICY "drugs_delete" ON drugs FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "procurement_orders_select" ON procurement_orders;
CREATE POLICY "procurement_orders_select" ON procurement_orders FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "procurement_orders_insert" ON procurement_orders;
CREATE POLICY "procurement_orders_insert" ON procurement_orders FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "procurement_orders_update" ON procurement_orders;
CREATE POLICY "procurement_orders_update" ON procurement_orders FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "procurement_orders_delete" ON procurement_orders;
CREATE POLICY "procurement_orders_delete" ON procurement_orders FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "procurement_items_select" ON procurement_items;
CREATE POLICY "procurement_items_select" ON procurement_items FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "procurement_items_insert" ON procurement_items;
CREATE POLICY "procurement_items_insert" ON procurement_items FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "procurement_items_update" ON procurement_items;
CREATE POLICY "procurement_items_update" ON procurement_items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "procurement_items_delete" ON procurement_items;
CREATE POLICY "procurement_items_delete" ON procurement_items FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "stock_movements_select" ON stock_movements;
CREATE POLICY "stock_movements_select" ON stock_movements FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "stock_movements_insert" ON stock_movements;
CREATE POLICY "stock_movements_insert" ON stock_movements FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "stock_movements_update" ON stock_movements;
CREATE POLICY "stock_movements_update" ON stock_movements FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "stock_movements_delete" ON stock_movements;
CREATE POLICY "stock_movements_delete" ON stock_movements FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "invoices_select" ON invoices;
CREATE POLICY "invoices_select" ON invoices FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "invoices_insert" ON invoices;
CREATE POLICY "invoices_insert" ON invoices FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "invoices_update" ON invoices;
CREATE POLICY "invoices_update" ON invoices FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "invoices_delete" ON invoices;
CREATE POLICY "invoices_delete" ON invoices FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "invoice_items_select" ON invoice_items;
CREATE POLICY "invoice_items_select" ON invoice_items FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "invoice_items_insert" ON invoice_items;
CREATE POLICY "invoice_items_insert" ON invoice_items FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "invoice_items_update" ON invoice_items;
CREATE POLICY "invoice_items_update" ON invoice_items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "invoice_items_delete" ON invoice_items;
CREATE POLICY "invoice_items_delete" ON invoice_items FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "payments_select" ON payments;
CREATE POLICY "payments_select" ON payments FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "payments_insert" ON payments;
CREATE POLICY "payments_insert" ON payments FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "payments_update" ON payments;
CREATE POLICY "payments_update" ON payments FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "payments_delete" ON payments;
CREATE POLICY "payments_delete" ON payments FOR DELETE TO anon, authenticated USING (true);