-- Runs once, when the data volume is empty.
CREATE DATABASE IF NOT EXISTS shopdb_full DEFAULT CHARACTER SET utf8mb4 DEFAULT COLLATE utf8mb4_0900_ai_ci;

-- The course's local development account. Plan step 5 replaces it with restricted accounts.
CREATE USER IF NOT EXISTS 'app'@'%' IDENTIFIED BY 'app';
GRANT SELECT, INSERT, UPDATE, DELETE ON shopdb_full.* TO 'app'@'%';
