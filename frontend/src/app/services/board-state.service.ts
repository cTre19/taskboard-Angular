import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, firstValueFrom, timeout } from 'rxjs';

import { Board } from '../models/board.model';
import { Task } from '../models/task.model';
import { Scope } from '../models/scope.model';
import { Filter } from '../models/filter.model';

import { BoardApiService } from './board-api.service';
import { BoardCacheService } from './board-cache.service';

@Injectable({
    providedIn: 'root'
})
export class BoardStateService {

    private readonly api = inject(BoardApiService);
    private readonly cache = inject(BoardCacheService);

    readonly board = signal<Board>(this.cache.load());

    readonly scope = signal<Scope>('all');
    readonly filter = signal<Filter>('all');
    readonly search = signal('');

    readonly online = signal(navigator.onLine);
    readonly reachable = signal(false);
    readonly busy = signal(false);
    readonly loading = signal(true);
    readonly error = signal('');

    readonly expanded = signal<ReadonlySet<string>>(new Set<string>());

    readonly canWrite = computed(() =>
        this.online() && this.reachable() && !this.busy()
    );

    readonly inbox = computed(() =>
        this.board().projects.find(project => project.inbox)
    );

    readonly inboxId = computed(() =>
        this.inbox()?.id ?? null
    );

    readonly customProjects = computed(() =>
        this.board().projects.filter(project => !project.inbox)
    );

    readonly selectedProject = computed(() => {
        const scope = this.scope();

        if (scope === 'inbox') {
            return this.inbox();
        }

        return this.board().projects.find(project => project.id === scope);
    });

    readonly heading = computed(() => {
        if (this.scope() === 'all') {
            return 'All tasks';
        }

        if (this.scope() === 'inbox') {
            return 'Inbox';
        }

        return this.selectedProject()?.name ?? 'Project';
    });

    readonly scoped = computed(() => {
        const scope = this.scope();
        const tasks = this.board().tasks;

        if (scope === 'all') {
            return tasks;
        }

        const projectId = scope === 'inbox'
            ? this.inboxId()
            : scope;

        return tasks.filter(task => task.projectId === projectId);
    });

    readonly completedCount = computed(() =>
        this.scoped().filter(task => task.completed).length
    );

    readonly progress = computed(() => {
        const total = this.scoped().length;

        if (total === 0) {
            return 0;
        }

        return Math.round(
            100 * this.completedCount() / total
        );
    });

    readonly visible = computed(() => {
        const query = this.search().trim().toLowerCase();
        const filter = this.filter();

        return this.scoped().filter(task => {
            const matchesFilter =
                filter === 'all' ||
                task.completed === (filter === 'completed');

            const subtaskTitles = task.subtasks
                .map(subtask => subtask.title)
                .join(' ');

            const searchableText =
                `${task.title} ${task.notes} ${subtaskTitles}`.toLowerCase();

            const matchesSearch =
                !query || searchableText.includes(query);

            return matchesFilter && matchesSearch;
        });
    });

    readonly activeTasks = computed(() =>
        this.visible().filter(task => !task.completed)
    );

    readonly doneTasks = computed(() =>
        this.visible().filter(task => task.completed)
    );

    readonly dropTargets = computed(() => [
        'inbox-drop',
        ...this.customProjects().map(project => `project-${project.id}`)
    ]);

    private accept(board: Board): void {
        const normalized = this.cache.normalizeBoard(board);

        this.board.set(normalized);

        const taskIds = new Set(
            normalized.tasks.map(task => task.id)
        );

        this.expanded.update(ids =>
            new Set([...ids].filter(id => taskIds.has(id)))
        );

        this.reachable.set(true);

        const scope = this.scope();

        if (
            scope !== 'all' &&
            scope !== 'inbox' &&
            !normalized.projects.some(project => project.id === scope)
        ) {
            this.scope.set('inbox');
        }

        this.cache.save(normalized);
    }

    async refresh(): Promise<void> {
        this.online.set(navigator.onLine);

        if (this.busy()) {
            return;
        }

        this.busy.set(true);
        this.error.set('');

        try {
            if (this.online()) {
                const board = await firstValueFrom(this.api.board());

                this.accept(board);
            } else {
                this.reachable.set(false);
            }
        } catch {
            this.reachable.set(false);

            this.error.set(
                'Cannot reach the server. Showing the last saved board, if available.'
            );
        } finally {
            this.loading.set(false);
            this.busy.set(false);
        }
    }

    async change(request: () => Observable<Board>): Promise<boolean> {
        if (!this.canWrite()) {
            return false;
        }

        this.busy.set(true);
        this.error.set('');

        try {
            const board = await firstValueFrom(
                request().pipe(timeout(10000))
            );

            this.accept(board);

            return true;
        } catch (error) {
            if (
                !(error instanceof HttpErrorResponse) ||
                error.status === 0 ||
                error.status >= 500
            ) {
                this.reachable.set(false);

                this.error.set(
                    'Save could not be confirmed. Reconnect and refresh before retrying.'
                );
            } else {
                this.error.set(
                    error.error?.message ?? 'The request could not be saved.'
                );
            }

            return false;
        } finally {
            this.busy.set(false);
        }
    }

    select(scope: Scope): void {
        this.scope.set(scope);
        this.filter.set('all');
        this.search.set('');
    }

    count(projectId: string | null): number {
        const id = projectId ?? this.inboxId();

        return this.board().tasks.filter(task =>
            task.projectId === id && !task.completed
        ).length;
    }

    projectName(id: string | null): string {
        if (id === null) {
            return 'Inbox';
        }

        return this.board().projects.find(project =>
            project.id === id
        )?.name ?? 'Project';
    }

    toggleExpanded(id: string): void {
        this.expanded.update(ids => {
            const next = new Set(ids);

            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }

            return next;
        });
    }

    expand(id: string): void {
        this.expanded.update(ids =>
            new Set([...ids, id])
        );
    }

    subtaskCount(task: Task): number {
        return task.subtasks.filter(subtask =>
            subtask.completed
        ).length;
    }

    setOnline(online: boolean): void {
        this.online.set(online);

        if (online) {
            void this.refresh();
        } else {
            this.reachable.set(false);
        }
    }
}