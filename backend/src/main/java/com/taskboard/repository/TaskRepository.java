package com.taskboard.repository;
import java.util.List;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.taskboard.model.TaskItem;
public interface TaskRepository extends MongoRepository<TaskItem, String> {
    List<TaskItem> findByProjectId(String projectId);
}
