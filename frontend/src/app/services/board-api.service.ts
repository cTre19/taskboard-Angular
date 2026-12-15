import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';

import { Board } from '../models/board.model';

@Injectable({
  providedIn: 'root'
})
export class BoardApiService {

  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api';

  board(): Observable<Board> {
    return this.http.get<Board>(`${this.apiUrl}/board`, {
      headers: {
        'ngsw-bypass': 'true'
      }
    }).pipe(timeout(10000));
  }

  createProject(name: string): Observable<Board> {
    return this.http.post<Board>(`${this.apiUrl}/projects`, { name });
  }

  renameProject(id: string, name: string): Observable<Board> {
    return this.http.put<Board>(`${this.apiUrl}/projects/${id}`, { name });
  }

  deleteProject(id: string): Observable<Board> {
    return this.http.delete<Board>(`${this.apiUrl}/projects/${id}`);
  }

  createTask(title: string, notes: string, projectId: string | null): Observable<Board> {
    return this.http.post<Board>(`${this.apiUrl}/tasks`, {
      title,
      notes,
      projectId
    });
  }

  editTask(id: string, title: string, notes: string): Observable<Board> {
    return this.http.put<Board>(`${this.apiUrl}/tasks/${id}`, {
      title,
      notes
    });
  }

  moveTask(id: string, projectId: string | null): Observable<Board> {
    return this.http.patch<Board>(`${this.apiUrl}/tasks/${id}/project`, {
      projectId
    });
  }

  completeTask(id: string, completed: boolean): Observable<Board> {
    return this.http.patch<Board>(`${this.apiUrl}/tasks/${id}/completion`, {
      completed
    });
  }

  deleteTask(id: string): Observable<Board> {
    return this.http.delete<Board>(`${this.apiUrl}/tasks/${id}`);
  }

  createSubtask(taskId: string, title: string): Observable<Board> {
    return this.http.post<Board>(`${this.apiUrl}/tasks/${taskId}/subtasks`, {
      title
    });
  }

  editSubtask(taskId: string, id: string, title: string): Observable<Board> {
    return this.http.put<Board>(`${this.apiUrl}/tasks/${taskId}/subtasks/${id}`, {
      title
    });
  }

  completeSubtask(taskId: string, id: string, completed: boolean): Observable<Board> {
    return this.http.patch<Board>(`${this.apiUrl}/tasks/${taskId}/subtasks/${id}/completion`, {
      completed
    });
  }

  deleteSubtask(taskId: string, id: string): Observable<Board> {
    return this.http.delete<Board>(`${this.apiUrl}/tasks/${taskId}/subtasks/${id}`);
  }
}