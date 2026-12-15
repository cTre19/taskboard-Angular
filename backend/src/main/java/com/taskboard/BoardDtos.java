package com.taskboard;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class BoardDtos {
    private BoardDtos() {
    }

    public record ProjectView(String id, String name, boolean inbox) {
    }

    public record SubtaskView(String id, String title, boolean completed, Instant createdAt, Instant completedAt) {
    }

    public record SubtaskInput(@NotBlank @Size(max = 240) String title) {
    }

    public record TaskView(String id, String title, String notes, boolean completed, String projectId,
                           Instant createdAt, Instant completedAt, List<SubtaskView> subtasks) {
    }

    public record Board(List<ProjectView> projects, List<TaskView> tasks) {
    }

    public record ProjectInput(@NotBlank @Size(max = 100) String name) {
    }

    public record TaskInput(@NotBlank @Size(max = 240) String title, @Size(max = 2000) String notes,
                            @Size(max = 100) String projectId) {
    }

    public record TaskEdit(@NotBlank @Size(max = 240) String title, @Size(max = 2000) String notes) {
    }

    public record MoveInput(@Size(max = 100) String projectId) {
    }

    public record CompletionInput(@NotNull Boolean completed) {
    }
}
