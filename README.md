# NEXORA · v1.0

A business analytics portfolio app for exploring subscription revenue, customer retention and operations across three fictional companies. The public demo runs in the browser without an account. All payments, companies and users are fictional.

![NEXORA overview with revenue trends and subscription mix](docs/screenshots/overview.png)

| Analytics in light mode | Customer profile | Mobile overview |
| --- | --- | --- |
| [![MRR movement and retention cohorts](docs/screenshots/analytics.png)](docs/screenshots/analytics.png) | [![Subscription controls and customer activity](docs/screenshots/customers.png)](docs/screenshots/customers.png) | [<img src="docs/screenshots/mobile.png" width="145" alt="Mobile dashboard for the last seven days">](docs/screenshots/mobile.png) |

## Run the demo

Use Node.js 24 LTS and npm. Start in the repository root with no environment file.

```sh
npm ci
npm run dev -- -H 127.0.0.1 -p 3173
```

Open [the dashboard](http://127.0.0.1:3173/). For a local production server, run `npm run build` then `npm start`.

- **Overview and Analytics** share the date filter. Focus the chart and use the arrow keys to move between points. Enter opens the underlying activity and Escape closes details.
- **Customers and Activity** show subscription changes. To try a bulk import, choose **Customers → Import CSV → Download template**. Use one fictional customer per row with a unique company and `.example` email. The UTF-8 file limit is 100 rows and 40 KB. An invalid batch writes nothing.
- **Reports** compares selected metrics with the preceding period of equal length. Save a configuration, change dates, then reopen it to restore both dates and metrics. Export uses the selected metrics.
- **Team and Settings** provide role previews, theme selection and workspace defaults. The reset control restores the selected workspace’s customers and subscriptions. Clear site storage to remove all demo changes.

Changes live in localStorage for the current browser origin. Multiple tabs share those changes. Use fictional inputs only. Local roles demonstrate the interface and provide no security boundary.

## Architecture

Next.js App Router and TypeScript drive the seven hash-linked views. Tailwind CSS and CSS variables define both themes. Charts use Recharts with keyboard navigation, Lucide icons and Motion transitions.

| Module | Responsibility |
| --- | --- |
| [Data model](app/data.ts) | Deterministic fixtures, event replay, historical balances and period calculations |
| [Repository](app/repository.ts) | Workspace-scoped reads, versioned commands and the browser or Supabase adapter |
| [Workspace provider](app/workspaces.tsx) | Active membership, role controls and synchronization |
| [Charts](app/charts.tsx) | Memoized time series, prior-period overlays and point selection |
| [Transfer](app/transfer.ts) and [Reports](app/reports.tsx) | CSV preview, duplicate checks, saved configurations and comparison rows |
| [Server routes](app/api) and [migrations](supabase/migrations) | Optional development authentication, database policies and transaction audit |

**Reporting rules.** The simulation closes on November 30, 2026 UTC. Revenue includes charges and setup fees in whole USD. MRR and active customers use the closing subscription state. Churn measures the share of opening customers lost by period end. Plans renew every 30 days. A new or reactivated subscription bills one month immediately. Canceling a newly imported subscription on the same day leaves the charge in revenue and removes it from MRR.

## Optional Supabase development

Follow [the isolated development setup](docs/supabase.md) for the server build. This uses confirmed accounts, workspace membership checks, PostgreSQL row-level security and a private audit log. Admins manage customers, imports, teams and workspaces. Admins and Analysts can save and export reports. Viewers can read data. Do not use real customer data or commit credentials. The development server requires a new sign-in after at most an hour.

## Verification

```sh
npm test
npm run lint
npm run typecheck
npm audit
npm run build
npm run build:pages
```

The tests cover billing, historical snapshots, churn, movement, workspace boundaries, import validation and CSV safety. The [development guide](docs/supabase.md) covers authenticated tests separately.

## GitHub Pages

The [static build](scripts/build-pages.mjs) copies an explicit set of UI files into an isolated build directory and forces local mode. It omits the sign-in page, API routes, database files and environment files. Only `.pages/out` is deployable. The default path is `/NEXORA`. Set `PAGES_BASE_PATH` to a different repository path or an empty string for a domain root before building. Serve the output over HTTP at that path. Opening the HTML as a local file will break asset URLs.

Deployment requires release approval.

1. Push the reviewed source and lockfile to the GitHub repository’s `main` branch. Leave generated folders, credentials and external references out of Git.
2. Select **Settings → Pages → Source → GitHub Actions**.
3. Open **Actions → Publish NEXORA demo → Run workflow** on `main`. Leave **Publish this build** unchecked for a build-only run. Check it to deploy. The [manual workflow](.github/workflows/pages.yml) reads the Pages base path automatically. Pushes never deploy.
4. Open the URL from the deployment job. Check the icon, reload a hash link such as `#reports`, and verify that changes persist locally without sign-in.

Pages does not require Supabase credentials or a custom deployment token.
