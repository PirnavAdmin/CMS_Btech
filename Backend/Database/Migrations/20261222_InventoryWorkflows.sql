-- Apply once per tenant after 20261221_LinkInventoryAssignmentsToEmployees.sql.
ALTER TABLE inventory_asset_assignments ADD acknowledged_at DATETIME(6), ADD acknowledged_by BIGINT;
ALTER TABLE inventory_maintenance_requests ADD assignment_id BIGINT,
  ADD FOREIGN KEY (assignment_id) REFERENCES inventory_asset_assignments(assignment_id);

CREATE TABLE inventory_return_requests (
 request_id BIGINT AUTO_INCREMENT PRIMARY KEY,
 assignment_id BIGINT NOT NULL, reason VARCHAR(300) NOT NULL,
 status ENUM('PENDING','APPROVED','REJECTED','RETURNED') NOT NULL DEFAULT 'PENDING',
 requested_by BIGINT NOT NULL, requested_at DATETIME(6) DEFAULT (UTC_TIMESTAMP(6)),
 decided_by BIGINT, decided_at DATETIME(6),
 active_assignment BIGINT GENERATED ALWAYS AS (IF(status IN ('PENDING','APPROVED'),assignment_id,NULL)) STORED UNIQUE,
 FOREIGN KEY (assignment_id) REFERENCES inventory_asset_assignments(assignment_id)
) ENGINE=InnoDB;
