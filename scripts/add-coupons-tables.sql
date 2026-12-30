-- Coupon and promo redemption tables for LessonScriptor 2027 campaigns.
-- Supports both bonus_on_purchase (e.g. 2027NEWYEAR: +5h bonus on any Stripe pack)
-- and free_hours (capped partner / community gift codes redeemed at /offers).
-- Run once against Postgres 17 (idempotent).

CREATE TABLE IF NOT EXISTS coupons (
  code              TEXT PRIMARY KEY,
  kind              TEXT NOT NULL CHECK (kind IN ('bonus_on_purchase', 'free_hours')),
  seconds           INTEGER NOT NULL CHECK (seconds > 0),
  max_redemptions   INTEGER CHECK (max_redemptions IS NULL OR max_redemptions > 0),
  redemptions_count INTEGER NOT NULL DEFAULT 0,
  one_per_email     BOOLEAN NOT NULL DEFAULT true,
  active            BOOLEAN NOT NULL DEFAULT true,
  expires_at        TIMESTAMP WITH TIME ZONE,
  label             TEXT,
  created_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id                   SERIAL PRIMARY KEY,
  coupon_code          TEXT NOT NULL REFERENCES coupons(code),
  user_email           TEXT NOT NULL,
  reference_id         TEXT UNIQUE,
  seconds              INTEGER NOT NULL,
  enforce_unique_email BOOLEAN NOT NULL DEFAULT true,
  created_at           TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS coupon_redemptions_one_per_email_idx
  ON coupon_redemptions(coupon_code, user_email)
  WHERE enforce_unique_email = true;

CREATE INDEX IF NOT EXISTS coupon_redemptions_code_idx
  ON coupon_redemptions(coupon_code);

INSERT INTO coupons (code, kind, seconds, max_redemptions, one_per_email, active, expires_at, label)
VALUES (
  '2027NEWYEAR',
  'bonus_on_purchase',
  18000,
  NULL,
  true,
  true,
  '2027-01-31T23:59:59Z',
  'New Year 2027 — +5 free AI hours on any pack'
)
ON CONFLICT (code) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lsapp') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE coupons, coupon_redemptions TO lsapp;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE coupon_redemptions_id_seq TO lsapp;
  END IF;
END $$;
