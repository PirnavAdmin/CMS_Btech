-- Repair tenant subjects imported without college_id.
-- This file is executed once per tenant by TenantSchemaDeploymentService.
-- It is safe to run repeatedly: already-correct subjects are unchanged.

SET @tenant_college_id = CAST(REGEXP_SUBSTR(DATABASE(), '[0-9]+$') AS UNSIGNED);

UPDATE subjects s
JOIN subject_semesters ss
  ON ss.subject_id = s.subject_id
 AND ss.status = 1
SET s.college_id = @tenant_college_id
WHERE s.college_id IS NULL
  AND @tenant_college_id > 0;
