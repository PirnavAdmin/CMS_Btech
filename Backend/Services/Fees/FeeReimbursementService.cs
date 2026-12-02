using System.Data.Common;
using System.Globalization;
using System.Text.Json;
using BTech.DTOs.Fees;
using BTech.Repositories.Implementations;
using BTech.Services.Admissions;
using Dapper;
using MySqlConnector;

namespace BTech.Services.Fees;

public sealed class FeeReimbursementService(
    IConfiguration configuration,
    FeePlanAccess access,
    IHttpContextAccessor httpAccessor,
    ILogger<FeeReimbursementService> logger)
{
    private readonly string _connectionString = configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("DefaultConnection is missing.");

    public static readonly string[] TemplateHeaders =
    {
        "Student Name",
        "Hall Ticket / Application Number",
        "Entrance Exam",
        "Academic Year",
        "Tuition Fee",
        "Approved Reimbursement Amount",
        "Reimbursement Reference Number",
        "Verification Status"
    };

    private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "PENDING", "VERIFIED", "APPROVED", "REJECTED"
    };

    private static readonly HashSet<string> VerifiedStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "VERIFIED", "APPROVED"
    };

    private HttpContext Http => httpAccessor.HttpContext
        ?? throw new ContractException(401, "INVALID_CONTEXT", "HTTP request context is unavailable.");

    private async Task<MySqlConnection> OpenAsync()
    {
        var conn = new MySqlConnection(_connectionString);
        try { await conn.OpenAsync(); return conn; }
        catch { await conn.DisposeAsync(); throw; }
    }

    public async Task<(byte[] Bytes, string ContentType, string FileName)> GenerateTemplateAsync(
        long? collegeId = null, string format = "xlsx")
    {
        await using var conn = await OpenAsync();
        var scoped = CollegeDataScope.Resolve(Http, collegeId is > 0 ? collegeId : null, required: true)!.Value;
        await access.AuthorizeAsync(conn, scoped, "fees", "view");

        var college = await conn.QuerySingleOrDefaultAsync<CollegeLookup>(
            "SELECT college_id AS CollegeId, college_code AS CollegeCode, college_name AS CollegeName FROM colleges WHERE college_id=@scoped AND deleted_at IS NULL;",
            new { scoped }) ?? throw new ContractException(404, "COLLEGE_NOT_FOUND", "College not found.");

        var years = (await conn.QueryAsync<string>(
            "SELECT academic_year_name FROM academicyears WHERE college_id=@scoped AND deleted_at IS NULL AND is_archived=0 ORDER BY start_date DESC;",
            new { scoped })).AsList();

        var safeCode = SanitizeToken(college.CollegeCode, $"college_{scoped}");
        var fmt = (format ?? "xlsx").Trim().ToLowerInvariant();

        if (fmt == "csv")
        {
            var csv = TabularUploadHelper.BuildCsvBytes(TemplateHeaders, Array.Empty<IReadOnlyList<string?>>());
            return (csv, "text/csv; charset=utf-8", $"fee_reimbursement_template_{safeCode}.csv");
        }

        if (fmt != "xlsx")
            throw new ContractException(400, "UNSUPPORTED_FORMAT", "Template format must be xlsx or csv.");

        var notes = new List<IReadOnlyList<string>>
        {
            new[] { "Column", "Guidance for " + college.CollegeName },
            new[] { "Student Name", "Full student name (required)." },
            new[] { "Hall Ticket / Application Number", "Unique hall ticket or exam application number (required)." },
            new[] { "Entrance Exam", "Entrance exam name/code, e.g. TG EAPCET, AP EAPCET, JEE Main, KCET, MHT CET, ECET (required)." },
            new[] { "Academic Year", years.Count > 0 ? "Active years: " + string.Join("; ", years) : "Academic year label, e.g. 2026-2027" },
            new[] { "Tuition Fee", "Applicable tuition fee amount (must match the approved Academic Fee Plan tuition amount; non-negative)." },
            new[] { "Approved Reimbursement Amount", "Approved government/institutional reimbursement amount (0 to Tuition Fee)." },
            new[] { "Reimbursement Reference Number", "Sanction / application reference ID (optional when Pending; unique per academic year when supplied)." },
            new[] { "Verification Status", "Allowed values: VERIFIED, APPROVED, PENDING, REJECTED. Only VERIFIED or APPROVED records reduce student payable fee." },
            new[] { "Note", "Program, Branch, Admission Quota, Category, and Counselling Authority are resolved in New Student Admission." }
        };

        var xlsx = TabularUploadHelper.BuildXlsxBytes(
            "Fee Reimbursement",
            TemplateHeaders,
            Array.Empty<IReadOnlyList<string?>>(),
            "Instructions",
            notes);

        return (xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"fee_reimbursement_template_{safeCode}.xlsx");
    }

    public async Task<FeeReimbursementPreviewResponseDto> PreviewAsync(
        long? collegeId, long? academicYearId, IFormFile? file, CancellationToken ct = default)
    {
        await using var conn = await OpenAsync();
        await EnsureTableAsync(conn);
        var scoped = CollegeDataScope.Resolve(Http, collegeId is > 0 ? collegeId : null, required: true)!.Value;
        await access.AuthorizeAsync(conn, scoped, "fees", "view");
        if (file == null || file.Length == 0)
            throw new ContractException(400, "EMPTY_FILE", "Select a non-empty .xlsx or .csv file.");

        var (format, parsedRows) = await TabularUploadHelper.ParseFileAsync(file, ct);
        var validated = await ValidateRowsAsync(conn, scoped, academicYearId, parsedRows);

        return new FeeReimbursementPreviewResponseDto
        {
            CollegeId = scoped,
            FileName = file.FileName,
            FileFormat = format,
            TotalRows = validated.Count,
            ValidRows = validated.Count(r => r.IsValid && !r.IsDuplicate),
            DuplicateRows = validated.Count(r => r.IsDuplicate),
            ErrorRows = validated.Count(r => !r.IsValid && !r.IsDuplicate),
            Rows = validated
        };
    }

    public async Task<FeeReimbursementCommitResponseDto> CommitAsync(
        long? collegeId, long? academicYearId, IFormFile? file, CancellationToken ct = default)
    {
        await using var conn = await OpenAsync();
        await EnsureTableAsync(conn);
        var scoped = CollegeDataScope.Resolve(Http, collegeId is > 0 ? collegeId : null, required: true)!.Value;
        var actor = await access.AuthorizeAsync(conn, scoped, "fees", "create");
        if (file == null || file.Length == 0)
            throw new ContractException(400, "EMPTY_FILE", "Select a non-empty .xlsx or .csv file.");

        var (format, parsedRows) = await TabularUploadHelper.ParseFileAsync(file, ct);
        var validated = await ValidateRowsAsync(conn, scoped, academicYearId, parsedRows);
        var validRows = validated.Where(r => r.IsValid && !r.IsDuplicate).ToList();

        if (validRows.Count == 0)
            throw new ContractException(400, "NO_VALID_RECORDS", "No valid non-duplicate records were found to save.");

        await using var tx = await conn.BeginTransactionAsync(ct);
        try
        {
            var saved = 0;
            foreach (var row in validRows)
            {
                await conn.ExecuteAsync("""
                    INSERT INTO student_fee_reimbursements
                      (college_id, academic_year_id, academic_year_label, student_name, hall_ticket_no, entrance_exam,
                       uploaded_tuition_fee, approved_reimbursement_amount, reimbursement_reference_no, verification_status,
                       plan_tuition_fee, tuition_fee_matches_plan, is_active, created_by)
                    VALUES
                      (@scoped, @ResolvedAcademicYearId, @AcademicYear, @StudentName, @HallTicketNo, @EntranceExam,
                       @UploadedTuitionFee, @ApprovedReimbursementAmount, @ReimbursementReferenceNo, @VerificationStatus,
                       @MatchedPlanTuitionFee, @TuitionMatchesApprovedPlan, 1, @actor);
                    """, new
                {
                    scoped,
                    row.ResolvedAcademicYearId,
                    row.AcademicYear,
                    row.StudentName,
                    row.HallTicketNo,
                    row.EntranceExam,
                    row.UploadedTuitionFee,
                    row.ApprovedReimbursementAmount,
                    row.ReimbursementReferenceNo,
                    row.VerificationStatus,
                    row.MatchedPlanTuitionFee,
                    row.TuitionMatchesApprovedPlan,
                    actor
                }, tx);
                saved++;
            }

            await tx.CommitAsync(ct);
            logger.LogInformation("Saved {Saved} fee reimbursement rows for CollegeId={CollegeId}, Actor={Actor}", saved, scoped, actor);

            return new FeeReimbursementCommitResponseDto
            {
                CollegeId = scoped,
                FileName = file.FileName,
                FileFormat = format,
                TotalRows = validated.Count,
                SavedRows = saved,
                DuplicateRows = validated.Count(r => r.IsDuplicate),
                ErrorRows = validated.Count(r => !r.IsValid && !r.IsDuplicate),
                Message = $"{saved} fee reimbursement record(s) saved successfully."
            };
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            await tx.RollbackAsync(ct);
            throw new ContractException(409, "DUPLICATE_REIMBURSEMENT", "One or more records already exist for the same hall ticket, entrance exam, or reimbursement reference number.");
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    public async Task<PagedResult<FeeReimbursementRecordDto>> SearchAsync(FeeReimbursementFilterQuery q)
    {
        var page = Math.Max(1, q.Page);
        var pageSize = Math.Clamp(q.PageSize, 1, 100);
        await using var conn = await OpenAsync();
        await EnsureTableAsync(conn);
        var scoped = CollegeDataScope.Resolve(Http, q.CollegeId, required: true)!.Value;
        await access.AuthorizeAsync(conn, scoped, "fees", "view");

        var where = """
            WHERE r.college_id = @scoped AND r.is_active = 1
              AND (@AcademicYearId IS NULL OR r.academic_year_id = @AcademicYearId)
              AND (@VerificationStatus IS NULL OR UPPER(r.verification_status) = UPPER(@VerificationStatus))
              AND (@EntranceExam IS NULL OR LOWER(r.entrance_exam) LIKE CONCAT('%', LOWER(@EntranceExam), '%'))
              AND (@Search IS NULL OR LOWER(r.student_name) LIKE CONCAT('%', LOWER(@Search), '%')
                   OR LOWER(r.hall_ticket_no) LIKE CONCAT('%', LOWER(@Search), '%')
                   OR LOWER(COALESCE(r.reimbursement_reference_no, '')) LIKE CONCAT('%', LOWER(@Search), '%')
                   OR LOWER(r.entrance_exam) LIKE CONCAT('%', LOWER(@Search), '%'))
            """;

        var args = new
        {
            scoped,
            q.AcademicYearId,
            VerificationStatus = Clean(q.VerificationStatus),
            EntranceExam = Clean(q.EntranceExam),
            Search = Clean(q.Search),
            limit = pageSize,
            offset = (page - 1) * pageSize
        };

        var items = (await conn.QueryAsync<FeeReimbursementRecordDto>($"""
            SELECT r.reimbursement_id AS ReimbursementId, r.college_id AS CollegeId,
                   r.academic_year_id AS AcademicYearId,
                   COALESCE(ay.academic_year_name, r.academic_year_label) AS AcademicYearName,
                   r.student_name AS StudentName, r.hall_ticket_no AS HallTicketNo, r.entrance_exam AS EntranceExam,
                   r.uploaded_tuition_fee AS UploadedTuitionFee,
                   r.approved_reimbursement_amount AS ApprovedReimbursementAmount,
                   r.reimbursement_reference_no AS ReimbursementReferenceNo,
                   r.verification_status AS VerificationStatus,
                   r.admission_id AS AdmissionId, r.student_id AS StudentId, r.fee_structure_id AS FeeStructureId,
                   r.plan_total_fee AS PlanTotalFee, r.plan_tuition_fee AS PlanTuitionFee,
                   r.tuition_fee_matches_plan AS TuitionFeeMatchesPlan,
                   r.government_received_amount AS GovernmentReceivedAmount,
                   GREATEST(0, CASE WHEN UPPER(r.verification_status) IN ('VERIFIED','APPROVED') THEN r.approved_reimbursement_amount ELSE 0 END - r.government_received_amount) AS PendingGovernmentReimbursement,
                   r.government_receipt_ref AS GovernmentReceiptRef,
                   r.government_receipt_date AS GovernmentReceiptDate,
                   r.remarks AS Remarks,
                   COALESCE(r.updated_at, r.created_at) AS UpdatedAt
            FROM student_fee_reimbursements r
            LEFT JOIN academicyears ay ON ay.academic_year_id = r.academic_year_id
            {where}
            ORDER BY r.created_at DESC, r.reimbursement_id DESC
            LIMIT @limit OFFSET @offset;
            """, args)).AsList();

        var total = await conn.ExecuteScalarAsync<long>(
            $"SELECT COUNT(*) FROM student_fee_reimbursements r {where};", args);

        return new PagedResult<FeeReimbursementRecordDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = total
        };
    }

    public async Task<FeeReimbursementRecordDto> UpdateStatusAsync(long reimbursementId, UpdateReimbursementStatusRequest req)
    {
        await using var conn = await OpenAsync();
        await EnsureTableAsync(conn);
        var existing = await GetOwnedRecordAsync(conn, reimbursementId, req.CollegeId, "edit");

        var nextStatus = (req.VerificationStatus ?? "").Trim().ToUpperInvariant();
        if (!AllowedStatuses.Contains(nextStatus))
            throw new ContractException(400, "INVALID_STATUS", "Verification Status must be PENDING, VERIFIED, APPROVED, or REJECTED.");

        var nextAmount = req.ApprovedReimbursementAmount ?? existing.ApprovedReimbursementAmount;
        if (nextAmount < 0 || (existing.UploadedTuitionFee > 0 && nextAmount > existing.UploadedTuitionFee) || (existing.UploadedTuitionFee == 0 && nextAmount > 0))
            throw new ContractException(400, "INVALID_AMOUNT", "Approved reimbursement amount cannot exceed the uploaded tuition fee.");
        if (existing.GovernmentReceivedAmount > nextAmount)
            throw new ContractException(400, "INVALID_AMOUNT", "Approved reimbursement cannot be reduced below already received government receipts.");

        var actor = CollegeDataScope.Actor(Http);
        await conn.ExecuteAsync("""
            UPDATE student_fee_reimbursements
            SET verification_status = @nextStatus,
                approved_reimbursement_amount = @nextAmount,
                remarks = COALESCE(@Remarks, remarks),
                updated_by = @actor
            WHERE reimbursement_id = @reimbursementId AND college_id = @CollegeId AND is_active = 1;
            """, new { nextStatus, nextAmount, Remarks = Clean(req.Remarks), actor, reimbursementId, existing.CollegeId });

        return await GetRecordDtoByIdAsync(conn, reimbursementId, existing.CollegeId);
    }

    public async Task<FeeReimbursementRecordDto> RecordGovernmentReceiptAsync(long reimbursementId, RecordGovernmentReceiptRequest req)
    {
        await using var conn = await OpenAsync();
        await EnsureTableAsync(conn);
        await using var tx = await conn.BeginTransactionAsync();
        try
        {
            var existing = await GetOwnedRecordAsync(conn, reimbursementId, req.CollegeId, "edit", tx);
            if (!VerifiedStatuses.Contains(existing.VerificationStatus))
                throw new ContractException(400, "VERIFICATION_REQUIRED", "Only VERIFIED or APPROVED reimbursement records can receive government reimbursement payments.");
            if (req.ReceivedAmount <= 0 || decimal.Round(req.ReceivedAmount, 2) != req.ReceivedAmount)
                throw new ContractException(400, "INVALID_AMOUNT", "Government receipt amount must be greater than zero with at most 2 decimals.");

            var nextReceived = existing.GovernmentReceivedAmount + req.ReceivedAmount;
            if (nextReceived > existing.ApprovedReimbursementAmount)
                throw new ContractException(400, "EXCEEDS_APPROVED_AMOUNT",
                    $"Government received total (₹{nextReceived:0.00}) cannot exceed approved reimbursement (₹{existing.ApprovedReimbursementAmount:0.00}).");

            var actor = CollegeDataScope.Actor(Http);
            var receiptDate = (req.ReceiptDate ?? DateTime.UtcNow).Date;
            await conn.ExecuteAsync("""
                UPDATE student_fee_reimbursements
                SET government_received_amount = @nextReceived,
                    government_receipt_ref = @ReceiptReference,
                    government_receipt_date = @receiptDate,
                    remarks = COALESCE(@Remarks, remarks),
                    updated_by = @actor
                WHERE reimbursement_id = @reimbursementId AND college_id = @CollegeId AND is_active = 1;
                """, new
            {
                nextReceived,
                ReceiptReference = req.ReceiptReference.Trim(),
                receiptDate,
                Remarks = Clean(req.Remarks),
                actor,
                reimbursementId,
                existing.CollegeId
            }, tx);

            await tx.CommitAsync();
            return await GetRecordDtoByIdAsync(conn, reimbursementId, existing.CollegeId);
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }
    }

    public async Task<FeeReimbursementLookupResultDto> LookupForAdmissionAsync(
        long? collegeId, string? hallTicketNo, string? entranceExam = null, long? academicYearId = null, long? feeStructureId = null)
    {
        var cleanHt = Clean(hallTicketNo);
        if (string.IsNullOrWhiteSpace(cleanHt))
            throw new ContractException(400, "HALL_TICKET_REQUIRED", "Enter a Hall Ticket / Application Number to lookup reimbursement details.");

        await using var conn = await OpenAsync();
        var scoped = CollegeDataScope.Resolve(Http, collegeId is > 0 ? collegeId : null, required: true)!.Value;
        var canAdm = await HasPermAsync(conn, scoped, "student_admissions", "view");
        var canFees = await HasPermAsync(conn, scoped, "fees", "view");
        if (!canAdm && !canFees)
            throw new ContractException(403, "PERMISSION_DENIED", "You do not have permission to lookup student fee reimbursements.");

        AcademicFeePlanDto? selectedPlan = null;
        if (feeStructureId is > 0)
            selectedPlan = await AcademicFeePlanStore.GetAsync(conn, feeStructureId.Value, scoped);

        var planTotal = selectedPlan?.TotalAmount ?? 0m;
        var planTuition = selectedPlan != null ? ExtractTuitionAmount(selectedPlan) : 0m;
        var components = selectedPlan?.Components ?? new List<AcademicFeeComponent>();

        if (!await TableExistsAsync(conn, "student_fee_reimbursements"))
        {
            return new FeeReimbursementLookupResultDto
            {
                Matched = false,
                MigrationPending = true,
                CollegeId = scoped,
                AcademicYearId = academicYearId,
                FeePlanId = selectedPlan?.FeeStructureId,
                FeePlanName = selectedPlan?.Name,
                PlanTotalFee = planTotal,
                PlanTuitionFee = planTuition,
                ApprovedReimbursement = 0m,
                StudentFundedFee = planTotal,
                Components = components,
                VerificationNotice = "Reimbursement table is not yet initialized; continuing with standard Academic Fee Plan."
            };
        }

        var match = await FindMatchingReimbursementAsync(conn, scoped, cleanHt, entranceExam, academicYearId);
        if (match == null)
        {
            return new FeeReimbursementLookupResultDto
            {
                Matched = false,
                CollegeId = scoped,
                AcademicYearId = academicYearId,
                FeePlanId = selectedPlan?.FeeStructureId,
                FeePlanName = selectedPlan?.Name,
                PlanTotalFee = planTotal,
                PlanTuitionFee = planTuition,
                ApprovedReimbursement = 0m,
                StudentFundedFee = planTotal,
                Components = components,
                VerificationNotice = $"No reimbursement record found for Hall Ticket / Application No '{cleanHt}'. Standard Academic Fee Plan applies."
            };
        }

        return BuildLookupResult(match, selectedPlan, scoped);
    }

    /// <summary>Links a matched reimbursement record inside the StudentAdmission save/approval transaction without creating extra fee plans.</summary>
    public static async Task LinkToAdmissionAsync(
        DbConnection conn, DbTransaction? tx, long collegeId, long admissionId, long? academicYearId,
        long? feeStructureId, string? hallTicketNo, string? entranceExam, long? studentId, long actor)
    {
        if (!await TableExistsAsync(conn, "student_fee_reimbursements", tx)) return;

        if (studentId is > 0)
        {
            await conn.ExecuteAsync("""
                UPDATE student_fee_reimbursements
                SET student_id = @studentId, updated_by = @actor
                WHERE admission_id = @admissionId AND college_id = @collegeId AND is_active = 1 AND student_id IS NULL;
                """, new { studentId, actor, admissionId, collegeId }, tx);
        }

        var cleanHt = Clean(hallTicketNo);
        if (string.IsNullOrWhiteSpace(cleanHt)) return;

        var rec = await FindMatchingReimbursementAsync(conn, collegeId, cleanHt, entranceExam, academicYearId, tx);
        if (rec == null) return;

        AcademicFeePlanDto? plan = null;
        if (feeStructureId is > 0)
            plan = await AcademicFeePlanStore.GetAsync(conn, feeStructureId.Value, collegeId, tx);

        decimal? planTotal = plan?.TotalAmount;
        decimal? planTuition = plan != null ? ExtractTuitionAmount(plan) : null;
        bool? matches = planTuition is > 0 ? rec.UploadedTuitionFee == planTuition.Value : null;

        await conn.ExecuteAsync("""
            UPDATE student_fee_reimbursements
            SET admission_id = @admissionId,
                student_id = COALESCE(@studentId, student_id),
                fee_structure_id = COALESCE(@feeStructureId, fee_structure_id),
                plan_total_fee = COALESCE(@planTotal, plan_total_fee),
                plan_tuition_fee = COALESCE(@planTuition, plan_tuition_fee),
                tuition_fee_matches_plan = COALESCE(@matches, tuition_fee_matches_plan),
                updated_by = @actor
            WHERE reimbursement_id = @ReimbursementId AND college_id = @collegeId AND is_active = 1;
            """, new
        {
            admissionId,
            studentId,
            feeStructureId,
            planTotal,
            planTuition,
            matches,
            actor,
            rec.ReimbursementId,
            collegeId
        }, tx);
    }

    public async Task<IReadOnlyList<StudentFeeReimbursementSummaryDto>> GetStudentSummariesAsync(long? collegeId, long? academicYearId = null)
    {
        await using var conn = await OpenAsync();
        var scoped = CollegeDataScope.Resolve(Http, collegeId is > 0 ? collegeId : null, required: true)!.Value;
        await access.AuthorizeAsync(conn, scoped, "fees", "view");

        var hasReimbTable = await TableExistsAsync(conn, "student_fee_reimbursements");
        var hasStudents = await TableExistsAsync(conn, "students");
        if (!hasStudents) return Array.Empty<StudentFeeReimbursementSummaryDto>();

        var rows = (await conn.QueryAsync<StudentSummaryRaw>("""
            SELECT s.student_id AS StudentId,
                   s.admission_id AS AdmissionId,
                   s.student_code AS StudentCode,
                   sa.AdmissionNo AS AdmissionNo,
                   sa.ApplicationNo AS ApplicationNo,
                   COALESCE((
                       SELECT SUM(fa.assigned_amount - fa.concession_amount)
                       FROM fee_assignments fa
                       WHERE fa.student_id = s.student_id AND fa.status = 'ACTIVE'
                   ), 0) AS AssignedTotal,
                   COALESCE((
                       SELECT COUNT(*)
                       FROM fee_assignments fa
                       WHERE fa.student_id = s.student_id AND fa.status = 'ACTIVE'
                   ), 0) AS AssignmentCount,
                   COALESCE((
                       SELECT SUM(fp.fee_amount)
                       FROM fee_payments fp
                       JOIN student_fees sf ON sf.student_fee_id = fp.student_fee_id
                       JOIN fee_assignments fa ON fa.fee_assignment_id = sf.fee_assignment_id
                       WHERE fa.student_id = s.student_id AND fa.status = 'ACTIVE'
                   ), 0) AS StudentPaidTotal
            FROM students s
            LEFT JOIN studentadmissions sa ON sa.AdmissionId = s.admission_id AND sa.IsDeleted = 0
            WHERE s.college_id = @scoped AND s.deleted_at IS NULL AND s.status = 1
              AND (@academicYearId IS NULL OR s.academic_year_id = @academicYearId);
            """, new { scoped, academicYearId })).AsList();

        var reimbursementsByStudent = new Dictionary<long, FeeReimbursementRecordDto>();
        var reimbursementsByAdmission = new Dictionary<long, FeeReimbursementRecordDto>();
        if (hasReimbTable)
        {
            var rRows = (await conn.QueryAsync<FeeReimbursementRecordDto>("""
                SELECT r.reimbursement_id AS ReimbursementId, r.college_id AS CollegeId,
                       r.academic_year_id AS AcademicYearId,
                       COALESCE(ay.academic_year_name, r.academic_year_label) AS AcademicYearName,
                       r.student_name AS StudentName, r.hall_ticket_no AS HallTicketNo, r.entrance_exam AS EntranceExam,
                       r.uploaded_tuition_fee AS UploadedTuitionFee,
                       r.approved_reimbursement_amount AS ApprovedReimbursementAmount,
                       r.reimbursement_reference_no AS ReimbursementReferenceNo,
                       r.verification_status AS VerificationStatus,
                       r.admission_id AS AdmissionId, r.student_id AS StudentId, r.fee_structure_id AS FeeStructureId,
                       r.plan_total_fee AS PlanTotalFee, r.plan_tuition_fee AS PlanTuitionFee,
                       r.tuition_fee_matches_plan AS TuitionFeeMatchesPlan,
                       r.government_received_amount AS GovernmentReceivedAmount,
                       r.government_receipt_ref AS GovernmentReceiptRef,
                       r.government_receipt_date AS GovernmentReceiptDate,
                       r.remarks AS Remarks,
                       COALESCE(r.updated_at, r.created_at) AS UpdatedAt
                FROM student_fee_reimbursements r
                LEFT JOIN academicyears ay ON ay.academic_year_id = r.academic_year_id
                WHERE r.college_id = @scoped AND r.is_active = 1
                  AND (@academicYearId IS NULL OR r.academic_year_id = @academicYearId);
                """, new { scoped, academicYearId })).AsList();

            foreach (var r in rRows)
            {
                if (r.StudentId.HasValue && !reimbursementsByStudent.ContainsKey(r.StudentId.Value))
                    reimbursementsByStudent[r.StudentId.Value] = r;
                if (r.AdmissionId.HasValue && !reimbursementsByAdmission.ContainsKey(r.AdmissionId.Value))
                    reimbursementsByAdmission[r.AdmissionId.Value] = r;
            }
        }

        return rows.Select(s =>
        {
            reimbursementsByStudent.TryGetValue(s.StudentId, out var r);
            if (r == null && s.AdmissionId.HasValue)
                reimbursementsByAdmission.TryGetValue(s.AdmissionId.Value, out r);

            decimal? totalAssigned = s.AssignmentCount > 0 ? s.AssignedTotal : (r?.PlanTotalFee);
            var isVerified = r != null && VerifiedStatuses.Contains(r.VerificationStatus);
            var approvedReimb = isVerified
                ? (totalAssigned.HasValue ? Math.Min(totalAssigned.Value, r!.ApprovedReimbursementAmount) : r!.ApprovedReimbursementAmount)
                : 0m;
            decimal? studentFunded = totalAssigned.HasValue ? Math.Max(0m, totalAssigned.Value - approvedReimb) : null;
            decimal? studentOutstanding = studentFunded.HasValue ? Math.Max(0m, studentFunded.Value - s.StudentPaidTotal) : null;
            var govtReceived = r?.GovernmentReceivedAmount ?? 0m;
            var pendingGovt = Math.Max(0m, approvedReimb - govtReceived);

            string paymentStatus;
            if (!totalAssigned.HasValue) paymentStatus = "Fee Not Assigned";
            else if (studentOutstanding == 0m && pendingGovt == 0m) paymentStatus = "Paid";
            else if (studentOutstanding == 0m && pendingGovt > 0m) paymentStatus = "Student Share Paid (Govt Pending)";
            else if (s.StudentPaidTotal > 0m) paymentStatus = "Partially Paid";
            else paymentStatus = "Pending";

            return new StudentFeeReimbursementSummaryDto
            {
                StudentId = s.StudentId,
                AdmissionId = s.AdmissionId,
                StudentCode = s.StudentCode,
                AdmissionNo = s.AdmissionNo,
                HallTicketNo = r?.HallTicketNo ?? s.ApplicationNo,
                EntranceExam = r?.EntranceExam,
                ReimbursementId = r?.ReimbursementId,
                ReimbursementReferenceNo = r?.ReimbursementReferenceNo,
                VerificationStatus = r?.VerificationStatus,
                TotalAssignedFee = totalAssigned,
                ApprovedReimbursement = approvedReimb,
                StudentFundedFee = studentFunded,
                StudentPaymentsReceived = s.StudentPaidTotal,
                StudentOutstandingBalance = studentOutstanding,
                GovernmentReimbursementReceived = govtReceived,
                PendingGovernmentReimbursement = pendingGovt,
                PaymentStatus = paymentStatus
            };
        }).ToList();
    }

    // ------------------------------------------------------------------------
    // HELPERS & VALIDATION
    // ------------------------------------------------------------------------
    private async Task<List<FeeReimbursementUploadRowDto>> ValidateRowsAsync(
        MySqlConnection conn, long collegeId, long? defaultAcademicYearId, List<TabularParsedRow> parsedRows)
    {
        var years = (await conn.QueryAsync<(long AcademicYearId, string AcademicYearName)>(
            "SELECT academic_year_id AS AcademicYearId, academic_year_name AS AcademicYearName FROM academicyears WHERE college_id=@collegeId AND deleted_at IS NULL;",
            new { collegeId })).AsList();

        // Load distinct tuition amounts per academic year from approved/published fee plans
        var approvedPlanTuitionsByYear = new Dictionary<long, HashSet<decimal>>();
        var plans = (await conn.QueryAsync<AcademicFeePlanDto>(
            AcademicFeePlanStore.Select + " WHERE college_id=@collegeId AND status IN ('APPROVED', 'PUBLISHED');",
            new { collegeId })).AsList();
        foreach (var p in plans)
        {
            AcademicFeePlanStore.Hydrate(p);
            var tuition = ExtractTuitionAmount(p);
            if (!approvedPlanTuitionsByYear.TryGetValue(p.AcademicYearId, out var set))
                approvedPlanTuitionsByYear[p.AcademicYearId] = set = new HashSet<decimal>();
            set.Add(tuition);
        }

        var existingHtKeys = (await conn.QueryAsync<(long YearId, string Exam, string Ht)>(
            "SELECT academic_year_id, entrance_exam, hall_ticket_no FROM student_fee_reimbursements WHERE college_id=@collegeId AND is_active=1;",
            new { collegeId })).Select(x => $"{x.YearId}:{NormalizeKey(x.Exam)}:{NormalizeKey(x.Ht)}").ToHashSet();

        var existingRefKeys = (await conn.QueryAsync<(long YearId, string RefNo)>(
            "SELECT academic_year_id, reimbursement_reference_no FROM student_fee_reimbursements WHERE college_id=@collegeId AND is_active=1 AND reimbursement_reference_no IS NOT NULL;",
            new { collegeId })).Select(x => $"{x.YearId}:{x.RefNo.Trim().ToUpperInvariant()}").ToHashSet();

        var seenHtKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var seenRefKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        var rows = new List<FeeReimbursementUploadRowDto>(parsedRows.Count);
        foreach (var raw in parsedRows)
        {
            var v = raw.Values;
            var row = new FeeReimbursementUploadRowDto
            {
                RowNumber = raw.RowNumber,
                StudentName = TabularUploadHelper.Pick(v, "Student Name", "Full Name", "Name") ?? "",
                HallTicketNo = TabularUploadHelper.Pick(v, "Hall Ticket / Application Number", "Hall Ticket Number", "Hall Ticket", "Application Number") ?? "",
                EntranceExam = TabularUploadHelper.Pick(v, "Entrance Exam", "Entrance Exam Type", "Exam") ?? "",
                AcademicYear = TabularUploadHelper.Pick(v, "Academic Year") ?? "",
                ReimbursementReferenceNo = TabularUploadHelper.Pick(v, "Reimbursement Reference Number", "Reimbursement Ref No", "Reference Number"),
                VerificationStatus = (TabularUploadHelper.Pick(v, "Verification Status", "Status") ?? "PENDING").Trim().ToUpperInvariant(),
            };

            if (string.IsNullOrWhiteSpace(row.StudentName))
                row.Errors.Add("Student Name is required.");
            if (string.IsNullOrWhiteSpace(row.HallTicketNo))
                row.Errors.Add("Hall Ticket / Application Number is required.");
            if (string.IsNullOrWhiteSpace(row.EntranceExam))
                row.Errors.Add("Entrance Exam is required.");

            // Academic Year resolution
            (long AcademicYearId, string AcademicYearName) matchedYear = default;
            if (!string.IsNullOrWhiteSpace(row.AcademicYear))
            {
                matchedYear = MatchAcademicYear(years, row.AcademicYear);
                if (matchedYear.AcademicYearId <= 0)
                    row.Errors.Add($"Academic Year '{row.AcademicYear}' was not found in this college.");
            }
            else if (defaultAcademicYearId is > 0)
            {
                matchedYear = years.FirstOrDefault(y => y.AcademicYearId == defaultAcademicYearId.Value);
                if (matchedYear.AcademicYearId > 0)
                    row.AcademicYear = matchedYear.AcademicYearName;
                else
                    row.Errors.Add("Selected Default Academic Year does not belong to this college.");
            }
            if (matchedYear.AcademicYearId <= 0 && string.IsNullOrWhiteSpace(row.AcademicYear) && defaultAcademicYearId is not > 0)
                row.Errors.Add("Academic Year is required.");
            if (matchedYear.AcademicYearId > 0)
            {
                row.ResolvedAcademicYearId = matchedYear.AcademicYearId;
                row.AcademicYear = matchedYear.AcademicYearName ?? row.AcademicYear;
            }

            // Money validations
            row.UploadedTuitionFee = ParseMoney(TabularUploadHelper.Pick(v, "Tuition Fee", "Tuition Amount"), "Tuition Fee", row.Errors);
            row.ApprovedReimbursementAmount = ParseMoney(
                TabularUploadHelper.Pick(v, "Approved Reimbursement Amount", "Approved Reimbursement", "Reimbursement Amount"),
                "Approved Reimbursement Amount",
                row.Errors);

            if (row.UploadedTuitionFee == 0m && row.ApprovedReimbursementAmount > 0m)
                row.Errors.Add("Approved Reimbursement Amount cannot exceed Tuition Fee (0.00).");
            else if (row.UploadedTuitionFee > 0m && row.ApprovedReimbursementAmount > row.UploadedTuitionFee)
                row.Errors.Add($"Approved Reimbursement Amount (₹{row.ApprovedReimbursementAmount:0.00}) cannot exceed Tuition Fee (₹{row.UploadedTuitionFee:0.00}).");

            // Validate uploaded Tuition Fee against applicable Approved/Published Fee Plan tuition amounts for the Academic Year
            if (row.ResolvedAcademicYearId.HasValue && row.UploadedTuitionFee > 0m)
            {
                if (approvedPlanTuitionsByYear.TryGetValue(row.ResolvedAcademicYearId.Value, out var yearTuitions) && yearTuitions.Count > 0)
                {
                    if (yearTuitions.Contains(row.UploadedTuitionFee))
                    {
                        row.MatchedPlanTuitionFee = row.UploadedTuitionFee;
                        row.TuitionMatchesApprovedPlan = true;
                    }
                    else
                    {
                        row.MatchedPlanTuitionFee = yearTuitions.OrderBy(t => Math.Abs(t - row.UploadedTuitionFee)).First();
                        row.TuitionMatchesApprovedPlan = false;
                        row.Errors.Add($"Tuition Fee ₹{row.UploadedTuitionFee:0.00} does not match any approved Academic Fee Plan tuition amount for {row.AcademicYear} ({string.Join(", ", yearTuitions.OrderBy(t => t).Select(t => $"₹{t:0.00}"))}).");
                    }
                }
                else
                {
                    row.PlanNote = $"No published Academic Fee Plan found yet for {row.AcademicYear}; tuition will be verified during student admission.";
                }
            }

            if (!AllowedStatuses.Contains(row.VerificationStatus))
                row.Errors.Add($"Verification Status '{row.VerificationStatus}' must be VERIFIED, APPROVED, PENDING, or REJECTED.");

            // Duplicate check
            if (row.ResolvedAcademicYearId.HasValue && !string.IsNullOrWhiteSpace(row.HallTicketNo) && !string.IsNullOrWhiteSpace(row.EntranceExam))
            {
                var htKey = $"{row.ResolvedAcademicYearId.Value}:{NormalizeKey(row.EntranceExam)}:{NormalizeKey(row.HallTicketNo)}";
                if (existingHtKeys.Contains(htKey) || !seenHtKeys.Add(htKey))
                {
                    row.IsDuplicate = true;
                    row.Errors.Add($"Duplicate record for Hall Ticket '{row.HallTicketNo}' ({row.EntranceExam}) in {row.AcademicYear}.");
                }
            }

            if (row.ResolvedAcademicYearId.HasValue && !string.IsNullOrWhiteSpace(row.ReimbursementReferenceNo))
            {
                var refKey = $"{row.ResolvedAcademicYearId.Value}:{row.ReimbursementReferenceNo.Trim().ToUpperInvariant()}";
                if (existingRefKeys.Contains(refKey) || !seenRefKeys.Add(refKey))
                {
                    row.IsDuplicate = true;
                    row.Errors.Add($"Duplicate Reimbursement Reference Number '{row.ReimbursementReferenceNo}' in {row.AcademicYear}.");
                }
            }

            row.IsValid = row.Errors.Count == 0 && !row.IsDuplicate;
            row.Status = row.IsDuplicate ? "DUPLICATE" : row.IsValid ? "VALID" : "ERROR";
            rows.Add(row);
        }

        return rows;
    }

    private FeeReimbursementLookupResultDto BuildLookupResult(FeeReimbursementRecordDto rec, AcademicFeePlanDto? plan, long collegeId)
    {
        var planTotal = plan?.TotalAmount ?? rec.PlanTotalFee ?? 0m;
        var planTuition = plan != null ? ExtractTuitionAmount(plan) : (rec.PlanTuitionFee ?? 0m);
        var components = plan?.Components ?? new List<AcademicFeeComponent>();

        var isVerified = VerifiedStatuses.Contains(rec.VerificationStatus);
        var maxTuitionCap = planTuition > 0m ? planTuition : (planTotal > 0m ? planTotal : rec.UploadedTuitionFee);
        var effectiveApproved = isVerified
            ? Math.Min(rec.ApprovedReimbursementAmount, maxTuitionCap > 0m ? maxTuitionCap : rec.ApprovedReimbursementAmount)
            : 0m;

        var studentFunded = Math.Max(0m, planTotal - effectiveApproved);
        var pendingGovt = Math.Max(0m, effectiveApproved - rec.GovernmentReceivedAmount);

        bool tuitionMatches = plan == null || planTuition <= 0m || rec.UploadedTuitionFee == planTuition;
        string? warning = null;
        if (plan != null && !tuitionMatches)
            warning = $"Uploaded Tuition Fee (₹{rec.UploadedTuitionFee:N2}) differs from selected Fee Plan Tuition Fee (₹{planTuition:N2}). Approved reimbursement was capped cleanly within the plan limit.";

        string notice = rec.VerificationStatus.ToUpperInvariant() switch
        {
            "VERIFIED" or "APPROVED" when effectiveApproved > 0m =>
                $"Verified reimbursement of ₹{effectiveApproved:N2} applied ({rec.EntranceExam} · Ref: {rec.ReimbursementReferenceNo ?? "N/A"}).",
            "VERIFIED" or "APPROVED" =>
                $"Verified record found with ₹0.00 approved reimbursement (No reimbursement). Student pays full fee.",
            "REJECTED" =>
                $"Reimbursement record for {rec.HallTicketNo} is REJECTED. ₹0.00 reimbursement applied.",
            _ =>
                $"Reimbursement record for {rec.HallTicketNo} is {rec.VerificationStatus} (unverified). Approved amount (₹{rec.ApprovedReimbursementAmount:N2}) is NOT deducted until verified."
        };

        return new FeeReimbursementLookupResultDto
        {
            Matched = true,
            CollegeId = collegeId,
            AcademicYearId = rec.AcademicYearId,
            AcademicYearName = rec.AcademicYearName,
            Reimbursement = rec,
            FeePlanId = plan?.FeeStructureId,
            FeePlanName = plan?.Name,
            PlanTotalFee = planTotal,
            PlanTuitionFee = planTuition,
            TuitionFeeMatchesPlan = tuitionMatches,
            PlanValidationWarning = warning,
            ApprovedReimbursement = effectiveApproved,
            StudentFundedFee = studentFunded,
            GovernmentReceivedAmount = rec.GovernmentReceivedAmount,
            PendingGovernmentReimbursement = pendingGovt,
            VerificationNotice = notice,
            Components = components
        };
    }

    private static decimal ExtractTuitionAmount(AcademicFeePlanDto plan)
    {
        if (plan.Components == null || plan.Components.Count == 0)
            return plan.TotalAmount;

        var tuitionComps = plan.Components
            .Where(c => (!string.IsNullOrWhiteSpace(c.Code) && c.Code.Contains("TUITION", StringComparison.OrdinalIgnoreCase)) ||
                        (!string.IsNullOrWhiteSpace(c.Name) && c.Name.Contains("tuition", StringComparison.OrdinalIgnoreCase)))
            .Sum(c => c.Amount);
        return tuitionComps > 0m ? tuitionComps : plan.TotalAmount;
    }

    private static async Task<FeeReimbursementRecordDto?> FindMatchingReimbursementAsync(
        DbConnection conn, long collegeId, string hallTicketNo, string? entranceExam, long? academicYearId, DbTransaction? tx = null)
    {
        var normHt = NormalizeKey(hallTicketNo);
        var normExam = NormalizeKey(entranceExam);
        var candidates = (await conn.QueryAsync<FeeReimbursementRecordDto>("""
            SELECT r.reimbursement_id AS ReimbursementId, r.college_id AS CollegeId,
                   r.academic_year_id AS AcademicYearId,
                   COALESCE(ay.academic_year_name, r.academic_year_label) AS AcademicYearName,
                   r.student_name AS StudentName, r.hall_ticket_no AS HallTicketNo, r.entrance_exam AS EntranceExam,
                   r.uploaded_tuition_fee AS UploadedTuitionFee,
                   r.approved_reimbursement_amount AS ApprovedReimbursementAmount,
                   r.reimbursement_reference_no AS ReimbursementReferenceNo,
                   r.verification_status AS VerificationStatus,
                   r.admission_id AS AdmissionId, r.student_id AS StudentId, r.fee_structure_id AS FeeStructureId,
                   r.plan_total_fee AS PlanTotalFee, r.plan_tuition_fee AS PlanTuitionFee,
                   r.tuition_fee_matches_plan AS TuitionFeeMatchesPlan,
                   r.government_received_amount AS GovernmentReceivedAmount,
                   GREATEST(0, CASE WHEN UPPER(r.verification_status) IN ('VERIFIED','APPROVED') THEN r.approved_reimbursement_amount ELSE 0 END - r.government_received_amount) AS PendingGovernmentReimbursement,
                   r.government_receipt_ref AS GovernmentReceiptRef,
                   r.government_receipt_date AS GovernmentReceiptDate,
                   r.remarks AS Remarks,
                   COALESCE(r.updated_at, r.created_at) AS UpdatedAt
            FROM student_fee_reimbursements r
            LEFT JOIN academicyears ay ON ay.academic_year_id = r.academic_year_id
            WHERE r.college_id = @collegeId AND r.is_active = 1
              AND (@academicYearId IS NULL OR r.academic_year_id = @academicYearId)
            ORDER BY CASE WHEN UPPER(r.verification_status) IN ('VERIFIED','APPROVED') THEN 0 ELSE 1 END,
                     r.updated_at DESC, r.reimbursement_id DESC;
            """, new { collegeId, academicYearId }, tx)).AsList();

        var htMatches = candidates.Where(c => NormalizeKey(c.HallTicketNo) == normHt).ToList();
        if (htMatches.Count == 0) return null;
        if (!string.IsNullOrEmpty(normExam))
        {
            var examMatch = htMatches.FirstOrDefault(c => NormalizeKey(c.EntranceExam) == normExam);
            if (examMatch != null) return examMatch;
        }
        return htMatches.FirstOrDefault();
    }

    private async Task<FeeReimbursementRecordDto> GetOwnedRecordAsync(
        MySqlConnection conn, long reimbursementId, long? collegeId, string action, DbTransaction? tx = null)
    {
        var row = await GetRecordDtoByIdAsync(conn, reimbursementId, null, tx);
        var scoped = CollegeDataScope.Resolve(Http, collegeId is > 0 ? collegeId : row.CollegeId, required: true)!.Value;
        if (scoped != row.CollegeId)
            throw new ContractException(403, "CROSS_COLLEGE_ACCESS", "Cross-college access is not permitted.");
        await access.AuthorizeAsync(conn, scoped, "fees", action, transaction: tx);
        return row;
    }

    private static async Task<FeeReimbursementRecordDto> GetRecordDtoByIdAsync(
        MySqlConnection conn, long reimbursementId, long? collegeId, DbTransaction? tx = null)
    {
        var row = await conn.QuerySingleOrDefaultAsync<FeeReimbursementRecordDto>("""
            SELECT r.reimbursement_id AS ReimbursementId, r.college_id AS CollegeId,
                   r.academic_year_id AS AcademicYearId,
                   COALESCE(ay.academic_year_name, r.academic_year_label) AS AcademicYearName,
                   r.student_name AS StudentName, r.hall_ticket_no AS HallTicketNo, r.entrance_exam AS EntranceExam,
                   r.uploaded_tuition_fee AS UploadedTuitionFee,
                   r.approved_reimbursement_amount AS ApprovedReimbursementAmount,
                   r.reimbursement_reference_no AS ReimbursementReferenceNo,
                   r.verification_status AS VerificationStatus,
                   r.admission_id AS AdmissionId, r.student_id AS StudentId, r.fee_structure_id AS FeeStructureId,
                   r.plan_total_fee AS PlanTotalFee, r.plan_tuition_fee AS PlanTuitionFee,
                   r.tuition_fee_matches_plan AS TuitionFeeMatchesPlan,
                   r.government_received_amount AS GovernmentReceivedAmount,
                   GREATEST(0, CASE WHEN UPPER(r.verification_status) IN ('VERIFIED','APPROVED') THEN r.approved_reimbursement_amount ELSE 0 END - r.government_received_amount) AS PendingGovernmentReimbursement,
                   r.government_receipt_ref AS GovernmentReceiptRef,
                   r.government_receipt_date AS GovernmentReceiptDate,
                   r.remarks AS Remarks,
                   COALESCE(r.updated_at, r.created_at) AS UpdatedAt
            FROM student_fee_reimbursements r
            LEFT JOIN academicyears ay ON ay.academic_year_id = r.academic_year_id
            WHERE r.reimbursement_id = @reimbursementId AND r.is_active = 1
              AND (@collegeId IS NULL OR r.college_id = @collegeId);
            """, new { reimbursementId, collegeId }, tx);
        return row ?? throw new ContractException(404, "REIMBURSEMENT_NOT_FOUND", "Fee reimbursement record not found.");
    }

    private async Task<bool> HasPermAsync(MySqlConnection conn, long collegeId, string module, string action)
    {
        try { await access.AuthorizeAsync(conn, collegeId, module, action); return true; }
        catch { return false; }
    }

    private static async Task EnsureTableAsync(MySqlConnection conn)
    {
        if (!await TableExistsAsync(conn, "student_fee_reimbursements"))
            throw new ContractException(503, "MIGRATION_REQUIRED",
                "Database table 'student_fee_reimbursements' is missing. Apply simple_student_fee_reimbursement_migration.sql first.");
    }

    private static Task<bool> TableExistsAsync(DbConnection conn, string tableName, DbTransaction? tx = null) =>
        conn.ExecuteScalarAsync<bool>(
            "SELECT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=@tableName);",
            new { tableName }, tx);

    private static (long AcademicYearId, string AcademicYearName) MatchAcademicYear(
        List<(long AcademicYearId, string AcademicYearName)> years, string rawYear)
    {
        var key = NormalizeKey(rawYear);
        var exact = years.FirstOrDefault(y => NormalizeKey(y.AcademicYearName) == key);
        if (exact.AcademicYearId > 0 || key.Length is not (6 or 8)) return exact;

        var candidates = years.Where(y =>
        {
            var yKey = NormalizeKey(y.AcademicYearName);
            if (key.Length == 6 && yKey.Length == 8)
                return yKey[..4] == key[..4] && yKey[6..] == key[4..];
            if (key.Length == 8 && yKey.Length == 6)
                return key[..4] == yKey[..4] && key[6..] == yKey[4..];
            return false;
        }).ToList();
        return candidates.Count == 1 ? candidates[0] : default;
    }

    private static decimal ParseMoney(string? raw, string label, List<string> errors)
    {
        if (string.IsNullOrWhiteSpace(raw)) return 0m;
        var cleaned = raw.Replace(",", "")
            .Replace("₹", "")
            .Replace("INR", "", StringComparison.OrdinalIgnoreCase)
            .Replace("Rs.", "", StringComparison.OrdinalIgnoreCase)
            .Replace("Rs", "", StringComparison.OrdinalIgnoreCase)
            .Trim();
        if (string.IsNullOrEmpty(cleaned)) return 0m;
        if (!decimal.TryParse(cleaned, NumberStyles.Number, CultureInfo.InvariantCulture, out var val)
            || val < 0 || val > 9999999999.99m || decimal.Round(val, 2) != val)
        {
            errors.Add($"{label} must be a non-negative amount with at most two decimal places.");
            return 0m;
        }
        return val;
    }

    private static string NormalizeKey(string? value) =>
        new string((value ?? "").Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();

    private static string SanitizeToken(string? raw, string fallback)
    {
        if (string.IsNullOrWhiteSpace(raw)) return fallback;
        var invalid = Path.GetInvalidFileNameChars();
        var cleaned = new string(raw.Trim().Select(ch => invalid.Contains(ch) || char.IsWhiteSpace(ch) ? '_' : ch).ToArray()).Trim('_');
        return string.IsNullOrWhiteSpace(cleaned) ? fallback : cleaned;
    }

    private sealed class CollegeLookup
    {
        public long CollegeId { get; set; }
        public string? CollegeCode { get; set; }
        public string CollegeName { get; set; } = "";
    }

    private sealed class StudentSummaryRaw
    {
        public long StudentId { get; set; }
        public long? AdmissionId { get; set; }
        public string? StudentCode { get; set; }
        public string? AdmissionNo { get; set; }
        public string? ApplicationNo { get; set; }
        public decimal AssignedTotal { get; set; }
        public int AssignmentCount { get; set; }
        public decimal StudentPaidTotal { get; set; }
    }
}
