import { Subtask } from './subtask.model';

export interface Task {
    id: string;
    title: string;
    notes: string;
    completed: boolean;
    projectId: string;
    createdAt: string;
    completedAt: string | null;
    subtasks: Subtask[];
}