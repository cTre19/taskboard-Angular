import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TaskComponent } from './task.component';
import { Task } from '../models/task.model';
import { Project } from '../models/project.model';

describe('TaskComponent', () => {

    let component: TaskComponent;
    let fixture: ComponentFixture<TaskComponent>;

    const mockProjects: Project[] = [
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
    ];

    const mockTask: Task = {
        id: 'task-id',
        title: 'Test task',
        notes: 'Test notes',
        completed: false,
        projectId: 'inbox-id',
        createdAt: '2026-12-14T12:00:00Z',
        completedAt: null,
        subtasks: []
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TaskComponent]
        }).compileComponents();

        fixture = TestBed.createComponent(TaskComponent);
        component = fixture.componentInstance;

        fixture.componentRef.setInput('task', mockTask);
        fixture.componentRef.setInput('projects', mockProjects);

        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should display the task title', () => {
        const element: HTMLElement = fixture.nativeElement;

        expect(
            element.querySelector('.task-title')?.textContent?.trim()
        ).toBe('Test task');
    });

    it('should display the correct project name', () => {
        expect(component.projectName()).toBe('Inbox');
    });

    it('should resolve a custom project name', () => {
        fixture.componentRef.setInput('task', {
            ...mockTask,
            projectId: 'work-id'
        });

        fixture.detectChanges();

        expect(component.projectName()).toBe('Work');
    });

    it('should count completed subtasks', () => {
        fixture.componentRef.setInput('task', {
            ...mockTask,
            subtasks: [
                {
                    id: 'subtask-1',
                    title: 'First subtask',
                    completed: true,
                    createdAt: '2026-12-14T12:00:00Z',
                    completedAt: '2026-12-14T13:00:00Z'
                },
                {
                    id: 'subtask-2',
                    title: 'Second subtask',
                    completed: false,
                    createdAt: '2026-12-14T12:00:00Z',
                    completedAt: null
                }
            ]
        });

        fixture.detectChanges();

        expect(component.completedSubtasks()).toBe(1);
    });

    it('should emit a task completion event', () => {
        const spy = spyOn(component.toggleCompleted, 'emit');

        const button: HTMLButtonElement =
            fixture.nativeElement.querySelector('.check');

        button.click();

        expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should disable completion when writing is unavailable', () => {
        fixture.componentRef.setInput('canWrite', false);

        fixture.detectChanges();

        const button: HTMLButtonElement =
            fixture.nativeElement.querySelector('.check');

        expect(button.disabled).toBeTrue();
    });
});