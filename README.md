# Taskboard

An installable, single-user to-do list PWA with project folders and expandable subtasks. Angular 20 standalone components, signals, Angular CDK drag and drop, Java 21, Spring Boot 3.5, Spring Data MongoDB, and a persistent MongoDB 8.0 database.

## Quick start: Docker Compose

Prerequisites: Docker Engine (or Docker Desktop) and the Compose plugin. Internet access is needed on the first build to download dependencies and images.

From the directory containing `compose.yaml`:

```sh
docker compose up --build -d
```

Open **http://localhost:8081**. The Nginx frontend serves the production Angular PWA and forwards `/api` to Spring Boot. The browser uses one origin, so CORS configuration is unnecessary. The HTTP port is bound to localhost for safety. The backend may need a few seconds to start; use Refresh in the app if it initially shows a connection error.

```sh
docker compose logs -f
# Stop while retaining tasks and projects:
docker compose down
# Do NOT use `down -v` unless you want to erase the database.
```

## Local development (Angular and Spring Boot on the host)

Prerequisites: Java 21, Maven 3.9+, Node.js 22.12+ (or a supported newer Angular 20 Node release), npm.

Start only MongoDB (requires Docker, or use an existing MongoDB server via `MONGODB_URI`):

```sh
docker compose -f compose.yaml -f compose.dev.yaml up --build -d mongodb
```

The dev override publishes MongoDB only on localhost. The default Spring Boot connection URI is `mongodb://taskboard:taskboard-local@localhost:27017/taskboard?authSource=taskboard`. If you change the password, set `MONGODB_URI` to the corresponding URI before starting Spring Boot.

Terminal 1:

```sh
cd backend
mvn spring-boot:run
```

Terminal 2:

```sh
cd frontend
npm install
npm start
```

Open **http://localhost:4200**. Angular's dev proxy forwards `/api/**` to port 8080. The service worker is disabled in development. To test actual installability, use the Docker production build, or host `frontend/dist/taskboard/browser` with a web server that proxies `/api/` to the backend.

## What you can do

- Create, rename and delete project folders; each task belongs to at most one project.
- Create tasks with optional notes, edit them and select a project when creating them.
- Use the three-dot menu > Move to > project name, or drag the grip (`⠿`) on a task onto a project folder in the sidebar. On mobile the folders appear above the list; the menu is an alternative to touch dragging.
- Drop or move a task to Inbox to remove its project association.
- Select All tasks, Inbox, or a project to view the appropriate tasks.
- Complete a task by clicking its checkbox. It moves to the Completed section and its text is struck through. Click again to reopen it.
- Add subtasks from a task’s three-dot menu or its expandable checklist. Edit, complete, reopen or explicitly delete each subtask. Completed subtasks remain visible with strikethrough.
- Each task shows its completed/total subtask count. Parent and subtask completion are independent; board progress and status filters count parent tasks only.
- Filter active/completed tasks, search task titles, notes and subtask titles, and see completion counts/progress.
- Explicitly delete a task after confirmation. Deleting a project preserves all its tasks by moving them to Inbox, including completed ones.
- Use your operating system's light or dark appearance. The layout adapts to mobile.

## PWA and offline behavior

The production build includes an Angular service worker, install manifest, maskable icon, and standalone display. Use the Install app button when the browser offers an install event, Chrome/Edge's install menu, or Safari's Share > Add to Home Screen on iOS. Installability requires localhost or HTTPS. To use it from a phone, deploy behind HTTPS; the default Compose configuration intentionally doesn't expose it to other devices.

The service worker caches the app shell. After a successful server request the board is also saved in localStorage. After the first online load, the installed app can open and display the last saved board offline. **Offline editing is not implemented:** mutations are disabled until a successful connection/refresh. No queued writes or background sync are implied. A timed-out mutation may have been committed on the server, so refresh before retrying. If browser storage is blocked, offline board data may not be available.

## Architecture

```text
Browser / installed PWA
  Angular standalone UI + signals + CDK drag/drop
  Angular service worker (app shell) + localStorage (last saved board)
                  |
            HTTP /api (JSON)
                  |
  Nginx (Docker) or Angular dev proxy
                  |
     Spring Boot REST controller
                  |
      Board service (single instance)
                  |
          Spring Data MongoDB
                  |
         MongoDB (projects + tasks collections)
```

The `projects` and `tasks` collections use UUID string IDs. Each task holds a nullable `projectId` reference (indexed), not an embedded project or array of parent tasks. Subtasks are embedded in their parent task document as a `subtasks` array. Each has a UUID, title, completion flag and creation/completion timestamps. Subtasks have one level of nesting and a 200-item limit per parent. They inherit project membership from their parent, so moving a task or deleting its project preserves all subtasks. Explicit parent deletion removes its embedded subtasks after a confirmation. A task with no project appears in Inbox. Completion stores `completed` and `completedAt` without deleting the task. Spring Boot validates project references and detaches tasks before deleting a folder. The service serializes operations within one JVM; multi-document changes are not transactional on the standalone MongoDB server. A failure during folder deletion can leave some tasks detached, but does not delete them. Do not run multiple backend replicas or write directly to the database without revisiting this design (replica-set transactions and concurrency control).

### MongoDB configuration and persistence

- `taskboard-mongo-data` is mounted at `/data/db`. `docker compose down` preserves it; `down -v` destroys it.
- The MongoDB service initializes a dedicated `taskboard` database user with `readWrite` access only to that database. The admin credentials are separate. MongoDB is not published to the host in normal Compose mode.
- Optional: copy `.env.example` to `.env` and choose unique URL-safe passwords (letters, numbers, hyphens, underscores) before the first launch. Initialization runs only on an empty MongoDB volume; changing `.env` later does not rotate existing database credentials. For other passwords, percent-encode URI credentials appropriately.
- For an existing MongoDB deployment or Atlas, configure `MONGODB_URI` with its connection string and database name; the default Compose configuration uses the bundled MongoDB service.
- Back up the MongoDB database with `mongodump` and test restoration. Local development using the Compose dev override shares the same MongoDB volume as the full Compose stack.

### Upgrading from the H2 version

Stop the old stack with `docker compose down` in its directory (without `-v`), then start the MongoDB version. It uses a different named volume and a new browser cache key. Existing H2 data is **not automatically migrated**. Keep the old H2 volume or `backend/data` files if you need to export tasks later; the new database starts empty.

### Upgrading from the MongoDB version without subtasks

Stop the existing stack with `docker compose down` (never `-v`), replace the source in the same Compose project directory, then run `docker compose up --build -d`. Keep the same Compose project name and volume so the existing MongoDB data is reused. Back up the database first. Existing task documents without `subtasks` are interpreted as empty checklists; no database migration or volume reset is required. Older cached browser snapshots are also normalized. If the installed PWA still displays the previous UI after rebuilding, close all app windows and reopen it online to activate the new service worker version.

## REST endpoints

All successful endpoints return the current board (`{projects: [...], tasks: [...]}`), allowing the UI to reconcile with persisted state. Validation failures return 400; missing project/task IDs return 404.

| Method | Endpoint | JSON body |
|---|---|---|
| GET | `/api/board` | — |
| POST | `/api/projects` | `{"name":"Work"}` |
| PUT | `/api/projects/{id}` | `{"name":"New name"}` |
| DELETE | `/api/projects/{id}` | — (tasks move to Inbox) |
| POST | `/api/tasks` | `{"title":"Write code","notes":"Optional","projectId":null}` |
| PUT | `/api/tasks/{id}` | `{"title":"Updated","notes":"Details"}` |
| PATCH | `/api/tasks/{id}/project` | `{"projectId":"<project-uuid>"}` or `{"projectId":null}` |
| PATCH | `/api/tasks/{id}/completion` | `{"completed":true}` |
| DELETE | `/api/tasks/{id}` | — (also deletes embedded subtasks) |
| POST | `/api/tasks/{id}/subtasks` | `{"title":"First step"}` |
| PUT | `/api/tasks/{id}/subtasks/{subtaskId}` | `{"title":"Updated step"}` |
| PATCH | `/api/tasks/{id}/subtasks/{subtaskId}/completion` | `{"completed":true}` |
| DELETE | `/api/tasks/{id}/subtasks/{subtaskId}` | — |

## Testing

```sh
cd backend
mvn test
cd ../frontend
npm install
npm run build
```

Backend integration tests use Testcontainers to start a disposable real MongoDB 8.0 instance. Docker must be running and available to Maven. They cover creating/editing projects and tasks, moving folders, preserving tasks on folder deletion, persisting completion/reopening, validation and unknown IDs. Additional tests cover subtask CRUD, independent completion, project moves, legacy MongoDB documents and rejection of cross-parent subtask requests. The Docker image build skips executing integration tests because it cannot launch sibling containers; run `mvn test` on the host or in a Docker-enabled CI environment. For browser testing, follow `MANUAL-TESTS.md`.

## Scope and limitations

This is a personal, single-user starter app, not an authenticated multi-tenant service. There is no login, per-user authorization, offline write queue, reminder service, or automatic cross-device refresh. Do not expose the backend or app to the public internet without adding authentication and authorization, HTTPS, CSRF protections where appropriate, backups and database migrations. The Compose MongoDB service is a single standalone node, not a highly available production cluster. Use replica-set transactions for cross-document atomicity and a managed or properly secured MongoDB deployment for production. The dependency manifest uses compatible patch ranges for Angular; a lockfile is generated at first `npm install` (commit it for reproducible future builds).

Verification note: the subtask source and configuration changes were reviewed and checked for basic syntax/structure. The authoring environment had Node and Java but no Maven, Docker, or dependency registry access; the Angular build, Spring tests and browser drag-and-drop/PWA behavior could not be executed there. Run the commands and manual checks above before relying on this app.
