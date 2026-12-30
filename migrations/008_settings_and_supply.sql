-- Personal details and table choices. Separate from users, so sign-in never depends on this file.
CREATE TABLE IF NOT EXISTS public.user_details (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  telegram text,
  rows_per_page integer CHECK (rows_per_page IN (10, 25, 50, 100)),
  page_rows jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_details ENABLE ROW LEVEL SECURITY;

-- People and groups who get alerts and are not users.
CREATE TABLE IF NOT EXISTS public.notice_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kinds text[] NOT NULL DEFAULT '{}',
  channels text[] NOT NULL DEFAULT '{}',
  email text,
  telegram text,
  whatsapp text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notice_contacts ENABLE ROW LEVEL SECURITY;

-- Moves the old recipient lists there, once. The made-up addresses of the demo data stay behind.
INSERT INTO public.notice_contacts (name, kinds, channels, email, telegram, whatsapp)
SELECT address, array_agg(DISTINCT kind), ARRAY[channel],
  CASE WHEN channel = 'email' THEN address END,
  CASE WHEN channel = 'telegram' THEN address END,
  CASE WHEN channel = 'whatsapp' THEN address END
FROM (
  SELECT btrim(item) AS address, source.channel, unnest(source.kinds) AS kind
  FROM (VALUES
    ('gift_notice_recipients', 'email', ARRAY['gift_out_of_stock']),
    ('ops_notice_recipients', 'email', ARRAY['integration_failed']),
    ('telegram_chat_ids', 'telegram', ARRAY['gift_out_of_stock', 'integration_failed']),
    ('whatsapp_recipients', 'whatsapp', ARRAY['gift_out_of_stock', 'integration_failed'])
  ) AS source(key, channel, kinds)
  JOIN public.settings s ON s.key = source.key
  CROSS JOIN LATERAL regexp_split_to_table(s.value, '[,;\n]') AS item
) AS list
WHERE address <> '' AND address NOT LIKE '%@playsmart.local' AND address NOT LIKE '05000000%'
  AND NOT EXISTS (SELECT 1 FROM public.settings WHERE key = 'notice_lists_moved')
GROUP BY address, channel;
INSERT INTO public.settings (key, value)
SELECT 'notice_lists_moved', '1'
WHERE NOT EXISTS (SELECT 1 FROM public.settings WHERE key = 'notice_lists_moved');

-- A supplier's usual delivery time for a product, when someone sets it by hand.
CREATE TABLE IF NOT EXISTS public.product_lead_times (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  days integer NOT NULL CHECK (days BETWEEN 1 AND 365),
  updated_by uuid REFERENCES public.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.product_lead_times ENABLE ROW LEVEL SECURITY;

-- When an open purchase order is expected, when someone sets it by hand.
CREATE TABLE IF NOT EXISTS public.purchase_order_dates (
  purchase_order_id uuid PRIMARY KEY REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  expected_on date NOT NULL,
  updated_by uuid REFERENCES public.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.purchase_order_dates ENABLE ROW LEVEL SECURITY;
