ALTER TABLE public.outbound_messages
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'email';

ALTER TABLE public.outbound_messages
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 1;

ALTER TABLE public.outbound_messages
  ADD COLUMN IF NOT EXISTS error text;
