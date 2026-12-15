package com.taskboard.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.taskboard.model.TaskItem;

public interface TaskRepository extends JpaRepository<TaskItem, UUID> {

    List<TaskItem> findByProjectId(UUID projectId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
        UPDATE TaskItem t
        SET t.projectId = :targetProjectId
        WHERE t.projectId = :sourceProjectId
        """)
    int moveTasksToProject(
        @Param("sourceProjectId") UUID sourceProjectId,
        @Param("targetProjectId") UUID targetProjectId
    );
}