package com.taskboard;

import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.taskboard.repository.ProjectRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Testcontainers
@AutoConfigureMockMvc
class BoardIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres =
            new PostgreSQLContainer<>("postgres:17")
                    .withDatabaseName("taskboard_test")
                    .withUsername("taskboard")
                    .withPassword("taskboard-test");

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add(
                "spring.datasource.url", postgres::getJdbcUrl
        );

        registry.add(
                "spring.datasource.username", postgres::getUsername
        );

        registry.add(
                "spring.datasource.password", postgres::getPassword
        );
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ProjectRepository projects;

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    void clear() {
        jdbc.update("DELETE FROM subtasks");
        jdbc.update("DELETE FROM tasks");
        jdbc.update("DELETE FROM projects WHERE is_inbox = FALSE");
    }

    // Helper methods

    private String inboxId() {
        return projects.findByInboxTrue()
                .orElseThrow()
                .getId()
                .toString();
    }

    private String createProject(String name) throws Exception {
        String body = mvc.perform(
                        post("/api/projects")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(
                                        new BoardDtos.ProjectInput(name)
                                ))
                )
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        var list = json.readTree(body).get("projects");

        for (var item : list) {
            if (name.equals(item.get("name").asText())) {
                return item.get("id").asText();
            }
        }

        throw new AssertionError("Created project missing");
    }

    private String createTask(String projectId) throws Exception {
        String body = mvc.perform(
                        post("/api/tasks")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(
                                        new BoardDtos.TaskInput(
                                                "Write tests", "Details", projectId
                                        )
                                ))
                )
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        return json.readTree(body)
                .get("tasks")
                .get(0)
                .get("id")
                .asText();
    }

    private String createSubtask(String taskId, String title) throws Exception {
        String body = mvc.perform(
                        post("/api/tasks/{id}/subtasks", taskId)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(
                                        new BoardDtos.SubtaskInput(title)
                                ))
                )
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        for (var item : json.readTree(body).get("tasks")) {
            if (taskId.equals(item.get("id").asText())) {
                var subtasks = item.get("subtasks");

                return subtasks.get(subtasks.size() - 1)
                        .get("id")
                        .asText();
            }
        }

        throw new AssertionError("Parent task missing");
    }

    private int countSubtasks(String taskId) {
        return jdbc.queryForObject(
                "SELECT COUNT(*) FROM subtasks WHERE task_id = ?",
                Integer.class,
                UUID.fromString(taskId)
        );
    }

    // Inbox tests

    @Test
    void inboxExistsByDefault() throws Exception {
        mvc.perform(get("/api/board"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projects.length()").value(1))
                .andExpect(jsonPath("$.projects[0].name").value("Inbox"))
                .andExpect(jsonPath("$.projects[0].inbox").value(true))
                .andExpect(jsonPath("$.tasks.length()").value(0));
    }

    @Test
    void taskWithoutProjectIsAssignedToInbox() throws Exception {
        createTask(null);

        mvc.perform(get("/api/board"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks.length()").value(1))
                .andExpect(jsonPath("$.tasks[0].projectId").value(inboxId()));
    }

    @Test
    void inboxCannotBeRenamedOrDeleted() throws Exception {
        String inbox = inboxId();

        mvc.perform(
                        put("/api/projects/{id}", inbox)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"name\":\"Renamed Inbox\"}")
                )
                .andExpect(status().isBadRequest());

        mvc.perform(delete("/api/projects/{id}", inbox))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/board"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projects.length()").value(1))
                .andExpect(jsonPath("$.projects[0].name").value("Inbox"));
    }

    @Test
    void taskCanBeMovedBackToInbox() throws Exception {
        String project = createProject("Work");
        String task = createTask(project);

        mvc.perform(
                        patch("/api/tasks/{id}/project", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(
                                        new BoardDtos.MoveInput(null)
                                ))
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].projectId").value(inboxId()));

        mvc.perform(get("/api/board"))
                .andExpect(jsonPath("$.tasks[0].projectId").value(inboxId()));
    }

    // Task tests

    @Test
    void completionPersistsAndCanBeReopened() throws Exception {
        String task = createTask(null);

        mvc.perform(
                        patch("/api/tasks/{id}/completion", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":true}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks.length()").value(1))
                .andExpect(jsonPath("$.tasks[0].completed").value(true))
                .andExpect(jsonPath("$.tasks[0].completedAt").isNotEmpty());

        mvc.perform(get("/api/board"))
                .andExpect(jsonPath("$.tasks[0].completed").value(true));

        mvc.perform(
                        patch("/api/tasks/{id}/completion", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":false}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].completed").value(false))
                .andExpect(jsonPath("$.tasks[0].completedAt").value(nullValue()));
    }

    @Test
    void moveBetweenFoldersAndDeleteFolderWithoutLosingTask() throws Exception {
        String first = createProject("Work");
        String second = createProject("Personal");
        String task = createTask(first);

        mvc.perform(
                        patch("/api/tasks/{id}/project", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(
                                        new BoardDtos.MoveInput(second)
                                ))
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].projectId").value(second));

        mvc.perform(
                        patch("/api/tasks/{id}/completion", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":true}")
                )
                .andExpect(status().isOk());

        mvc.perform(delete("/api/projects/{id}", second))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projects.length()").value(2))
                .andExpect(jsonPath("$.tasks.length()").value(1))
                .andExpect(jsonPath("$.tasks[0].projectId").value(inboxId()))
                .andExpect(jsonPath("$.tasks[0].completed").value(true));

        mvc.perform(get("/api/board"))
                .andExpect(jsonPath("$.tasks[0].title").value("Write tests"))
                .andExpect(jsonPath("$.tasks[0].projectId").value(inboxId()));
    }

    @Test
    void validateAndRejectUnknownFolders() throws Exception {
        String task = createTask(null);

        mvc.perform(
                        post("/api/tasks")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"title\":\"  \"}")
                )
                .andExpect(status().isBadRequest());

        mvc.perform(
                        patch("/api/tasks/{id}/project", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"projectId\":\"missing-project\"}")
                )
                .andExpect(status().isNotFound());

        mvc.perform(
                        patch("/api/tasks/{id}/project", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(
                                        new BoardDtos.MoveInput(
                                                UUID.randomUUID().toString()
                                        )
                                ))
                )
                .andExpect(status().isNotFound());

        mvc.perform(
                        patch("/api/tasks/{id}/completion", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}")
                )
                .andExpect(status().isBadRequest());
    }

    @Test
    void renameAndEditWithoutChangingMembershipOrCompletion() throws Exception {
        String project = createProject("Old");
        String task = createTask(project);

        mvc.perform(
                        patch("/api/tasks/{id}/completion", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":true}")
                )
                .andExpect(status().isOk());

        mvc.perform(
                        put("/api/projects/{id}", project)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"name\":\"New\"}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projects[1].name").value("New"));

        mvc.perform(
                        put("/api/tasks/{id}", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"title\":\"Edited\",\"notes\":\"Updated\"}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].title").value("Edited"))
                .andExpect(jsonPath("$.tasks[0].notes").value("Updated"))
                .andExpect(jsonPath("$.tasks[0].projectId").value(project))
                .andExpect(jsonPath("$.tasks[0].completed").value(true));

        mvc.perform(delete("/api/tasks/{id}", task))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks.length()").value(0));
    }

    // Subtask tests

    @Test
    void subtasksPersistEditCompleteReopenAndDeleteIndependently() throws Exception {
        String task = createTask(null);
        String sub = createSubtask(task, "Write first test");
        String second = createSubtask(task, "Write second test");

        assertEquals(2, countSubtasks(task));

        mvc.perform(
                        put("/api/tasks/{id}/subtasks/{sub}", task, sub)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"title\":\"Edited step\"}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].subtasks[0].title").value("Edited step"));

        mvc.perform(
                        patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":true}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].completed").value(false))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(true))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].completedAt").isNotEmpty())
                .andExpect(jsonPath("$.tasks[0].subtasks[1].completed").value(false));

        mvc.perform(get("/api/board"))
                .andExpect(jsonPath("$.tasks[0].subtasks.length()").value(2))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].id").value(sub))
                .andExpect(jsonPath("$.tasks[0].subtasks[1].id").value(second))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(true));

        mvc.perform(
                        patch("/api/tasks/{id}/completion", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":true}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].subtasks[1].completed").value(false));

        mvc.perform(
                        patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":false}")
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].completed").value(true))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(false))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].completedAt").value(nullValue()));

        mvc.perform(delete("/api/tasks/{id}/subtasks/{sub}", task, sub))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].subtasks.length()").value(1))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].id").value(second));

        assertEquals(1, countSubtasks(task));

        mvc.perform(delete("/api/tasks/{id}", task))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks.length()").value(0));

        assertEquals(0, countSubtasks(task));
    }

    @Test
    void subtasksFollowParentAcrossProjectsAndInbox() throws Exception {
        String work = createProject("Work");
        String personal = createProject("Personal");
        String task = createTask(work);
        String sub = createSubtask(task, "Checklist step");

        mvc.perform(
                        patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"completed\":true}")
                )
                .andExpect(status().isOk());

        mvc.perform(
                        patch("/api/tasks/{id}/project", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(
                                        new BoardDtos.MoveInput(personal)
                                ))
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].projectId").value(personal))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].id").value(sub));

        mvc.perform(delete("/api/projects/{id}", personal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].projectId").value(inboxId()))
                .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(true));

        assertEquals(1, countSubtasks(task));
    }

    @Test
    void emptySubtasksAndInvalidSubtaskRequests() throws Exception {
        String task = createTask(null);

        mvc.perform(get("/api/board"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].subtasks.length()").value(0));

        String sub = createSubtask(task, "Checklist step");

        mvc.perform(
                        post("/api/tasks/{id}/subtasks", task)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"title\":\"  \"}")
                )
                .andExpect(status().isBadRequest());

        mvc.perform(
                        post("/api/tasks/{id}/subtasks", "missing")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"title\":\"Step\"}")
                )
                .andExpect(status().isNotFound());

        mvc.perform(
                        patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}")
                )
                .andExpect(status().isBadRequest());

        String other = createTask(null);

        mvc.perform(delete("/api/tasks/{id}/subtasks/{sub}", other, sub))
                .andExpect(status().isNotFound());

        UUID storedId = jdbc.queryForObject(
                "SELECT id FROM subtasks WHERE task_id = ?",
                UUID.class,
                UUID.fromString(task)
        );

        assertEquals(UUID.fromString(sub), storedId);
    }
}