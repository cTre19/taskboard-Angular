package com.taskboard;

import java.time.Instant;
import java.util.UUID;

/**
 * A checklist item embedded in its parent task document.
 */
public class Subtask {
    private String id;
    private String title;
    private boolean completed;
    private Instant createdAt;
    private Instant completedAt;

    protected Subtask() {
    }

    public Subtask(String title) {
        this.id = UUID.randomUUID().toString();
        this.title = title;
        this.createdAt = Instant.now();
    }

    public String getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public boolean isCompleted() {
        return completed;
    }

    public void setCompleted(boolean completed) {
        if (completed && !this.completed) this.completedAt = Instant.now();
        if (!completed) this.completedAt = null;
        this.completed = completed;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }
}
