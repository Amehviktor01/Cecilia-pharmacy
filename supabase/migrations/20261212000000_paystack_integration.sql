-- Paystack NGN integration. Run after the initial pharmacy schema migration.
-- Online payments are created as pending and only posted to invoice totals after
-- Paystack verification (webhook or authenticated verification endpoint).

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_method_check;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_method_check
  CHECK (method IN ('cash', 'transfer', 'pos', 'paystack'));

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'counter'
    CHECK (channel IN ('counter', 'online')),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'successful'
    CHECK (status IN ('pending', 'successful', 'failed')),
  ADD COLUMN IF NOT EXISTS gateway_payload jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS payments_paystack_reference_unique
  ON public.payments(reference)
  WHERE method = 'paystack' AND reference IS NOT NULL;

-- Apply a successful Paystack payment exactly once and update the invoice atomically.
CREATE OR REPLACE FUNCTION public.confirm_paystack_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_gateway_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_expected_kobo bigint;
  v_new_paid numeric(14,2);
  v_new_status text;
BEGIN
  SELECT * INTO v_payment
  FROM public.payments
  WHERE reference = p_reference AND method = 'paystack'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment reference not found';
  END IF;

  IF v_payment.status = 'successful' THEN
    RETURN jsonb_build_object('ok', true, 'already_processed', true);
  END IF;

  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment is not pending';
  END IF;

  v_expected_kobo := ROUND(v_payment.amount * 100)::bigint;
  IF p_amount_kobo <> v_expected_kobo THEN
    RAISE EXCEPTION 'Verified amount does not match expected amount';
  END IF;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = v_payment.invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;

  v_new_paid := v_invoice.amount_paid + v_payment.amount;
  IF v_new_paid > v_invoice.subtotal THEN
    RAISE EXCEPTION 'Payment would exceed invoice balance';
  END IF;

  v_new_status := CASE
    WHEN v_new_paid >= v_invoice.subtotal THEN 'paid'
    WHEN v_new_paid > 0 THEN 'partial'
    ELSE 'unpaid'
  END;

  UPDATE public.payments
  SET status = 'successful', gateway_payload = p_gateway_payload
  WHERE id = v_payment.id;

  UPDATE public.invoices
  SET amount_paid = v_new_paid, status = v_new_status
  WHERE id = v_invoice.id;

  RETURN jsonb_build_object('ok', true, 'already_processed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_paystack_payment(text, bigint, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.confirm_paystack_payment(text, bigint, jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_paystack_payment(text, bigint, jsonb) TO service_role;

-- The starter schema previously allowed anonymous visitors to read and modify
-- every hospital record. Require a signed-in staff account for all operational data.
DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'drugs', 'procurement_orders', 'procurement_items', 'stock_movements',
    'invoices', 'invoice_items', 'payments'
  ] LOOP
    FOR p IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t || '_authenticated_all', t);
  END LOOP;
END $$;

REVOKE ALL ON public.drugs, public.procurement_orders, public.procurement_items,
  public.stock_movements, public.invoices, public.invoice_items, public.payments FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.drugs, public.procurement_orders,
  public.procurement_items, public.stock_movements, public.invoices,
  public.invoice_items, public.payments TO authenticated;
