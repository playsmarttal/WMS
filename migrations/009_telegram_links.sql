-- One-time links to the Telegram bot. Only a digest of each code is kept.
CREATE TABLE IF NOT EXISTS public.telegram_links (
  code_hash text PRIMARY KEY,
  -- Empty for a new user, or for a recipient who is not a user.
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  chat_id text,
  chat_name text,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;
