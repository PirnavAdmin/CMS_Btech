-- ============================================================================
-- B.Tech CMS - Full Option A (Database-per-Tenant) Master Catalog Schema
-- Master Database: cms_btech_master
-- Tenant Database Naming: cms_btech_college_{CollegeId}
-- Idempotent: Safe to run multiple times without destroying existing data.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `cms_btech_master`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE `cms_btech_master`;

-- ----------------------------------------------------------------------------
-- 1. Platform Organizations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `organizations` (
  `organization_id` BIGINT NOT NULL AUTO_INCREMENT,
  `organization_name` VARCHAR(200) NOT NULL,
  `organization_code` VARCHAR(50) NULL,
  `contact_email` VARCHAR(150) NULL,
  `contact_phone` VARCHAR(30) NULL,
  `status` TINYINT NOT NULL DEFAULT 1,
  `created_by` BIGINT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`organization_id`),
  UNIQUE KEY `uq_master_org_code` (`organization_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 2. Platform Colleges Registry (Platform-level metadata; operational data lives in tenant DBs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `colleges` (
  `college_id` BIGINT NOT NULL AUTO_INCREMENT,
  `organization_id` BIGINT NULL,
  `college_name` VARCHAR(200) NOT NULL,
  `college_code` VARCHAR(50) NULL,
  `contact_person` VARCHAR(200) NULL,
  `email` VARCHAR(150) NULL,
  `phone` VARCHAR(30) NULL,
  `address` TEXT NULL,
  `city` VARCHAR(100) NULL,
  `state` VARCHAR(100) NULL,
  `country` VARCHAR(100) NULL,
  `status` TINYINT NOT NULL DEFAULT 1,
  `created_by` BIGINT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`college_id`),
  KEY `idx_master_colleges_org` (`organization_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 3. Tenant Database Directory
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tenants` (
  `tenant_id` BIGINT NOT NULL AUTO_INCREMENT,
  `college_id` BIGINT NOT NULL,
  `organization_id` BIGINT NULL,
  `college_name` VARCHAR(200) NOT NULL,
  `college_code` VARCHAR(50) NULL,
  `database_name` VARCHAR(128) NOT NULL,
  `database_host` VARCHAR(255) NULL,
  `database_port` INT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'PROVISIONING',
  `schema_version` VARCHAR(64) NULL DEFAULT 'v1.0.0',
  `provisioned_at` DATETIME NULL,
  `last_migrated_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`tenant_id`),
  UNIQUE KEY `uq_tenants_college_id` (`college_id`),
  UNIQUE KEY `uq_tenants_database_name` (`database_name`),
  KEY `idx_tenants_status` (`status`),
  KEY `idx_tenants_org_id` (`organization_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 4. Platform Super Admins (Isolated from College Tenant DBs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `super_admins` (
  `super_admin_id` BIGINT NOT NULL AUTO_INCREMENT,
  `legacy_user_id` BIGINT NULL,
  `employee_user_id` VARCHAR(100) NULL,
  `full_name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `mobile` VARCHAR(30) NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `must_change_password` TINYINT(1) NOT NULL DEFAULT 0,
  `access_version` INT NOT NULL DEFAULT 1,
  `status` TINYINT NOT NULL DEFAULT 1,
  `last_login_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`super_admin_id`),
  UNIQUE KEY `uq_super_admins_email` (`email`),
  KEY `idx_super_admins_emp_id` (`employee_user_id`),
  KEY `idx_super_admins_mobile` (`mobile`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 5. User-to-Tenant Login Directory (Fast O(1) login routing without scanning all DBs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_tenant_directory` (
  `directory_id` BIGINT NOT NULL AUTO_INCREMENT,
  `college_id` BIGINT NOT NULL,
  `tenant_user_id` BIGINT NOT NULL,
  `email` VARCHAR(150) NULL,
  `employee_user_id` VARCHAR(100) NULL,
  `mobile` VARCHAR(30) NULL,
  `primary_role` VARCHAR(64) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`directory_id`),
  UNIQUE KEY `uq_user_dir_college_user` (`college_id`, `tenant_user_id`),
  KEY `idx_user_dir_email` (`email`),
  KEY `idx_user_dir_emp_id` (`employee_user_id`),
  KEY `idx_user_dir_mobile` (`mobile`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 6. Centralized Organization Subscriptions, Payments & Seat Ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `organization_subscriptions` (
  `subscription_id` BIGINT NOT NULL AUTO_INCREMENT,
  `organization_id` BIGINT NOT NULL,
  `plan_name` VARCHAR(100) NOT NULL,
  `billing_cycle` VARCHAR(30) NOT NULL DEFAULT 'YEARLY',
  `price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `maximum_users` INT NOT NULL DEFAULT 100,
  `status` VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `created_by` BIGINT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`subscription_id`),
  KEY `idx_master_sub_org` (`organization_id`),
  KEY `idx_master_sub_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `subscription_payments` (
  `payment_id` BIGINT NOT NULL AUTO_INCREMENT,
  `subscription_id` BIGINT NOT NULL,
  `organization_id` BIGINT NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `payment_method` VARCHAR(50) NULL,
  `transaction_reference` VARCHAR(150) NULL,
  `payment_status` VARCHAR(32) NOT NULL DEFAULT 'PAID',
  `paid_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` BIGINT NULL,
  PRIMARY KEY (`payment_id`),
  KEY `idx_master_sub_pay_org` (`organization_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `organization_user_seats` (
  `seat_id` BIGINT NOT NULL AUTO_INCREMENT,
  `organization_id` BIGINT NOT NULL,
  `college_id` BIGINT NOT NULL,
  `tenant_user_id` BIGINT NOT NULL,
  `email` VARCHAR(150) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `allocated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `released_at` DATETIME NULL,
  PRIMARY KEY (`seat_id`),
  UNIQUE KEY `uq_org_seat_user` (`organization_id`, `college_id`, `tenant_user_id`),
  KEY `idx_org_seat_active` (`organization_id`, `is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 7. Platform Demo Requests & Master Auth Audit / Refresh Tokens
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `demo_requests` (
  `demo_request_id` BIGINT NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `mobile` VARCHAR(30) NOT NULL,
  `institution_name` VARCHAR(200) NOT NULL,
  `role` VARCHAR(150) NOT NULL,
  `city` VARCHAR(100) NULL,
  `state` VARCHAR(100) NULL,
  `number_of_students` INT NULL,
  `agree_to_contact` TINYINT(1) NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  `demo_date` DATE NULL,
  `demo_time` TIME NULL,
  `remarks` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `reviewed_by` BIGINT NULL,
  `reviewed_at` DATETIME NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`demo_request_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `master_refresh_tokens` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `super_admin_id` BIGINT NOT NULL,
  `token_hash` VARCHAR(255) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `revoked_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by_ip` VARCHAR(64) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_master_refresh_hash` (`token_hash`),
  KEY `idx_master_refresh_sa` (`super_admin_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `master_login_audits` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `super_admin_id` BIGINT NULL,
  `college_id` BIGINT NULL,
  `login_identifier` VARCHAR(150) NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `failure_reason` VARCHAR(255) NULL,
  `ip_address` VARCHAR(64) NULL,
  `user_agent` VARCHAR(512) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_master_login_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 8. Provisioning, Schema History & Data Migration Tracking
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tenant_provisioning_jobs` (
  `job_id` BIGINT NOT NULL AUTO_INCREMENT,
  `college_id` BIGINT NOT NULL,
  `database_name` VARCHAR(128) NOT NULL,
  `job_type` VARCHAR(50) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'RUNNING',
  `error_message` TEXT NULL,
  `triggered_by` VARCHAR(150) NULL,
  `started_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `completed_at` DATETIME NULL,
  PRIMARY KEY (`job_id`),
  KEY `idx_prov_jobs_college` (`college_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `tenant_schema_history` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `college_id` BIGINT NOT NULL,
  `database_name` VARCHAR(128) NOT NULL,
  `script_name` VARCHAR(200) NOT NULL,
  `checksum` VARCHAR(64) NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `error_message` TEXT NULL,
  `applied_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_schema_hist_college` (`college_id`, `script_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `tenant_migration_history` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `college_id` BIGINT NOT NULL,
  `source_database` VARCHAR(128) NOT NULL,
  `target_database` VARCHAR(128) NOT NULL,
  `table_name` VARCHAR(128) NOT NULL,
  `source_rows` BIGINT NOT NULL DEFAULT 0,
  `copied_rows` BIGINT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL,
  `error_message` TEXT NULL,
  `migrated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_mig_hist_college` (`college_id`, `table_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
