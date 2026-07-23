# NextPlay Kanban — Technical Submission

**Candidate:** Yash Ponnaganti

**Live application:** [https://nextplay-take-home.vercel.app/](https://nextplay-take-home.vercel.app/)

**GitHub repository:** [https://github.com/SuperNova-W/nextplay-take-home](https://github.com/SuperNova-W/nextplay-take-home)

## Project overview

NextPlay Kanban is a task-planning workspace designed for a game-development team. It provides a fixed four-stage workflow—To Do, In Progress, In Review, and Done—with enough surrounding context to support day-to-day prioritization rather than only status tracking.

Users can create and delete tasks, move them between stages, and edit titles, descriptions, priorities, due dates, multiple assignees, and labels. Team members and labels can also be created, edited, and deleted. The interface provides text search, compound filters, workspace metrics, overdue warnings, per-task discussions, and chronological activity history.

The application creates or restores a Supabase anonymous guest Auth session before loading the workspace. Users can optionally sign in to an email/password account from the sidebar, but login is not required for review. The active identity receives a durable `auth.uid()`, and all board data is stored in Postgres behind Row Level Security. If Supabase credentials are missing, partial, invalid, or anonymous sign-ins are disabled, the app shows a blocking configuration/load state rather than falling back to local data.

## Design decisions

### One domain API for Supabase persistence

React components do not call Supabase directly. They call operations exposed by `StorageContext`, such as `addTask`, `updateTask`, `moveTask`, `addComment`, and `addLabel`. The context owns session loading, maps Postgres `snake_case` rows to the client-side TypeScript model, updates UI state, and surfaces configuration or load failures.

This boundary avoids duplicating workflow logic in the components and keeps persistence, retry handling, and authentication state in one place.

### Fixed workflow with focused interactions

The four stages are intentionally fixed. This keeps status behavior, metrics, filtering, and empty-state handling straightforward for the assessment scope. Cards support pointer drag-and-drop as well as keyboard and touch-friendly status controls. Clicking a card opens a focus-trapped detail drawer with Escape handling and focus restoration.

### Anonymous guest cloud access

Supabase anonymous Auth gives each guest a real `auth.uid()` without requiring onboarding. Each row records that ID as its owner, and RLS enforces workspace isolation. This satisfies the assessment's guest-account requirement while remaining materially safer than treating a shared publishable key as authorization.

Anonymous users still operate through Supabase Auth and the `authenticated` database role, so the application can use normal RLS policies with ownership checks. Clearing browser site data creates a new guest identity; account linking would be the production upgrade for cross-device recovery.

The optional sign-in path switches to the account's own workspace. It does not silently merge anonymous guest rows into the account, which keeps ownership semantics explicit and avoids accidental cross-identity data moves.

### Practical data model

Tasks are relationally connected to assignees, labels, comments, and activity records. `task_assignees` and `task_labels` normalize the two many-to-many relationships, allowing multiple assignees while giving Postgres enforceable foreign keys. Each relationship carries `user_id`, and composite foreign keys guarantee that both sides belong to the same workspace.

### Auditability

Meaningful task events produce human-readable activity entries. Comments remain their own durable records, while the activity feed provides a compact narrative of creates, edits, status changes, assignments, and discussion.

Task/relation mutations and comment/activity creation use transactional Postgres operations. Related writes therefore commit together or roll back together rather than leaving partial task metadata or misleading audit failures.

## Application architecture

```text
React UI
  ├── App: layout, filters, selected task, derived metrics
  ├── Board / Column / Card: grouped workflow and drag-and-drop
  ├── TaskDrawer: task details, comments, metadata, history
  └── Team / Label modals: workspace metadata
          │
          ▼
StorageContext
  └── Supabase anonymous Auth + PostgREST reads + transactional RPC writes
          └── Seven PostgreSQL tables protected by RLS
```

The frontend is implemented with React, TypeScript, Vite, and Lucide icons. Supabase provides authentication, the Postgres database, transactional operations, and authorization through RLS. Vercel hosts the production frontend.

## Full database schema

The canonical, executable database definition is [`supabase_schema.sql`](https://github.com/SuperNova-W/nextplay-take-home/blob/main/supabase_schema.sql). It defines all application tables, foreign keys, constraints, indexes, Data API grants, and RLS policies in one reviewable source file.

### Entity definitions

| Table | Columns and defaults | Purpose |
| --- | --- | --- |
| `members` | `id uuid` primary key; `user_id uuid` defaulting to `auth.uid()`; `name text`; `avatar_color text`; `created_at timestamptz` | Assignable people within the current user's workspace |
| `labels` | `id uuid` primary key; `user_id uuid` defaulting to `auth.uid()`; `name text`; `color text`; `created_at timestamptz` | Reusable, color-coded task labels |
| `tasks` | `id uuid` primary key; `user_id uuid` defaulting to `auth.uid()`; `title text`; `description text`; `status text` default `todo`; `priority text` default `normal`; optional `due_date date`; `created_at timestamptz` | Core Kanban work items, without embedded assignment or label references |
| `task_assignees` | `task_id uuid`; `member_id uuid`; `user_id uuid` defaulting to `auth.uid()`; `created_at timestamptz`; primary key on `(task_id, member_id)` | Normalized many-to-many task assignments |
| `task_labels` | `task_id uuid`; `label_id uuid`; `user_id uuid` defaulting to `auth.uid()`; `created_at timestamptz`; primary key on `(task_id, label_id)` | Normalized many-to-many task labeling |
| `comments` | `id uuid` primary key; `task_id uuid`; optional `member_id uuid`; `user_id uuid` defaulting to `auth.uid()`; `content text`; `created_at timestamptz` | Per-task discussion messages |
| `activities` | `id uuid` primary key; `task_id uuid`; `user_id uuid` defaulting to `auth.uid()`; `action_type text`; `details text`; `created_at timestamptz` | Append-only human-readable audit history |

### Relationships and lifecycle rules

- `task_assignees.(task_id, user_id) → tasks.(id, user_id)` and `task_assignees.(member_id, user_id) → members.(id, user_id)`.
- `task_labels.(task_id, user_id) → tasks.(id, user_id)` and `task_labels.(label_id, user_id) → labels.(id, user_id)`.
- `comments.(task_id, user_id) → tasks.(id, user_id)`; deleting a task deletes its comments.
- `comments.(member_id, user_id) → members.(id, user_id)`; deleting a member preserves the comment and clears only `member_id`.
- `activities.(task_id, user_id) → tasks.(id, user_id)`; deleting a task deletes its activity history.
- Deleting a task, member, or label cascades its applicable join rows.

The `user_id` component prevents cross-owner references even if a client knows another row's UUID. Constraints limit names, colors, text lengths, status, priority, and activity types. Composite indexes cover ownership filtering, joins, and foreign-key cleanup paths.

### Authorization and Data API access

RLS is enabled on all seven `public` tables. Policies target the `authenticated` role and compare each row's `user_id` with `(select auth.uid())`:

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `members` | Own rows | Own rows | Own rows, with ownership preserved | Own rows |
| `labels` | Own rows | Own rows | Own rows, with ownership preserved | Own rows |
| `tasks` | Own rows | Own rows | Own rows, with ownership preserved | Own rows |
| `task_assignees` | Own rows | Own rows | Not granted | Own rows |
| `task_labels` | Own rows | Own rows | Not granted | Own rows |
| `comments` | Own rows | Own rows | Own rows, with ownership preserved | Own rows |
| `activities` | Own rows | Own rows | Not granted | Not granted |

The authenticated client role receives CRUD on `members`, `labels`, `tasks`, and `comments`; select/insert/delete on `task_assignees` and `task_labels`; and select/insert on `activities`. Anonymous guest users receive that authenticated role after Supabase Auth creates their session. The unauthenticated `anon` role receives no application-table grants. The frontend uses a publishable key; no secret key or `service_role` credential is shipped to the browser. Grants make the Data API callable, while RLS and composite constraints remain the authorization and integrity boundaries.

## Setup and operation

### Local setup

```bash
git clone https://github.com/SuperNova-W/nextplay-take-home.git
cd nextplay-take-home
npm ci
```

1. Create a Supabase project.
2. Enable anonymous sign-ins in Authentication providers.
3. Execute `supabase_schema.sql` in the Supabase SQL Editor for a new project, or apply the checked-in migration chain.
4. Confirm the seven application tables are exposed to the authenticated Data API role and that RLS remains enabled.
5. Create `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
```

6. Start or restart `npm run dev`.
7. Open the Vite URL; the board creates or restores the guest workspace automatically.

Missing credentials, partial credentials, invalid credentials, and configured load failures remain visible as blocking states; they do not activate a local/demo workspace.

The versioned chain begins with `20260723065946_secure_kanban_schema.sql`, followed by `20260723070236_cover_composite_foreign_keys.sql` and `20260723073541_atomic_workspace_writes.sql`. Verify the full chain with a local `npx supabase db reset`, preview the remote operation with `npx supabase db push --dry-run`, and then run `npx supabase db push`. The SQL Editor path and initial migration path are alternatives for a new project; do not apply both.

## Advanced features

- **Compound discovery:** Case-insensitive title/description search combines with priority, assignee, and label filters.
- **Operational metrics:** Total, active, completed, and overdue values update from current task state.
- **Due-date intelligence:** Cards distinguish overdue, due today, due tomorrow, near-term, future, and completed dates.
- **Inclusive status movement:** Pointer drag-and-drop is complemented by keyboard and touch-friendly status controls.
- **Rich task drawer:** Titles and descriptions auto-save on blur; stage, priority, multiple assignees, due date, and labels are editable in place.
- **Accessible overlays:** The task drawer and management dialogs trap focus, close with Escape, and restore focus when dismissed.
- **Workspace metadata:** Users can create, edit, and delete assignable team members and reusable custom labels.
- **Discussion context:** Each task has a comment thread, author identity, timestamps, and a card-level comment count.
- **Activity history:** Creates, edits, moves, assignments, and comments generate a readable timeline.
- **Atomic related writes:** Transactional database operations keep task relations and comment activity synchronized.
- **Explicit auth/configuration state:** The board unlocks only after an anonymous Supabase session exists; missing or failing Supabase configuration remains visible and retryable.
- **Optional account access:** Users can sign in to an account workspace without making login mandatory for guests.

## Testing and security

The repository defines the following release checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Vitest and Testing Library provide automated unit, component, and integration coverage for date logic, database mappers, the storage context, cards, the board, and the application shell.

With `.env.local` configured for the Supabase project and anonymous sign-ins enabled, `npm run verify:supabase` creates two independent anonymous sessions and checks task isolation, cross-owner relationship/comment/activity rejection, child-row privacy, and append-only activity permissions. This verification passed against the configured Supabase project on July 23, 2026.

A final manual pass should verify automatic guest workspace creation, optional sign-in/sign-out, task creation and deletion, every editable task field, multiple assignees, movement through pointer/keyboard/touch controls, combined filters, member and label editing, comments and history, retry behavior, guest cloud persistence after refresh, and isolation between a normal window and a private/incognito window.

Security is enforced in the database rather than inferred from the UI:

- Every application row carries the current user's ID.
- RLS is enabled on all seven exposed application tables.
- Insert and update checks prevent ownership reassignment, while composite foreign keys prevent cross-owner relationships.
- Activity rows are append-only to the client.
- Transactional database operations keep related task/comment and activity changes atomic.
- Explicit least-privilege grants limit each table to the operations required by the UI.
- Only the browser-safe publishable key is used in frontend configuration.
- Anonymous sessions are isolated, and clearing browser site data creates a new guest identity that cannot access rows owned by the previous anonymous user. Optional sign-in uses the same `auth.uid()`-scoped RLS model for account workspaces.

## Trade-offs and improvements

1. **Anonymous guest identity:** Guest access matches the assessment and removes onboarding friction, while optional sign-in supports account workspaces. Guest data is browser/session-bound unless account linking or migration is added later.
2. **Members are workspace metadata:** They are assignable display records, not authenticated collaborators. A production collaboration model would add workspaces, memberships, invitations, and roles with workspace-scoped RLS.
3. **Normalized relationships:** The join tables add reads and migration complexity, but provide multiple assignees, many-to-many labels, and enforceable same-owner integrity.
4. **No persisted card rank:** Status movement does not persist order within a column. A fractional rank or sortable position would enable deterministic ordering.
5. **No guest-to-account merge yet:** Clearing site data or switching browsers creates a new guest user, and signing in switches to the account workspace rather than migrating guest rows. Production account-linking would be needed for cross-device recovery.
6. **No Realtime subscription:** Supabase persists request/response CRUD, but concurrent clients do not receive live changes. Realtime channels are the next step for shared workspaces.
7. **Fixed stages:** Configurable workflows would require stage records, per-workspace ordering, and migration of existing status values.
8. **Testing depth:** Database-level pgTAP policy tests and browser-level end-to-end coverage would complement the current unit, component, integration, and two-user verification tooling.

## How to evaluate

1. Open the live application.
2. Wait for the anonymous guest workspace to open automatically.
3. Create a task, move it across the four columns, and edit its title, description, priority, due date, assignees, and labels.
4. Add a comment and confirm the activity timeline updates.
5. Refresh the browser to confirm guest-session persistence.
6. Open a private/incognito window to confirm a second anonymous guest sees only its own workspace data.

## Closing summary

NextPlay Kanban prioritizes a complete, reviewable product slice: an accessible task workflow, a clear frontend architecture, normalized relational data, atomic Supabase writes, database-enforced tenant isolation, and explicit guest-auth/configuration recovery. The implementation deliberately keeps the collaboration model small while leaving clear upgrade paths for account linking, shared authenticated teams, ordered cards, Realtime updates, and stronger end-to-end verification.
