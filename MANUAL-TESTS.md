# Browser smoke-test checklist

Use a disposable test database or dedicated test records. Do not erase an existing database just to run this checklist. Use the production Docker build for PWA and deployment checks.

## Setup

From the repository root:

```bash
docker compose up --build -d
docker compose ps
docker compose logs --tail=100 backend
curl http://localhost:8081/api/board
```

Open `http://localhost:8081`. For a repeatable clean-browser test, use a fresh browser profile or private window where supported; use a regular profile for installation and persistent offline tests.

## Projects and Inbox

- [ ] On a fresh database, verify that exactly one Inbox exists and contains no tasks.
- [ ] Verify that Inbox appears only once in the sidebar and cannot be renamed or deleted.
- [ ] Create Work and Personal projects. Both appear in the sidebar.
- [ ] Create a task from All tasks without choosing a custom project. It appears in Inbox.
- [ ] Create a task directly within Work. Verify its project membership.
- [ ] Use the three-dot menu to move an Inbox task to Work. It leaves Inbox and appears in Work.
- [ ] From All tasks, drag its grip onto Personal. It appears in Personal and no longer appears in Work.
- [ ] Drag the task onto Inbox. Its project label changes to Inbox.
- [ ] Rename a custom project. Its tasks retain their membership.
- [ ] Create a completed and an active task in a custom project. Delete that project and confirm both tasks remain in Inbox with their original completion states.
- [ ] Verify that project task counts update after task creation, completion, movement and deletion.

## Tasks, filtering and themes

- [ ] Create a task with a title and notes, then edit both fields.
- [ ] Mark a task complete; verify strikethrough, completed section and completion count. Refresh and verify it remains completed. Reopen it.
- [ ] Try All, Active and Completed filters.
- [ ] Search by task title and notes, including case-insensitive matches.
- [ ] Select Inbox or a custom project and verify that only its tasks are shown.
- [ ] Verify manual deletion requires confirmation; cancel once, then confirm.
- [ ] Switch between light and dark themes.
- [ ] Resize to a narrow phone viewport; test the task menu and touch drag where supported.

## Subtasks

- [ ] From a task menu, choose Add subtask and enter a title. The checklist opens and displays 0/1 subtasks.
- [ ] Add another subtask using the checklist button; verify 0/2.
- [ ] Complete one subtask, verify it stays crossed out and the counter becomes 1/2. Refresh, expand again and verify persistence.
- [ ] Complete the parent task and verify that the incomplete subtask stays incomplete. Reopen either independently.
- [ ] Rename one subtask; verify the parent title is unaffected. Search for the subtask title; its parent appears.
- [ ] Collapse and expand the checklist. Move the parent into a different project; all subtasks follow. Delete that project; the parent and checklist remain in Inbox.
- [ ] Verify subtask order is preserved after refreshing.
- [ ] Cancel subtask deletion, then confirm it. Only that item disappears.
- [ ] Verify that deleting a parent task requires confirmation and deletes its subtasks.
- [ ] Verify that offline cached subtasks remain visible and read-only.

## Offline connectivity and recovery

Begin online with a successfully loaded board. Use browser offline simulation or disconnect networking as appropriate. Note that disconnecting Wi-Fi alone may not interrupt access to a localhost backend.

- [ ] Verify the application starts connected and allows writes.
- [ ] Simulate loss of connectivity and verify the offline or unavailable status appears.
- [ ] Verify that previously cached tasks and projects remain visible.
- [ ] Verify that write operations are disabled while offline.
- [ ] Restore connectivity and verify automatic reconnection when the browser reports an online event.
- [ ] Verify that the in-app Refresh button recognizes restored connectivity without requiring a browser reload.
- [ ] Verify that write operations are enabled after a successful server response.
- [ ] Stop the backend while the app is open (`docker compose stop backend`). Verify that a failed request displays a clear error and that the app becomes read-only when server availability cannot be confirmed.
- [ ] Restart the backend (`docker compose start backend`) and use Refresh. Verify normal operation returns.
- [ ] Verify the board is reconciled before retrying a write whose outcome was uncertain.

## PWA installation and updates

- [ ] On localhost or HTTPS, inspect the service worker and manifest using browser developer tools.
- [ ] Install the application using a supported browser's installation UI.
- [ ] Load the board online and allow the service worker to cache the app shell.
- [ ] Simulate offline access and reopen or reload the installed app. Verify cached data is available and read-only.
- [ ] Restore connectivity and verify the app recovers.
- [ ] After rebuilding the production frontend, verify the expected application version loads.
- [ ] If an outdated UI appears, compare with a private window. Close old app windows and reopen online; if necessary unregister the old service worker and hard refresh. Verify the current UI appears and server data remains intact.

Automatic update notifications are not yet implemented. The last check documents the current manual recovery procedure, not automatic update behavior.

## Full Docker deployment and persistence

- [ ] Confirm frontend, backend and PostgreSQL containers are running; PostgreSQL is healthy.
- [ ] Confirm backend startup succeeds and Flyway validates the migration history.
- [ ] Confirm `curl http://localhost:8081/api/board` returns the current board through Nginx.
- [ ] Verify the expected frontend and light/dark themes load.
- [ ] Confirm existing development records remain visible in the containerized app.
- [ ] Create a Docker Test project, task and subtask; complete a task or subtask.
- [ ] Restart the services and verify the test data, IDs, membership and completion state remain intact.

```bash
docker compose restart
```

- [ ] Remove and recreate containers without removing volumes. Wait for backend startup, then refresh and verify the test data remains intact.

```bash
docker compose down
docker compose up -d
```

- [ ] Delete Docker Test and verify its tasks and subtasks move to Inbox with completion preserved.
- [ ] Delete only the disposable test tasks when finished, if desired.

**Never use `docker compose down -v` for a persistence test.** It removes the named database volume.

## Recording results

Record the commit or branch tested, browser, environment, date, and any failed or skipped checks. This expanded checklist is intended for future runs; its boxes are intentionally unchecked. The migration's previously reported automated and manual results are recorded in `README.md`.
