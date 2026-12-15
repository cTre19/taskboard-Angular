import { Injectable } from '@angular/core';

import { Board } from '../models/board.model';

@Injectable({
    providedIn: 'root'
})
export class BoardCacheService {

    private readonly cacheKey = 'taskboard.snapshot.postgres.v1';

    normalizeBoard(board: Board): Board {
        return {
            ...board,
            tasks: board.tasks.map(task => ({
                ...task,
                subtasks: Array.isArray(task.subtasks)
                    ? task.subtasks
                    : []
            }))
        };
    }

    load(): Board {
        try {
            const raw = JSON.parse(
                localStorage.getItem(this.cacheKey) ?? 'null'
            );

            if (Array.isArray(raw?.projects) && Array.isArray(raw?.tasks)) {
                return this.normalizeBoard(raw);
            }
        } catch {
            // Storage may be unavailable.
        }

        return {
            projects: [],
            tasks: []
        };
    }

    save(board: Board): void {
        try {
            localStorage.setItem(
                this.cacheKey,
                JSON.stringify(board)
            );
        } catch {
            // Online use can continue without local storage.
        }
    }

    clear(): void {
        try {
            localStorage.removeItem(this.cacheKey);
        } catch {
            // Storage may be unavailable.
        }
    }
}