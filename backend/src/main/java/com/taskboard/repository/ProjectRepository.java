package com.taskboard.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.taskboard.model.Project;

public interface ProjectRepository extends JpaRepository<Project, UUID> {

    Optional<Project> findByInboxTrue();

}