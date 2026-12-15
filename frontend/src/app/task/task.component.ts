import { Component, computed, input, output } from '@angular/core';
import { DragDropModule } from '@angular/cdk/drag-drop';

import { Task } from '../models/task.model';
import { Project } from '../models/project.model';
import { Subtask } from '../models/subtask.model';

@Component({
  selector: 'app-task',
  standalone: true,
  imports: [DragDropModule],
  templateUrl: './task.component.html',
  styleUrl: './task.component.css'
})
export class TaskComponent {

  // Inputs
  readonly task = input.required<Task>();
  readonly projects = input.required<Project[]>();
  readonly canWrite = input(true);
  readonly expanded = input(false);
  readonly menuOpen = input(false);

  // Task events
  readonly toggleCompleted = output<void>();
  readonly editTask = output<void>();
  readonly deleteTask = output<void>();
  readonly moveTask = output<string>();

  // UI events
  readonly toggleMenu = output<void>();
  readonly toggleExpanded = output<void>();

  // Subtask events
  readonly editSubtask = output<Subtask | undefined>();
  readonly toggleSubtask = output<Subtask>();
  readonly deleteSubtask = output<Subtask>();

  // Computed properties
  readonly projectName = computed(() => {
    return this.projects().find(
        project => project.id === this.task().projectId
    )?.name ?? 'Unknown project';
  });

  readonly completedSubtasks = computed(() => {
    return this.task().subtasks.filter(
        subtask => subtask.completed
    ).length;
  });
}