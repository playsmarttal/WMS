-- Who may ask the Claude bot for changes: 1 trial site, 2 also staging, 3 also keeps changes for the release.
CREATE TABLE IF NOT EXISTS public.code_bot_members (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 3),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.code_bot_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.code_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id),
  -- The task in GitHub. Empty before approval, and for a hold without a change.
  issue integer UNIQUE,
  title text NOT NULL,
  request text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  files jsonb NOT NULL DEFAULT '[]',
  screens jsonb NOT NULL DEFAULT '[]',
  summary text,
  error text,
  on_trial boolean NOT NULL DEFAULT false,
  -- A draft that corrects an earlier change.
  fixes uuid REFERENCES public.code_changes(id) ON DELETE CASCADE,
  tries integer NOT NULL DEFAULT 0,
  last_comment bigint NOT NULL DEFAULT 0,
  stage_hours integer,
  stage_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.code_changes ENABLE ROW LEVEL SECURITY;

-- Staging holds one change at a time, whatever the code does.
CREATE UNIQUE INDEX IF NOT EXISTS code_changes_one_on_staging
  ON public.code_changes ((true)) WHERE status IN ('staging_start', 'staging', 'staging_end');
