import { A11yModule } from '@angular/cdk/a11y';
import { NgTemplateOutlet } from '@angular/common';
import { Component, signal, inject, HostListener, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DragDropModule, CdkDragDrop } from '@angular/cdk/drag-drop';

import { BoardApiService } from './services/board-api.service';
import { BoardStateService } from './services/board-state.service';
import { PwaService } from './services/pwa.service';
import { ThemeService } from './services/theme';

import { Editor } from './models/editor.model';
import { Project } from './models/project.model';
import { Task } from './models/task.model';
import { Subtask } from './models/subtask.model';
import { Scope } from './models/scope.model';

import { TaskComponent } from './task/task.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    FormsModule,
    DragDropModule,
    NgTemplateOutlet,
    A11yModule,
    TaskComponent
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {

  private readonly api = inject(BoardApiService);
  private readonly state = inject(BoardStateService);
  private readonly pwa = inject(PwaService);

  readonly themeService = inject(ThemeService);

  // Shared board state

  readonly board = this.state.board;
  readonly scope = this.state.scope;
  readonly filter = this.state.filter;
  readonly search = this.state.search;

  readonly online = this.state.online;
  readonly reachable = this.state.reachable;
  readonly busy = this.state.busy;
  readonly loading = this.state.loading;
  readonly error = this.state.error;
  readonly canWrite = this.state.canWrite;

  // Project state

  readonly inbox = this.state.inbox;
  readonly inboxId = this.state.inboxId;
  readonly customProjects = this.state.customProjects;
  readonly selectedProject = this.state.selectedProject;
  readonly heading = this.state.heading;

  // Task state

  readonly scoped = this.state.scoped;
  readonly completedCount = this.state.completedCount;
  readonly progress = this.state.progress;
  readonly visible = this.state.visible;
  readonly activeTasks = this.state.activeTasks;
  readonly doneTasks = this.state.doneTasks;
  readonly dropTargets = this.state.dropTargets;
  readonly expanded = this.state.expanded;

  // Local UI state

  readonly menu = signal<string | null>(null);
  readonly installPrompt = this.pwa.installPrompt;

  editor: Editor | null = null;

  ngOnInit(): void {
    void this.refresh();
  }

  // Browser events

  @HostListener('window:online')
  onOnline(): void {
    this.state.setOnline(true);
  }

  @HostListener('window:offline')
  onOffline(): void {
    this.state.setOnline(false);
  }

  @HostListener('window:beforeinstallprompt', ['$event'])
  onInstallPrompt(event: Event): void {
    this.pwa.registerPrompt(event);
  }

  @HostListener('window:appinstalled')
  onInstalled(): void {
    this.pwa.clearPrompt();
  }

  @HostListener('document:keydown.escape')
  escape(): void {
    this.menu.set(null);

    if (!this.busy()) {
      this.editor = null;
    }
  }

  @HostListener('document:click', ['$event'])
  closeOutside(event: MouseEvent): void {
    if (
        !(event.target instanceof Element) ||
        !event.target.closest('.task-options')
    ) {
      this.menu.set(null);
    }
  }

  // Board actions

  async refresh(): Promise<void> {
    await this.state.refresh();
  }

  select(scope: Scope): void {
    this.state.select(scope);
    this.menu.set(null);
  }

  count(projectId: string | null): number {
    return this.state.count(projectId);
  }

  projectName(id: string | null): string {
    return this.state.projectName(id);
  }

  // PWA installation

  async install(): Promise<void> {
    try {
      await this.pwa.install();
    } catch {
      this.error.set(
          'Use your browser menu to install Taskboard.'
      );
    }
  }

  // Editors

  openTask(task?: Task): void {
    if (!this.canWrite()) {
      return;
    }

    this.menu.set(null);

    this.editor = {
      kind: 'task',
      id: task?.id ?? null,
      title: task?.title ?? '',
      notes: task?.notes ?? '',
      projectId: task?.projectId
          ?? this.selectedProject()?.id
          ?? this.inboxId()
    };
  }

  openProject(project?: Project): void {
    if (!this.canWrite() || project?.inbox) {
      return;
    }

    this.editor = {
      kind: 'project',
      id: project?.id ?? null,
      title: project?.name ?? '',
      notes: '',
      projectId: null
    };
  }

  openSubtask(task: Task, subtask?: Subtask): void {
    if (!this.canWrite()) {
      return;
    }

    this.menu.set(null);
    this.state.expand(task.id);

    this.editor = {
      kind: 'subtask',
      parentId: task.id,
      id: subtask?.id ?? null,
      title: subtask?.title ?? '',
      notes: '',
      projectId: null
    };
  }

  async saveEditor(): Promise<void> {
    const editor = this.editor;

    if (!editor || !editor.title.trim()) {
      return;
    }

    editor.title = editor.title.trim();

    let saved: boolean;

    switch (editor.kind) {
      case 'project':
        saved = await this.saveProject(editor);
        break;

      case 'task':
        saved = await this.saveTask(editor);
        break;

      case 'subtask':
        saved = await this.saveSubtask(editor);
        break;
    }

    if (saved) {
      this.editor = null;
    }
  }

  private async saveProject(editor: Editor): Promise<boolean> {
    if (editor.id === null) {
      return this.state.change(() =>
          this.api.createProject(editor.title)
      );
    }

    const id = editor.id;

    return this.state.change(() =>
        this.api.renameProject(id, editor.title)
    );
  }

  private async saveTask(editor: Editor): Promise<boolean> {
    if (editor.id === null) {
      return this.state.change(() =>
          this.api.createTask(editor.title, editor.notes, editor.projectId)
      );
    }

    const id = editor.id;

    return this.state.change(() =>
        this.api.editTask(id, editor.title, editor.notes)
    );
  }

  private async saveSubtask(editor: Editor): Promise<boolean> {
    const parentId = editor.parentId;

    if (!parentId) {
      this.error.set('Parent task could not be identified.');
      return false;
    }

    if (editor.id === null) {
      return this.state.change(() =>
          this.api.createSubtask(parentId, editor.title)
      );
    }

    const id = editor.id;

    return this.state.change(() =>
        this.api.editSubtask(parentId, id, editor.title)
    );
  }

  // Task actions

  async toggle(task: Task): Promise<void> {
    this.menu.set(null);

    await this.state.change(() =>
        this.api.completeTask(task.id, !task.completed)
    );
  }

  async move(task: Task, projectId: string | null): Promise<void> {
    this.menu.set(null);

    const targetId = projectId ?? this.inboxId();

    if (!targetId || task.projectId === targetId) {
      return;
    }

    await this.state.change(() =>
        this.api.moveTask(task.id, targetId)
    );
  }

  drop(event: CdkDragDrop<unknown, unknown, Task>, projectId: string | null): void {
    if (
        event.previousContainer !== event.container &&
        event.isPointerOverContainer
    ) {
      void this.move(event.item.data, projectId);
    }
  }

  async deleteTask(task: Task): Promise<void> {
    this.menu.set(null);

    if (!this.canWrite()) {
      return;
    }

    const suffix = task.subtasks.length
        ? ' and all its subtasks'
        : '';

    const confirmed = confirm(
        `Permanently delete "${task.title}"${suffix}?`
    );

    if (confirmed) {
      await this.state.change(() =>
          this.api.deleteTask(task.id)
      );
    }
  }

  // Subtask actions

  toggleExpanded(id: string): void {
    this.state.toggleExpanded(id);
  }

  subtaskCount(task: Task): number {
    return this.state.subtaskCount(task);
  }

  async toggleSubtask(task: Task, subtask: Subtask): Promise<void> {
    await this.state.change(() =>
        this.api.completeSubtask(task.id, subtask.id, !subtask.completed)
    );
  }

  async deleteSubtask(task: Task, subtask: Subtask): Promise<void> {
    if (!this.canWrite()) {
      return;
    }

    const confirmed = confirm(
        `Permanently delete subtask "${subtask.title}"?`
    );

    if (confirmed) {
      await this.state.change(() =>
          this.api.deleteSubtask(task.id, subtask.id)
      );
    }
  }

  // Project actions

  async deleteProject(project: Project): Promise<void> {
    if (!this.canWrite() || project.inbox) {
      return;
    }

    const confirmed = confirm(
        `Delete "${project.name}"? Its tasks will move to Inbox.`
    );

    if (confirmed) {
      await this.state.change(() =>
          this.api.deleteProject(project.id)
      );
    }
  }
}