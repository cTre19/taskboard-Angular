CREATE TABLE projects (
                          id UUID PRIMARY KEY,
                          name VARCHAR(100) NOT NULL,
                          created_at TIMESTAMP WITH TIME ZONE NOT NULL,
                          is_inbox BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE tasks (
                       id UUID PRIMARY KEY,
                       project_id UUID NOT NULL,
                       title VARCHAR(240) NOT NULL,
                       notes TEXT NOT NULL DEFAULT '',
                       completed BOOLEAN NOT NULL DEFAULT FALSE,
                       created_at TIMESTAMP WITH TIME ZONE NOT NULL,
                       completed_at TIMESTAMP WITH TIME ZONE,

                       CONSTRAINT fk_tasks_project
                           FOREIGN KEY (project_id)
                               REFERENCES projects(id)
                               ON DELETE RESTRICT
);

CREATE TABLE subtasks (
                          id UUID PRIMARY KEY,
                          task_id UUID NOT NULL,
                          title VARCHAR(240) NOT NULL,
                          completed BOOLEAN NOT NULL DEFAULT FALSE,
                          created_at TIMESTAMP WITH TIME ZONE NOT NULL,
                          completed_at TIMESTAMP WITH TIME ZONE,
                          position INTEGER,

                          CONSTRAINT fk_subtasks_task
                              FOREIGN KEY (task_id)
                                  REFERENCES tasks(id)
                                  ON DELETE CASCADE
);

CREATE INDEX idx_tasks_project_id
    ON tasks(project_id);

CREATE INDEX idx_subtasks_task_id
    ON subtasks(task_id);

CREATE UNIQUE INDEX idx_single_inbox
    ON projects(is_inbox)
    WHERE is_inbox = TRUE;

INSERT INTO projects (
    id,
    name,
    created_at,
    is_inbox
)
VALUES (
           gen_random_uuid(),
           'Inbox',
           CURRENT_TIMESTAMP,
           TRUE
       );