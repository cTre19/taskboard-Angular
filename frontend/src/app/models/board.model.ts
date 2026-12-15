import { Project } from './project.model';
import { Task } from './task.model';

export interface Board {
    projects: Project[];
    tasks: Task[];
}