package com.taskboard.service;

import java.util.UUID;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.taskboard.BoardDtos.Board;
import com.taskboard.BoardDtos.CompletionInput;
import com.taskboard.BoardDtos.MoveInput;
import com.taskboard.BoardDtos.ProjectInput;
import com.taskboard.BoardDtos.ProjectView;
import com.taskboard.BoardDtos.SubtaskInput;
import com.taskboard.BoardDtos.SubtaskView;
import com.taskboard.BoardDtos.TaskEdit;
import com.taskboard.BoardDtos.TaskInput;
import com.taskboard.BoardDtos.TaskView;
import com.taskboard.model.Project;
import com.taskboard.model.Subtask;
import com.taskboard.model.TaskItem;
import com.taskboard.repository.ProjectRepository;
import com.taskboard.repository.TaskRepository;

@Service
@Transactional
public class BoardService {

    private final ProjectRepository projects;
    private final TaskRepository tasks;

    public BoardService(
            ProjectRepository projects,
            TaskRepository tasks
    ) {
        this.projects = projects;
        this.tasks = tasks;
    }

    // Board

    @Transactional(readOnly = true)
    public Board board() {
        return snapshot();
    }

    private Board snapshot() {
        return new Board(
                projects.findAll(
                        Sort.by("createdAt", "id")
                ).stream().map(this::projectView).toList(),

                tasks.findAll(
                        Sort.by(Sort.Direction.DESC, "createdAt", "id")
                ).stream().map(this::taskView).toList()
        );
    }

    private ProjectView projectView(Project project) {
        return new ProjectView(
                project.getId().toString(),
                project.getName(),
                project.isInbox()
        );
    }

    private TaskView taskView(TaskItem task) {
        return new TaskView(
                task.getId().toString(),
                task.getTitle(),
                task.getNotes(),
                task.isCompleted(),
                task.getProjectId().toString(),
                task.getCreatedAt(),
                task.getCompletedAt(),
                task.getSubtasks()
                        .stream()
                        .map(this::subtaskView)
                        .toList()
        );
    }

    private SubtaskView subtaskView(Subtask subtask) {
        return new SubtaskView(
                subtask.getId().toString(),
                subtask.getTitle(),
                subtask.isCompleted(),
                subtask.getCreatedAt(),
                subtask.getCompletedAt()
        );
    }

    // Projects

    private Project project(String id) {
        return projects.findById(
                parseId(id, "Project")
        ).orElseThrow(() ->
                new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Project not found"
                )
        );
    }

    private Project inbox() {
        return projects.findByInboxTrue()
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.INTERNAL_SERVER_ERROR,
                                "Inbox project not found"
                        )
                );
    }

    private UUID checkedProjectId(String id) {
        if (id == null || id.isBlank()) {
            return inbox().getId();
        }

        return project(id).getId();
    }

    public Board createProject(ProjectInput input) {
        projects.save(new Project(input.name().strip()));

        return snapshot();
    }

    public Board renameProject(String id, ProjectInput input) {
        Project project = project(id);

        if (project.isInbox()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Inbox cannot be renamed"
            );
        }

        project.setName(input.name().strip());

        return snapshot();
    }

    public Board deleteProject(String id) {
        Project project = project(id);

        if (project.isInbox()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Inbox cannot be deleted"
            );
        }

        UUID projectId = project.getId();
        UUID inboxId = inbox().getId();

        tasks.moveTasksToProject(projectId, inboxId);

        projects.deleteById(projectId);

        return snapshot();
    }

    // Tasks

    private TaskItem task(String id) {
        return tasks.findById(
                parseId(id, "Task")
        ).orElseThrow(() ->
                new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Task not found"
                )
        );
    }

    public Board createTask(TaskInput input) {
        TaskItem task = new TaskItem(
                input.title().strip(),
                notes(input.notes()),
                checkedProjectId(input.projectId())
        );

        tasks.save(task);

        return snapshot();
    }

    public Board editTask(String id, TaskEdit input) {
        TaskItem task = task(id);

        task.setTitle(input.title().strip());
        task.setNotes(notes(input.notes()));

        return snapshot();
    }

    public Board moveTask(String id, MoveInput input) {
        TaskItem task = task(id);

        task.setProjectId(checkedProjectId(input.projectId()));

        return snapshot();
    }

    public Board completeTask(String id, CompletionInput input) {
        TaskItem task = task(id);

        task.setCompleted(input.completed());

        return snapshot();
    }

    public Board deleteTask(String id) {
        tasks.delete(task(id));

        return snapshot();
    }

    // Subtasks

    private Subtask subtask(TaskItem task, String subtaskId) {
        UUID id = parseId(subtaskId, "Subtask");

        return task.getSubtasks()
                .stream()
                .filter(subtask -> subtask.getId().equals(id))
                .findFirst()
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Subtask not found"
                        )
                );
    }

    public Board createSubtask(
            String taskId,
            SubtaskInput input
    ) {
        TaskItem task = task(taskId);

        if (task.getSubtasks().size() >= 200) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "A task can have at most 200 subtasks"
            );
        }

        task.getSubtasks().add(
                new Subtask(input.title().strip())
        );

        return snapshot();
    }

    public Board editSubtask(
            String taskId,
            String subtaskId,
            SubtaskInput input
    ) {
        TaskItem task = task(taskId);

        subtask(task, subtaskId)
                .setTitle(input.title().strip());

        return snapshot();
    }

    public Board completeSubtask(
            String taskId,
            String subtaskId,
            CompletionInput input
    ) {
        TaskItem task = task(taskId);

        subtask(task, subtaskId)
                .setCompleted(input.completed());

        return snapshot();
    }

    public Board deleteSubtask(
            String taskId,
            String subtaskId
    ) {
        TaskItem task = task(taskId);

        task.getSubtasks().remove(
                subtask(task, subtaskId)
        );

        return snapshot();
    }

    // Utility methods

    private String notes(String notes) {
        return notes == null ? "" : notes.strip();
    }

    private UUID parseId(String id, String resource) {
        if (id == null || id.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    resource + " not found"
            );
        }

        try {
            return UUID.fromString(id);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    resource + " not found"
            );
        }
    }
}