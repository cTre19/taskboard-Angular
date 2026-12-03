package com.taskboard.repository;
import org.springframework.data.mongodb.repository.MongoRepository;

import com.taskboard.model.Project;
public interface ProjectRepository extends MongoRepository<Project, String> {}
