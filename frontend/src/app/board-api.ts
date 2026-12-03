import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';
export interface Project { id: string; name: string }
export interface Subtask { id: string; title: string; completed: boolean; createdAt: string; completedAt: string | null }
export interface Task { id: string; title: string; notes: string; completed: boolean; projectId: string | null; createdAt: string; completedAt: string | null; subtasks: Subtask[] }
export interface Board { projects: Project[]; tasks: Task[] }
@Injectable({providedIn: 'root'})
export class BoardApi {
  
  private http = inject(HttpClient);

  board() {
    return this.http.get<Board>('/api/board', {headers: {'ngsw-bypass': 'true'}}).pipe(timeout(10000)); 
  }

  createProject(name: string) {
    return this.http.post<Board>('/api/projects', {name}); 
  }
  
  renameProject(id: string, name: string) { 
    return this.http.put<Board>(`/api/projects/${id}`, {name}); 
  }

  deleteProject(id: string) { 
    return this.http.delete<Board>(`/api/projects/${id}`); 
  }

  createTask(title: string, notes: string, projectId: string | null) { 
    return this.http.post<Board>('/api/tasks', {title, notes, projectId}); 
  }

  editTask(id: string, title: string, notes: string) { 
    return this.http.put<Board>(`/api/tasks/${id}`, {title, notes}); 
  }

  moveTask(id: string, projectId: string | null) { 
    return this.http.patch<Board>(`/api/tasks/${id}/project`, {projectId}); 
  }

  completeTask(id: string, completed: boolean) { 
    return this.http.patch<Board>(`/api/tasks/${id}/completion`, {completed}); 
  }

  deleteTask(id: string) {
    return this.http.delete<Board>(`/api/tasks/${id}`); 
  }

  createSubtask(taskId: string, title: string) { 
    return this.http.post<Board>(`/api/tasks/${taskId}/subtasks`, {title}); 
  }

  editSubtask(taskId: string, id: string, title: string) { 
    return this.http.put<Board>(`/api/tasks/${taskId}/subtasks/${id}`, {title}); 
  }

  completeSubtask(taskId: string, id: string, completed: boolean) { 
    return this.http.patch<Board>(`/api/tasks/${taskId}/subtasks/${id}/completion`, {completed}); 
  }

  deleteSubtask(taskId: string, id: string) { 
    return this.http.delete<Board>(`/api/tasks/${taskId}/subtasks/${id}`); 
  }
}
