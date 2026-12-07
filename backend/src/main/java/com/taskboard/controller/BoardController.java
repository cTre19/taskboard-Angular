package com.taskboard.controller;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.taskboard.BoardDtos.Board;
import com.taskboard.BoardDtos.CompletionInput;
import com.taskboard.BoardDtos.MoveInput;
import com.taskboard.BoardDtos.ProjectInput;
import com.taskboard.BoardDtos.SubtaskInput;
import com.taskboard.BoardDtos.TaskEdit;
import com.taskboard.BoardDtos.TaskInput;
import com.taskboard.service.BoardService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api")
public class BoardController {

    private final BoardService service;

    public BoardController(BoardService service) {
        this.service = service;
    }

    @GetMapping("/board")
    public Board board() {
        return service.board();
    }

    @PostMapping("/projects")
    public Board createProject(@Valid @RequestBody ProjectInput body) {
        return service.createProject(body);
    }

    @PutMapping("/projects/{id}")
    public Board renameProject(@PathVariable String id, @Valid @RequestBody ProjectInput body) {
        return service.renameProject(id, body);
    }

    @DeleteMapping("/projects/{id}")
    public Board deleteProject(@PathVariable String id) {
        return service.deleteProject(id);
    }

    @PostMapping("/tasks")
    public Board createTask(@Valid @RequestBody TaskInput body) {
        return service.createTask(body);
    }

    @PutMapping("/tasks/{id}")
    public Board editTask(@PathVariable String id, @Valid @RequestBody TaskEdit body) {
        return service.editTask(id, body);
    }

    @PatchMapping("/tasks/{id}/project")
    public Board moveTask(@PathVariable String id, @Valid @RequestBody MoveInput body) {
        return service.moveTask(id, body);
    }

    @PatchMapping("/tasks/{id}/completion")
    public Board completeTask(@PathVariable String id, @Valid @RequestBody CompletionInput body) {
        return service.completeTask(id, body);
    }

    @DeleteMapping("/tasks/{id}")
    public Board deleteTask(@PathVariable String id) {
        return service.deleteTask(id);
    }

    @PostMapping("/tasks/{id}/subtasks")
    public Board createSubtask(@PathVariable String id, @Valid @RequestBody SubtaskInput body) {
        return service.createSubtask(id, body);
    }

    @PutMapping("/tasks/{id}/subtasks/{subtaskId}")
    public Board editSubtask(@PathVariable String id, @PathVariable String subtaskId, @Valid @RequestBody SubtaskInput body) {
        return service.editSubtask(id, subtaskId, body);
    }

    @PatchMapping("/tasks/{id}/subtasks/{subtaskId}/completion")
    public Board completeSubtask(@PathVariable String id, @PathVariable String subtaskId, @Valid @RequestBody CompletionInput body) {
        return service.completeSubtask(id, subtaskId, body);
    }

    @DeleteMapping("/tasks/{id}/subtasks/{subtaskId}")
    public Board deleteSubtask(@PathVariable String id, @PathVariable String subtaskId) {
        return service.deleteSubtask(id, subtaskId);
    }
}
