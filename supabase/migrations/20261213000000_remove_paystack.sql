-- Remove Paystack-specific database objects while retaining the authenticated-only
-- Row Level Security policies installed by the preceding migration.
DROP FUNCTION IF EXISTS public.confirm_paystack_payment(text, bigint, jsonb);
DROP INDEX IF EXISTS public.payments_paystack_reference_unique;
ALTER TABLE public.payments DROP COLUMN IF EXISTS gateway_payload;
-- Keep historical payment rows and their method/channel/status for audit purposes.
-- The application no longer offers Paystack checkout or creates Paystack payments.
