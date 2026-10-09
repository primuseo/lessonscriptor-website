# Plan: trial → paid conversion tracking

Status: planned, not started (2026-10-09). Same branch name in both repos: `feat/trial-conversion-tracking`.

## Problem
Trial accounts use a random `trial-…@trial.lessonscriptor.internal` email. A Stripe purchase credits a
separate `users` row keyed by the buyer's real email. Nothing links the two, so the weekly report's
"Trial users who ever converted to paid" (`is_trial AND total_seconds_purchased > 0`) is always 0.
The 2026-10-09 timing analysis estimates ~15–18% of trials that hit the cap buy within minutes,
but it can't be measured directly.

## Contract (server ↔ extension)
`POST /api/license/activate` gains two OPTIONAL body fields:

| Field | Source in extension | Purpose |
|---|---|---|
| `previous_license_key` | key in storage *before* `setLicenseKey(key)` | primary link to the trial row |
| `device_id` | `getOrCreateTrialDeviceId()` (`utils/license.js`) | fallback when the trial key was already replaced/cleared |

Rules:
- Both optional. A missing or unknown value must never change the response. Activation keeps returning exactly what it does today.
- Only link when the matched row has `is_trial = true` and the activated key belongs to a non-trial row.
- Same validation as `license_key` (≤128 chars, `[\w-]`). The link is analytics only and grants nothing, so a spoofed `device_id` can only mislabel a stat.

## Server (lessonscriptor-website)
1. Migration `scripts/add-trial-conversion-columns.sql` (nullable, safe to run any time):
   `ALTER TABLE users ADD COLUMN IF NOT EXISTS converted_to_email TEXT, ADD COLUMN IF NOT EXISTS converted_at TIMESTAMPTZ;`
2. `app/api/license/activate/route.ts`: after a successful lookup, best-effort
   `UPDATE users SET converted_to_email = <paid email>, converted_at = NOW() WHERE is_trial AND converted_at IS NULL AND (license_key = <previous_license_key> OR trial_device_id = <device_id>)`.
   Wrap in try/catch: a failure here must not fail activation.
3. `app/api/admin/weekly-report/route.ts`: replace the always-0 line with `count(*) WHERE is_trial AND converted_at IS NOT NULL`.
   Label it "since <extension version>", because older extensions never send the fields.
4. Mirror check: `lessonscriptor-transcribe` doesn't handle activation, so there's no parity change. Re-confirm before merging.
5. Tests (vitest): activation with no extra fields gives an unchanged response; a valid trial key links; an unknown key gives no link and a 200 response; a DB error in the link step still returns 200.

## Extension (lessonscriptor-chrome)
1. `settings/settings.js` `handleActivateKey()` and `sidepanel/panel.js` `handleLicenseActivation()`:
   read the current key + device id *before* the fetch, then add them to the request body.
2. Share one helper in `utils/license.js` (e.g. `getActivationContext()`) so the two paths can't drift apart.
3. Tests: the request body includes both fields when a trial key exists, and neither when it doesn't.

## Release order
1. Run the migration.
2. Merge the server branch to `main`. It deploys instantly and is a no-op for current extensions.
3. Merge the extension branch at the next version bump, build the zip from `main`, and upload it to the Chrome Web Store.
Never ship the extension half before the server half.

## Notes
- Vercel Preview builds fail on non-main branches (Stripe link env vars are Production-only), so test locally with dummy values.
- Rebase on `main` right before merging.
- Out of scope (separate branches): Optimal/HD naming, default-mode change, trial length.
