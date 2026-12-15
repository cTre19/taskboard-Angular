export interface InstallPrompt extends Event {

    prompt(): Promise<void>;

    userChoice: Promise<{
        outcome: string;
    }>;
}