-- ------------------------------------------------------------
-- MGNREGA Dashboard - Complete Database Schema (FINAL)
-- ------------------------------------------------------------

DROP DATABASE IF EXISTS `mgnrega`;
CREATE DATABASE `mgnrega` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE `mgnrega`;

CREATE TABLE `states` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(128) NOT NULL UNIQUE,
  `code` VARCHAR(32) DEFAULT NULL UNIQUE,
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `districts` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `state_id` INT DEFAULT NULL,
  `name` VARCHAR(128) NOT NULL,
  `district_name` VARCHAR(256) DEFAULT NULL,
  `code` VARCHAR(64) DEFAULT NULL,
  `centroid_lat` DECIMAL(10,7) DEFAULT NULL,
  `centroid_lng` DECIMAL(10,7) DEFAULT NULL,
  CONSTRAINT `fk_districts_state`
      FOREIGN KEY (`state_id`) REFERENCES `states`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `mgnrega_monthly` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,

  `state_id` INT NOT NULL,
  `district_id` INT DEFAULT NULL,

  `year_month` VARCHAR(7) NOT NULL,

  `workers_paid` INT DEFAULT 0,
  `person_days` INT DEFAULT 0,
  `funds_released` DECIMAL(14,2) DEFAULT 0.00,
  `funds_utilized` DECIMAL(14,2) DEFAULT 0.00,
  `avg_days_per_worker` DECIMAL(6,2) DEFAULT 0.00,

  `raw_json` LONGTEXT,
  `last_fetch` DATETIME DEFAULT NULL,

  UNIQUE KEY `ux_state_month` (`state_id`, `year_month`),
  UNIQUE KEY `ux_district_month` (`district_id`, `year_month`),

  CONSTRAINT `fk_mgnrega_state`
      FOREIGN KEY (`state_id`) REFERENCES `states`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mgnrega_district`
      FOREIGN KEY (`district_id`) REFERENCES `districts`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `fetch_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `state_id` INT DEFAULT NULL,
  `district_id` INT DEFAULT NULL,
  `year_month` VARCHAR(7) DEFAULT NULL,
  `status_code` INT DEFAULT NULL,
  `response_text` TEXT DEFAULT NULL,
  `attempted_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
