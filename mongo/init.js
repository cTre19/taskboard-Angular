// Executed only when the MongoDB data volume is first initialized.
const appDb = db.getSiblingDB('taskboard');
appDb.createUser({
  user: process.env.TASKBOARD_DB_USER,
  pwd: process.env.TASKBOARD_DB_PASSWORD,
  roles: [{role: 'readWrite', db: 'taskboard'}]
});
