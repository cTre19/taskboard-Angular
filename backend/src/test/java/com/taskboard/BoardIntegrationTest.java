package com.taskboard;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.taskboard.repository.ProjectRepository;
import com.taskboard.repository.TaskRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Testcontainers
@AutoConfigureMockMvc
class BoardIntegrationTest {
    @Container
    static final MongoDBContainer mongo = new MongoDBContainer(DockerImageName.parse("mongo:8.0"));
    @DynamicPropertySource
    static void mongoProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.data.mongodb.uri", () -> mongo.getReplicaSetUrl("taskboard_test"));
    }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TaskRepository tasks;
    @Autowired ProjectRepository projects;

    @BeforeEach void clear() { tasks.deleteAll(); projects.deleteAll(); }

    private String createProject(String name) throws Exception {
        String body = mvc.perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new BoardDtos.ProjectInput(name))))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var list = json.readTree(body).get("projects");
        for (var item : list) if (name.equals(item.get("name").asText())) return item.get("id").asText();
        throw new AssertionError("Created project missing");
    }
    private String createTask(String projectId) throws Exception {
        String body = mvc.perform(post("/api/tasks").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new BoardDtos.TaskInput("Write tests", "Details", projectId))))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("tasks").get(0).get("id").asText();
    }
    @Test void completionPersistsAndCanBeReopened() throws Exception {
        String task = createTask(null);
        mvc.perform(patch("/api/tasks/{id}/completion", task).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(1)).andExpect(jsonPath("$.tasks[0].completed").value(true)).andExpect(jsonPath("$.tasks[0].completedAt").isNotEmpty());
        mvc.perform(get("/api/board")).andExpect(jsonPath("$.tasks[0].completed").value(true));
        mvc.perform(patch("/api/tasks/{id}/completion", task).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":false}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].completed").value(false)).andExpect(jsonPath("$.tasks[0].completedAt").value(org.hamcrest.Matchers.nullValue()));
    }
    @Test void moveBetweenFoldersAndDeleteFolderWithoutLosingTask() throws Exception {
        String first = createProject("Work"); String second = createProject("Personal"); String task = createTask(first);
        mvc.perform(patch("/api/tasks/{id}/project", task).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new BoardDtos.MoveInput(second))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].projectId").value(second));
        mvc.perform(patch("/api/tasks/{id}/completion", task).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
            .andExpect(status().isOk());
        mvc.perform(delete("/api/projects/{id}", second)).andExpect(status().isOk())
            .andExpect(jsonPath("$.projects.length()").value(1)).andExpect(jsonPath("$.tasks.length()").value(1))
            .andExpect(jsonPath("$.tasks[0].projectId").value(org.hamcrest.Matchers.nullValue()))
            .andExpect(jsonPath("$.tasks[0].completed").value(true));
        mvc.perform(get("/api/board")).andExpect(jsonPath("$.tasks[0].title").value("Write tests"));
    }
    @Test void validateAndRejectUnknownFolders() throws Exception {
        String task = createTask(null);
        mvc.perform(post("/api/tasks").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"  \"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(patch("/api/tasks/{id}/project", task).contentType(MediaType.APPLICATION_JSON).content("{\"projectId\":\"missing-project\"}"))
            .andExpect(status().isNotFound());
        mvc.perform(patch("/api/tasks/{id}/completion", task).contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
    }
    @Test void renameAndEditWithoutChangingMembershipOrCompletion() throws Exception {
        String project = createProject("Old"); String task = createTask(project);
        mvc.perform(patch("/api/tasks/{id}/completion", task).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"));
        mvc.perform(put("/api/projects/{id}", project).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"New\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.projects[0].name").value("New"));
        mvc.perform(put("/api/tasks/{id}", task).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Edited\",\"notes\":\"Updated\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].title").value("Edited"))
            .andExpect(jsonPath("$.tasks[0].projectId").value(project)).andExpect(jsonPath("$.tasks[0].completed").value(true));
        mvc.perform(delete("/api/tasks/{id}", task)).andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(0));
    }
    private String createSubtask(String taskId, String title) throws Exception {
        String body = mvc.perform(post("/api/tasks/{id}/subtasks", taskId).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new BoardDtos.SubtaskInput(title))))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        for (var item : json.readTree(body).get("tasks")) {
            if (taskId.equals(item.get("id").asText())) {
                var subtasks = item.get("subtasks");
                return subtasks.get(subtasks.size() - 1).get("id").asText();
            }
        }
        throw new AssertionError("Parent task missing");
    }
    @Test void subtasksPersistEditCompleteReopenAndDeleteIndependently() throws Exception {
        String task = createTask(null);
        String sub = createSubtask(task, "Write first test");
        String second = createSubtask(task, "Write second test");
        mvc.perform(put("/api/tasks/{id}/subtasks/{sub}", task, sub).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Edited step\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].subtasks[0].title").value("Edited step"));
        mvc.perform(patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].completed").value(false))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(true))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].completedAt").isNotEmpty())
            .andExpect(jsonPath("$.tasks[0].subtasks[1].completed").value(false));
        mvc.perform(get("/api/board")).andExpect(jsonPath("$.tasks[0].subtasks.length()").value(2))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(true));
        mvc.perform(patch("/api/tasks/{id}/completion", task).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].subtasks[1].completed").value(false));
        mvc.perform(patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":false}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].completed").value(true))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(false))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].completedAt").value(org.hamcrest.Matchers.nullValue()));
        mvc.perform(delete("/api/tasks/{id}/subtasks/{sub}", task, sub)).andExpect(status().isOk())
            .andExpect(jsonPath("$.tasks[0].subtasks.length()").value(1))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].id").value(second));
        mvc.perform(delete("/api/tasks/{id}", task)).andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(0));
    }
    @Test void subtasksFollowParentAcrossProjectsAndInbox() throws Exception {
        String work = createProject("Work"), personal = createProject("Personal"), task = createTask(work);
        String sub = createSubtask(task, "Checklist step");
        mvc.perform(patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub).contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
            .andExpect(status().isOk());
        mvc.perform(patch("/api/tasks/{id}/project", task).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new BoardDtos.MoveInput(personal))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].projectId").value(personal))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].id").value(sub));
        mvc.perform(delete("/api/projects/{id}", personal)).andExpect(status().isOk())
            .andExpect(jsonPath("$.tasks[0].projectId").value(org.hamcrest.Matchers.nullValue()))
            .andExpect(jsonPath("$.tasks[0].subtasks[0].completed").value(true));
    }
    @Autowired org.springframework.data.mongodb.core.MongoTemplate template;
    @Test void legacyDocumentsAndInvalidSubtaskRequests() throws Exception {
        String task = createTask(null);
        // Simulate an existing task from the version before subtasks.
        template.getCollection("tasks").updateOne(new org.bson.Document("_id", task), new org.bson.Document("$unset", new org.bson.Document("subtasks", "")));
        mvc.perform(get("/api/board")).andExpect(status().isOk()).andExpect(jsonPath("$.tasks[0].subtasks.length()").value(0));
        String sub = createSubtask(task, "Legacy task step");
        mvc.perform(post("/api/tasks/{id}/subtasks", task).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"  \"}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/tasks/{id}/subtasks", "missing").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Step\"}"))
            .andExpect(status().isNotFound());
        mvc.perform(patch("/api/tasks/{id}/subtasks/{sub}/completion", task, sub).contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
        String other = createTask(null);
        mvc.perform(delete("/api/tasks/{id}/subtasks/{sub}", other, sub)).andExpect(status().isNotFound());
        org.junit.jupiter.api.Assertions.assertEquals(sub, tasks.findById(task).orElseThrow().getSubtasks().get(0).getId());
    }
}
