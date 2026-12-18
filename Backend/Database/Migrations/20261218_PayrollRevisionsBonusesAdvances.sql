-- Add Salary Revisions, Bonuses, and Salary Advances tables to B.Tech CMS tenant schemas.

CREATE TABLE IF NOT EXISTS payroll_salary_revisions (
  revision_id BIGINT NOT NULL AUTO_INCREMENT,
  college_id BIGINT NOT NULL,
  faculty_id BIGINT NOT NULL,
  previous_gross DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  new_gross DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  increment_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  increment_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  effective_from DATE NOT NULL,
  reason VARCHAR(500) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending',
  approved_by BIGINT NULL,
  approved_at DATETIME NULL,
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (revision_id),
  KEY idx_psr_college_faculty (college_id, faculty_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payroll_bonuses (
  bonus_id BIGINT NOT NULL AUTO_INCREMENT,
  college_id BIGINT NOT NULL,
  faculty_id BIGINT NOT NULL,
  bonus_type VARCHAR(80) NOT NULL DEFAULT 'Festival',
  amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payroll_month VARCHAR(7) NOT NULL,
  reason VARCHAR(500) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending',
  approved_by BIGINT NULL,
  approved_at DATETIME NULL,
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (bonus_id),
  KEY idx_pb_college_month (college_id, payroll_month, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payroll_salary_advances (
  advance_id BIGINT NOT NULL AUTO_INCREMENT,
  college_id BIGINT NOT NULL,
  faculty_id BIGINT NOT NULL,
  advance_type VARCHAR(80) NOT NULL DEFAULT 'Salary Advance',
  amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  installments INT NOT NULL DEFAULT 1,
  monthly_deduction DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  balance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  reason VARCHAR(500) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending',
  approved_by BIGINT NULL,
  approved_at DATETIME NULL,
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (advance_id),
  KEY idx_psa_college_faculty (college_id, faculty_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
