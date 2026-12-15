import { Injectable, signal } from '@angular/core';

import { InstallPrompt } from '../models/install-prompt.model';

@Injectable({
    providedIn: 'root'
})
export class PwaService {

    private readonly prompt = signal<InstallPrompt | null>(null);

    readonly installPrompt = this.prompt.asReadonly();

    registerPrompt(event: Event): void {
        event.preventDefault();

        this.prompt.set(event as InstallPrompt);
    }

    clearPrompt(): void {
        this.prompt.set(null);
    }

    async install(): Promise<boolean> {
        const prompt = this.prompt();

        if (!prompt) {
            return false;
        }

        try {
            await prompt.prompt();

            const choice = await prompt.userChoice;

            return choice.outcome === 'accepted';
        } finally {
            this.clearPrompt();
        }
    }
}