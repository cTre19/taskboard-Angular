package com.taskboard.model;

import java.time.Instant;
import java.util.UUID;
import java.util.ArrayList;
import java.util.List;

import com.taskboard.Subtask;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "tasks")
public class TaskItem {
    @Id
    private String id;
    private String title;
    private String notes = "";
    private boolean completed;
    private Instant createdAt;
    private Instant completedAt;
    @Indexed
    private String projectId;
    private List<Subtask> subtasks = new ArrayList<>();

    protected TaskItem() {
    }

    public TaskItem(String title, String notes, String projectId) {
        this.id = UUID.randomUUID().toString();
        this.createdAt = Instant.now();
        this.title = title;
        this.notes = notes;
        this.projectId = projectId;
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

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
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

    public List<Subtask> getSubtasks() {
        if (subtasks == null) subtasks = new ArrayList<>();
        return subtasks;
    }

    public String getProjectId() {
        return projectId;
    }

    public void setProjectId(String projectId) {
        this.projectId = projectId;
    }
}
