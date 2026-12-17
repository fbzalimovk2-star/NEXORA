# Supabase development

The existing development database is **nexora-dev** (`zikognlwfyzdqookjsjl`). It is migrated and seeded. Do not reseed or connect to VELORA. For a new checkout copy .env.example to .env.local and set NEXORA_PUBLISHABLE_KEY from this project's settings. Never use a service role key. Keep the nexora schema out of the exposed schemas.

Use a new PowerShell session in this folder. Set the mode before building and keep the same mode when starting the server.

```powershell
$env:NEXT_PUBLIC_NEXORA_MODE = 'supabase'
npm run build
npm start -- -H 127.0.0.1 -p 3172
```

Open http://127.0.0.1:3172/signin. The same mode override works with `npm run dev`. Rebuild when changing modes. Leave NEXORA_ORIGIN unset for HTTP loopback. A hosted deployment requires the exact HTTPS origin without a trailing slash and a proxy preserving Host. HTTPS mode sets a Secure __Host- cookie. Do not log request bodies, cookies or authorization headers.

## Accounts and access

Use a confirmed Supabase Auth email and password. The account must have a membership. There is no in-app registration. The provisioned fictional addresses use the aliases below followed by `@nexora.example.com`. The corresponding Windows credentials on this machine are encrypted under `%LOCALAPPDATA%\NEXORA\Accounts\<alias>.xml` for the provisioning Windows user. Keep them outside the project and out of logs.

| Workspace | Admin | Analyst | Viewer |
| --- | --- | --- | --- |
| Atlas Studio | alex.morgan | sam.patel | mia.chen |
| Harbor Digital | nina.reed | luis.vega | robin.shah |
| Lumen Labs | theo.park | ella.ross | max.davis |

- Admin manages workspaces, team membership, roles and customers, exports reports and can review the latest 30 audit entries in Settings. Adding a member requires an existing confirmed account. Admins cannot change their own role or remove themselves. Reset affects shared customer data in the selected workspace.
- Analyst can read data and export CSV. Viewer can read data. Export restrictions cannot prevent manual copying of visible data.
- Next.js protects the dashboard and API. A short-lived HttpOnly, SameSite=Strict cookie carries the user access token. No refresh token is stored. Sign in again after at most one hour. Sign-out revokes the current session.
- PostgreSQL checks the live Auth session and membership. RLS scopes reads, including admin-only audit access. Mutations authorize the user in a transaction with the audit entry. Workspace selection belongs to each user. A stale workspace revision requires a reload.
- The reporting day is November 30, 2026 UTC. Amounts are whole USD. Renewals follow 30-day cycles. Historical invoices retain their original plans.

## Fresh isolated fixtures

Only in an empty, closed NEXORA test database, apply every SQL migration in order, provision and confirm the nine fictional Auth accounts above with unique random passwords, verify ownership, then run supabase/seed.sql once. Seed setup maps the verified emails to immutable Auth user IDs. On a legacy seeded database provision these accounts before the auth migration. The runtime is pinned to nexora-dev.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Run tests/rls.sql in the NEXORA SQL editor to check grants, RLS and access without a session. It rolls back.

With the trusted NEXORA server running on 127.0.0.1 port 3172, run `./scripts/test-auth.ps1` as the provisioning Windows user. This uses five test accounts across three workspaces. It checks metric parity, redirects, workspace boundaries, direct database permissions, exports, role changes and sign-out. Use the original memberships without concurrent edits. It temporarily adds Sam Patel to Harbor, changes the role, removes the membership and retains the audit trail.

The Auth integration test also creates and removes one temporary shared report. The SQL test in tests/import.sql exercises the fictional Lumen import in a transaction and rolls back. Keep these tests on the dedicated development database.
