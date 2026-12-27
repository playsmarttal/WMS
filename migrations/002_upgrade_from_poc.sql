-- Upgrade a PoC database to the MVP schema. Safe to run again on a database
-- that already has these objects.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'delivery_method') THEN
    CREATE TYPE public.delivery_method AS ENUM ('courier', 'store_run', 'self_pickup');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'purchase_order_status') THEN
    CREATE TYPE public.purchase_order_status AS ENUM ('draft', 'sent', 'partly_received', 'received', 'closed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'receipt_status') THEN
    CREATE TYPE public.receipt_status AS ENUM ('open', 'posted', 'cancelled');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'return_status') THEN
    CREATE TYPE public.return_status AS ENUM ('requested', 'received', 'inspected', 'closed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'count_task_status') THEN
    CREATE TYPE public.count_task_status AS ENUM ('open', 'counted', 'approved', 'rejected');
  END IF;
END $$;

ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'handed_over';
ALTER TYPE public.size_class ADD VALUE IF NOT EXISTS 'medium';

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS google_subject text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS supplier_name text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_method public.delivery_method NOT NULL DEFAULT 'courier';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_instruction text;

CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  phone text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id),
  status public.purchase_order_status NOT NULL DEFAULT 'draft',
  created_by uuid REFERENCES public.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id),
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL,
  unit_cost numeric
);

CREATE TABLE IF NOT EXISTS public.receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id),
  status public.receipt_status NOT NULL DEFAULT 'open',
  received_by uuid REFERENCES public.users(id),
  received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.receipt_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL REFERENCES public.receipts(id),
  product_id uuid NOT NULL REFERENCES public.products(id),
  expected_qty integer NOT NULL,
  received_qty integer NOT NULL DEFAULT 0,
  damaged_qty integer NOT NULL DEFAULT 0,
  location_id uuid REFERENCES public.locations(id)
);

CREATE TABLE IF NOT EXISTS public.returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  status public.return_status NOT NULL DEFAULT 'requested',
  reason text,
  supplier_return boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.return_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id uuid NOT NULL REFERENCES public.returns(id),
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity integer NOT NULL,
  condition text NOT NULL DEFAULT 'new',
  disposition text NOT NULL DEFAULT 'restock',
  location_id uuid REFERENCES public.locations(id)
);

CREATE TABLE IF NOT EXISTS public.count_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid REFERENCES public.locations(id),
  product_id uuid REFERENCES public.products(id),
  basket_barcode text,
  expected_qty integer NOT NULL DEFAULT 0,
  counted_qty integer,
  status public.count_task_status NOT NULL DEFAULT 'open',
  created_by uuid REFERENCES public.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value text NOT NULL,
  updated_by uuid REFERENCES public.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value text NOT NULL,
  updated_by uuid REFERENCES public.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.influencers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  commission_value numeric NOT NULL DEFAULT '10',
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  influencer_id uuid REFERENCES public.influencers(id),
  discount_value numeric NOT NULL DEFAULT '0',
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  gift_product_id uuid NOT NULL REFERENCES public.products(id),
  gift_quantity integer NOT NULL DEFAULT 1,
  coupon_code text,
  minimum_spend numeric,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.applied_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  promotion_id uuid NOT NULL REFERENCES public.promotions(id)
);

CREATE TABLE IF NOT EXISTS public.outbound_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  sender text NOT NULL,
  recipients text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'recorded',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.dead_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  payload text NOT NULL,
  error text NOT NULL,
  attempts integer NOT NULL DEFAULT 3,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  kind text NOT NULL,
  detail text,
  status text NOT NULL DEFAULT 'pending',
  requested_by uuid REFERENCES public.users(id),
  decided_by uuid REFERENCES public.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
