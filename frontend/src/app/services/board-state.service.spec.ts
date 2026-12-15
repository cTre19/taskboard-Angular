import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError, Subject } from 'rxjs';

import { BoardStateService } from './board-state.service';
import { BoardApiService } from './board-api.service';
import { BoardCacheService } from './board-cache.service';

import { Board } from '../models/board.model';

describe('BoardStateService', () => {

    let service: BoardStateService;
    let api: jasmine.SpyObj<BoardApiService>;
    let cache: jasmine.SpyObj<BoardCacheService>;
    let onlineSpy: jasmine.Spy;
    let mockBoard: Board;

    beforeEach(() => {
        mockBoard = {
            projects: [
                {
                    id: 'inbox-id',
                    name: 'Inbox',
                    inbox: true
                },
                {
                    id: 'work-id',
                    name: 'Work',
                    inbox: false
                }
            ],
            tasks: [
                {
                    id: 'task-1',
                    title: 'Buy groceries',
                    notes: 'Buy milk',
                    completed: false,
                    projectId: 'inbox-id',
                    createdAt: '2026-12-14T12:00:00Z',
                    completedAt: null,
                    subtasks: []
                },
                {
                    id: 'task-2',
                    title: 'Write documentation',
                    notes: 'Update README',
                    completed: true,
                    projectId: 'work-id',
                    createdAt: '2026-12-14T12:00:00Z',
                    completedAt: '2026-12-14T13:00:00Z',
                    subtasks: []
                }
            ]
        };

        api = jasmine.createSpyObj<BoardApiService>(
            'BoardApiService',
            ['board', 'createTask']
        );

        cache = jasmine.createSpyObj<BoardCacheService>(
            'BoardCacheService',
            ['load', 'save', 'normalizeBoard', 'clear']
        );

        onlineSpy = spyOnProperty(navigator, 'onLine', 'get')
            .and.returnValue(true);

        api.board.and.returnValue(of(mockBoard));

        cache.load.and.returnValue(mockBoard);
        cache.normalizeBoard.and.callFake(board => board);

        TestBed.configureTestingModule({
            providers: [
                BoardStateService,
                {
                    provide: BoardApiService,
                    useValue: api
                },
                {
                    provide: BoardCacheService,
                    useValue: cache
                }
            ]
        });

        service = TestBed.inject(BoardStateService);
    });

    // Initialization

    describe('initialization', () => {

        it('should be created', () => {
            expect(service).toBeTruthy();
        });

        it('should initialize using the cached board', () => {
            expect(cache.load).toHaveBeenCalledTimes(1);
            expect(service.board()).toEqual(mockBoard);
        });

        it('should initially prevent writes until the server is reached', () => {
            expect(service.reachable()).toBeFalse();
            expect(service.canWrite()).toBeFalse();
        });

        it('should refresh the board from the server', async () => {
            await service.refresh();

            expect(api.board).toHaveBeenCalledTimes(1);
            expect(service.board()).toEqual(mockBoard);
            expect(service.reachable()).toBeTrue();
            expect(service.canWrite()).toBeTrue();
            expect(service.loading()).toBeFalse();
            expect(service.busy()).toBeFalse();
        });

        it('should cache the board after a successful refresh', async () => {
            await service.refresh();

            expect(cache.save).toHaveBeenCalledWith(mockBoard);
        });
    });

    // Connectivity

    describe('connectivity', () => {

        it('should disable writes when going offline', async () => {
            await service.refresh();

            onlineSpy.and.returnValue(false);
            service.setOnline(false);

            expect(service.online()).toBeFalse();
            expect(service.reachable()).toBeFalse();
            expect(service.canWrite()).toBeFalse();
        });

        it('should preserve cached tasks while offline', async () => {
            onlineSpy.and.returnValue(false);

            await service.refresh();

            expect(service.board()).toEqual(mockBoard);
            expect(service.board().tasks.length).toBe(2);
            expect(api.board).not.toHaveBeenCalled();
        });

        it('should recognize restored connectivity during manual refresh', async () => {
            onlineSpy.and.returnValue(false);
            service.setOnline(false);

            onlineSpy.and.returnValue(true);

            await service.refresh();

            expect(service.online()).toBeTrue();
            expect(service.reachable()).toBeTrue();
            expect(service.canWrite()).toBeTrue();
        });

        it('should automatically refresh when returning online', async () => {
            onlineSpy.and.returnValue(false);
            service.setOnline(false);

            onlineSpy.and.returnValue(true);
            service.setOnline(true);

            await Promise.resolve();

            expect(api.board).toHaveBeenCalledTimes(1);
            expect(service.online()).toBeTrue();
            expect(service.reachable()).toBeTrue();
            expect(service.canWrite()).toBeTrue();
        });

        it('should handle an unavailable backend', async () => {
            api.board.and.returnValue(
                throwError(() => new HttpErrorResponse({
                    status: 503,
                    statusText: 'Service Unavailable'
                }))
            );

            await service.refresh();

            expect(service.reachable()).toBeFalse();
            expect(service.canWrite()).toBeFalse();
            expect(service.error()).not.toBe('');
            expect(service.board()).toEqual(mockBoard);
            expect(service.busy()).toBeFalse();
        });

        it('should recover when the backend becomes available again', async () => {
            api.board.and.returnValue(
                throwError(() => new Error('Server unavailable'))
            );

            await service.refresh();

            expect(service.reachable()).toBeFalse();

            api.board.and.returnValue(of(mockBoard));

            await service.refresh();

            expect(service.reachable()).toBeTrue();
            expect(service.canWrite()).toBeTrue();
            expect(service.error()).toBe('');
        });

        it('should prevent overlapping refresh requests', async () => {
            const response = new Subject<Board>();

            api.board.and.returnValue(response);

            const firstRefresh = service.refresh();

            expect(service.busy()).toBeTrue();

            await service.refresh();

            expect(api.board).toHaveBeenCalledTimes(1);

            response.next(mockBoard);
            response.complete();

            await firstRefresh;

            expect(service.busy()).toBeFalse();
        });
    });

    // Projects and Inbox

    describe('project management', () => {

        it('should identify the Inbox project', () => {
            expect(service.inbox()?.name).toBe('Inbox');
            expect(service.inboxId()).toBe('inbox-id');
        });

        it('should exclude Inbox from custom projects', () => {
            expect(service.customProjects().length).toBe(1);
            expect(service.customProjects()[0].name).toBe('Work');
        });

        it('should display all tasks by default', () => {
            expect(service.scope()).toBe('all');
            expect(service.scoped().length).toBe(2);
            expect(service.heading()).toBe('All tasks');
        });

        it('should filter tasks belonging to Inbox', () => {
            service.select('inbox');

            expect(service.scoped().length).toBe(1);
            expect(service.scoped()[0].id).toBe('task-1');
            expect(service.heading()).toBe('Inbox');
        });

        it('should filter tasks belonging to a custom project', () => {
            service.select('work-id');

            expect(service.scoped().length).toBe(1);
            expect(service.scoped()[0].id).toBe('task-2');
            expect(service.heading()).toBe('Work');
        });

        it('should resolve project names', () => {
            expect(service.projectName('inbox-id')).toBe('Inbox');
            expect(service.projectName('work-id')).toBe('Work');
        });

        it('should count only incomplete tasks in a project', () => {
            expect(service.count('inbox-id')).toBe(1);
            expect(service.count('work-id')).toBe(0);
        });

        it('should fall back to Inbox when the selected project is deleted', async () => {
            service.select('work-id');

            const updatedBoard: Board = {
                projects: mockBoard.projects.filter(project => project.inbox),
                tasks: mockBoard.tasks.map(task => ({
                    ...task,
                    projectId: 'inbox-id'
                }))
            };

            api.board.and.returnValue(of(updatedBoard));

            await service.refresh();

            expect(service.scope()).toBe('inbox');
            expect(service.heading()).toBe('Inbox');
            expect(service.scoped().length).toBe(2);
        });
    });

    // Filtering and search

    describe('task filtering', () => {

        it('should filter active tasks', () => {
            service.filter.set('active');

            expect(service.visible().length).toBe(1);
            expect(service.visible()[0].id).toBe('task-1');
        });

        it('should filter completed tasks', () => {
            service.filter.set('completed');

            expect(service.visible().length).toBe(1);
            expect(service.visible()[0].id).toBe('task-2');
        });

        it('should search task titles without case sensitivity', () => {
            service.search.set('GROCERIES');

            expect(service.visible().length).toBe(1);
            expect(service.visible()[0].id).toBe('task-1');
        });

        it('should search task notes', () => {
            service.search.set('README');

            expect(service.visible().length).toBe(1);
            expect(service.visible()[0].id).toBe('task-2');
        });

        it('should search subtask titles', () => {
            service.board.set({
                ...mockBoard,
                tasks: mockBoard.tasks.map(task => {
                    if (task.id !== 'task-1') {
                        return task;
                    }

                    return {
                        ...task,
                        subtasks: [
                            {
                                id: 'subtask-1',
                                title: 'Check shopping list',
                                completed: false,
                                createdAt: '2026-12-14T12:00:00Z',
                                completedAt: null
                            }
                        ]
                    };
                })
            });

            service.search.set('shopping list');

            expect(service.visible().length).toBe(1);
            expect(service.visible()[0].id).toBe('task-1');
        });

        it('should reset search and filters when selecting another project', () => {
            service.search.set('groceries');
            service.filter.set('active');

            service.select('work-id');

            expect(service.search()).toBe('');
            expect(service.filter()).toBe('all');
        });

        it('should calculate task completion progress', () => {
            expect(service.completedCount()).toBe(1);
            expect(service.progress()).toBe(50);
        });

        it('should return zero progress when there are no tasks', () => {
            service.board.set({
                projects: mockBoard.projects,
                tasks: []
            });

            expect(service.completedCount()).toBe(0);
            expect(service.progress()).toBe(0);
        });
    });

    // Board mutations

    describe('board mutations', () => {

        it('should reject write operations while offline', async () => {
            onlineSpy.and.returnValue(false);
            service.setOnline(false);

            const request = jasmine.createSpy('request')
                .and.returnValue(of(mockBoard));

            const result = await service.change(request);

            expect(result).toBeFalse();
            expect(request).not.toHaveBeenCalled();
        });

        it('should update and cache the board after a successful write', async () => {
            await service.refresh();

            const updatedBoard: Board = {
                ...mockBoard,
                tasks: [
                    ...mockBoard.tasks,
                    {
                        id: 'task-3',
                        title: 'New task',
                        notes: '',
                        completed: false,
                        projectId: 'inbox-id',
                        createdAt: '2026-12-14T14:00:00Z',
                        completedAt: null,
                        subtasks: []
                    }
                ]
            };

            api.createTask.and.returnValue(of(updatedBoard));

            const result = await service.change(() =>
                api.createTask('New task', '', 'inbox-id')
            );

            expect(result).toBeTrue();
            expect(service.board().tasks.length).toBe(3);
            expect(cache.save).toHaveBeenCalledWith(updatedBoard);
            expect(service.busy()).toBeFalse();
        });

        it('should prevent overlapping write operations', async () => {
            await service.refresh();

            const response = new Subject<Board>();

            const firstRequest = jasmine.createSpy('firstRequest')
                .and.returnValue(response);

            const secondRequest = jasmine.createSpy('secondRequest')
                .and.returnValue(of(mockBoard));

            const firstChange = service.change(firstRequest);

            expect(service.busy()).toBeTrue();
            expect(service.canWrite()).toBeFalse();

            const secondResult = await service.change(secondRequest);

            expect(secondResult).toBeFalse();
            expect(secondRequest).not.toHaveBeenCalled();

            response.next(mockBoard);
            response.complete();

            expect(await firstChange).toBeTrue();
            expect(service.busy()).toBeFalse();
        });

        it('should display a validation error without marking the server offline', async () => {
            await service.refresh();

            const result = await service.change(() =>
                throwError(() => new HttpErrorResponse({
                    status: 400,
                    error: {
                        message: 'Invalid task title'
                    }
                }))
            );

            expect(result).toBeFalse();
            expect(service.error()).toBe('Invalid task title');
            expect(service.reachable()).toBeTrue();
            expect(service.canWrite()).toBeTrue();
            expect(service.busy()).toBeFalse();
        });

        it('should disable writes after an unconfirmed server failure', async () => {
            await service.refresh();

            const result = await service.change(() =>
                throwError(() => new HttpErrorResponse({
                    status: 500,
                    statusText: 'Internal Server Error'
                }))
            );

            expect(result).toBeFalse();
            expect(service.reachable()).toBeFalse();
            expect(service.canWrite()).toBeFalse();
            expect(service.error()).toContain('Save could not be confirmed');
            expect(service.busy()).toBeFalse();
        });
    });

    // Expanded tasks

    describe('expanded tasks', () => {

        it('should expand and collapse a task', () => {
            service.toggleExpanded('task-1');

            expect(service.expanded().has('task-1')).toBeTrue();

            service.toggleExpanded('task-1');

            expect(service.expanded().has('task-1')).toBeFalse();
        });

        it('should explicitly expand a task', () => {
            service.expand('task-1');

            expect(service.expanded().has('task-1')).toBeTrue();
        });

        it('should remove deleted tasks from the expanded set', async () => {
            service.expand('task-1');

            api.board.and.returnValue(of({
                projects: mockBoard.projects,
                tasks: mockBoard.tasks.filter(task => task.id !== 'task-1')
            }));

            await service.refresh();

            expect(service.expanded().has('task-1')).toBeFalse();
        });
    });
});