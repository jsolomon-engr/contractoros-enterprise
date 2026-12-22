# ContractorOS Enterprise — Foundation Release 0.1

**This is a new Next.js monorepo foundation, not an in-place replacement for the existing live Flask/Render site.** It contains a broad relational domain model, initial tenant-scoped authentication and initial record create/list flows. It is **not** the complete production-ready ERP specified in the brief. See the implementation status below before deploying.

## Architecture
- `apps/web`: Next.js 14 App Router, TypeScript, Tailwind, Auth.js credentials, Prisma and PostgreSQL.
- `apps/web/prisma/schema.prisma`: tenant-scoped models across HR, sales, projects, inventory, accounting and documents.
- `apps/web/app/api/records/[module]`: authenticated, role-checked, tenant-filtered list/create endpoints for initial modules.
- `apps/web/app/[locale]`: shared professional navigation and basic record workbench.
- `docker-compose.yml`: PostgreSQL, Redis, MinIO infrastructure for local development.
- `.github/workflows/ci.yml`: dependency install, Prisma validation, unit test pipeline.

## Local setup
Requirements: Node.js 20+, Docker Desktop, npm.

```powershell
Copy-Item .env.example .env
# Edit .env: set NEXTAUTH_SECRET and DEMO_SEED_PASSWORD
# Never use demo passwords in a public deployment.
docker compose up -d
npm install
npx prisma generate --schema apps/web/prisma/schema.prisma
npm run db:push
npm run db:seed
npm run dev
```

Open http://localhost:3000/login. Company ID: `demo-contractors`. Email accounts are `admin@demo.contractoros.test`, `hr@demo.contractoros.test`, `accountant@demo.contractoros.test`, `sales@demo.contractoros.test`, `project-manager@demo.contractoros.test`, `field-worker@demo.contractoros.test`, and `client@demo.contractoros.test`. All use the password you configured as `DEMO_SEED_PASSWORD`. Never ship a public deployment with these seed accounts.

## Implementation status
| Area | Status |
|---|---|
| Monorepo, TypeScript, Next.js App Router, Tailwind | Scaffolded |
| Prisma schema across requested business domains | Initial schema (not exhaustive) |
| PostgreSQL persistence, tenant-filtered create/list API | Initial modules only |
| Auth.js credentials + role guards + trial-expiry check | Initial implementation |
| Employees, clients, vendors, projects, leads, expenses, inventory, quotes, invoices, purchase orders | Create/list only; not full CRUD |
| Double-entry posting, reconciliation, statutory payroll, geolocation timesheets | Schema only or not implemented |
| Stripe, PayPal, S3, Redis/BullMQ, WebSockets, email, PDFs, Meilisearch | Dependencies/infrastructure prepared; not wired into workflows |
| EN/FR/AR/ES i18n and RTL | Locale route scaffold only; translations not implemented |
| shadcn/ui, motion, charts, TanStack, RHF, monitoring | Dependencies prepared; not fully integrated |
| Vitest | Initial unit tests |
| Playwright | Dependency only; E2E suite not implemented |
| CI/CD | Initial CI workflow; deployment pipeline not configured |
| WCAG AA, Lighthouse 90+, OWASP security audit | Not measured or certified |

## Before production
1. Implement server-enforced per-record authorization and database row-level security (RLS). Application-level tenant filtering is **not** PostgreSQL RLS.
2. Implement full CRUD, workflow state machines, idempotency, transactions, accounting invariants and immutable journal posting.
3. Add country-specific payroll plugins and legal review before handling real payroll.
4. Implement S3 document upload/download with virus scanning and signed URLs.
5. Add MFA, rate limits, tenant provisioning, password reset, verified email, GDPR export/delete and security tests.
6. Complete locale translations, RTL, accessibility and end-to-end testing.
7. Plan a reviewed migration from Flask SQLite/Postgres data. This package does **not** migrate the existing Render database.

**Do not point this application at your existing production ContractorOS database.** The Prisma schema is different. Use a new empty PostgreSQL database.
