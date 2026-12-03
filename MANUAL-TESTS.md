# Browser smoke-test checklist

Use a fresh database and the production Docker build for PWA checks.

- [ ] Create projects Work and Personal. Both appear in the sidebar.
- [ ] Create a task in All tasks with no project. It appears in Inbox.
- [ ] Use its three-dot menu to move it to Work. It leaves Inbox and appears in Work.
- [ ] From All tasks, drag its grip onto Personal. It appears in Personal and no longer appears in Work.
- [ ] Drag a task back onto Inbox. Its project label changes to Inbox.
- [ ] Mark a task complete; verify strikethrough, completed section, and completion count. Refresh and verify it remains completed. Reopen it.
- [ ] Edit title and notes, rename its folder, and check that task membership and completion are preserved.
- [ ] Create a completed and an active task in a project. Delete that project and confirm both tasks remain in Inbox with their original completion states.
- [ ] Try the Active and Completed filters and title/notes search.
- [ ] Verify manual deletion requires confirmation; cancel once, then confirm.
- [ ] Refresh after restarting the backend and MongoDB (`docker compose restart backend mongodb`). Data should remain. Also check `docker compose down` followed by `docker compose up -d` without `-v`.
- [ ] Resize to a narrow phone viewport; test task menu and touch drag.
- [ ] On localhost or HTTPS, check DevTools > Application for the service worker and manifest. Install via supported browser UI.
- [ ] Once the app shell has been cached and the board loaded, disconnect networking and reload. Cached tasks remain visible; mutations are disabled.
- [ ] Restore networking and press Retry/Refresh; changes are enabled after the server responds.
- [ ] Stop the backend while the app is open; verify failed writes display a clear error and the app becomes read-only until refresh.

## Subtasks

- [ ] From a task menu, choose Add subtask; enter a title. The checklist opens and displays 0/1 subtasks.
- [ ] Add another subtask using the checklist button; verify 0/2.
- [ ] Complete one subtask, verify it stays crossed out and the counter becomes 1/2. Refresh, expand again, and verify persistence.
- [ ] Complete the parent task and verify that the incomplete subtask stays incomplete. Reopen either independently.
- [ ] Rename one subtask; verify the parent title is unaffected. Search for the subtask title; its parent appears.
- [ ] Collapse and expand the checklist. Drag the parent into a different project; all subtasks follow. Delete that project; the parent and checklist remain in Inbox.
- [ ] Cancel subtask deletion, then confirm it. Only that item disappears. Parent deletion warns about embedded subtasks and deletes them with the parent.
- [ ] Upgrade an existing MongoDB board without resetting the volume. Older tasks should display empty checklists. Offline cached boards should display subtasks read-only.
