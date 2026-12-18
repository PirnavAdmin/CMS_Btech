SET FOREIGN_KEY_CHECKS=0;
INSERT INTO colleges(college_id,college_code,college_name) VALUES(118,'A','A'),(119,'B','B');
-- Named timezone tables are absent in an isolated MySQL installation.
UPDATE colleges SET timezone='+05:30' WHERE college_id=118;
INSERT INTO departments(department_id,college_id,department_code,department_name) VALUES(1,118,'A','Accounts');
INSERT INTO users(user_id,college_id,employee_user_id,full_name,password_hash,status) VALUES(90,118,'E90','Test','disabled',1),(92,118,'E92','Other','disabled',1);
INSERT INTO roles(role_id,role_code,role_name,status) VALUES(8,'NON_TEACHING','Staff',1);
INSERT INTO user_roles(user_id,role_id,status) VALUES(90,8,1);
INSERT INTO permission_modules(module_key,status) VALUES('fees',1),('faculty_payroll',1);
INSERT INTO role_permissions(role_id,college_id,module_key,can_view) VALUES(8,118,'fees',1),(8,118,'faculty_payroll',1);
INSERT INTO employee_profiles(employee_profile_id,user_id,status) VALUES(1,90,1);
INSERT INTO designations(designation_id,college_id,title,code,category,hierarchy_level) VALUES(1,118,'Accountant','ACC','NON_TEACHING','Staff');
INSERT INTO staff_access_profiles(employee_profile_id,role_id,designation_id,status) VALUES(1,8,1,1);
INSERT INTO faculty(faculty_id,user_id,college_id,department_id,faculty_code,faculty_name,status)
VALUES(5,92,118,1,'F5','Test',1),(6,91,119,1,'F6','Foreign',1);
INSERT INTO students(student_id,college_id,student_code,full_name,academic_year_id) VALUES(1,118,'S1','Student',1),(2,119,'S2','Other',1);
INSERT INTO fee_categories(fee_category_id,category_code,category_name) VALUES(1,'TU','Tuition');
INSERT INTO fee_structures(fee_structure_id,structure_code,structure_group_code,structure_name,college_id,academic_year_id,fee_category_id,amount,effective_from,effective_to)
VALUES(1,'T','T','Tuition',118,1,1,500,'2026-01-01','2026-12-31');
INSERT INTO fee_assignments(fee_assignment_id,assignment_code,student_id,fee_structure_id,assigned_amount,assigned_on,status)
VALUES(1,'FA1',1,1,500,CURDATE(),'ACTIVE'),(2,'FA2',2,1,500,CURDATE(),'ACTIVE');
INSERT INTO student_fees(student_fee_id,fee_code,fee_assignment_id,amount,due_date,status)
VALUES(1,'F1',1,500,CURDATE(),'ACTIVE'),(2,'F2',2,500,CURDATE(),'ACTIVE');
INSERT INTO fee_refund_requests(refund_request_id,college_id,refund_request_code,payment_id,requested_amount,reason,created_by)
VALUES(1,118,'REF1',1,10,'Test',90);
INSERT INTO fee_refund_request_history(college_id,refund_request_id,to_status,action,created_by) VALUES(118,1,'REQUESTED','CREATED',90);
INSERT INTO expense_requests(expense_request_id,college_id,request_code,category,description,amount,created_by)
VALUES(2,119,'FOREIGN','Test','Test',20,91);
INSERT INTO expense_request_history(college_id,expense_request_id,to_status,action,created_by)
VALUES(119,2,'REQUESTED','CREATED',91);
INSERT INTO expense_request_document_metadata(college_id,expense_request_id,label,created_by)
VALUES(119,2,'FOREIGN',91);
INSERT INTO user_roles(user_id,role_id,status) VALUES(92,8,1);
INSERT INTO employee_profiles(employee_profile_id,user_id,status) VALUES(2,92,1);
INSERT INTO staff_access_profiles(employee_profile_id,role_id,designation_id,status) VALUES(2,8,1,1);
INSERT INTO permission_modules(module_key,status) VALUES('faculty_attendance',1),('faculty_leaves',1);
INSERT INTO role_permissions(role_id,college_id,module_key,can_view,can_create,can_edit)
VALUES(8,118,'faculty_attendance',1,1,1),(8,118,'faculty_leaves',1,1,1);
INSERT INTO faculty_leave_types(leave_type_id,college_id,name,code,status) VALUES('AL',118,'Annual','AL','Active');
INSERT INTO faculty_leave_policies(policy_id,college_id,name,academic_year,applicable_to,from_date,to_date,status)
VALUES('P1',118,'Staff','2026','Non-Teaching','2026-01-01','2026-12-31','Draft');
INSERT INTO faculty_leave_policy_entitlements(policy_id,leave_type_id,entitlement) VALUES('P1','AL',10);
SET FOREIGN_KEY_CHECKS=1;
