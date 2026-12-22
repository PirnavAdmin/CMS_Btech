-- Link new inventory assignments to the employee profile that owns the staff account.
-- Existing free-text assignments remain readable; only new assignments require this link.
ALTER TABLE inventory_asset_assignments
    ADD COLUMN employee_profile_id BIGINT NULL,
    ADD COLUMN department_id BIGINT NULL,
    ADD COLUMN location_id BIGINT NULL,
    ADD KEY ix_inv_assignment_employee (employee_profile_id, returned_at),
    ADD CONSTRAINT fk_inv_assignment_employee
        FOREIGN KEY (employee_profile_id) REFERENCES employee_profiles (employee_profile_id),
    ADD CONSTRAINT fk_inv_assignment_department
        FOREIGN KEY (department_id) REFERENCES departments (department_id),
    ADD CONSTRAINT fk_inv_assignment_location
        FOREIGN KEY (college_id, campus_id, location_id)
        REFERENCES inventory_locations (college_id, campus_id, location_id);
