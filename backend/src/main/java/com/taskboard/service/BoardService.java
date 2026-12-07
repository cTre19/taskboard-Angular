package com.taskboard.service;

import static com.taskboard.BoardDtos.*;

import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.taskboard.BoardDtos;
import com.taskboard.Subtask;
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
import com.taskboard.model.TaskItem;
import com.taskboard.repository.ProjectRepository;
import com.taskboard.repository.TaskRepository;

@Service
public class BoardService {
    private final ProjectRepository projects;
    private final TaskRepository tasks;
    private final MongoTemplate mongo;

    public BoardService(ProjectRepository projects, TaskRepository tasks, MongoTemplate mongo) {
        this.projects = projects;
        this.tasks = tasks;
        this.mongo = mongo;
    }

    // Serialize board operations within this single backend instance. Standalone MongoDB
    // does not provide multi-document transactions; see README before scaling replicas.
    public synchronized Board board() {
        return snapshot();
    }

    private Board snapshot() {
        return new Board(projects.findAll(Sort.by("createdAt", "id")).stream().map(p -> new ProjectView(p.getId(), p.getName())).toList(), tasks.findAll(Sort.by(Sort.Direction.DESC, "createdAt", "id")).stream().map(t -> new TaskView(t.getId(), t.getTitle(), t.getNotes(), t.isCompleted(), t.getProjectId(), t.getCreatedAt(), t.getCompletedAt(), t.getSubtasks().stream().map(s -> new SubtaskView(s.getId(), s.getTitle(), s.isCompleted(), s.getCreatedAt(), s.getCompletedAt())).toList())).toList());
    }

    private Project project(String id) {
        return projects.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
    }

    private String checkedProjectId(String id) {
        return id == null ? null : project(id).getId();
    }

    private TaskItem task(String id) {
        return tasks.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Task not found"));
    }

    public synchronized Board createProject(ProjectInput input) {
        projects.insert(new Project(input.name().strip()));
        return snapshot();
    }

    public synchronized Board renameProject(String id, ProjectInput input) {
        Project p = project(id);
        p.setName(input.name().strip());
        projects.save(p);
        return snapshot();
    }

    public synchronized Board deleteProject(String id) {
        Project p = project(id);
        // Detach tasks first, so even a failed/interrupted folder deletion cannot delete tasks.
        mongo.updateMulti(Query.query(Criteria.where("projectId").is(id)), new Update().set("projectId", null), TaskItem.class);
        projects.delete(p);
        return snapshot();
    }

    public synchronized Board createTask(TaskInput input) {
        tasks.insert(new TaskItem(input.title().strip(), notes(input.notes()), checkedProjectId(input.projectId())));
        return snapshot();
    }

    public synchronized Board editTask(String id, TaskEdit input) {
        TaskItem t = task(id);
        t.setTitle(input.title().strip());
        t.setNotes(notes(input.notes()));
        tasks.save(t);
        return snapshot();
    }

    public synchronized Board moveTask(String id, MoveInput input) {
        TaskItem t = task(id);
        t.setProjectId(checkedProjectId(input.projectId()));
        tasks.save(t);
        return snapshot();
    }

    public synchronized Board completeTask(String id, CompletionInput input) {
        TaskItem t = task(id);
        t.setCompleted(input.completed());
        tasks.save(t);
        return snapshot();
    }

    public synchronized Board deleteTask(String id) {
        tasks.delete(task(id));
        return snapshot();
    }

    private Subtask subtask(TaskItem task, String subtaskId) {
        return task.getSubtasks().stream().filter(s -> s.getId().equals(subtaskId)).findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subtask not found"));
    }

    public synchronized Board createSubtask(String taskId, SubtaskInput input) {
        TaskItem t = task(taskId);
        if (t.getSubtasks().size() >= 200)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A task can have at most 200 subtasks");
        t.getSubtasks().add(new Subtask(input.title().strip()));
        tasks.save(t);
        return snapshot();
    }

    public synchronized Board editSubtask(String taskId, String subtaskId, SubtaskInput input) {
        TaskItem t = task(taskId);
        subtask(t, subtaskId).setTitle(input.title().strip());
        tasks.save(t);
        return snapshot();
    }

    public synchronized Board completeSubtask(String taskId, String subtaskId, CompletionInput input) {
        TaskItem t = task(taskId);
        subtask(t, subtaskId).setCompleted(input.completed());
        tasks.save(t);
        return snapshot();
    }

    public synchronized Board deleteSubtask(String taskId, String subtaskId) {
        TaskItem t = task(taskId);
        t.getSubtasks().remove(subtask(t, subtaskId));
        tasks.save(t);
        return snapshot();
    }

    private String notes(String notes) {
        return notes == null ? "" : notes.strip();
    }
}
