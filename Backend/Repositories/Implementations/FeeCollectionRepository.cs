using System.Data;
using BTech.Data;
using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using Dapper;
using Microsoft.EntityFrameworkCore;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class FeeCollectionRepository : IFeeCollectionRepository
{
    private readonly ApplicationDbContext _context;
    private readonly ILogger<FeeCollectionRepository> _logger;
    public FeeCollectionRepository(ApplicationDbContext context,ILogger<FeeCollectionRepository> logger){_context=context;_logger=logger;}

    private async Task<T> Db<T>(Func<IDbConnection,Task<T>> action)
    {
        var cn=_context.Database.GetDbConnection();
        var close=cn.State!=ConnectionState.Open;
        if(close) await cn.OpenAsync();
        try{return await action(cn);}
        catch(MySqlException ex) when(ex.SqlState=="45000")
        { _logger.LogWarning("Fee database validation rejected operation. Reason={Reason}", ex.Message); throw new ArgumentException(ex.Message,ex); }
        catch(MySqlException ex) when(ex.Number==1062)
        { _logger.LogWarning("Duplicate fee payment reference or receipt rejected. Code={Code}", ex.Number); throw new InvalidOperationException("Payment reference or receipt already exists. Check payment history before retrying.",ex); }
        catch(Exception ex)
        { _logger.LogError(ex,"Fee database operation failed."); throw; }
        finally{if(close) await cn.CloseAsync();}
    }

    public Task<FeeDashboardDto> GetDashboardAsync(FeeDashboardQuery q,long? c,bool s)=>Db(async cn=>{
        using var m=await cn.QueryMultipleAsync("sp_fc_dashboard",new{
            p_college_id=c,p_super_admin=s?1:0,p_academic_year_id=q.AcademicYearId,p_course_id=q.CourseId,
            p_branch_id=q.BranchId,p_semester_id=q.SemesterId,p_from_date=q.FromDate,p_to_date=q.ToDate
        },commandType:CommandType.StoredProcedure);
        var d=await m.ReadFirstAsync<FeeDashboardDto>();
        d.CollectionTrend=(await m.ReadAsync<FeeCollectionTrendDto>()).AsList();
        d.ByCategory=(await m.ReadAsync<FeeCategoryCollectionDto>()).AsList();
        d.ByPaymentMode=(await m.ReadAsync<PaymentModeSummaryDto>()).AsList();
        return d;
    });

    public Task<PagedResult<FeePendingItemDto>> GetPendingAsync(FeePendingQuery q,long? c,bool s)=>Db(async cn=>{
        var p=new DynamicParameters(new{
            p_college_id=c,p_super_admin=s?1:0,p_student_id=q.StudentId,p_academic_year_id=q.AcademicYearId,
            p_course_id=q.CourseId,p_branch_id=q.BranchId,p_semester_id=q.SemesterId,p_overdue_only=q.OverdueOnly?1:0,
            p_search=q.Search,p_due_from=q.DueFrom,p_due_to=q.DueTo,p_offset=(q.Page-1)*q.PageSize,p_limit=q.PageSize
        });
        using var m=await cn.QueryMultipleAsync("sp_fc_pending",p,commandType:CommandType.StoredProcedure);
        var items=(await m.ReadAsync<FeePendingItemDto>()).AsList(); var total=await m.ReadFirstAsync<long>();
        return new PagedResult<FeePendingItemDto>{Items=items,Page=q.Page,PageSize=q.PageSize,TotalCount=total};
    });

    public Task<FeePaymentDto> CreatePaymentAsync(FeePaymentCreateRequest r,long actor,long? c,bool s)=>Db(async cn=>{
        await ValidateStudentFundedBalanceAsync(cn, r, c, s);
        using var m=await cn.QueryMultipleAsync("sp_fc_payment_create_validated",new{
            p_student_fee_id=r.StudentFeeId,p_fee_amount=r.FeeAmount,p_fine_amount=r.FineAmount,p_fine_id=r.FineId,
            p_payment_mode=r.PaymentMode,p_transaction_reference=r.TransactionReference,p_remarks=r.Remarks,
            p_payment_date=r.PaymentDate,p_actor_id=actor,p_college_id=c,p_super_admin=s?1:0
        },commandType:CommandType.StoredProcedure);
        return await m.ReadFirstAsync<FeePaymentDto>();
    });

    private static async Task ValidateStudentFundedBalanceAsync(IDbConnection cn, FeePaymentCreateRequest r, long? collegeId, bool superAdmin)
    {
        var target = await cn.QuerySingleOrDefaultAsync<(long StudentId, long CollegeId, long? AdmissionId)>("""
            SELECT s.student_id AS StudentId, s.college_id AS CollegeId, s.admission_id AS AdmissionId
            FROM student_fees sf
            JOIN fee_assignments fa ON fa.fee_assignment_id = sf.fee_assignment_id
            JOIN students s ON s.student_id = fa.student_id
            WHERE sf.student_fee_id = @studentFeeId
              AND sf.status = 'ACTIVE'
              AND fa.status = 'ACTIVE'
              AND (@superAdmin = 1 OR @collegeId IS NULL OR s.college_id = @collegeId)
            LIMIT 1
            """, new { studentFeeId = r.StudentFeeId, collegeId, superAdmin = superAdmin ? 1 : 0 });

        if (target.StudentId <= 0) return;

        var hasReimbTable = await cn.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM information_schema.tables
            WHERE table_schema = DATABASE() AND table_name = 'student_fee_reimbursements'
            """);
        if (hasReimbTable == 0) return;

        var approvedReimb = await cn.QueryFirstOrDefaultAsync<decimal?>("""
            SELECT approved_reimbursement_amount
            FROM student_fee_reimbursements
            WHERE college_id = @collegeId
              AND is_active = 1
              AND UPPER(verification_status) IN ('VERIFIED', 'APPROVED')
              AND (student_id = @studentId OR (@admissionId IS NOT NULL AND admission_id = @admissionId))
            ORDER BY reimbursement_id DESC
            LIMIT 1
            """, new { collegeId = target.CollegeId, studentId = target.StudentId, admissionId = target.AdmissionId });

        if (!approvedReimb.HasValue || approvedReimb.Value <= 0m) return;

        var assignedTotal = await cn.ExecuteScalarAsync<decimal>("""
            SELECT COALESCE(SUM(assigned_amount - concession_amount), 0)
            FROM fee_assignments
            WHERE student_id = @studentId AND status = 'ACTIVE'
            """, new { studentId = target.StudentId });

        var studentPaidTotal = await cn.ExecuteScalarAsync<decimal>("""
            SELECT COALESCE(SUM(fp.fee_amount), 0)
            FROM fee_payments fp
            JOIN student_fees sf ON sf.student_fee_id = fp.student_fee_id
            JOIN fee_assignments fa ON fa.fee_assignment_id = sf.fee_assignment_id
            WHERE fa.student_id = @studentId AND fa.status = 'ACTIVE'
            """, new { studentId = target.StudentId });

        var effectiveReimb = Math.Min(assignedTotal, approvedReimb.Value);
        var studentFundedRemaining = Math.Max(0m, assignedTotal - effectiveReimb - studentPaidTotal);
        if (r.FeeAmount > studentFundedRemaining)
            throw new ArgumentException($"Fee payment exceeds the student-funded outstanding balance of {studentFundedRemaining:0.00}.");
    }

    public Task<PagedResult<FeeHistoryItemDto>> GetHistoryAsync(FeeHistoryQuery q,long? c,bool s)=>Db(async cn=>{
        using var m=await cn.QueryMultipleAsync("sp_fc_history",new{
            p_college_id=c,p_super_admin=s?1:0,p_student_id=q.StudentId,p_payment_id=q.PaymentId,p_search=q.Search,
            p_payment_mode=q.PaymentMode,p_from_date=q.FromDate,p_to_date=q.ToDate,p_offset=(q.Page-1)*q.PageSize,p_limit=q.PageSize
        },commandType:CommandType.StoredProcedure);
        var items=(await m.ReadAsync<FeeHistoryItemDto>()).AsList(); var total=await m.ReadFirstAsync<long>();
        return new PagedResult<FeeHistoryItemDto>{Items=items,Page=q.Page,PageSize=q.PageSize,TotalCount=total};
    });

    public Task<PagedResult<FeeFineDto>> GetFinesAsync(FeeFineQuery q,long? c,bool s)=>Db(async cn=>{
        using var m=await cn.QueryMultipleAsync("sp_fc_fines",new{
            p_college_id=c,p_super_admin=s?1:0,p_student_id=q.StudentId,p_student_fee_id=q.StudentFeeId,p_status=q.Status,
            p_pending_only=q.PendingOnly?1:0,p_offset=(q.Page-1)*q.PageSize,p_limit=q.PageSize
        },commandType:CommandType.StoredProcedure);
        var items=(await m.ReadAsync<FeeFineDto>()).AsList(); var total=await m.ReadFirstAsync<long>();
        return new PagedResult<FeeFineDto>{Items=items,Page=q.Page,PageSize=q.PageSize,TotalCount=total};
    });

    public Task<FeeFineDto> CreateFineAsync(FineCreateRequest r,long actor,long? c,bool s)=>Db(async cn=>{
        return await cn.QueryFirstAsync<FeeFineDto>("sp_fc_fine_create_validated",new{
            p_student_fee_id=r.StudentFeeId,p_fine_type=r.FineType,p_reason=r.Reason,p_amount=r.Amount,
            p_assessed_on=r.AssessedOn,p_actor_id=actor,p_college_id=c,p_super_admin=s?1:0
        },commandType:CommandType.StoredProcedure);
    });

    public Task<FeeFineDto> WaiveFineAsync(long id,FineWaiveRequest r,long actor,long? c,bool s)=>Db(async cn=>{
        return await cn.QueryFirstAsync<FeeFineDto>("sp_fc_fine_waive_validated",new{
            p_fine_id=id,p_waived_amount=r.WaivedAmount,p_reason=r.Reason,p_actor_id=actor,p_college_id=c,p_super_admin=s?1:0
        },commandType:CommandType.StoredProcedure);
    });

    public Task<FeeReceiptDto?> GetReceiptAsync(long id,long? c,bool s)=>Db(cn=>cn.QueryFirstOrDefaultAsync<FeeReceiptDto>("sp_fc_receipt_get_validated",new{p_receipt_id=id,p_payment_id=(long?)null,p_college_id=c,p_super_admin=s?1:0},commandType:CommandType.StoredProcedure));
    public Task<FeeReceiptDto?> GetReceiptByPaymentAsync(long id,long? c,bool s)=>Db(cn=>cn.QueryFirstOrDefaultAsync<FeeReceiptDto>("sp_fc_receipt_get_validated",new{p_receipt_id=(long?)null,p_payment_id=id,p_college_id=c,p_super_admin=s?1:0},commandType:CommandType.StoredProcedure));

    public const string ActiveCourseDepartmentsSql = """
        SELECT
            d.department_id AS DepartmentId,
            d.department_code AS DepartmentCode,
            d.department_name AS DepartmentName
        FROM departments d
        WHERE d.college_id = @CollegeId
          AND d.status = 1
          AND d.deleted_at IS NULL
          AND (
              UPPER(COALESCE(d.department_type, 'COURSE')) = 'COURSE'
              OR EXISTS (
                  SELECT 1 FROM branches b2
                  WHERE b2.department_id = d.department_id
                    AND b2.status = 1
                    AND b2.deleted_at IS NULL
              )
          )
          AND (@DepartmentId IS NULL OR d.department_id = @DepartmentId)
        ORDER BY d.department_name, d.department_code;
        """;

    public const string ActiveCourseBranchesSql = """
        SELECT
            b.branch_id AS BranchId,
            COALESCE(b.department_id, c.department_id) AS DepartmentId,
            b.course_id AS CourseId,
            b.branch_code AS BranchCode,
            b.branch_name AS BranchName,
            b.short_name AS ShortName,
            b.intake_capacity AS IntakeCapacity,
            c.course_code AS CourseCode,
            c.course_name AS CourseName,
            c.course_type AS CourseType
        FROM branches b
        INNER JOIN courses c
            ON c.course_id = b.course_id
           AND (c.college_id IS NULL OR c.college_id = @CollegeId)
           AND c.status = 1
           AND c.deleted_at IS NULL
        INNER JOIN departments d
            ON d.department_id = COALESCE(b.department_id, c.department_id)
           AND d.college_id = @CollegeId
           AND d.status = 1
           AND d.deleted_at IS NULL
        WHERE b.status = 1
          AND b.deleted_at IS NULL
          AND (@DepartmentId IS NULL OR d.department_id = @DepartmentId)
          AND (@CourseId IS NULL OR b.course_id = @CourseId)
          AND (@BranchId IS NULL OR b.branch_id = @BranchId)
        ORDER BY d.department_name, c.course_type, c.course_name, b.branch_name, b.branch_code;
        """;

    public const string ApprovedEnrolledAdmissionCountsSql = """
        SELECT
            COALESCE(b.department_id, c.department_id, sa.AcademicDepartmentId) AS DepartmentId,
            COALESCE(s.course_id, b.course_id, sa.AcademicCourseId) AS CourseId,
            COALESCE(s.branch_id, sa.AcademicBranchId) AS BranchId,
            NULLIF(TRIM(sa.AdmissionQuota), '') AS AdmissionQuota,
            COUNT(DISTINCT s.student_id) AS StudentCount
        FROM students s
        INNER JOIN studentadmissions sa
            ON sa.AdmissionId = s.admission_id
           AND sa.IsDeleted = 0
           AND sa.IsActive = 1
           AND sa.IsRejected = 0
           AND sa.CancelledAt IS NULL
           AND sa.WithdrawnAt IS NULL
           AND UPPER(TRIM(COALESCE(sa.AdmissionStatus, ''))) IN ('APPROVED', 'ADMITTED')
        LEFT JOIN branches b
            ON b.branch_id = COALESCE(s.branch_id, sa.AcademicBranchId)
           AND b.deleted_at IS NULL
        LEFT JOIN courses c
            ON c.course_id = COALESCE(s.course_id, b.course_id, sa.AcademicCourseId)
           AND c.deleted_at IS NULL
        WHERE s.deleted_at IS NULL
          AND s.status = 1
          AND COALESCE(s.college_id, sa.AcademicCollegeId) = @CollegeId
          AND (@AcademicYearId IS NULL OR COALESCE(s.academic_year_id, sa.AcademicYearId) = @AcademicYearId)
          AND COALESCE(b.department_id, c.department_id, sa.AcademicDepartmentId) IS NOT NULL
          AND (@DepartmentId IS NULL OR COALESCE(b.department_id, c.department_id, sa.AcademicDepartmentId) = @DepartmentId)
          AND (@CourseId IS NULL OR COALESCE(s.course_id, b.course_id, sa.AcademicCourseId) = @CourseId)
          AND (@BranchId IS NULL OR COALESCE(s.branch_id, sa.AcademicBranchId) = @BranchId)
        GROUP BY
            COALESCE(b.department_id, c.department_id, sa.AcademicDepartmentId),
            COALESCE(s.course_id, b.course_id, sa.AcademicCourseId),
            COALESCE(s.branch_id, sa.AcademicBranchId),
            NULLIF(TRIM(sa.AdmissionQuota), '');
        """;

    public const string ValidateDepartmentScopeSql = """
        SELECT COUNT(*)
        FROM departments
        WHERE department_id = @DepartmentId
          AND college_id = @CollegeId
          AND status = 1
          AND deleted_at IS NULL;
        """;

    public const string ValidateBranchScopeSql = """
        SELECT
            b.branch_id AS BranchId,
            b.course_id AS CourseId,
            d.department_id AS DepartmentId
        FROM branches b
        INNER JOIN courses c
            ON c.course_id = b.course_id
           AND c.college_id = @CollegeId
           AND c.status = 1
           AND c.deleted_at IS NULL
        INNER JOIN departments d
            ON d.department_id = COALESCE(b.department_id, c.department_id)
           AND d.department_id = @DepartmentId
           AND d.college_id = @CollegeId
           AND d.status = 1
           AND d.deleted_at IS NULL
        WHERE b.branch_id = @BranchId
          AND b.status = 1
          AND b.deleted_at IS NULL
          AND (b.department_id IS NULL OR c.department_id IS NULL OR b.department_id = c.department_id)
        LIMIT 1;
        """;

    public const string ValidateCourseScopeSql = """
        SELECT COUNT(*)
        FROM courses c
        WHERE c.course_id = @CourseId
          AND c.college_id = @CollegeId
          AND c.status = 1
          AND c.deleted_at IS NULL
          AND (
              c.department_id = @DepartmentId
              OR EXISTS (
                  SELECT 1 FROM branches b
                  INNER JOIN departments d
                      ON d.department_id = b.department_id
                     AND d.college_id = @CollegeId
                     AND d.status = 1
                     AND d.deleted_at IS NULL
                  WHERE b.course_id = c.course_id
                    AND b.department_id = @DepartmentId
                    AND b.status = 1
                    AND b.deleted_at IS NULL
              )
          );
        """;

    public const string ValidateAcademicYearScopeSql = """
        SELECT COUNT(*)
        FROM academicyears
        WHERE academic_year_id = @AcademicYearId
          AND college_id = @CollegeId
          AND deleted_at IS NULL;
        """;

    public const string UpdateBranchIntakeSql = """
        UPDATE branches b
        INNER JOIN courses c
            ON c.course_id = b.course_id
           AND c.college_id = @CollegeId
           AND c.status = 1
           AND c.deleted_at IS NULL
        INNER JOIN departments d
            ON d.department_id = COALESCE(b.department_id, c.department_id)
           AND d.department_id = @DepartmentId
           AND d.college_id = @CollegeId
           AND d.status = 1
           AND d.deleted_at IS NULL
        SET b.intake_capacity = @IntakeCapacity,
            b.updated_by = @ActorId,
            b.updated_at = CURRENT_TIMESTAMP
        WHERE b.branch_id = @BranchId
          AND b.course_id = @CourseId
          AND b.status = 1
          AND b.deleted_at IS NULL
          AND (b.department_id IS NULL OR c.department_id IS NULL OR b.department_id = c.department_id);
        """;

    public Task<ManagementQuotaDashboardDto> GetManagementQuotaDashboardAsync(long collegeId, ManagementQuotaSeatQuery query) => Db(async cn =>
    {
        string? academicYearName = null;
        if (query.AcademicYearId.HasValue)
        {
            academicYearName = await cn.QueryFirstOrDefaultAsync<string?>(
                """
                SELECT academic_year_name
                FROM academicyears
                WHERE academic_year_id = @AcademicYearId
                  AND deleted_at IS NULL
                  AND (college_id IS NULL OR college_id = @CollegeId)
                LIMIT 1;
                """,
                new { query.AcademicYearId, CollegeId = collegeId });

            if (string.IsNullOrWhiteSpace(academicYearName))
                throw new ArgumentException("Selected academic year was not found for this college.");
        }

        var departments = (await cn.QueryAsync<BTech.Services.Fees.SeatQuotaMatrixRules.DepartmentSourceRow>(
            ActiveCourseDepartmentsSql,
            new { CollegeId = collegeId, query.DepartmentId })).AsList();

        var branches = (await cn.QueryAsync<BTech.Services.Fees.SeatQuotaMatrixRules.BranchSourceRow>(
            ActiveCourseBranchesSql,
            new { CollegeId = collegeId, query.DepartmentId, query.CourseId, query.BranchId })).AsList();

        var tables = (await cn.QueryAsync<string>(
            """
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = DATABASE()
              AND table_name IN ('department_quota_seat_matrix', 'department_quota_configs');
            """)).ToHashSet(StringComparer.OrdinalIgnoreCase);

        var configs = new List<BTech.Services.Fees.SeatQuotaMatrixRules.QuotaConfigSourceRow>();
        var matrixScopesPresent = new HashSet<(long DepartmentId, long CourseId, long BranchId, long AcademicYearId)>();

        if (tables.Contains("department_quota_seat_matrix"))
        {
            var matrixRows = (await cn.QueryAsync<BTech.Services.Fees.SeatQuotaMatrixRules.QuotaConfigSourceRow>(
                """
                SELECT
                    department_id AS DepartmentId,
                    course_id AS CourseId,
                    branch_id AS BranchId,
                    academic_year_id AS AcademicYearId,
                    quota_code AS QuotaCode,
                    quota_label AS QuotaLabel,
                    quota_percentage AS QuotaPercentage,
                    display_order AS DisplayOrder,
                    is_active AS IsActive
                FROM department_quota_seat_matrix
                WHERE college_id = @CollegeId
                  AND (@DepartmentId IS NULL OR department_id = @DepartmentId)
                  AND (
                      (@AcademicYearId IS NOT NULL AND academic_year_id IN (@AcademicYearId, 0))
                      OR (@AcademicYearId IS NULL AND academic_year_id = 0)
                  )
                ORDER BY display_order, quota_label;
                """,
                new { CollegeId = collegeId, query.DepartmentId, query.AcademicYearId })).AsList();

            foreach (var row in matrixRows)
            {
                matrixScopesPresent.Add((row.DepartmentId, row.CourseId, row.BranchId, row.AcademicYearId));
                if (row.IsActive)
                    configs.Add(row);
            }
        }

        if (tables.Contains("department_quota_configs"))
        {
            var legacyRows = await cn.QueryAsync<DepartmentQuotaConfigRow>(
                """
                SELECT
                    department_id AS DepartmentId,
                    academic_year_id AS AcademicYearId,
                    management_quota_percentage AS ManagementQuotaPercentage,
                    updated_at AS UpdatedAt
                FROM department_quota_configs
                WHERE college_id = @CollegeId
                  AND (@DepartmentId IS NULL OR department_id = @DepartmentId)
                  AND (
                      (@AcademicYearId IS NOT NULL AND academic_year_id IN (@AcademicYearId, 0))
                      OR (@AcademicYearId IS NULL AND academic_year_id = 0)
                  );
                """,
                new { CollegeId = collegeId, query.DepartmentId, query.AcademicYearId });

            foreach (var legacy in legacyRows)
            {
                if (matrixScopesPresent.Contains((legacy.DepartmentId, 0L, 0L, legacy.AcademicYearId)))
                    continue;

                configs.Add(new BTech.Services.Fees.SeatQuotaMatrixRules.QuotaConfigSourceRow
                {
                    DepartmentId = legacy.DepartmentId,
                    CourseId = 0,
                    BranchId = 0,
                    AcademicYearId = legacy.AcademicYearId,
                    QuotaCode = BTech.Services.Fees.SeatQuotaMatrixRules.ManagementCode,
                    QuotaLabel = "Management",
                    QuotaPercentage = legacy.ManagementQuotaPercentage,
                    DisplayOrder = 20,
                    IsActive = true
                });
            }
        }

        var admissionCounts = (await cn.QueryAsync<BTech.Services.Fees.SeatQuotaMatrixRules.AdmissionQuotaCountRow>(
            ApprovedEnrolledAdmissionCountsSql,
            new { CollegeId = collegeId, query.AcademicYearId, query.DepartmentId, query.CourseId, query.BranchId })).AsList();

        return BTech.Services.Fees.SeatQuotaMatrixRules.BuildDashboard(
            collegeId,
            query.AcademicYearId,
            academicYearName,
            departments,
            branches,
            configs,
            admissionCounts);
    });

    public Task<ManagementQuotaDashboardDto> UpsertManagementQuotaConfigAsync(
        long collegeId, UpdateManagementQuotaConfigRequest request, long actorId) => Db(async cn =>
    {
        var (scopeCourseId, scopeBranchId, scopeYearId) = await ValidateQuotaScopeAsync(
            cn,
            collegeId,
            request.DepartmentId,
            request.CourseId ?? 0L,
            request.BranchId ?? 0L,
            request.AcademicYearId ?? 0L);

        var tables = await GetQuotaTablesAsync(cn);

        using var tx = cn.BeginTransaction();

        if (request.IntakeCapacity.HasValue)
        {
            if (scopeBranchId <= 0)
                throw new ArgumentException("Select a branch to configure Total Intake.");

            var updatedBranches = await cn.ExecuteAsync(
                UpdateBranchIntakeSql,
                new
                {
                    CollegeId = collegeId,
                    DepartmentId = request.DepartmentId,
                    CourseId = scopeCourseId,
                    IntakeCapacity = request.IntakeCapacity.Value,
                    ActorId = actorId,
                    BranchId = scopeBranchId
                },
                tx);

            if (updatedBranches == 0)
                throw new ArgumentException("Selected branch was not found or is inactive.");
        }

        if (request.ManagementQuotaPercentage.HasValue)
        {
            var roundedPercentage = decimal.Round(request.ManagementQuotaPercentage.Value, 2, MidpointRounding.AwayFromZero);
            var storageTarget = ResolveConfigStorageTarget(
                tables.Contains("department_quota_seat_matrix"),
                tables.Contains("department_quota_configs"),
                scopeCourseId,
                scopeBranchId);

            if (storageTarget == QuotaStorageTarget.MultiQuotaSeatMatrix)
            {
                var otherActiveTotal = await cn.ExecuteScalarAsync<decimal>(
                    """
                    SELECT COALESCE(SUM(quota_percentage), 0)
                    FROM department_quota_seat_matrix
                    WHERE college_id = @CollegeId
                      AND department_id = @DepartmentId
                      AND course_id = @CourseId
                      AND branch_id = @BranchId
                      AND academic_year_id = @AcademicYearId
                      AND is_active = 1
                      AND quota_code <> 'MANAGEMENT';
                    """,
                    new
                    {
                        CollegeId = collegeId,
                        request.DepartmentId,
                        CourseId = scopeCourseId,
                        BranchId = scopeBranchId,
                        AcademicYearId = scopeYearId
                    },
                    tx);

                if (otherActiveTotal + roundedPercentage > 100.00m)
                    throw new ArgumentException($"Combined active quota percentage cannot exceed 100%. Other configured quotas already use {otherActiveTotal:0.##}%.");

                await cn.ExecuteAsync(
                    """
                    INSERT INTO department_quota_seat_matrix
                        (college_id, department_id, course_id, branch_id, academic_year_id, quota_code, quota_label, quota_percentage, display_order, is_active, updated_by)
                    VALUES
                        (@CollegeId, @DepartmentId, @CourseId, @BranchId, @AcademicYearId, 'MANAGEMENT', 'Management', @Percentage, 20, 1, @ActorId)
                    ON DUPLICATE KEY UPDATE
                        quota_label = 'Management',
                        quota_percentage = VALUES(quota_percentage),
                        display_order = 20,
                        is_active = 1,
                        updated_by = VALUES(updated_by),
                        updated_at = CURRENT_TIMESTAMP;
                    """,
                    new
                    {
                        CollegeId = collegeId,
                        request.DepartmentId,
                        CourseId = scopeCourseId,
                        BranchId = scopeBranchId,
                        AcademicYearId = scopeYearId,
                        Percentage = roundedPercentage,
                        ActorId = actorId
                    },
                    tx);

                if (scopeCourseId == 0 && scopeBranchId == 0 && tables.Contains("department_quota_configs"))
                {
                    await UpsertLegacyConfigRowAsync(cn, tx, collegeId, request.DepartmentId, scopeYearId, roundedPercentage, actorId);
                }
            }
            else
            {
                await UpsertLegacyConfigRowAsync(cn, tx, collegeId, request.DepartmentId, scopeYearId, roundedPercentage, actorId);
            }
        }

        tx.Commit();

        return await GetManagementQuotaDashboardAsync(collegeId, new ManagementQuotaSeatQuery
        {
            AcademicYearId = scopeYearId > 0 ? scopeYearId : null
        });
    });

    public Task<ManagementQuotaDashboardDto> UpsertMultiQuotaMatrixAsync(
        long collegeId, UpdateMultiQuotaMatrixRequest request, long actorId) => Db(async cn =>
    {
        var validated = BTech.Services.Fees.SeatQuotaMatrixRules.ValidateMatrixEntries(request.Quotas);
        var (scopeCourseId, scopeBranchId, scopeYearId) = await ValidateQuotaScopeAsync(
            cn,
            collegeId,
            request.DepartmentId,
            request.CourseId ?? 0L,
            request.BranchId ?? 0L,
            request.AcademicYearId ?? 0L);

        var tables = await GetQuotaTablesAsync(cn);
        if (!tables.Contains("department_quota_seat_matrix"))
            throw new InvalidOperationException("Multi-quota matrix table does not exist. Apply migration 20261228_DepartmentMultiQuotaSeatMatrix.sql before saving multi-quota configurations.");

        using var tx = cn.BeginTransaction();

        await cn.ExecuteAsync(
            """
            UPDATE department_quota_seat_matrix
            SET is_active = 0,
                updated_by = @ActorId,
                updated_at = CURRENT_TIMESTAMP
            WHERE college_id = @CollegeId
              AND department_id = @DepartmentId
              AND course_id = @CourseId
              AND branch_id = @BranchId
              AND academic_year_id = @AcademicYearId;
            """,
            new
            {
                CollegeId = collegeId,
                request.DepartmentId,
                CourseId = scopeCourseId,
                BranchId = scopeBranchId,
                AcademicYearId = scopeYearId,
                ActorId = actorId
            },
            tx);

        foreach (var item in validated)
        {
            await cn.ExecuteAsync(
                """
                INSERT INTO department_quota_seat_matrix
                    (college_id, department_id, course_id, branch_id, academic_year_id, quota_code, quota_label, quota_percentage, display_order, is_active, updated_by)
                VALUES
                    (@CollegeId, @DepartmentId, @CourseId, @BranchId, @AcademicYearId, @QuotaCode, @QuotaLabel, @QuotaPercentage, @DisplayOrder, @IsActive, @ActorId)
                ON DUPLICATE KEY UPDATE
                    quota_label = VALUES(quota_label),
                    quota_percentage = VALUES(quota_percentage),
                    display_order = VALUES(display_order),
                    is_active = VALUES(is_active),
                    updated_by = VALUES(updated_by),
                    updated_at = CURRENT_TIMESTAMP;
                """,
                new
                {
                    CollegeId = collegeId,
                    request.DepartmentId,
                    CourseId = scopeCourseId,
                    BranchId = scopeBranchId,
                    AcademicYearId = scopeYearId,
                    item.QuotaCode,
                    item.QuotaLabel,
                    item.QuotaPercentage,
                    item.DisplayOrder,
                    IsActive = item.IsActive ? 1 : 0,
                    ActorId = actorId
                },
                tx);
        }

        var persistedActiveSum = await cn.ExecuteScalarAsync<decimal>(
            """
            SELECT COALESCE(SUM(quota_percentage), 0)
            FROM department_quota_seat_matrix
            WHERE college_id = @CollegeId
              AND department_id = @DepartmentId
              AND course_id = @CourseId
              AND branch_id = @BranchId
              AND academic_year_id = @AcademicYearId
              AND is_active = 1;
            """,
            new
            {
                CollegeId = collegeId,
                request.DepartmentId,
                CourseId = scopeCourseId,
                BranchId = scopeBranchId,
                AcademicYearId = scopeYearId
            },
            tx);

        if (persistedActiveSum > 100.00m)
            throw new ArgumentException($"Combined active quota percentage cannot exceed 100%. Saved total would be {persistedActiveSum:0.##}%.");

        if (scopeCourseId == 0 && scopeBranchId == 0 && tables.Contains("department_quota_configs"))
        {
            var activeMgmt = validated.FirstOrDefault(x =>
                x.IsActive && x.QuotaCode.Equals(BTech.Services.Fees.SeatQuotaMatrixRules.ManagementCode, StringComparison.OrdinalIgnoreCase));
            if (activeMgmt is not null)
            {
                await UpsertLegacyConfigRowAsync(cn, tx, collegeId, request.DepartmentId, scopeYearId, activeMgmt.QuotaPercentage, actorId);
            }
        }

        tx.Commit();

        return await GetManagementQuotaDashboardAsync(collegeId, new ManagementQuotaSeatQuery
        {
            AcademicYearId = scopeYearId > 0 ? scopeYearId : null
        });
    });

    private static async Task<(long CourseId, long BranchId, long AcademicYearId)> ValidateQuotaScopeAsync(
        IDbConnection cn,
        long collegeId,
        long departmentId,
        long requestedCourseId,
        long requestedBranchId,
        long requestedAcademicYearId)
    {
        var deptExists = await cn.ExecuteScalarAsync<int>(
            ValidateDepartmentScopeSql,
            new { DepartmentId = departmentId, CollegeId = collegeId }) > 0;
        if (!deptExists)
            throw new ArgumentException("Selected department was not found for this college.");

        var scopeCourseId = requestedCourseId > 0 ? requestedCourseId : 0L;
        var scopeBranchId = requestedBranchId > 0 ? requestedBranchId : 0L;
        var scopeYearId = requestedAcademicYearId > 0 ? requestedAcademicYearId : 0L;

        if (scopeBranchId > 0)
        {
            var branchScope = await cn.QueryFirstOrDefaultAsync<(long BranchId, long CourseId, long? DepartmentId)>(
                ValidateBranchScopeSql,
                new { BranchId = scopeBranchId, DepartmentId = departmentId, CollegeId = collegeId });

            if (branchScope.BranchId <= 0 || branchScope.DepartmentId != departmentId)
                throw new ArgumentException("Selected branch was not found under the specified department and college.");

            if (scopeCourseId > 0 && scopeCourseId != branchScope.CourseId)
                throw new ArgumentException("Selected branch does not belong to the specified course.");

            scopeCourseId = branchScope.CourseId;
        }
        else if (scopeCourseId > 0)
        {
            var courseMatchesDept = await cn.ExecuteScalarAsync<int>(
                ValidateCourseScopeSql,
                new { CourseId = scopeCourseId, CollegeId = collegeId, DepartmentId = departmentId }) > 0;

            if (!courseMatchesDept)
                throw new ArgumentException("Selected course was not found under the specified department and college.");
        }

        if (scopeYearId > 0)
        {
            var yearExists = await cn.ExecuteScalarAsync<int>(
                ValidateAcademicYearScopeSql,
                new { AcademicYearId = scopeYearId, CollegeId = collegeId }) > 0;
            if (!yearExists)
                throw new ArgumentException("Selected academic year was not found for this college.");
        }

        return (scopeCourseId, scopeBranchId, scopeYearId);
    }

    private static async Task<HashSet<string>> GetQuotaTablesAsync(IDbConnection cn)
    {
        var names = await cn.QueryAsync<string>(
            """
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = DATABASE()
              AND table_name IN ('department_quota_seat_matrix', 'department_quota_configs');
            """);
        return names.ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    private static Task UpsertLegacyConfigRowAsync(
        IDbConnection cn,
        IDbTransaction tx,
        long collegeId,
        long departmentId,
        long academicYearId,
        decimal percentage,
        long actorId)
    {
        return cn.ExecuteAsync(
            """
            INSERT INTO department_quota_configs
                (college_id, department_id, academic_year_id, management_quota_percentage, updated_by)
            VALUES
                (@CollegeId, @DepartmentId, @AcademicYearId, @Percentage, @ActorId)
            ON DUPLICATE KEY UPDATE
                management_quota_percentage = VALUES(management_quota_percentage),
                updated_by = VALUES(updated_by),
                updated_at = CURRENT_TIMESTAMP;
            """,
            new
            {
                CollegeId = collegeId,
                DepartmentId = departmentId,
                AcademicYearId = academicYearId,
                Percentage = percentage,
                ActorId = actorId
            },
            tx);
    }

    public enum QuotaStorageTarget
    {
        MultiQuotaSeatMatrix,
        LegacyDepartmentConfig
    }

    public static QuotaStorageTarget ResolveConfigStorageTarget(
        bool hasSeatMatrixTable,
        bool hasLegacyConfigTable,
        long scopeCourseId,
        long scopeBranchId)
    {
        if (hasSeatMatrixTable)
            return QuotaStorageTarget.MultiQuotaSeatMatrix;

        if (scopeCourseId == 0 && scopeBranchId == 0 && hasLegacyConfigTable)
            return QuotaStorageTarget.LegacyDepartmentConfig;

        if (scopeCourseId > 0 || scopeBranchId > 0)
        {
            throw new InvalidOperationException(
                "Branch or course quota configuration requires the department_quota_seat_matrix table. Apply migration 20261228_DepartmentMultiQuotaSeatMatrix.sql before saving quota percentages.");
        }

        throw new InvalidOperationException(
            "Quota configuration table does not exist. Apply migration before saving quota percentage.");
    }

    private sealed class DepartmentQuotaConfigRow
    {
        public long DepartmentId { get; set; }
        public long AcademicYearId { get; set; }
        public decimal ManagementQuotaPercentage { get; set; }
        public DateTime UpdatedAt { get; set; }
    }
}
