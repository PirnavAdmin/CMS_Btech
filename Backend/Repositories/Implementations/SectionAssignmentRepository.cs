using System.Data;
using System.Data.Common;
using System.Text.Json;
using System.Text.RegularExpressions;
using BTech.Data;
using BTech.Exceptions;
using Dapper;
using MySqlConnector;
using BTech.DTOs.Sections;
using BTech.Repositories.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace BTech.Repositories.Implementations
{
    public class SectionAssignmentRepository : ISectionAssignmentRepository
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<SectionAssignmentRepository> _logger;

        public SectionAssignmentRepository(ApplicationDbContext context, ILogger<SectionAssignmentRepository> logger)
        {
            _context = context;
            _logger = logger;
        }

        public Task<ClassTeacherDto?> GetClassTeacherAsync(long sectionId) =>
            ExecuteSingleAsync(
                "sp_Section_GetClassTeacher",
                MapClassTeacher,
                ("p_section_id", sectionId));

        public async Task<IEnumerable<ClassTeacherCandidateDto>> GetClassTeacherCandidatesAsync(long sectionId)
        {
            var result = new List<ClassTeacherCandidateDto>();
            await ExecuteReaderAsync(
                "sp_Section_GetClassTeacherCandidates",
                async reader =>
                {
                    while (await reader.ReadAsync())
                    {
                        result.Add(new ClassTeacherCandidateDto
                        {
                            FacultyId = reader.GetInt64(reader.GetOrdinal("FacultyId")),
                            EmployeeProfileId = reader.GetInt64(reader.GetOrdinal("EmployeeProfileId")),
                            UserId = reader.GetInt64(reader.GetOrdinal("UserId")),
                            EmployeeUserId = reader.GetString(reader.GetOrdinal("EmployeeUserId")),
                            FullName = reader.GetString(reader.GetOrdinal("FullName")),
                            DepartmentName = GetNullableString(reader, "DepartmentName"),
                            Designation = GetNullableString(reader, "Designation"),
                            Email = GetNullableString(reader, "Email"),
                            Mobile = GetNullableString(reader, "Mobile")
                        });
                    }
                },
                ("p_section_id", sectionId));
            return result;
        }

        public Task<ClassTeacherDto?> AssignClassTeacherAsync(long sectionId, long employeeProfileId, long updatedBy) =>
            ExecuteSingleAsync(
                "sp_Section_AssignClassTeacher",
                MapClassTeacher,
                ("p_section_id", sectionId),
                ("p_employee_profile_id", employeeProfileId),
                ("p_updated_by", updatedBy));

        public async Task<bool> RemoveClassTeacherAsync(long sectionId, long updatedBy)
        {
            var result = await ExecuteScalarIntAsync(
                "sp_Section_RemoveClassTeacher",
                ("p_section_id", sectionId),
                ("p_updated_by", updatedBy));
            return result == 1;
        }

        public Task<SectionCapacityDto?> GetCapacityAsync(long sectionId) =>
            ExecuteSingleAsync(
                "sp_Section_GetCapacity",
                MapCapacity,
                ("p_section_id", sectionId));

        public async Task<IEnumerable<StudentCandidateDto>> GetStudentCandidatesAsync(long sectionId, string? search)
        {
            var result = new List<StudentCandidateDto>();
            await ExecuteReaderAsync(
                "sp_Section_GetStudentCandidates",
                async reader =>
                {
                    while (await reader.ReadAsync())
                    {
                        result.Add(new StudentCandidateDto
                        {
                            StudentId = reader.GetInt64(reader.GetOrdinal("StudentId")),
                            AdmissionId = GetNullableInt64(reader, "AdmissionId"),
                            StudentCode = reader.GetString(reader.GetOrdinal("StudentCode")),
                            FullName = reader.GetString(reader.GetOrdinal("FullName")),
                            Email = GetNullableString(reader, "Email"),
                            Mobile = GetNullableString(reader, "Mobile"),
                            CollegeId = reader.GetInt64(reader.GetOrdinal("CollegeId")),
                            CourseId = GetNullableInt64(reader, "CourseId"),
                            BranchId = GetNullableInt64(reader, "BranchId"),
                            AcademicYearId = reader.GetInt64(reader.GetOrdinal("AcademicYearId"))
                        });
                    }
                },
                ("p_section_id", sectionId),
                ("p_search", search));
            return result;
        }

        public async Task<IEnumerable<SectionStudentDto>> GetStudentsAsync(long sectionId)
        {
            var result = new List<SectionStudentDto>();
            await ExecuteReaderAsync(
                "sp_Section_GetStudents",
                async reader =>
                {
                    while (await reader.ReadAsync())
                    {
                        result.Add(new SectionStudentDto
                        {
                            AssignmentId = reader.GetInt64(reader.GetOrdinal("AssignmentId")),
                            SectionId = sectionId,
                            StudentId = reader.GetInt64(reader.GetOrdinal("StudentId")),
                            StudentCode = reader.GetString(reader.GetOrdinal("StudentCode")),
                            FullName = reader.GetString(reader.GetOrdinal("FullName")),
                            Email = GetNullableString(reader, "Email"),
                            Mobile = GetNullableString(reader, "Mobile"),
                            AssignedAt = reader.GetDateTime(reader.GetOrdinal("AssignedAt")),
                            AssignedBy = GetNullableInt64(reader, "AssignedBy")
                        });
                    }
                },
                ("p_section_id", sectionId));
            return result;
        }

        public async Task<IEnumerable<SectionStudentDto>> GetAllStudentsAsync()
        {
            const string sql = @"
                SELECT
                    ssa.student_section_assignment_id AS AssignmentId,
                    ssa.section_id AS SectionId,
                    s.student_id AS StudentId,
                    s.student_code AS StudentCode,
                    s.full_name AS FullName,
                    s.email AS Email,
                    s.mobile AS Mobile,
                    ssa.assigned_at AS AssignedAt,
                    ssa.assigned_by AS AssignedBy
                FROM student_section_assignments ssa
                INNER JOIN students s
                    ON s.student_id = ssa.student_id
                   AND s.deleted_at IS NULL
                INNER JOIN sections sec
                    ON sec.section_id = ssa.section_id
                   AND sec.deleted_at IS NULL
                WHERE ssa.status = 1
                ORDER BY ssa.section_id, s.full_name, s.student_id;";

            var result = new List<SectionStudentDto>();
            var connection = _context.Database.GetDbConnection();
            var shouldClose = connection.State != ConnectionState.Open;

            if (shouldClose)
                await connection.OpenAsync();

            try
            {
                await using var command = connection.CreateCommand();
                command.CommandText = sql;
                command.CommandType = CommandType.Text;

                await using var reader = await command.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    result.Add(new SectionStudentDto
                    {
                        AssignmentId = reader.GetInt64(reader.GetOrdinal("AssignmentId")),
                        SectionId = reader.GetInt64(reader.GetOrdinal("SectionId")),
                        StudentId = reader.GetInt64(reader.GetOrdinal("StudentId")),
                        StudentCode = reader.GetString(reader.GetOrdinal("StudentCode")),
                        FullName = reader.GetString(reader.GetOrdinal("FullName")),
                        Email = GetNullableString(reader, "Email"),
                        Mobile = GetNullableString(reader, "Mobile"),
                        AssignedAt = reader.GetDateTime(reader.GetOrdinal("AssignedAt")),
                        AssignedBy = GetNullableInt64(reader, "AssignedBy")
                    });
                }
            }
            finally
            {
                if (shouldClose)
                    await connection.CloseAsync();
            }

            return result;
        }

        public Task<AssignStudentsResultDto?> AssignStudentsAsync(long sectionId, IReadOnlyCollection<long> studentIds, long assignedBy)
        {
            var json = JsonSerializer.Serialize(studentIds.Distinct().ToArray());
            return ExecuteSingleAsync(
                "sp_Section_AssignStudents",
                reader => new AssignStudentsResultDto
                {
                    SectionId = reader.GetInt64(reader.GetOrdinal("SectionId")),
                    Capacity = reader.GetInt32(reader.GetOrdinal("Capacity")),
                    PreviouslyAssigned = reader.GetInt32(reader.GetOrdinal("PreviouslyAssigned")),
                    NewlyAssigned = reader.GetInt32(reader.GetOrdinal("NewlyAssigned")),
                    TotalAssigned = reader.GetInt32(reader.GetOrdinal("TotalAssigned")),
                    AvailableSeats = reader.GetInt32(reader.GetOrdinal("AvailableSeats"))
                },
                ("p_section_id", sectionId),
                ("p_student_ids_json", json),
                ("p_assigned_by", assignedBy));
        }

        public async Task<bool> RemoveStudentAsync(long sectionId, long studentId, long removedBy)
        {
            var result = await ExecuteScalarIntAsync(
                "sp_Section_RemoveStudent",
                ("p_section_id", sectionId),
                ("p_student_id", studentId),
                ("p_removed_by", removedBy));

            // The route explicitly accepts StudentId. Never reinterpret another entity ID.
            return result == 1;
        }

        public async Task<AutoAllocateSectionsPreviewDto> PreviewAutoAllocateAsync(long collegeId, AutoAllocateSectionsRequestDto request)
        {
            var connection = _context.Database.GetDbConnection();
            var shouldClose = connection.State != ConnectionState.Open;
            if (shouldClose) await connection.OpenAsync();
            try
            {
                var plan = await BuildAutoAllocatePlanAsync(connection, null, collegeId, request);
                return plan.Preview;
            }
            finally
            {
                if (shouldClose) await connection.CloseAsync();
            }
        }

        public async Task<AutoAllocateSectionsResultDto> AutoAllocateAsync(long collegeId, AutoAllocateSectionsRequestDto request, long assignedBy)
        {
            await using var transaction = await _context.Database.BeginTransactionAsync();
            var connection = _context.Database.GetDbConnection();
            var dbTx = transaction.GetDbTransaction();

            var plan = await BuildAutoAllocatePlanAsync(connection, dbTx, collegeId, request);
            if (!plan.Preview.CanExecute)
                throw new BusinessException(plan.Preview.BlockingReason ?? "Intake auto-allocation cannot run in the current state.");

            var studentRoleId = await connection.ExecuteScalarAsync<long?>(
                "SELECT role_id FROM roles WHERE UPPER(role_code)='STUDENT' AND status=1 AND deleted_at IS NULL LIMIT 1;",
                transaction: dbTx);
            if (!studentRoleId.HasValue || studentRoleId.Value <= 0)
                throw new BusinessException("Active STUDENT system role is missing. Configure STUDENT role before auto-allocation.");

            var now = DateTime.UtcNow;
            var provisionedCount = 0;
            var preservedCount = 0;

            foreach (var item in plan.Items)
            {
                var rollNo = item.Preview.ProposedRollNumber;
                var targetSectionId = item.Preview.TargetSectionId;
                var studentRow = item.Student;

                // Deactivate any stale active row just in case, then insert active section assignment.
                await connection.ExecuteAsync("""
                    UPDATE student_section_assignments
                    SET status=0, removed_at=@now, removed_by=@assignedBy
                    WHERE student_id=@studentId AND academic_year_id=@academicYearId AND status=1 AND removed_at IS NULL;
                    INSERT INTO student_section_assignments (student_id, section_id, academic_year_id, status, assigned_at, assigned_by)
                    VALUES (@studentId, @sectionId, @academicYearId, 1, @now, @assignedBy);
                    """,
                    new { studentId = studentRow.StudentId, sectionId = targetSectionId, academicYearId = request.AcademicYearId, now, assignedBy },
                    transaction: dbTx);

                await connection.ExecuteAsync("""
                    UPDATE students
                    SET student_code=@rollNo, course_id=COALESCE(course_id, @courseId), branch_id=COALESCE(branch_id, @branchId),
                        updated_at=@now, updated_by=@assignedBy
                    WHERE student_id=@studentId;
                    """,
                    new { rollNo, courseId = request.CourseId, branchId = request.BranchId, now, assignedBy, studentId = studentRow.StudentId },
                    transaction: dbTx);

                if (studentRow.AdmissionId.HasValue)
                {
                    await connection.ExecuteAsync("""
                        UPDATE studentadmissions
                        SET SectionId=@sectionId, UpdatedAt=@now, UpdatedBy=@assignedBy
                        WHERE AdmissionId=@admissionId;
                        """,
                        new { sectionId = targetSectionId, now, assignedBy, admissionId = studentRow.AdmissionId.Value },
                        transaction: dbTx);

                    var sectionShort = DeriveShortSectionLabel(item.Preview.TargetSectionName);
                    await connection.ExecuteAsync("""
                        UPDATE student_academic_details
                        SET RollNumber=@rollNo, Section=@sectionShort
                        WHERE AdmissionNumber=@admissionNo OR RegistrationNumber=@registrationNo;
                        """,
                        new
                        {
                            rollNo,
                            sectionShort,
                            admissionNo = studentRow.AdmissionNo ?? string.Empty,
                            registrationNo = studentRow.RegistrationNo ?? string.Empty
                        },
                        transaction: dbTx);
                }

                var passwordHash = BCrypt.Net.BCrypt.HashPassword(rollNo, workFactor: 12);

                if (studentRow.UserId.HasValue && studentRow.UserId.Value > 0)
                {
                    var mustChange = await connection.ExecuteScalarAsync<int?>(
                        "SELECT must_change_password FROM users WHERE user_id=@userId AND deleted_at IS NULL LIMIT 1;",
                        new { userId = studentRow.UserId.Value }, transaction: dbTx);

                    if (mustChange.HasValue)
                    {
                        if (mustChange.Value == 1)
                        {
                            await connection.ExecuteAsync("""
                                UPDATE users
                                SET employee_user_id=@rollNo, password_hash=@passwordHash, must_change_password=1,
                                    updated_at=@now, updated_by=@assignedBy
                                WHERE user_id=@userId AND deleted_at IS NULL;
                                """,
                                new { rollNo, passwordHash, now, assignedBy, userId = studentRow.UserId.Value }, transaction: dbTx);
                            provisionedCount++;
                            item.Preview.InitialPasswordPolicy = "Same as Roll Number (change required on first login)";
                        }
                        else
                        {
                            await connection.ExecuteAsync("""
                                UPDATE users
                                SET employee_user_id=@rollNo, updated_at=@now, updated_by=@assignedBy
                                WHERE user_id=@userId AND deleted_at IS NULL;
                                """,
                                new { rollNo, now, assignedBy, userId = studentRow.UserId.Value }, transaction: dbTx);
                            preservedCount++;
                            item.Preview.InitialPasswordPolicy = "Login ID updated to Roll Number (existing password preserved)";
                        }
                    }
                    else
                    {
                        var createdUserId = await InsertStudentLoginAsync(connection, dbTx, collegeId, studentRow, rollNo, passwordHash, studentRoleId.Value, assignedBy, now);
                        await connection.ExecuteAsync(
                            "UPDATE students SET user_id=@userId, updated_at=@now, updated_by=@assignedBy WHERE student_id=@studentId;",
                            new { userId = createdUserId, now, assignedBy, studentId = studentRow.StudentId }, transaction: dbTx);
                        provisionedCount++;
                    }
                }
                else
                {
                    var createdUserId = await InsertStudentLoginAsync(connection, dbTx, collegeId, studentRow, rollNo, passwordHash, studentRoleId.Value, assignedBy, now);
                    await connection.ExecuteAsync(
                        "UPDATE students SET user_id=@userId, updated_at=@now, updated_by=@assignedBy WHERE student_id=@studentId;",
                        new { userId = createdUserId, now, assignedBy, studentId = studentRow.StudentId }, transaction: dbTx);
                    provisionedCount++;
                }
            }

            await transaction.CommitAsync();

            return new AutoAllocateSectionsResultDto
            {
                CollegeId = collegeId,
                BranchCode = plan.Preview.BranchCode,
                SortBy = plan.Preview.SortBy,
                AllocatedCount = plan.Items.Count,
                CredentialsProvisionedCount = provisionedCount,
                CredentialsPreservedCount = preservedCount,
                Sections = plan.Preview.Sections,
                Allocations = plan.Preview.Allocations
            };
        }

        private static async Task<long> InsertStudentLoginAsync(
            DbConnection connection, DbTransaction dbTx, long collegeId,
            AutoAllocateCandidateRow studentRow, string rollNo, string passwordHash,
            long studentRoleId, long assignedBy, DateTime now)
        {
            var email = string.IsNullOrWhiteSpace(studentRow.Email) ? null : studentRow.Email.Trim();
            if (!string.IsNullOrWhiteSpace(email))
            {
                var emailTaken = await connection.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND LOWER(email)=LOWER(@email);",
                    new { email }, transaction: dbTx);
                if (emailTaken > 0) email = null;
            }

            var mobile = string.IsNullOrWhiteSpace(studentRow.Mobile) ? null : studentRow.Mobile.Trim();
            if (!string.IsNullOrWhiteSpace(mobile))
            {
                var mobileTaken = await connection.ExecuteScalarAsync<int>(
                    "SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND mobile=@mobile;",
                    new { mobile }, transaction: dbTx);
                if (mobileTaken > 0) mobile = null;
            }

            await connection.ExecuteAsync("""
                INSERT INTO users (college_id, employee_user_id, full_name, email, mobile, password_hash, must_change_password, status, created_at, created_by)
                VALUES (@collegeId, @rollNo, @fullName, @email, @mobile, @passwordHash, 1, 1, @now, @assignedBy);
                """,
                new { collegeId, rollNo, fullName = studentRow.FullName, email, mobile, passwordHash, now, assignedBy },
                transaction: dbTx);

            var userId = await connection.ExecuteScalarAsync<long>("SELECT LAST_INSERT_ID();", transaction: dbTx);

            await connection.ExecuteAsync("""
                INSERT INTO user_roles (user_id, role_id, status, assigned_at, assigned_by)
                VALUES (@userId, @studentRoleId, 1, @now, @assignedBy);
                """,
                new { userId, studentRoleId, now, assignedBy },
                transaction: dbTx);

            return userId;
        }

        private async Task<AutoAllocatePlan> BuildAutoAllocatePlanAsync(
            DbConnection connection, DbTransaction? dbTx, long collegeId, AutoAllocateSectionsRequestDto request)
        {
            var academicYear = await connection.QuerySingleOrDefaultAsync<YearLookupRow>("""
                SELECT academic_year_id AS AcademicYearId, academic_year_name AS AcademicYearName, college_id AS CollegeId
                FROM academicyears
                WHERE academic_year_id=@id AND college_id=@collegeId AND deleted_at IS NULL LIMIT 1;
                """, new { id = request.AcademicYearId, collegeId }, dbTx)
                ?? throw new BusinessException("Selected academic year does not belong to this college.");

            var course = await connection.QuerySingleOrDefaultAsync<CourseLookupRow>("""
                SELECT course_id AS CourseId, course_name AS CourseName, course_code AS CourseCode
                FROM courses
                WHERE course_id=@id AND college_id=@collegeId AND deleted_at IS NULL LIMIT 1;
                """, new { id = request.CourseId, collegeId }, dbTx)
                ?? throw new BusinessException("Selected course does not belong to this college.");

            var branch = await connection.QuerySingleOrDefaultAsync<BranchLookupRow>("""
                SELECT b.branch_id AS BranchId, b.branch_code AS BranchCode, b.branch_name AS BranchName, b.intake_capacity AS IntakeCapacity
                FROM branches b
                INNER JOIN courses c ON c.course_id = b.course_id
                WHERE b.branch_id=@branchId AND b.course_id=@courseId AND c.college_id=@collegeId AND b.deleted_at IS NULL LIMIT 1;
                """, new { branchId = request.BranchId, courseId = request.CourseId, collegeId }, dbTx)
                ?? throw new BusinessException("Selected branch does not belong to the selected course and college.");

            var sectionSql = """
                SELECT s.section_id AS SectionId, s.section_name AS SectionName, s.section_code AS SectionCode, s.capacity AS Capacity,
                       (SELECT COUNT(*) FROM student_section_assignments ssa
                        WHERE ssa.section_id=s.section_id AND ssa.status=1 AND ssa.removed_at IS NULL) AS AssignedCount
                FROM sections s
                WHERE s.college_id=@collegeId
                  AND s.academic_year_id=@academicYearId
                  AND s.course_id=@courseId
                  AND s.branch_id=@branchId
                  AND (@semesterId IS NULL OR s.semester_id=@semesterId)
                  AND s.status=1
                  AND s.is_archived=0
                  AND s.deleted_at IS NULL
                ORDER BY s.section_name ASC, s.section_id ASC;
                """;
            var sections = (await connection.QueryAsync<SectionBucketRow>(
                sectionSql,
                new { collegeId, academicYearId = request.AcademicYearId, courseId = request.CourseId, branchId = request.BranchId, semesterId = request.SemesterId },
                dbTx)).ToList();

            var candidates = (await connection.QueryAsync<AutoAllocateCandidateRow>("""
                SELECT st.student_id AS StudentId, st.user_id AS UserId, st.admission_id AS AdmissionId,
                       st.student_code AS StudentCode, st.full_name AS FullName,
                       st.email AS Email, st.mobile AS Mobile,
                       sa.AdmissionNo AS AdmissionNo, sa.RegistrationNo AS RegistrationNo,
                       sa.FirstName AS FirstName, sa.LastName AS LastName,
                       CASE WHEN EXISTS (
                           SELECT 1 FROM student_section_assignments ssa
                           WHERE ssa.student_id=st.student_id AND ssa.academic_year_id=@academicYearId
                             AND ssa.status=1 AND ssa.removed_at IS NULL
                       ) THEN 1 ELSE 0 END AS IsAlreadyAllocated
                FROM students st
                LEFT JOIN studentadmissions sa ON sa.AdmissionId = st.admission_id
                WHERE st.college_id=@collegeId
                  AND st.academic_year_id=@academicYearId
                  AND COALESCE(st.course_id, sa.AcademicCourseId) = @courseId
                  AND COALESCE(st.branch_id, sa.AcademicBranchId) = @branchId
                  AND st.status=1
                  AND st.deleted_at IS NULL
                  AND (sa.AdmissionId IS NULL OR sa.IsDeleted=0)
                  AND (sa.AdmissionId IS NULL OR UPPER(COALESCE(sa.AdmissionStatus, '')) IN ('APPROVED', 'ADMITTED', '') OR sa.IsApproved=1)
                ORDER BY st.student_id ASC;
                """,
                new { collegeId, academicYearId = request.AcademicYearId, courseId = request.CourseId, branchId = request.BranchId },
                dbTx)).ToList();

            var alreadyAllocatedCount = candidates.Count(c => c.IsAlreadyAllocated == 1);
            var unassigned = candidates.Where(c => c.IsAlreadyAllocated == 0).ToList();

            var sortBy = string.Equals(request.SortBy?.Trim(), "fullname", StringComparison.OrdinalIgnoreCase)
                ? "fullname" : "surname";

            unassigned = sortBy == "fullname"
                ? unassigned
                    .OrderBy(c => c.FullName ?? string.Empty, StringComparer.OrdinalIgnoreCase)
                    .ThenBy(c => c.StudentId)
                    .ToList()
                : unassigned
                    .OrderBy(c => ResolveSurname(c.LastName, c.FullName), StringComparer.OrdinalIgnoreCase)
                    .ThenBy(c => ResolveFirstName(c.FirstName, c.FullName), StringComparer.OrdinalIgnoreCase)
                    .ThenBy(c => c.FullName ?? string.Empty, StringComparer.OrdinalIgnoreCase)
                    .ThenBy(c => c.StudentId)
                    .ToList();

            var branchIntake = branch.IntakeCapacity.HasValue && branch.IntakeCapacity.Value > 0
                ? branch.IntakeCapacity.Value
                : sections.Sum(s => s.Capacity);

            var totalApproved = candidates.Count;
            var isIntakeComplete = branchIntake > 0 && totalApproved >= branchIntake;
            var prefix = ResolveRollPrefix(request.RollPrefix, academicYear.AcademicYearName, branch.BranchCode);

            // Student codes and login IDs can have different MySQL collations.
            // Combine the result sets in .NET and keep IDs reserved by unique indexes.
            using var codeRows = await connection.QueryMultipleAsync("""
                SELECT student_code FROM students WHERE student_code LIKE CONCAT(@prefix, '%');
                SELECT employee_user_id FROM users WHERE employee_user_id LIKE CONCAT(@prefix, '%');
                """, new { prefix }, dbTx);
            var existingUsedCodes = (await codeRows.ReadAsync<string>()).ToHashSet(StringComparer.OrdinalIgnoreCase);
            existingUsedCodes.UnionWith(await codeRows.ReadAsync<string>());

            var seq = alreadyAllocatedCount + 1;
            var maxExisting = FindMaxNumericSuffix(existingUsedCodes, prefix);
            if (maxExisting + 1 > seq) seq = maxExisting + 1;

            var bucketDtos = sections.Select(s => new AutoAllocateSectionBucketDto
            {
                SectionId = s.SectionId,
                SectionName = s.SectionName,
                Capacity = s.Capacity,
                PreviouslyAssigned = s.AssignedCount,
                ProposedAssignments = 0,
                RemainingSeatsAfter = Math.Max(0, s.Capacity - s.AssignedCount)
            }).ToList();

            var totalRemainingSeats = bucketDtos.Sum(b => b.RemainingSeatsAfter);
            var allocatedItems = new List<AutoAllocatePlanItem>();
            var bucketIdx = 0;

            foreach (var student in unassigned)
            {
                while (bucketIdx < bucketDtos.Count && bucketDtos[bucketIdx].RemainingSeatsAfter <= 0)
                    bucketIdx++;

                if (bucketIdx >= bucketDtos.Count) break;

                var targetBucket = bucketDtos[bucketIdx];
                targetBucket.ProposedAssignments++;
                targetBucket.RemainingSeatsAfter--;

                string rollNo;
                do
                {
                    rollNo = $"{prefix}{seq:D3}";
                    seq++;
                } while (existingUsedCodes.Contains(rollNo));
                existingUsedCodes.Add(rollNo);

                allocatedItems.Add(new AutoAllocatePlanItem
                {
                    Student = student,
                    Preview = new AutoAllocatePreviewItemDto
                    {
                        StudentId = student.StudentId,
                        AdmissionId = student.AdmissionId,
                        StudentName = student.FullName ?? string.Empty,
                        Surname = ResolveSurname(student.LastName, student.FullName),
                        CurrentStudentCode = student.StudentCode ?? string.Empty,
                        TargetSectionId = targetBucket.SectionId,
                        TargetSectionName = targetBucket.SectionName,
                        ProposedRollNumber = rollNo,
                        LoginId = rollNo,
                        InitialPasswordPolicy = "Same as Roll Number (change on first login)"
                    }
                });
            }

            string? blockingReason = null;
            if (sections.Count == 0)
                blockingReason = "No active sections exist for this course, branch, and academic year.";
            else if (unassigned.Count == 0)
                blockingReason = "All approved students in this branch already have sections assigned.";
            else if (!isIntakeComplete && !request.AllowPartial)
                blockingReason = $"Branch intake is not full yet ({totalApproved}/{branchIntake} approved). Enable 'Allow Partial Allocation' to allocate available students now.";
            else if (totalRemainingSeats < unassigned.Count)
                blockingReason = $"Section seat capacity ({totalRemainingSeats} open seats) is smaller than unassigned students ({unassigned.Count}). Add a section or increase capacity.";

            var preview = new AutoAllocateSectionsPreviewDto
            {
                CollegeId = collegeId,
                AcademicYearId = request.AcademicYearId,
                AcademicYearName = academicYear.AcademicYearName,
                CourseId = request.CourseId,
                CourseName = course.CourseName,
                BranchId = request.BranchId,
                BranchCode = branch.BranchCode,
                BranchName = branch.BranchName,
                BranchIntake = branchIntake,
                TotalApprovedStudents = totalApproved,
                AlreadyAllocatedStudents = alreadyAllocatedCount,
                EligibleUnassignedCount = unassigned.Count,
                IsIntakeComplete = isIntakeComplete,
                SortBy = sortBy,
                RollPrefix = prefix,
                CanExecute = blockingReason == null && allocatedItems.Count > 0,
                BlockingReason = blockingReason,
                Sections = bucketDtos,
                Allocations = allocatedItems.Select(x => x.Preview).ToList()
            };

            return new AutoAllocatePlan(preview, allocatedItems);
        }

        private static string ResolveSurname(string? lastName, string? fullName)
        {
            if (!string.IsNullOrWhiteSpace(lastName)) return lastName.Trim();
            var parts = (fullName ?? string.Empty).Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            return parts.Length > 1 ? parts[^1] : (parts.FirstOrDefault() ?? string.Empty);
        }

        private static string ResolveFirstName(string? firstName, string? fullName)
        {
            if (!string.IsNullOrWhiteSpace(firstName)) return firstName.Trim();
            var parts = (fullName ?? string.Empty).Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            return parts.FirstOrDefault() ?? string.Empty;
        }

        private static string ResolveRollPrefix(string? requestedPrefix, string? academicYearName, string? branchCode)
        {
            if (!string.IsNullOrWhiteSpace(requestedPrefix))
            {
                var cleaned = Regex.Replace(requestedPrefix.Trim().ToUpperInvariant(), "[^A-Z0-9]", "");
                if (cleaned.Length > 0) return cleaned.Length > 12 ? cleaned[..12] : cleaned;
            }
            var yearMatch = Regex.Match(academicYearName ?? string.Empty, @"\d{4}");
            var twoDigitYear = yearMatch.Success ? yearMatch.Value[^2..] : DateTime.UtcNow.ToString("yy");
            var branchToken = Regex.Replace((branchCode ?? "BR").ToUpperInvariant(), "[^A-Z0-9]", "");
            if (branchToken.Length > 8) branchToken = branchToken[..8];
            if (branchToken.Length == 0) branchToken = "BR";
            return $"{twoDigitYear}{branchToken}";
        }

        private static int FindMaxNumericSuffix(IEnumerable<string> codes, string prefix)
        {
            var max = 0;
            foreach (var code in codes)
            {
                if (!code.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
                var suffix = code[prefix.Length..];
                if (int.TryParse(suffix, out var value) && value > max) max = value;
            }
            return max;
        }

        private static string DeriveShortSectionLabel(string sectionName)
        {
            var cleaned = sectionName.Replace("Section", "", StringComparison.OrdinalIgnoreCase).Trim();
            if (string.IsNullOrEmpty(cleaned)) cleaned = sectionName.Trim();
            return cleaned.Length > 10 ? cleaned[..10] : cleaned;
        }

        private sealed record AutoAllocatePlan(AutoAllocateSectionsPreviewDto Preview, List<AutoAllocatePlanItem> Items);
        private sealed class AutoAllocatePlanItem
        {
            public AutoAllocateCandidateRow Student { get; set; } = new();
            public AutoAllocatePreviewItemDto Preview { get; set; } = new();
        }
        private sealed class YearLookupRow { public long AcademicYearId { get; set; } public string AcademicYearName { get; set; } = string.Empty; public long CollegeId { get; set; } }
        private sealed class CourseLookupRow { public long CourseId { get; set; } public string CourseName { get; set; } = string.Empty; public string CourseCode { get; set; } = string.Empty; }
        private sealed class BranchLookupRow { public long BranchId { get; set; } public string BranchCode { get; set; } = string.Empty; public string BranchName { get; set; } = string.Empty; public int? IntakeCapacity { get; set; } }
        private sealed class SectionBucketRow { public long SectionId { get; set; } public string SectionName { get; set; } = string.Empty; public string SectionCode { get; set; } = string.Empty; public int Capacity { get; set; } public int AssignedCount { get; set; } }
        private sealed class AutoAllocateCandidateRow
        {
            public long StudentId { get; set; }
            public long? UserId { get; set; }
            public long? AdmissionId { get; set; }
            public string? StudentCode { get; set; }
            public string? FullName { get; set; }
            public string? Email { get; set; }
            public string? Mobile { get; set; }
            public string? AdmissionNo { get; set; }
            public string? RegistrationNo { get; set; }
            public string? FirstName { get; set; }
            public string? LastName { get; set; }
            public int IsAlreadyAllocated { get; set; }
        }

        private async Task<T?> ExecuteSingleAsync<T>(
            string procedureName,
            Func<DbDataReader, T> mapper,
            params (string Name, object? Value)[] parameters)
        {
            T? result = default;
            await ExecuteReaderAsync(
                procedureName,
                async reader =>
                {
                    if (await reader.ReadAsync())
                        result = mapper(reader);
                },
                parameters);
            return result;
        }

        private async Task<int> ExecuteScalarIntAsync(
            string procedureName,
            params (string Name, object? Value)[] parameters)
        {
            var value = 0;
            await ExecuteReaderAsync(
                procedureName,
                async reader =>
                {
                    if (await reader.ReadAsync())
                        value = Convert.ToInt32(reader.GetValue(0));
                },
                parameters);
            return value;
        }

        private async Task ExecuteReaderAsync(
            string procedureName,
            Func<DbDataReader, Task> handler,
            params (string Name, object? Value)[] parameters)
        {
            var connection = _context.Database.GetDbConnection();
            var shouldClose = connection.State != ConnectionState.Open;

            if (shouldClose)
                await connection.OpenAsync();

            try
            {
                _logger.LogInformation("Section allocation procedure started. Procedure={Procedure}", procedureName);
                await using var command = connection.CreateCommand();
                command.CommandText = procedureName;
                command.CommandType = CommandType.StoredProcedure;

                foreach (var parameter in parameters)
                    AddParameter(command, parameter.Name, parameter.Value);

                await using var reader = await command.ExecuteReaderAsync();
                await handler(reader);
                _logger.LogInformation("Section allocation procedure completed. Procedure={Procedure}", procedureName);
            }
            catch (MySqlException ex) when (ex.Number == 1644)
            {
                _logger.LogWarning("Section allocation rejected. Procedure={Procedure}, Reason={Reason}", procedureName, ex.Message);
                throw new BusinessException(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Section allocation procedure failed. Procedure={Procedure}", procedureName);
                throw;
            }
            finally
            {
                if (shouldClose)
                    await connection.CloseAsync();
            }
        }

        private static ClassTeacherDto MapClassTeacher(DbDataReader reader) => new()
        {
            SectionId = reader.GetInt64(reader.GetOrdinal("SectionId")),
            SectionName = reader.GetString(reader.GetOrdinal("SectionName")),
            EmployeeProfileId = GetNullableInt64(reader, "EmployeeProfileId"),
            UserId = GetNullableInt64(reader, "UserId"),
            EmployeeUserId = GetNullableString(reader, "EmployeeUserId"),
            FullName = GetNullableString(reader, "FullName"),
            DepartmentName = GetNullableString(reader, "DepartmentName"),
            Designation = GetNullableString(reader, "Designation"),
            Email = GetNullableString(reader, "Email"),
            Mobile = GetNullableString(reader, "Mobile")
        };

        private static SectionCapacityDto MapCapacity(DbDataReader reader) => new()
        {
            SectionId = reader.GetInt64(reader.GetOrdinal("SectionId")),
            SectionName = reader.GetString(reader.GetOrdinal("SectionName")),
            Capacity = reader.GetInt32(reader.GetOrdinal("Capacity")),
            AssignedStudents = reader.GetInt32(reader.GetOrdinal("AssignedStudents")),
            AvailableSeats = reader.GetInt32(reader.GetOrdinal("AvailableSeats")),
            IsFull = reader.GetBoolean(reader.GetOrdinal("IsFull"))
        };

        private static void AddParameter(DbCommand command, string name, object? value)
        {
            var parameter = command.CreateParameter();
            parameter.ParameterName = name;
            parameter.Value = value ?? DBNull.Value;
            command.Parameters.Add(parameter);
        }

        private static long? GetNullableInt64(DbDataReader reader, string column)
        {
            var ordinal = reader.GetOrdinal(column);
            return reader.IsDBNull(ordinal) ? null : reader.GetInt64(ordinal);
        }

        private static string? GetNullableString(DbDataReader reader, string column)
        {
            var ordinal = reader.GetOrdinal(column);
            return reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);
        }
    }
}
