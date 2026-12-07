import { Component, computed, input, output } from '@angular/core';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { Task, Project, Subtask } from '../board-api';

@Component({
  selector: 'app-task',
  standalone: true,
  imports: [DragDropModule],
  templateUrl: './task.component.html',
  styleUrl: './task.component.css'
})
export class TaskComponent {

  // Inputs from parent
  task = input.required<Task>();
  projects = input.required<Project[]>();
  canWrite = input(true);
  expanded = input(false);
  menuOpen = input(false);

  // Task events
  toggleCompleted = output<void>();
  editTask = output<void>();
  deleteTask = output<void>();
  moveTask = output<string | null>();

  // UI events
  toggleMenu = output<void>();
  toggleExpanded = output<void>();

  // Subtask events
  editSubtask = output<Subtask | undefined>();
  toggleSubtask = output<Subtask>();
  deleteSubtask = output<Subtask>();

  projectName = computed(() => {
    return this.projects().find(
      p => p.id === this.task().projectId
    )?.name ?? 'Inbox';
  });

  completedSubtasks = computed(() => {
    return this.task().subtasks.filter(
      sub => sub.completed
    ).length;
  });
}