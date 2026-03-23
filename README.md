# Landing Page Speed Tester

Google Ads Script that tests landing page performance using the Google PageSpeed Insights API and flags slow pages.

## What it does

1. Collects unique landing page URLs from all enabled ads
2. Tests each URL with the PageSpeed Insights API (mobile or desktop)
3. Extracts performance score and Core Web Vitals (FCP, LCP, CLS, TBT)
4. Flags pages scoring below the configured threshold
5. Optionally exports results to a Google Sheet
6. Sends an HTML email report of slow pages

## Setup

1. Get a free PageSpeed Insights API key at [Google Developers](https://developers.google.com/speed/docs/insights/v5/get-started)
2. Open [Google Ads Scripts](https://ads.google.com/aw/bulk/scripts)
3. Create a new script and paste the contents of `main_en.gs` (or `main_fr.gs`)
4. Set `PSI_API_KEY` to your API key
5. Optionally set `SPREADSHEET_URL` for data export
6. Edit other `CONFIG` values as needed
7. Run once in test mode, review the logs
8. Set `TEST_MODE: false` and schedule (e.g., weekly)

## CONFIG reference

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `TEST_MODE` | boolean | `true` | `true` = log only, `false` = log + email + sheet |
| `EMAIL` | string | `'contact@domain.com'` | Report recipient email |
| `PSI_API_KEY` | string | `''` | **Required.** Google PageSpeed Insights API key |
| `STRATEGY` | string | `'mobile'` | Test strategy: `'mobile'` or `'desktop'` |
| `MIN_SCORE` | number | `50` | Flag pages scoring below this (0-100) |
| `MAX_URLS_PER_RUN` | number | `20` | Limit per execution to avoid API quota issues |
| `SPREADSHEET_URL` | string | `''` | Google Sheet URL for data export (optional) |
| `SHEET_NAME` | string | `'Page Speed Results'` | Sheet tab name |
| `CAMPAIGN_NAME_CONTAINS` | string | `''` | Filter campaigns by name (empty = all) |

## How it works

- Collects unique landing page URLs from enabled ads using `AdsApp.ads()` entity selectors
- Strips query parameters and trailing slashes for deduplication
- Calls `UrlFetchApp.fetch()` against the PageSpeed Insights v5 API
- Extracts Lighthouse performance score and individual audit metrics (FCP, LCP, CLS, TBT, Speed Index)
- Limits API calls per run via `MAX_URLS_PER_RUN` to stay within quota
- Exports results with date to Google Sheets for trend tracking
- Sends an HTML email listing only pages below the threshold

## Requirements

- Google Ads account
- Google Ads Scripts access
- Google PageSpeed Insights API key (free)
- Google Sheet (optional, for data export)

## License

MIT - Thibault Fayol Consulting
