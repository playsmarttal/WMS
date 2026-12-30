-- Who gets which alerts, and where. An empty address follows the user's own details.
CREATE TABLE IF NOT EXISTS public.notice_people (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  kinds text[] NOT NULL DEFAULT '{}',
  channels text[] NOT NULL DEFAULT '{}',
  email text,
  telegram text,
  whatsapp text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notice_people ENABLE ROW LEVEL SECURITY;
