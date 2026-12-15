# Taskboard

An installable, single-user task management PWA with project folders, a permanent Inbox, expandable subtasks, light and dark themes, and read-only offline access.

## Technology stack

- Angular 20 standalone components, signals, RxJS and Angular CDK drag and drop
- Java 21, Spring Boot 3.5, Spring Data JPA and Hibernate
- PostgreSQL 17 and Flyway database migrations
- Docker Compose and Nginx
- Jasmine, Karma, JUnit and Testcontainers

## Quick start: Docker Compose

Prerequisites: Docker Engine (or Docker Desktop) and the Compose plugin. Internet access is needed for the first build.

From the repository root:

```bash
docker compose up --build -d
```

Open [http://localhost:8081](http://localhost:8081). Nginx serves the production Angular PWA and proxies `/api` to Spring Boot. The browser uses one origin, so cross-origin API requests are unnecessary. The frontend is bound to localhost. The backend may need a few seconds to initialize; use the app's Refresh button if necessary.

```bash
docker compose ps
docker compose logs -f backend
curl http://localhost:8081/api/board
```

Stop and remove containers while retaining database data:

```bash
docker compose down
```

Restart using existing images:

```bash
docker compose up -d
```

**Do not use `docker compose down -v` unless you intend to erase the database.**

## Local development

Prerequisites: Java 21, Maven 3.9+, Node.js 22.12+ (or another supported Angular 20 Node release), npm and Docker.

If the full Compose stack is running, stop its frontend and backend before starting the development servers.

From the repository root:

```bash
docker compose stop frontend backend
docker compose up -d postgres
```

PostgreSQL is available on `127.0.0.1:5433`. The host Spring Boot application defaults to the following connection settings:

| Setting | Default |
|---|---|
| JDBC URL | `jdbc:postgresql://localhost:5433/taskboard` |
| Database | `taskboard` |
| Username | `taskboard` |
| Password | `taskboard-local` |
| Backend port | `8080` |

Terminal 1 (backend):

```bash
cd backend
mvn spring-boot:run
```

Terminal 2 (frontend):

```bash
cd frontend
npm ci
npm start
```

Open [http://localhost:4200](http://localhost:4200). The Angular development proxy forwards `/api` requests to the backend on port 8080. The service worker is disabled during normal development. Use the Docker production build for installability and offline app-shell testing.

Both development and Docker deployments use the same PostgreSQL volume. Changes made in either environment are visible in the other after refreshing.

## Features

- Create, rename and delete custom project folders.
- Every task belongs to exactly one project. The permanent Inbox is the default project and cannot be renamed or deleted.
- Create and edit tasks with optional notes, and select a project when creating them.
- Move tasks using their three-dot menu or drag their grip onto a project in the sidebar. On narrow screens, use the menu as an alternative to touch dragging.
- View All tasks, Inbox or an individual project.
- Complete or reopen tasks. Completed tasks remain visible with strikethrough and completion timestamps.
- Add, edit, complete, reopen and delete subtasks using a task's menu or expandable checklist. Each task displays a completed/total subtask count.
- Parent and subtask completion are independent. Board progress and status filters count parent tasks only.
- Search task titles, notes and subtask titles, and filter active or completed tasks.
- Deleting a custom project moves all its tasks, including completed tasks and their subtasks, into Inbox.
- Explicit task deletion requires confirmation and removes its subtasks.
- Switch between light and dark themes and use the responsive layout on mobile devices.

## Architecture

```text
Browser / installed PWA
    Angular standalone components + signals + CDK
    Service worker (app shell) + localStorage (last board)
                        |
                  HTTP /api (JSON)
                        |
        Nginx or Angular development proxy
                        |
             Spring Boot REST controller
                        |
             Transactional BoardService
                        |
            Spring Data JPA / Hibernate
                        |
                 PostgreSQL 17
                        |
                 Persistent volume
```

### Frontend

| File or directory | Responsibility |
|---|---|
| `frontend/src/app/models/` | Typed board, project, task, subtask and UI models |
| `app.component.ts` | Main UI orchestration, dialogs and interaction handlers |
| `task/` | Task rendering, menus, checklist and drag-and-drop interactions |
| `services/board-api.service.ts` | HTTP requests to the REST API |
| `services/board-state.service.ts` | Board state, computed views, filters, connectivity and mutations |
| `services/board-cache.service.ts` | Cached board persistence and normalization |
| `services/pwa.service.ts` | Installation prompt handling |
| `services/theme.ts` | Theme management |

Paths in this table other than the first are relative to `frontend/src/app/`.

### Backend

The backend separates REST controllers and DTOs, domain entities, repositories, transactional business logic and API error handling. Java entities use UUID primary keys. API responses represent these identifiers as strings.

### Relational data model

```text
projects (1) ────── (many) tasks (1) ────── (many) subtasks
```

| Table | Important fields |
|---|---|
| `projects` | `id`, `name`, `created_at`, `is_inbox` |
| `tasks` | `id`, `project_id`, `title`, `notes`, `completed`, `created_at`, `completed_at` |
| `subtasks` | `id`, `task_id`, `title`, `completed`, `created_at`, `completed_at`, `position` |

- `tasks.project_id` is a required foreign key to `projects.id`, with restricted project deletion.
- `subtasks.task_id` is a required foreign key to `tasks.id`, with cascading deletion.
- Foreign-key lookup indexes support project and task queries.
- A partial unique index prevents more than one Inbox in the current single-user schema. The initial migration creates Inbox.
- Project deletion reassigns tasks to Inbox before removing the project, within a database transaction.
- Subtasks are separate relational records with persisted ordering. They have one level of nesting and a limit of 200 per parent.
- Moving a parent task preserves its subtasks. Deleting a parent removes its subtasks.

### Database migrations

Flyway migration scripts live under `backend/src/main/resources/db/migration/`. Flyway applies pending migrations and validates applied migrations on backend startup. Hibernate validates entity mappings against the database (`ddl-auto=validate`) rather than automatically modifying the schema.

Add a new versioned migration for future schema changes. Do not modify a migration that has already been applied to a database that must be preserved.

## PostgreSQL configuration and persistence

The Compose service is `postgres`. Its named volume, `taskboard-postgres-data`, is mounted at `/var/lib/postgresql/data`. Under the default Compose project name the Docker volume is `taskboard_taskboard-postgres-data`.

The database host port is bound to `127.0.0.1:5433`; the containerized backend uses `postgres:5432` on the Compose network.

Optional: copy `.env.example` to `.env` before first initialization and set a local database password:

```dotenv
TASKBOARD_DB_PASSWORD=taskboard-local
```

The default password is for local development only. Compose supplies the configured password to PostgreSQL and the backend. A backend started directly on the host does not automatically inherit Compose's `.env` file; export `SPRING_DATASOURCE_PASSWORD` with the matching value if you changed the password.

Spring Boot also supports `SPRING_DATASOURCE_URL` and `SPRING_DATASOURCE_USERNAME` for alternate database connections. Changing initialization environment variables after PostgreSQL has created its data directory does not rotate the existing database credentials.

### Backups

Create a PostgreSQL custom-format backup from the repository root while the database service is running:

```bash
docker compose exec -T postgres pg_dump -U taskboard -d taskboard -Fc > taskboard-backup.dump
```

Store backups securely outside the repository. Test restoration into a separate database before relying on a backup. The following is an example using a new, unused database name:

```bash
docker compose exec -T postgres createdb -U taskboard taskboard_restore_test
docker compose exec -T postgres pg_restore -U taskboard -d taskboard_restore_test --exit-on-error < taskboard-backup.dump
```

These backup/restore commands are documented examples; they were not part of the migration verification run.

### Upgrading from earlier storage versions

This PostgreSQL version is a fresh-schema migration, not an automatic transfer of existing MongoDB or H2 records. Preserve and export any legacy data you need before removing old volumes. The PostgreSQL database initially contains a permanent Inbox with no tasks. Legacy browser board snapshots use a different cache key and are not imported into PostgreSQL.

## PWA and offline behavior

The production frontend includes an Angular service worker, installation manifest and standalone display support. Use the in-app install button when supported, the browser's installation UI, or Safari's Share > Add to Home Screen on iOS. Installability requires localhost or HTTPS. The default Compose bindings are local-only; phone access requires an appropriately secured deployment.

The service worker caches the app shell. Successful board responses are saved to localStorage. After an initial online load, cached tasks can be displayed when the backend or network is unavailable.

- Offline editing is not supported; mutations remain disabled until the server is reachable.
- When browser connectivity returns, the application attempts to refresh automatically. Manual Refresh also checks current browser connectivity and retries the API.
- If a write times out or its result cannot be confirmed, refresh before retrying to avoid duplicate operations.
- Browser storage restrictions can prevent cached board access.
- Browser online status alone does not guarantee backend availability.

### Troubleshooting an outdated frontend

If a rebuilt Docker application displays an older UI, first open `http://localhost:8081` in a private browser window. If the new version appears, the regular window is likely using an older service worker or cached assets.

Close existing app windows and reopen online. If necessary, unregister the service worker for `localhost:8081` using browser developer tools and perform a hard refresh. In Firefox, the registration can be inspected at `about:debugging#/runtime/this-firefox`.

Clearing browser site data can remove the local offline snapshot and preferences, but does not delete PostgreSQL data. Automatic update notifications and an explicit update action are planned improvements.

## REST API

All successful board endpoints return the current board (`projects` and `tasks` arrays), so the frontend can reconcile with persisted state. Project responses include the `inbox` flag; task responses include a non-null `projectId` and nested subtask views. Validation errors return HTTP 400, missing IDs return 404, and database integrity conflicts may return 409.

| Method | Endpoint | JSON body / behavior |
|---|---|---|
| GET | `/api/board` | Return current board |
| POST | `/api/projects` | `{"name":"Work"}` |
| PUT | `/api/projects/{id}` | `{"name":"New name"}` |
| DELETE | `/api/projects/{id}` | Move tasks to Inbox and delete custom project |
| POST | `/api/tasks` | `{"title":"Write code","notes":"Optional","projectId":null}` |
| PUT | `/api/tasks/{id}` | `{"title":"Updated","notes":"Details"}` |
| PATCH | `/api/tasks/{id}/project` | `{"projectId":"<project-uuid>"}` or `{"projectId":null}` |
| PATCH | `/api/tasks/{id}/completion` | `{"completed":true}` |
| DELETE | `/api/tasks/{id}` | Delete task and its subtasks |
| POST | `/api/tasks/{id}/subtasks` | `{"title":"First step"}` |
| PUT | `/api/tasks/{id}/subtasks/{subtaskId}` | `{"title":"Updated step"}` |
| PATCH | `/api/tasks/{id}/subtasks/{subtaskId}/completion` | `{"completed":true}` |
| DELETE | `/api/tasks/{id}/subtasks/{subtaskId}` | Delete specified subtask |

A null or blank project ID in a project-assignment request resolves to Inbox. The persisted task always has a project ID. Attempts to rename or delete Inbox are rejected by the backend.

## Testing

### Backend integration tests

Docker must be running and accessible to Maven. Testcontainers starts a disposable PostgreSQL instance rather than using the development database.

```bash
cd backend
mvn test
```

The tests cover project and task operations, Inbox behavior, completion, project reassignment, validation and subtask operations. The Docker image build skips execution of integration tests; run them on a Docker-enabled host or CI worker.

### Frontend tests

```bash
cd frontend
npm ci
npx tsc --noEmit -p tsconfig.spec.json
npm run test:ci
npm run build
```

The CI test command uses Karma, Jasmine and ChromeHeadless. A compatible Chrome/Chromium executable must be available. Use `npm test` for interactive development testing.

Frontend coverage includes TaskComponent, ThemeService and BoardStateService: caching, connectivity recovery, filtering, project selection, mutation protection and error handling.

### Migration verification results

| Suite | Passed |
|---|---:|
| Backend integration tests | 11/11 |
| Frontend unit tests | 44/44 |
| Manual functional checks | 12/12 |
| Offline recovery checks | 10/10 |
| Docker deployment checks | 9/9 |
| Total | 86/86 |

These are the reported results of the PostgreSQL migration verification, not a guarantee that every future change passes. Follow [MANUAL-TESTS.md](MANUAL-TESTS.md) for repeatable browser and deployment checks.

## Scope and limitations

Taskboard is currently a personal, single-user application. There is no authentication, per-user authorization, offline write queue, reminder service or automatic cross-device refresh. The current database has a single global Inbox. Multi-user authentication and per-user data isolation are planned for the next development phase.

Do not expose this version to the public internet. Before public deployment, implement authentication, authorization, appropriate web security controls, HTTPS, secure credential management and tested backups. The Compose PostgreSQL instance is a single local database, not a highly available production cluster. Transactional operations improve database consistency but do not alone establish that multiple backend replicas are safe.
