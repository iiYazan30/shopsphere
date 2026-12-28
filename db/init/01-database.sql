-- Runs once, when the data volume is empty. Accounts are created by db/migrate.sh.
CREATE DATABASE IF NOT EXISTS shopdb_full DEFAULT CHARACTER SET utf8mb4 DEFAULT COLLATE utf8mb4_0900_ai_ci;
