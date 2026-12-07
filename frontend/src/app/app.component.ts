import { A11yModule } from '@angular/cdk/a11y';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, signal, inject, HostListener, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DragDropModule, CdkDragDrop } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, firstValueFrom, timeout } from 'rxjs';
import { BoardApi, Board, Project, Task, Subtask } from './board-api';
import { TaskComponent } from './task/task.component';
import { ThemeService } from './services/theme';

type Scope = string;
type Filter = 'all' | 'active' | 'completed';
type Editor = { 
  kind: 'task' | 'project' | 'subtask'; 
  parentId?: string; 
  id: string | null; 
  title: string; 
  notes: string; 
  projectId: string | null 
};
interface InstallPrompt extends Event { 
  prompt(): Promise<void>; 
  userChoice: Promise<{ 
    outcome: string 
  }>; 
}
const CACHE = 'taskboard.snapshot.mongo.v1';
function normalizeBoard(board: Board): Board {
  return { ...board, tasks: board.tasks.map(t => ({ ...t, subtasks: Array.isArray(t.subtasks) ? t.subtasks : [] })) };
}
function cachedBoard(): Board {
  try { 
    const raw = JSON.parse(localStorage.getItem(CACHE) ?? 'null'); 
    if (Array.isArray(raw?.projects) && Array.isArray(raw?.tasks)) 
      return normalizeBoard(raw); 
    } catch { /* storage may be unavailable */ }
  return { 
    projects: [], 
    tasks: [] };
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, DragDropModule, NgTemplateOutlet, A11yModule, TaskComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {

  private api = inject(BoardApi);
  readonly board = signal<Board>(cachedBoard());
  readonly scope = signal<Scope>('all');
  readonly filter = signal<Filter>('all');
  readonly search = signal('');
  readonly online = signal(navigator.onLine);
  readonly reachable = signal(false);
  readonly busy = signal(false);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly expanded = signal<ReadonlySet<string>>(new Set<string>());
  readonly menu = signal<string | null>(null);
  readonly installPrompt = signal<InstallPrompt | null>(null);
  readonly canWrite = computed(() => this.online() && this.reachable() && !this.busy());
  readonly selectedProject = computed(() => this.board().projects.find(p => p.id === this.scope()));
  readonly heading = computed(() => this.scope() === 'all' ? 'All tasks' : this.scope() === 'inbox' ? 'Inbox' : this.selectedProject()?.name ?? 'Project');
  readonly scoped = computed(() => this.board().tasks.filter(t => this.scope() === 'all' || t.projectId === (this.scope() === 'inbox' ? null : this.scope())));
  readonly completedCount = computed(() => this.scoped().filter(t => t.completed).length);
  readonly progress = computed(() => this.scoped().length ? Math.round(100 * this.completedCount() / this.scoped().length) : 0);
  readonly visible = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.scoped().filter(t => (this.filter() === 'all' || t.completed === (this.filter() === 'completed')) && (!query || `${t.title} ${t.notes} ${t.subtasks.map(s => s.title).join(" ")}`.toLowerCase().includes(query)));
  });
  readonly activeTasks = computed(() => this.visible().filter(t => !t.completed));
  readonly doneTasks = computed(() => this.visible().filter(t => t.completed));
  readonly dropTargets = computed(() => ['inbox-drop', ...this.board().projects.map(p => `project-${p.id}`)]);
  readonly themeService = inject(ThemeService);
  editor: Editor | null = null;

  ngOnInit() {
    void this.refresh();
  }

  @HostListener('window:online') onOnline() {
    this.online.set(true); 
    void this.refresh(); 
  }
  @HostListener('window:offline') onOffline() { 
    this.online.set(false); 
    this.reachable.set(false); 
  }
  @HostListener('window:beforeinstallprompt', ['$event']) onInstallPrompt(e: Event) { 
    e.preventDefault(); 
    this.installPrompt.set(e as InstallPrompt); 
  }
  @HostListener('window:appinstalled') onInstalled() { 
    this.installPrompt.set(null); 
  }
  @HostListener('document:keydown.escape') escape() { 
    this.menu.set(null); 
    if (!this.busy()) {
      this.editor = null; 
    }
  }
  @HostListener('document:click', ['$event']) closeOutside(e: MouseEvent) { 
    if (!(e.target instanceof Element) || !e.target.closest('.task-options')) {
      this.menu.set(null); 
    }
  }

  async install() { 
    const prompt = this.installPrompt(); 
    if (prompt) { 
      try { 
        await prompt.prompt(); 
        await prompt.userChoice; 
      } catch { 
        this.error.set('Use your browser menu to install Taskboard.'); 
      } finally { 
        this.installPrompt.set(null); 
      } 
    } 
  }

  private accept(board: Board) {
    board = normalizeBoard(board);
    this.board.set(board);
    this.expanded.update(ids => new Set([...ids].filter(id => board.tasks.some(t => t.id === id)))); 
    this.reachable.set(true);
    if (this.scope() !== 'all' && this.scope() !== 'inbox' && !board.projects.some(p => p.id === this.scope())) {
      this.scope.set('inbox');
    }
    try { 
      localStorage.setItem(CACHE, JSON.stringify(board)); 
    } catch { /* online use still works */ }
  }

  async refresh() {
    if (this.busy()) 
      return;
    this.busy.set(true); 
    this.error.set('');
    try { 
      if (navigator.onLine) 
        this.accept(await firstValueFrom(this.api.board())); 
      else 
        this.reachable.set(false); }
    catch { 
      this.reachable.set(false); 
      this.error.set('Cannot reach the server. Showing the last saved board, if available.'); 
    }
    finally { 
      this.loading.set(false); 
      this.busy.set(false); 
    }
  }

  private async change(request: () => Observable<Board>): Promise<boolean> {
    if (!this.canWrite()) 
      return false;
    this.busy.set(true); 
    this.error.set('');
    try { 
      this.accept(await firstValueFrom(request().pipe(timeout(10000)))); 
      return true; 
    }
    catch (e) {
      if (!(e instanceof HttpErrorResponse) || e.status === 0 || e.status >= 500) {
        this.reachable.set(false); 
        this.error.set('Save could not be confirmed. Reconnect and refresh before retrying.');
      } else 
        this.error.set(e.error?.message ?? 'The request could not be saved.');
      return false;
    } finally { 
      this.busy.set(false); 
    }
  }

  select(scope: Scope) { 
    this.scope.set(scope); 
    this.filter.set('all'); 
    this.search.set(''); 
    this.menu.set(null); 
  }

  count(projectId: string | null) { 
    return this.board().tasks.filter(t => t.projectId === projectId && !t.completed).length; 
  }

  projectName(id: string | null) { 
    return id === null ? 'Inbox' : this.board().projects.find(p => p.id === id)?.name ?? 'Project'; 
  }

  openTask(task?: Task) { 
    if (!this.canWrite()) 
      return; 
    this.menu.set(null); 
    this.editor = { 
      kind: 'task', 
      id: task?.id ?? null, 
      title: task?.title ?? '', 
      notes: task?.notes ?? '', 
      projectId: task ? task.projectId : this.selectedProject()?.id ?? null 
    }; 
  }

  openProject(project?: Project) { 
    if (!this.canWrite()) 
      return; 
    this.editor = { 
      kind: 'project', 
      id: project?.id ?? null, 
      title: project?.name ?? '', 
      notes: '', 
      projectId: null 
    }; 
  }

  toggleExpanded(id: string) {
    this.expanded.update(ids => { 
      const next = new Set(ids); 
      if (next.has(id)) 
        next.delete(id); 
      else 
        next.add(id); 
      return next; 
    });
  }

  subtaskCount(task: Task) { 
    return task.subtasks.filter(s => s.completed).length; 
  }

  openSubtask(task: Task, subtask?: Subtask) {
    if (!this.canWrite()) 
      return;
    this.menu.set(null);
    this.expanded.update(ids => new Set([...ids, task.id]));
    this.editor = { 
      kind: 'subtask', 
      parentId: task.id, 
      id: subtask?.id ?? null, 
      title: subtask?.title ?? '', 
      notes: '', 
      projectId: null };
  }

  async toggleSubtask(task: Task, subtask: Subtask) { 
    await this.change(() => this.api.completeSubtask(task.id, subtask.id, !subtask.completed)); 
  }

  async deleteSubtask(task: Task, subtask: Subtask) {
    if (this.canWrite() && confirm(`Permanently delete subtask “${subtask.title}”?`)) 
      await this.change(() => this.api.deleteSubtask(task.id, subtask.id));
  }

  async saveEditor() {
    const e = this.editor; if (!e || !e.title.trim()) return;
    const title = e.title.trim();
    const saved = await this.change(() => e.kind === 'subtask' ? (e.id === null ? this.api.createSubtask(e.parentId!, title) 
      : this.api.editSubtask(e.parentId!, e.id, title)) : e.kind === 'project' ? 
      (e.id === null ? this.api.createProject(title) : this.api.renameProject(e.id, title)) : 
      (e.id === null ? this.api.createTask(title, e.notes, e.projectId) : this.api.editTask(e.id, title, e.notes)));
    if (saved) 
      this.editor = null;
  }

  async toggle(task: Task) { 
    this.menu.set(null); 
    await this.change(() => this.api.completeTask(task.id, !task.completed)); 
  }

  async move(task: Task, projectId: string | null) { 
    this.menu.set(null); 
    if (task.projectId !== projectId) 
      await this.change(() => this.api.moveTask(task.id, projectId)); 
  }

  drop(event: CdkDragDrop<unknown, unknown, Task>, projectId: string | null) { 
    if (event.previousContainer !== event.container && event.isPointerOverContainer) 
      void this.move(event.item.data, projectId); 
  }

  async deleteTask(task: Task) { 
    this.menu.set(null); 
    if (this.canWrite() && confirm(`Permanently delete “${task.title}”${task.subtasks.length ? " and all its subtasks" : ""}?`)) 
      await this.change(() => this.api.deleteTask(task.id)); 
  }

  async deleteProject(project: Project) { 
    if (this.canWrite() && confirm(`Delete “${project.name}”? Its tasks will move to the inbox.`)) 
      await this.change(() => this.api.deleteProject(project.id)); 
  }
}
