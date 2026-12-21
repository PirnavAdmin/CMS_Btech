-- MySQL 8.0.16+. No default grants, accounts, financial data or tax configuration.
CREATE TABLE IF NOT EXISTS acct_access (
 college_id BIGINT NOT NULL, user_id BIGINT NOT NULL,
 can_submit BOOLEAN NOT NULL DEFAULT FALSE, can_review BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY(college_id,user_id),
 FOREIGN KEY(college_id) REFERENCES colleges(college_id),
 FOREIGN KEY(user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_records (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 college_id BIGINT NOT NULL,
 currency_code CHAR(3) NOT NULL,
 kind ENUM('periods','accounts','funds','budgets','journals','investments','observations') NOT NULL,
 code VARCHAR(64) NOT NULL, description VARCHAR(500) NOT NULL,
 state ENUM('SUBMITTED','APPROVED','POSTED','REJECTED','CLOSING','CLOSED','RESOLVED') NOT NULL DEFAULT 'SUBMITTED',
 created_by BIGINT NOT NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 UNIQUE KEY uq_acct_record(college_id,id),
 UNIQUE KEY uq_acct_code(college_id,kind,code),
 KEY ix_acct_register(college_id,kind,id),
 FOREIGN KEY(college_id) REFERENCES colleges(college_id),
 FOREIGN KEY(created_by) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_events (
 event_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, college_id BIGINT NOT NULL, record_id BIGINT NOT NULL,
 actor_id BIGINT NOT NULL, action_name VARCHAR(32) NOT NULL, new_state VARCHAR(16) NOT NULL,
 note VARCHAR(500) NOT NULL, recorded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 KEY ix_acct_events(college_id,record_id,event_id),
 FOREIGN KEY(college_id,record_id) REFERENCES acct_records(college_id,id),
 FOREIGN KEY(actor_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_periods (
 college_id BIGINT NOT NULL, id BIGINT NOT NULL, starts_on DATE NOT NULL, ends_on DATE NOT NULL,
 PRIMARY KEY(college_id,id), KEY ix_acct_dates(college_id,starts_on,ends_on),
 FOREIGN KEY(college_id,id) REFERENCES acct_records(college_id,id),
 CHECK(starts_on<=ends_on)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_accounts (
 college_id BIGINT NOT NULL, id BIGINT NOT NULL,
 category ENUM('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE') NOT NULL,
 is_cash BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY(college_id,id), FOREIGN KEY(college_id,id) REFERENCES acct_records(college_id,id),
 CHECK(is_cash=0 OR (is_cash=1 AND category='ASSET'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_budgets (
 college_id BIGINT NOT NULL, id BIGINT NOT NULL, period_id BIGINT NOT NULL,
 fund_id BIGINT NOT NULL, account_id BIGINT NOT NULL, allocation DECIMAL(18,2) NOT NULL,
 PRIMARY KEY(college_id,id), CHECK(allocation>0),
 FOREIGN KEY(college_id,id) REFERENCES acct_records(college_id,id),
 FOREIGN KEY(college_id,period_id) REFERENCES acct_periods(college_id,id),
 FOREIGN KEY(college_id,fund_id) REFERENCES acct_records(college_id,id),
 FOREIGN KEY(college_id,account_id) REFERENCES acct_accounts(college_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_journals (
 college_id BIGINT NOT NULL, id BIGINT NOT NULL, period_id BIGINT NOT NULL, entry_date DATE NOT NULL,
 PRIMARY KEY(college_id,id), KEY ix_acct_posting(college_id,entry_date,id),
 FOREIGN KEY(college_id,id) REFERENCES acct_records(college_id,id),
 FOREIGN KEY(college_id,period_id) REFERENCES acct_periods(college_id,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_lines (
 college_id BIGINT NOT NULL, journal_id BIGINT NOT NULL, line_no INT NOT NULL,
 account_id BIGINT NOT NULL, debit DECIMAL(18,2) NOT NULL, credit DECIMAL(18,2) NOT NULL,
 budget_id BIGINT NULL, flow_class ENUM('OPERATING','INVESTING','FINANCING','TRANSFER') NULL,
 PRIMARY KEY(college_id,journal_id,line_no),
 KEY ix_acct_account(college_id,account_id,journal_id),
 FOREIGN KEY(college_id,journal_id) REFERENCES acct_journals(college_id,id),
 FOREIGN KEY(college_id,account_id) REFERENCES acct_accounts(college_id,id),
 FOREIGN KEY(college_id,budget_id) REFERENCES acct_budgets(college_id,id),
 CHECK((debit>0 AND credit=0) OR (credit>0 AND debit=0))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_investments (
 college_id BIGINT NOT NULL, id BIGINT NOT NULL, institution VARCHAR(150) NOT NULL,
 instrument ENUM('FIXED_DEPOSIT','OTHER') NOT NULL, principal DECIMAL(18,2) NOT NULL,
 starts_on DATE NOT NULL, matures_on DATE NULL,
 PRIMARY KEY(college_id,id), KEY ix_acct_maturity(college_id,matures_on),
 FOREIGN KEY(college_id,id) REFERENCES acct_records(college_id,id),
 CHECK(principal>0 AND (matures_on IS NULL OR matures_on>starts_on)),
 CHECK(instrument<>'FIXED_DEPOSIT' OR matures_on IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acct_observations (
 college_id BIGINT NOT NULL, id BIGINT NOT NULL, owner_id BIGINT NOT NULL,
 due_on DATE NOT NULL, evidence_ref VARCHAR(200) NOT NULL,
 PRIMARY KEY(college_id,id), KEY ix_acct_owner(college_id,owner_id,due_on),
 FOREIGN KEY(college_id,id) REFERENCES acct_records(college_id,id),
 FOREIGN KEY(owner_id) REFERENCES users(user_id)
) ENGINE=InnoDB;
