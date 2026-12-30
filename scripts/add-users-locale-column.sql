-- Persist customer locale on checkout/coupon redemption so future campaigns
-- auto-localize without needing a Stripe CSV export.
ALTER TABLE users ADD COLUMN IF NOT EXISTS locale TEXT;
