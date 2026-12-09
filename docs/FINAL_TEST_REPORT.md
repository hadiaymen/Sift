# Final Test Report — SIFT India

**Status date:** 2026-12-10

## Automated checks

- Backend full suite: **45 passed**, 1 existing Starlette deprecation warning.
- Focused Ruff checks for all changed backend files: **passed**.
- Frontend Vitest: **4 passed**.
- Frontend TypeScript typecheck: **passed**.
- Next.js production build: **passed**.

## Live local API smoke test

The backend was run against a temporary isolated SQLite database. Verified:

- `/api/health`: `ok`, database connected.
- `/api/market/overview`: served India/INR/IST responses; no stored indices, no market bars, and NSE/BSE calendar status was `calendar_unverified`.
- `/api/providers/health`: Alpha Vantage `credentials_required`; NSE/BSE `license_required`; GDELT `not_tested`.
- `/api/agents/status`: returned all five agents in deterministic mode.
- `/api/news?include_stale=false`: returned zero stored fresh article records.
- Fixture load and persisted background research job: completed successfully; result correctly reported `forecast_status=insufficient_data`.

The direct GDELT adapter request made during implementation returned HTTP 429. No successful live news ingestion is claimed.

## Not performed / blocked

- Live Gemini run: no key.
- Live Alpha Vantage market sync: no key and no verified India symbol coverage.
- Licensed official NSE/BSE market or index feed: no license/credentials.
- Real company search + live market + news + Gemini agents + evidence + real forecast E2E: blocked by those external dependencies.
- Public deployment test with production authentication/secrets: not performed.
- Browser Playwright check of the new dashboard: not performed.

## Conclusion

The application starts, automated tests pass, and the implemented data/forecast paths fail honestly when evidence or credentials are missing. This is **not yet a fully live Indian financial intelligence service**. Account-level authentication remains absent on legacy mutating endpoints; see [SECURITY_AUDIT.md](./SECURITY_AUDIT.md). Do not expose publicly until that is addressed.
