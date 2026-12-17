# NEXORA

A front-end business analytics demo built with Next.js, TypeScript, Tailwind CSS, Recharts, Lucide and Motion.

## Local development

Use Node.js 22 or later and npm. From this folder run `npm ci`, then `npm run dev`. Open http://localhost:3000.

Run `npm run lint`, `npm run typecheck` and `npm run build` for verification. Use `npm start` after the production build.

## Reports

Five hash-linked views share the reporting period. Data is fictional and generated deterministically in app/data.ts through November 30, 2026 UTC. All values are USD. Monthly plans renew every 30 days. Some accounts pay a one-time setup fee. Cancellation stops renewal. Customers lists accounts active or canceled within the period, with status and MRR at period end. The comparison uses the immediately preceding equal-length period. Weekly charts group consecutive seven-day intervals and include a partial interval at the end.

Overview and Analytics export summary and daily data. Customers and Activity export all filtered matches across pages. Only theme choice persists after reload. No external data services, authentication or payment integrations are used.
