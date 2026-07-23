# NextPlay Kanban

A focused Kanban workspace for planning game-development work. NextPlay combines a fast React interface with Supabase anonymous guest accounts, Postgres persistence, and per-user Row Level Security (RLS).

[Live application](https://nextplay-take-home.vercel.app/) · [GitHub repository](https://github.com/SuperNova-W/nextplay-take-home)

## Overview

The board follows a fixed four-stage workflow: **To Do**, **In Progress**, **In Review**, and **Done**. Tasks can be created, edited in a detail drawer, and moved between stages with drag and drop. Search, compound filters, workspace metrics, due-date signals, comments, labels, assignments, and activity history make the board useful beyond basic status tracking.

The workspace starts automatically by creating or restoring a Supabase anonymous Auth session. Users can optionally sign in to an email/password account from the sidebar, but login is not required for review. Valid Supabase environment variables are required, and all workspace rows are scoped to the active user's `auth.uid()`. Missing, partial, invalid, unreachable, or anonymous-auth-disabled Supabase configuration remains visible as a blocking state with retry instead of silently switching to local data.

## Features

- Four-column Kanban board with pointer drag-and-drop plus keyboard and touch-friendly status controls
- Task CRUD with title, description, priority, due date, multiple assignees, and labels
- Search across task titles and descriptions
- Composable priority, assignee, and label filters
- Due-today, due-soon, overdue, and completed-date treatments
- Create, edit, and delete team members and custom labels
- Per-task discussion threads and comment counts
- Human-readable activity history for task changes
- Live workspace metrics for total, active, completed, and overdue work
- Supabase cloud persistence with anonymous guest Auth sessions and RLS isolation
- Optional email/password sign-in for account-based workspaces
- Transactional Postgres operations for task/relation writes and comments with activity records
- Focus-trapped dialogs and task drawer with Escape handling and focus restoration

## Architecture

```text
React components
      │
      ▼
StorageContext (domain operations and UI state updates)
      │
      └── Supabase Auth + PostgREST/RPC ──► PostgreSQL + RLS
```

| Layer | Responsibility |
| --- | --- |
| `App.tsx` | Page composition, selected-task state, filters, and derived workspace metrics |
| `Board`, `Column`, `Card` | Status grouping, drag-and-drop interaction, and compact task presentation |
| `TaskDrawer` | Task editing, metadata, comments, activity history, and deletion |
| `StorageContext` | Anonymous session bootstrap, persistence state, CRUD operations, Supabase/client model mapping, and retry handling |
| `types` | Shared task, member, label, comment, activity, status, and priority contracts |
| `supabase_schema.sql` | Seven-table schema, normalized relations, constraints, indexes, grants, RLS policies, and transactional database operations |
| `supabase/migrations` | Ordered, versioned database changes for reproducible deployment |

The context is intentionally the only persistence boundary used by the components. This keeps UI code independent from Supabase request details and centralizes authentication/configuration state.

## Technology

- React 19 and TypeScript
- Vite
- Supabase JavaScript client, Auth, Postgres, and RLS
- Lucide React icons
- Vitest and Testing Library
- Oxlint
- Vercel

## Run locally

### Prerequisites

- Node.js `20.19+` or `22.12+`
- npm
- A Supabase project with anonymous sign-ins enabled

```bash
git clone https://github.com/SuperNova-W/nextplay-take-home.git
cd nextplay-take-home
npm ci
```

Create `.env.local` in the project root:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
```

Then restart the development server:

```bash
npm run dev
```

Open the URL printed by Vite; the board creates or restores a guest workspace automatically. Use the optional sidebar sign-in only if you want to switch to an account workspace. Only the publishable key belongs in this client application. Never place a Supabase secret key or `service_role` key in a `VITE_` variable.

## Supabase setup

Use either the Dashboard quick path or the versioned migration path for a new project. Do not apply the same initial schema through both paths.

### Dashboard quick path

1. Create a Supabase project.
2. In **Authentication → Providers**, enable anonymous sign-ins.
3. Open the SQL Editor and execute [`supabase_schema.sql`](./supabase_schema.sql).
4. Confirm the seven application tables are available through the Data API. The schema supplies explicit authenticated-role grants and enables RLS on every table.
5. Copy the project URL and publishable key into `.env.local`.
6. Run `npm run dev` and confirm the status indicator reads **Cloud Sync Active**.

The schema is designed for an empty project and fails if conflicting tables already exist. Review all SQL before applying it to a database that contains data.

### Versioned migration path

The repository includes the canonical definition in [`supabase_schema.sql`](./supabase_schema.sql) and the ordered migration history in [`supabase/migrations`](./supabase/migrations):

- `20260723065946_secure_kanban_schema.sql` establishes the normalized schema, constraints, grants, and RLS policies.
- `20260723070236_cover_composite_foreign_keys.sql` completes composite foreign-key index coverage.
- `20260723073541_atomic_workspace_writes.sql` installs the database operations used for atomic task/relation and comment/activity writes.

```bash
npx supabase init
npx supabase start
npx supabase db reset
```

Before starting the local stack, confirm anonymous sign-ins are enabled in `supabase/config.toml`.

For a new remote project:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push --dry-run
npx supabase db push
```

If a remote project already has schema changes, capture and reconcile them with `npx supabase db pull` before pushing. Do not apply both the SQL Editor schema and the initial migration to the same new project. Keep future changes in new migration files and run `npx supabase db reset` against the local stack before deployment.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Public URL for the Supabase project |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Browser-safe publishable key used to initialize the Supabase client |

Both values are embedded into the frontend at build time. Missing, partial, invalid, or unreachable configuration remains a visible blocking error with retry.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check project references and create the production bundle |
| `npm run typecheck` | Run TypeScript checks without producing a bundle |
| `npm run lint` | Run Oxlint |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run verify:supabase` | Verify two anonymous guest users, RLS isolation, tenant-safe relations, comments, and append-only activity permissions |
| `npm run preview` | Serve the production build locally |

A typical pre-deployment gate is:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

When a Supabase test project is configured with anonymous sign-ins enabled, run `npm run verify:supabase` separately. The command creates two independent anonymous sessions and verifies RPC behavior, RLS isolation, tenant-safe relations, comments, and append-only activity permissions. This README does not claim a successful run against the live project.

## Deployment

The production application is deployed on Vercel at [nextplay-take-home.vercel.app](https://nextplay-take-home.vercel.app/).

For another Vercel deployment:

1. Import the GitHub repository and select the Vite framework preset.
2. Use `npm run build` as the build command and `dist` as the output directory.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the desired Vercel environments.
4. Redeploy after changing either variable because Vite injects them at build time.

Do not deploy without those variables; the app blocks workspace access when Supabase is not configured or anonymous sign-ins are disabled.

## Security model

- Supabase Auth creates a real user ID for each anonymous guest session.
- Optional email/password sign-in creates or restores a permanent account workspace.
- All seven application tables carry `user_id`, and parent rows reference `auth.users`.
- RLS is enabled on `members`, `labels`, `tasks`, `task_assignees`, `task_labels`, `comments`, and `activities`.
- Policies target `authenticated` and compare `(select auth.uid())` with `user_id`; update policies validate both the existing and resulting ownership.
- Composite foreign keys include `user_id`, preventing tasks, assignees, labels, comments, or activities from crossing workspace ownership boundaries.
- The authenticated role receives CRUD on `members`, `labels`, `tasks`, and `comments`; select/insert/delete on both join tables; and select/insert on append-only `activities`.
- Normalized `task_assignees` and `task_labels` tables support multiple assignees and many-to-many labels without client-stored foreign-key arrays.
- Task/relation changes and comment/activity creation use transactional database operations so their related rows commit or roll back together.
- Comments and activities inherit task cleanup through `ON DELETE CASCADE`; deleted members are detached with `ON DELETE SET NULL`.
- The browser receives only the publishable key. RLS—not key secrecy—is the authorization boundary.

Clearing browser site data removes the anonymous session; the browser will receive a new guest identity and will no longer see rows owned by the previous anonymous user. Signing in switches to the account's workspace; guest rows are not automatically merged into that account.

## Design trade-offs and next steps

- **Guest-first access:** Anonymous sign-in matches the assessment and removes onboarding friction, while optional sign-in supports account workspaces. Guest rows are not merged into accounts yet; account linking/migration would be a production upgrade.
- **Normalized relationships:** Join tables add read and migration complexity, but they provide same-owner referential integrity and support multiple assignees and many-to-many labels.
- **Fixed workflow:** Four stages keep the interaction predictable. Configurable columns would require workspace-level stage metadata and stable ordering.
- **Status movement, not ranking:** Drag and drop changes a task's stage; it does not persist an order within a column. A rank field would enable deterministic reordering.
- **Single-owner workspace model:** Members currently represent assignable team metadata within one owner's workspace, not independently authenticated collaborators. Shared workspaces would need membership, invitation, and role tables with corresponding RLS.
- **Request/response synchronization:** The app persists CRUD operations to Supabase but does not subscribe to Realtime changes. Realtime channels would be the next step for concurrent collaboration.
- **Testing depth:** The automated unit, component, and integration coverage can be extended with browser-level end-to-end tests and database-level pgTAP policy tests.

## How to evaluate

1. Open the live application.
2. Wait for the anonymous guest workspace to open automatically.
3. Create a task, move it across the four columns, and edit its title, description, priority, due date, assignees, and labels.
4. Add a comment and confirm the activity timeline updates.
5. Refresh the browser to confirm the guest session persists.
6. Open a private/incognito window to confirm a second anonymous guest sees an isolated workspace.

## Repository map

```text
src/
  components/          Board, cards, filters, drawer, and management modals
  store/               Anonymous-auth persistence abstraction and Supabase mapping
  types/               Shared TypeScript domain models
  App.tsx              Application composition and derived UI state
supabase_schema.sql     Executable Postgres schema and RLS definition
supabase/migrations/    Versioned schema, index, and transactional changes
docs/                   Submission-ready project documentation
```
