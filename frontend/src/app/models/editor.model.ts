export interface Editor {
    kind: 'task' | 'project' | 'subtask';
    parentId?: string;
    id: string | null;
    title: string;
    notes: string;
    projectId: string | null;
}