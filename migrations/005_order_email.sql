ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS recipient_email text;
