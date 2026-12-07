import { Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark' | 'system';

@Injectable({
    providedIn: 'root'
})
export class ThemeService {

    private readonly systemTheme = window.matchMedia(
        '(prefers-color-scheme: dark)'
    );

    readonly theme = signal<Theme>(
        (localStorage.getItem('theme') as Theme) || 'system'
    );

    constructor() {
        this.applyTheme();

        this.systemTheme.addEventListener('change', () => {
            if (this.theme() === 'system') {
                this.applyTheme();
            }
        });
    }

    setTheme(theme: Theme): void {
        this.theme.set(theme);
        localStorage.setItem('theme', theme);
        this.applyTheme();
    }

    private applyTheme(): void {
        const selected = this.theme();

        const resolved = selected === 'system'
            ? this.systemTheme.matches ? 'dark' : 'light'
            : selected;

        document.documentElement.setAttribute(
            'data-theme',
            resolved
        );
    }
}