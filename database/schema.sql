-- =========================================================================
-- EcoStep Database Migration Schema (Supabase / PostgreSQL)
-- =========================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Custom Enums
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'log_category') THEN
        CREATE TYPE log_category AS ENUM ('transport', 'diet', 'energy', 'shopping');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'data_source_type') THEN
        CREATE TYPE data_source_type AS ENUM ('manual', 'api', 'ocr');
    END IF;
END $$;

-- 2. Tables

-- public.users (Extends auth.users for profile synchronization)
CREATE TABLE public.users (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    country VARCHAR(100) DEFAULT 'US',
    postal_code VARCHAR(20) DEFAULT NULL,
    target_reduction_goal NUMERIC(5,2) DEFAULT 10.00 CHECK (target_reduction_goal >= 0.00),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- public.daily_logs (Ingested and manual activity records)
CREATE TABLE public.daily_logs (
    log_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    category log_category NOT NULL,
    raw_value NUMERIC(12,4) NOT NULL,
    calculated_co2e NUMERIC(12,4) NOT NULL,
    data_source data_source_type NOT NULL DEFAULT 'manual',
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- public.user_badges (Trend-evaluated achievements)
CREATE TABLE public.user_badges (
    badge_id VARCHAR(100) NOT NULL,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    current_progress_metric NUMERIC(12,4) DEFAULT 0.0000,
    PRIMARY KEY (badge_id, user_id)
);

-- public.emission_factors_cache (7-day cached lookup factors)
CREATE TABLE public.emission_factors_cache (
    key VARCHAR(255) PRIMARY KEY,
    factor NUMERIC(12,6) NOT NULL,
    unit VARCHAR(50) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON public.daily_logs(user_id, date);
CREATE INDEX IF NOT EXISTS idx_daily_logs_category ON public.daily_logs(category);
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON public.user_badges(user_id);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

-- 5. Security Policies
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can manage own profile') THEN
        CREATE POLICY "Users can manage own profile" ON public.users FOR ALL USING (auth.uid() = id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can manage own daily logs') THEN
        CREATE POLICY "Users can manage own daily logs" ON public.daily_logs FOR ALL USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can read own badges') THEN
        CREATE POLICY "Users can read own badges" ON public.user_badges FOR SELECT USING (auth.uid() = user_id);
    END IF;
END $$;

-- 6. Trigger to sync auth.users with public.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (id, email, country, postal_code)
    VALUES (
        new.id,
        new.email,
        coalesce(new.raw_user_meta_data->>'country', 'US'),
        new.raw_user_meta_data->>'postal_code'
    );
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
