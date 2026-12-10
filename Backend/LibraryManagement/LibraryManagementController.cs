using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
using BTech.Services;

namespace BTech.LibraryManagement;

[ApiController]
[Authorize]
[Route("api/v1/library")]
public sealed class LibraryManagementController : ControllerBase
{
    private readonly LibraryStore _store;
    private readonly ILogger<LibraryManagementController> _logger;
    public LibraryManagementController(BTech.MultiTenancy.ITenantConnectionFactory configuration, ILogger<LibraryManagementController> logger)
    { _store = new LibraryStore(configuration); _logger = logger; }

    private long College(long requested)
    {
        try { return CollegeDataScope.Resolve(HttpContext, requested, required: true)!.Value; }
        catch (ContractException ex) { throw new LibraryApiException(ex.StatusCode, ex.Message); }
    }
    private long Actor()
    {
        var value = User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("sub")?.Value ?? User.FindFirst("user_id")?.Value;
        LibraryStore.Require(long.TryParse(value, out var id) && id > 0, "A valid user identifier is required in the token.", 401);
        return id;
    }
    private async Task<IActionResult> Run(string action, Func<Task<object>> operation, int status = 200)
    {
        try
        {
            var data = await operation();
            _logger.LogInformation("Library action {Action} completed by {UserId}. TraceId={TraceId}", action, User.FindFirst(ClaimTypes.NameIdentifier)?.Value, HttpContext.TraceIdentifier);
            return StatusCode(status, new { success = true, message = action + " completed successfully.", data });
        }
        catch (LibraryApiException ex)
        {
            _logger.LogWarning("Library action {Action} rejected: {Reason}. TraceId={TraceId}", action, ex.Message, HttpContext.TraceIdentifier);
            return StatusCode(ex.StatusCode, new { success = false, message = ex.Message });
        }
        catch (MySqlException ex) when (ex.Number is 1062 or 1451 or 1452 or 3819 or 1213 or 1205)
        {
            _logger.LogWarning(ex, "Library database validation failed for {Action}. TraceId={TraceId}", action, HttpContext.TraceIdentifier);
            var message = ex.Number switch
            {
                1062 => "A duplicate category, accession number, ISBN, fine or receipt already exists.",
                1451 => "This record is referenced by other records and cannot be deleted.",
                1452 => "A referenced college, user, student, category or issue does not exist.",
                3819 => "A database validation constraint was violated.",
                _ => "Another operation is in progress. Retry this request."
            };
            return Conflict(new { success = false, message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Library action {Action} failed. TraceId={TraceId}", action, HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Library operation failed. Check the server log and library SQL setup.", correlationId = HttpContext.TraceIdentifier });
        }
    }
    private bool IsStudentLibraryReader => CollegeDataScope.HasRole(HttpContext, "STUDENT");

    private async Task<long?> ResolveLibraryStudentAsync(long collegeId, long? requestedStudentId)
    {
        if (!IsStudentLibraryReader) return requestedStudentId;

        var userId = Actor();
        var students = await _store.Query("""
            SELECT student_id FROM students
            WHERE user_id=@userId AND college_id=@collegeId AND status=1 AND deleted_at IS NULL
            LIMIT 2
            """, new { userId, collegeId });
        LibraryStore.Require(students.Count == 1, "Your account is not linked to one active student record.", 404);
        var studentId = (long)students[0].student_id;
        LibraryStore.Require(requestedStudentId is null || requestedStudentId == studentId,
            "You can only access your own library records.", 403);
        Response.Headers.CacheControl = "no-store";
        return studentId;
    }

    private static void Page(int page, int pageSize) => LibraryStore.Require(page >= 1 && pageSize is >= 1 and <= 200 && page <= 1000000, "page must be 1–1000000 and pageSize must be 1–200.");

    [HttpGet("categories")]
    public Task<IActionResult> Categories([FromQuery] long collegeId, [FromQuery] string? search = null, [FromQuery] bool? status = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List categories", async () =>
    {
        College(collegeId); Page(page, pageSize);
        var studentView = IsStudentLibraryReader;
        if (studentView) status = true;
        var columns = studentView ? "category_id, category_code, category_name, description, status" : "*";
        return await _store.Query($"""
            SELECT {columns} FROM library_categories WHERE college_id=@collegeId AND (@status IS NULL OR status=@status)
            AND (@search IS NULL OR category_name LIKE @term OR category_code LIKE @term)
            ORDER BY category_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, status, search = LibraryStore.Optional(search), term = "%" + search?.Trim() + "%", pageSize, offset = (page - 1) * pageSize });
    });
    [HttpGet("categories/{id:long}")]
    public Task<IActionResult> Category(long id, [FromQuery] long collegeId) => Run("Get category", async () => (object)await _store.One("library_categories", "category_id", id, College(collegeId)));
    [HttpPost("categories")]
    public Task<IActionResult> CreateCategory([FromBody] LibraryCategoryRequest r) => Run("Create category", async () =>
    { College(r.CollegeId); return (object)await _store.One("library_categories", "category_id", await _store.SaveCategory(null, r, Actor()), r.CollegeId); }, 201);
    [HttpPut("categories/{id:long}")]
    public Task<IActionResult> UpdateCategory(long id, [FromBody] LibraryCategoryRequest r) => Run("Update category", async () =>
    { College(r.CollegeId); return (object)await _store.One("library_categories", "category_id", await _store.SaveCategory(id, r, Actor()), r.CollegeId); });
    [HttpPatch("categories/{id:long}/status")]
    public Task<IActionResult> CategoryStatus(long id, [FromQuery] long collegeId, [FromBody] LibraryStatusRequest r) => Run("Change category status", async () => new { id = await _store.SetStatus("CATEGORY", id, College(collegeId), r.Status, Actor()), r.Status });
    [HttpDelete("categories/{id:long}")]
    public Task<IActionResult> DeleteCategory(long id, [FromQuery] long collegeId) => Run("Delete category", async () => new { id = await _store.Delete("CATEGORY", id, College(collegeId), Actor()) });

    [HttpGet("books")]
    public Task<IActionResult> Books([FromQuery] long collegeId, [FromQuery] long? categoryId = null, [FromQuery] string? search = null, [FromQuery] bool? status = null, [FromQuery] bool availableOnly = false, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List books", async () =>
    {
        College(collegeId); Page(page, pageSize);
        var studentView = IsStudentLibraryReader;
        if (studentView) status = true;
        var columns = studentView
            ? "b.book_id,b.category_id,b.isbn,b.accession_no,b.title,b.author,b.publisher,b.edition,b.publication_year,b.language,b.available_copies,b.shelf_location,b.description,b.status"
            : "b.*";
        return await _store.Query($"""
            SELECT {columns},c.category_name FROM library_books b JOIN library_categories c ON c.category_id=b.category_id
            WHERE b.college_id=@collegeId AND (@categoryId IS NULL OR b.category_id=@categoryId)
            AND (@studentView=0 OR (c.college_id=b.college_id AND c.status=1))
            AND (@status IS NULL OR b.status=@status) AND (@availableOnly=0 OR (b.available_copies>0 AND b.status=1 AND c.status=1))
            AND (@search IS NULL OR b.title LIKE @term OR b.author LIKE @term OR b.isbn LIKE @term OR b.accession_no LIKE @term)
            ORDER BY b.book_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, categoryId, status, availableOnly, studentView, search = LibraryStore.Optional(search), term = "%" + search?.Trim() + "%", pageSize, offset = (page - 1) * pageSize });
    });
    [HttpGet("books/{id:long}")]
    public Task<IActionResult> Book(long id, [FromQuery] long collegeId) => Run("Get book", async () => (object)await _store.One("library_books", "book_id", id, College(collegeId)));
    [HttpPost("books")]
    public Task<IActionResult> CreateBook([FromBody] LibraryBookRequest r) => Run("Create book", async () =>
    { College(r.CollegeId); return (object)await _store.One("library_books", "book_id", await _store.SaveBook(null, r, Actor()), r.CollegeId); }, 201);
    [HttpPut("books/{id:long}")]
    public Task<IActionResult> UpdateBook(long id, [FromBody] LibraryBookRequest r) => Run("Update book", async () =>
    { College(r.CollegeId); return (object)await _store.One("library_books", "book_id", await _store.SaveBook(id, r, Actor()), r.CollegeId); });
    [HttpPatch("books/{id:long}/status")]
    public Task<IActionResult> BookStatus(long id, [FromQuery] long collegeId, [FromBody] LibraryStatusRequest r) => Run("Change book status", async () => new { id = await _store.SetStatus("BOOK", id, College(collegeId), r.Status, Actor()), r.Status });
    [HttpDelete("books/{id:long}")]
    public Task<IActionResult> DeleteBook(long id, [FromQuery] long collegeId) => Run("Delete book", async () => new { id = await _store.Delete("BOOK", id, College(collegeId), Actor()) });

    private async Task<object> IssueList(long collegeId, long? studentId, long? bookId, string? status, bool returnsOnly, int page, int pageSize, string? memberType = null, long? profileId = null)
    {
        College(collegeId); Page(page, pageSize); status = LibraryStore.Optional(status)?.ToUpperInvariant();
        LibraryStore.Require(status == null || new[] { "ISSUED", "RETURNED", "OVERDUE", "LOST", "CANCELLED" }.Contains(status), "Invalid issue status.");
        var cleanMemberType = string.IsNullOrWhiteSpace(memberType) ? null : LibraryStore.NormalizeMemberType(memberType);
        if (IsStudentLibraryReader)
        {
            studentId = await ResolveLibraryStudentAsync(collegeId, studentId);
            cleanMemberType = "Student";
            profileId = studentId;
        }
        var studentView = IsStudentLibraryReader;
        var columns = studentView
            ? "i.issue_id,i.book_id,i.issue_date,i.due_date,i.return_date,i.status,b.author"
            : "i.*,COALESCE(s.student_code,f.faculty_code) AS member_code,COALESCE(s.full_name,f.faculty_name) AS member_name";
        return await _store.Query($"""
            SELECT {columns},b.title,{(studentView ? "" : "b.author,")}b.accession_no,
            CASE WHEN i.status='ISSUED' AND i.due_date<CURDATE() THEN 'OVERDUE' ELSE i.status END AS effective_status,
            CASE WHEN i.status IN ('ISSUED','OVERDUE','RETURNED') THEN GREATEST(DATEDIFF(COALESCE(i.return_date,CURDATE()),i.due_date),0) ELSE 0 END AS overdue_days
            FROM library_issues i
            JOIN library_books b ON b.book_id=i.book_id
            LEFT JOIN students s ON s.student_id=i.student_id AND COALESCE(i.member_type,'Student')='Student'
            LEFT JOIN faculty f ON f.faculty_id=COALESCE(i.faculty_id,i.profile_id) AND i.member_type='Faculty'
            WHERE i.college_id=@collegeId AND (@studentView=0 OR b.college_id=i.college_id)
            AND (@studentId IS NULL OR i.student_id=@studentId)
            AND (@cleanMemberType IS NULL OR COALESCE(i.member_type,'Student')=@cleanMemberType)
            AND (@profileId IS NULL OR CASE WHEN COALESCE(i.member_type,'Student')='Faculty' THEN COALESCE(i.faculty_id,i.profile_id) ELSE COALESCE(i.profile_id,i.student_id) END=@profileId)
            AND (@bookId IS NULL OR i.book_id=@bookId)
            AND (@returnsOnly=0 OR i.status='RETURNED')
            AND (@status IS NULL OR (CASE WHEN i.status='ISSUED' AND i.due_date<CURDATE() THEN 'OVERDUE' ELSE i.status END)=@status)
            ORDER BY i.issue_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, studentId, cleanMemberType, profileId, bookId, status, returnsOnly, studentView, pageSize, offset = (page - 1) * pageSize });
    }
    [HttpGet("issues")]
    public Task<IActionResult> Issues([FromQuery] long collegeId, [FromQuery] long? studentId = null, [FromQuery] long? bookId = null, [FromQuery] string? status = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? memberType = null, [FromQuery] long? profileId = null) =>
        Run("List issues", () => IssueList(collegeId, studentId, bookId, status, false, page, pageSize, memberType, profileId));

    [HttpGet("my-issues")]
    public Task<IActionResult> MyIssues([FromQuery] long collegeId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List faculty library issues", async () =>
    {
        LibraryStore.Require(CollegeDataScope.HasRole(HttpContext, "FACULTY"), "This endpoint is available to faculty accounts only.", 403);
        var scopedCollegeId = College(collegeId);
        Page(page, pageSize);
        var faculty = await _store.Query("""
            SELECT faculty_id FROM faculty
            WHERE user_id=@userId AND college_id=@collegeId AND status=1 AND deleted_at IS NULL
            LIMIT 2
            """, new { userId = Actor(), collegeId = scopedCollegeId });
        LibraryStore.Require(faculty.Count == 1, "Your account is not linked to one active faculty record.", 404);
        Response.Headers.CacheControl = "no-store";
        return await IssueList(scopedCollegeId, null, null, null, false, page, pageSize, "Faculty", (long)faculty[0].faculty_id);
    });

    [HttpGet("my-fines")]
    public Task<IActionResult> MyFines([FromQuery] long collegeId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List faculty library fines", async () =>
    {
        var scopedCollegeId = College(collegeId);
        Page(page, pageSize);
        LibraryStore.Require(CollegeDataScope.HasRole(HttpContext, "FACULTY"), "This endpoint is available to faculty accounts only.", 403);
        var faculty = await _store.Query("""
            SELECT faculty_id FROM faculty
            WHERE user_id=@userId AND college_id=@collegeId AND status=1 AND deleted_at IS NULL
            LIMIT 2
            """, new { userId = Actor(), collegeId = scopedCollegeId });
        LibraryStore.Require(faculty.Count == 1, "Your account is not linked to one active faculty record.", 404);
        var facultyId = (long)faculty[0].faculty_id;
        Response.Headers.CacheControl = "no-store";
        return await _store.Query("""
            SELECT f.*,i.faculty_id,i.book_id,
              CASE WHEN f.status='WAIVED' THEN 0 ELSE f.fine_amount-f.paid_amount END AS balance
            FROM library_fines f JOIN library_issues i ON i.issue_id=f.issue_id AND i.college_id=f.college_id
            WHERE f.college_id=@collegeId AND COALESCE(i.member_type,'Student')='Faculty'
              AND COALESCE(i.profile_id,i.faculty_id)=@facultyId
            ORDER BY f.fine_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId = scopedCollegeId, facultyId, pageSize, offset = (page - 1) * pageSize });
    });

    [HttpGet("issues/{id:long}")]
    public Task<IActionResult> Issue(long id, [FromQuery] long collegeId) => Run("Get issue", async () => (object)await _store.One("library_issues", "issue_id", id, College(collegeId)));
    [HttpPost("issues")]
    public Task<IActionResult> CreateIssue([FromBody] LibraryIssueRequest r) => Run("Issue book", async () =>
    { College(r.CollegeId); return (object)await _store.One("library_issues", "issue_id", await _store.Issue(r, Actor()), r.CollegeId); }, 201);
    [HttpPost("issues/{id:long}/return")]
    public Task<IActionResult> Return(long id, [FromQuery] long collegeId, [FromBody] LibraryReturnRequest r) => Run("Return book", async () =>
    { College(collegeId); await _store.Return(id, collegeId, r, Actor()); return (object)await _store.One("library_issues", "issue_id", id, collegeId); });
    [HttpGet("returns")]
    public Task<IActionResult> Returns([FromQuery] long collegeId, [FromQuery] long? studentId = null, [FromQuery] long? bookId = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? memberType = null, [FromQuery] long? profileId = null) =>
        Run("List returns", () => IssueList(collegeId, studentId, bookId, null, true, page, pageSize, memberType, profileId));

    [HttpGet("fines")]
    public Task<IActionResult> Fines([FromQuery] long collegeId, [FromQuery] long? studentId = null, [FromQuery] long? issueId = null, [FromQuery] string? status = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? memberType = null, [FromQuery] long? profileId = null) => Run("List fines", async () =>
    {
        College(collegeId); Page(page, pageSize); status = LibraryStore.Optional(status)?.ToUpperInvariant();
        LibraryStore.Require(status == null || new[] { "UNPAID", "PARTIALLY_PAID", "PAID", "WAIVED" }.Contains(status), "Invalid fine status.");
        var cleanMemberType = string.IsNullOrWhiteSpace(memberType) ? null : LibraryStore.NormalizeMemberType(memberType);
        if (IsStudentLibraryReader)
        {
            studentId = await ResolveLibraryStudentAsync(collegeId, studentId);
            cleanMemberType = "Student";
            profileId = studentId;
        }
        var studentView = IsStudentLibraryReader;
        var columns = studentView
            ? "f.fine_id,f.issue_id,f.fine_reason,f.fine_amount,f.paid_amount,f.status,f.assessed_date,f.paid_date,f.payment_method,i.book_id"
            : "f.*,i.student_id,i.member_type,i.faculty_id,i.profile_id,i.book_id";
        return await _store.Query($"""
            SELECT {columns},CASE WHEN f.status='WAIVED' THEN 0 ELSE f.fine_amount-f.paid_amount END AS balance
            FROM library_fines f JOIN library_issues i ON i.issue_id=f.issue_id
            WHERE f.college_id=@collegeId AND (@studentView=0 OR i.college_id=f.college_id)
            AND (@studentId IS NULL OR i.student_id=@studentId)
            AND (@cleanMemberType IS NULL OR COALESCE(i.member_type,'Student')=@cleanMemberType)
            AND (@profileId IS NULL OR COALESCE(i.profile_id,i.student_id)=@profileId)
            AND (@issueId IS NULL OR f.issue_id=@issueId) AND (@status IS NULL OR f.status=@status)
            ORDER BY f.fine_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, studentId, cleanMemberType, profileId, issueId, status, studentView, pageSize, offset = (page - 1) * pageSize });
    });
    [HttpGet("fines/{id:long}")]
    public Task<IActionResult> Fine(long id, [FromQuery] long collegeId) => Run("Get fine", async () =>
    {
        College(collegeId); var fine = await _store.One("library_fines", "fine_id", id, collegeId);
        return new { fine, balance = (string)fine.status == "WAIVED" ? 0m : Convert.ToDecimal(fine.fine_amount) - Convert.ToDecimal(fine.paid_amount), payments = await _store.Query("SELECT * FROM library_fine_payments WHERE fine_id=@id AND college_id=@collegeId ORDER BY payment_id", new { id, collegeId }) };
    });
    [HttpPost("fines")]
    public Task<IActionResult> CreateFine([FromBody] LibraryFineRequest r) => Run("Assess fine", async () =>
    { College(r.CollegeId); return (object)await _store.One("library_fines", "fine_id", await _store.AssessFine(r, Actor()), r.CollegeId); }, 201);
    [HttpPost("fines/{id:long}/payments")]
    public Task<IActionResult> PayFine(long id, [FromQuery] long collegeId, [FromBody] LibraryFinePaymentRequest r) => Run("Pay fine", async () =>
    { College(collegeId); await _store.PayFine(id, collegeId, r, Actor()); return (object)await _store.One("library_fines", "fine_id", id, collegeId); }, 201);
    [HttpGet("fines/{id:long}/payments")]
    public Task<IActionResult> Payments(long id, [FromQuery] long collegeId) => Run("List fine payments", async () =>
    { await _store.One("library_fines", "fine_id", id, College(collegeId)); return await _store.Query("SELECT * FROM library_fine_payments WHERE fine_id=@id AND college_id=@collegeId ORDER BY payment_id", new { id, collegeId }); });
    [HttpPatch("fines/{id:long}/waive")]
    public Task<IActionResult> WaiveFine(long id, [FromQuery] long collegeId, [FromBody] LibraryFineWaiverRequest r) => Run("Waive fine balance", async () =>
    { College(collegeId); await _store.WaiveFine(id, collegeId, r, Actor()); return (object)await _store.One("library_fines", "fine_id", id, collegeId); });

    private async Task<object> HistoryList(long collegeId, long? studentId, long? bookId, long? issueId, long? fineId, string? action, int page, int pageSize, string? memberType = null, long? profileId = null)
    {
        College(collegeId); Page(page, pageSize);
        var cleanMemberType = string.IsNullOrWhiteSpace(memberType) ? null : LibraryStore.NormalizeMemberType(memberType);
        if (IsStudentLibraryReader)
        {
            studentId = await ResolveLibraryStudentAsync(collegeId, studentId);
            cleanMemberType = "Student";
            profileId = studentId;
        }
        return await _store.Query("""
            SELECT * FROM library_history WHERE college_id=@collegeId
            AND (@studentId IS NULL OR student_id=@studentId)
            AND (@cleanMemberType IS NULL OR COALESCE(member_type,'Student')=@cleanMemberType)
            AND (@profileId IS NULL OR COALESCE(profile_id,student_id)=@profileId)
            AND (@bookId IS NULL OR book_id=@bookId) AND (@issueId IS NULL OR issue_id=@issueId)
            AND (@fineId IS NULL OR fine_id=@fineId) AND (@action IS NULL OR action=@action)
            ORDER BY history_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, studentId, cleanMemberType, profileId, bookId, issueId, fineId, action = LibraryStore.Optional(action)?.ToUpperInvariant(), pageSize, offset = (page - 1) * pageSize });
    }
    [HttpGet("history")]
    public Task<IActionResult> History([FromQuery] long collegeId, [FromQuery] long? studentId = null, [FromQuery] long? bookId = null, [FromQuery] long? issueId = null, [FromQuery] long? fineId = null, [FromQuery] string? action = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? memberType = null, [FromQuery] long? profileId = null) =>
        Run("List library history", () => HistoryList(collegeId, studentId, bookId, issueId, fineId, action, page, pageSize, memberType, profileId));
    [HttpGet("students/{studentId:long}/history")]
    public Task<IActionResult> StudentHistory(long studentId, [FromQuery] long collegeId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) =>
        Run("Get student library history", () => HistoryList(collegeId, null, null, null, null, null, page, pageSize, "Student", studentId));
    [HttpGet("faculty/{facultyId:long}/history")]
    public Task<IActionResult> FacultyHistory(long facultyId, [FromQuery] long collegeId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) =>
        Run("Get faculty library history", () => HistoryList(collegeId, null, null, null, null, null, page, pageSize, "Faculty", facultyId));
    [HttpGet("books/{id:long}/history")]
    public Task<IActionResult> BookHistory(long id, [FromQuery] long collegeId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("Get book history", () => HistoryList(collegeId, null, id, null, null, null, page, pageSize));
    [HttpGet("issues/{id:long}/history")]
    public Task<IActionResult> IssueHistory(long id, [FromQuery] long collegeId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("Get issue history", () => HistoryList(collegeId, null, null, id, null, null, page, pageSize));

    // ============================================================
    // CIRCULATION: RENEW BOOK
    // ============================================================

    [HttpPost("issues/{id:long}/renew")]
    public Task<IActionResult> Renew(long id, [FromQuery] long collegeId, [FromBody] LibraryRenewRequest r) => Run("Renew book", async () =>
    {
        College(collegeId);
        await _store.RenewIssue(id, collegeId, r, Actor());
        return (object)await _store.One("library_issues", "issue_id", id, collegeId);
    });

    // ============================================================
    // BOOK MANAGEMENT: AUTHORS & PUBLISHERS
    // ============================================================

    [HttpGet("authors-publishers")]
    public Task<IActionResult> AuthorsPublishers([FromQuery] long collegeId, [FromQuery] string? type = null, [FromQuery] string? search = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List authors and publishers", async () =>
    {
        College(collegeId); Page(page, pageSize);
        await _store.EnsureMissingTablesExist(collegeId);
        return await _store.Query("""
            SELECT * FROM library_authors_publishers
            WHERE college_id=@collegeId
              AND (@type IS NULL OR type=@type)
              AND (@search IS NULL OR name LIKE @term OR books LIKE @term)
            ORDER BY id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, type = LibraryStore.Optional(type), search = LibraryStore.Optional(search), term = "%" + search?.Trim() + "%", pageSize, offset = (page - 1) * pageSize });
    });

    [HttpGet("authors-publishers/{id:long}")]
    public Task<IActionResult> AuthorPublisher(long id, [FromQuery] long collegeId) => Run("Get author or publisher", async () =>
    {
        College(collegeId);
        await _store.EnsureMissingTablesExist(collegeId);
        return (object)await _store.One("library_authors_publishers", "id", id, collegeId);
    });

    [HttpPost("authors-publishers")]
    public Task<IActionResult> CreateAuthorPublisher([FromBody] LibraryAuthorPublisherRequest r) => Run("Create author or publisher", async () =>
    {
        College(r.CollegeId);
        var id = await _store.SaveAuthorPublisher(null, r, Actor());
        return (object)await _store.One("library_authors_publishers", "id", id, r.CollegeId);
    }, 201);

    [HttpPut("authors-publishers/{id:long}")]
    public Task<IActionResult> UpdateAuthorPublisher(long id, [FromBody] LibraryAuthorPublisherRequest r) => Run("Update author or publisher", async () =>
    {
        College(r.CollegeId);
        await _store.SaveAuthorPublisher(id, r, Actor());
        return (object)await _store.One("library_authors_publishers", "id", id, r.CollegeId);
    });

    [HttpDelete("authors-publishers/{id:long}")]
    public Task<IActionResult> DeleteAuthorPublisher(long id, [FromQuery] long collegeId) => Run("Delete author or publisher", async () =>
    {
        College(collegeId);
        var deletedId = await _store.DeleteAuthorPublisher(id, collegeId, Actor());
        return new { id = deletedId };
    });

    // ============================================================
    // INVENTORY & BOOK COPIES / STOCK MANAGEMENT
    // ============================================================

    [HttpGet("inventory")]
    public Task<IActionResult> Inventory([FromQuery] long collegeId, [FromQuery] long? bookId = null, [FromQuery] string? condition = null, [FromQuery] string? search = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List inventory copies", async () =>
    {
        College(collegeId); Page(page, pageSize);
        await _store.EnsureMissingTablesExist(collegeId);
        return await _store.Query("""
            SELECT inv.*, b.title AS book_title, b.author, c.category_name
            FROM library_inventory inv
            JOIN library_books b ON b.book_id=inv.book_id
            JOIN library_categories c ON c.category_id=b.category_id
            WHERE inv.college_id=@collegeId
              AND (@bookId IS NULL OR inv.book_id=@bookId)
              AND (@condition IS NULL OR inv.`condition`=@condition)
              AND (@search IS NULL OR inv.accession_no LIKE @term OR b.title LIKE @term OR inv.shelf_location LIKE @term)
            ORDER BY inv.inventory_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, bookId, condition = LibraryStore.Optional(condition), search = LibraryStore.Optional(search), term = "%" + search?.Trim() + "%", pageSize, offset = (page - 1) * pageSize });
    });

    [HttpGet("inventory/{id:long}")]
    public Task<IActionResult> InventoryItem(long id, [FromQuery] long collegeId) => Run("Get inventory copy", async () =>
    {
        College(collegeId);
        await _store.EnsureMissingTablesExist(collegeId);
        return (object)await _store.One("library_inventory", "inventory_id", id, collegeId);
    });

    [HttpPost("inventory")]
    public Task<IActionResult> CreateInventoryItem([FromBody] LibraryInventoryRequest r) => Run("Add inventory copy", async () =>
    {
        College(r.CollegeId);
        var id = await _store.SaveInventoryCopy(null, r, Actor());
        return (object)await _store.One("library_inventory", "inventory_id", id, r.CollegeId);
    }, 201);

    [HttpPut("inventory/{id:long}")]
    public Task<IActionResult> UpdateInventoryItem(long id, [FromBody] LibraryInventoryRequest r) => Run("Update inventory copy", async () =>
    {
        College(r.CollegeId);
        await _store.SaveInventoryCopy(id, r, Actor());
        return (object)await _store.One("library_inventory", "inventory_id", id, r.CollegeId);
    });

    [HttpPatch("inventory/{id:long}/condition")]
    public Task<IActionResult> UpdateInventoryCondition(long id, [FromQuery] long collegeId, [FromBody] LibraryInventoryConditionRequest r) => Run("Change copy condition", async () =>
    {
        College(collegeId);
        await _store.SetInventoryCondition(id, collegeId, r.Condition, r.Remarks, Actor());
        return (object)await _store.One("library_inventory", "inventory_id", id, collegeId);
    });

    [HttpDelete("inventory/{id:long}")]
    public Task<IActionResult> DeleteInventoryItem(long id, [FromQuery] long collegeId) => Run("Delete inventory copy", async () =>
    {
        College(collegeId);
        var deletedId = await _store.DeleteInventoryCopy(id, collegeId, Actor());
        return new { id = deletedId };
    });

    [HttpGet("inventory/stock-verification")]
    public Task<IActionResult> StockVerification([FromQuery] long collegeId) => Run("Get stock verification metrics", async () =>
    {
        College(collegeId);
        return await _store.StockVerification(collegeId);
    });

    // ============================================================
    // CIRCULATION: RESERVATIONS
    // ============================================================

    [HttpGet("reservations")]
    public Task<IActionResult> Reservations([FromQuery] long collegeId, [FromQuery] long? bookId = null, [FromQuery] string? status = null, [FromQuery] string? search = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? memberType = null, [FromQuery] long? profileId = null) => Run("List reservations", async () =>
    {
        College(collegeId); Page(page, pageSize);
        await _store.EnsureMissingTablesExist(collegeId);
        var cleanMemberType = string.IsNullOrWhiteSpace(memberType) ? null : LibraryStore.NormalizeMemberType(memberType);
        if (IsStudentLibraryReader)
        {
            cleanMemberType = "Student";
            profileId = await ResolveLibraryStudentAsync(collegeId, profileId);
        }
        return await _store.Query("""
            SELECT r.*, b.title AS book_title, b.accession_no
            FROM library_reservations r
            JOIN library_books b ON b.book_id=r.book_id
            WHERE r.college_id=@collegeId
              AND (@bookId IS NULL OR r.book_id=@bookId)
              AND (@cleanMemberType IS NULL OR r.member_type=@cleanMemberType)
              AND (@profileId IS NULL OR COALESCE(r.profile_id, r.student_id, r.faculty_id)=@profileId)
              AND (@status IS NULL OR r.status=@status)
              AND (@search IS NULL OR b.title LIKE @term OR r.member_name LIKE @term)
            ORDER BY r.reservation_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, bookId, cleanMemberType, profileId, status = LibraryStore.Optional(status), search = LibraryStore.Optional(search), term = "%" + search?.Trim() + "%", pageSize, offset = (page - 1) * pageSize });
    });

    [HttpGet("reservations/{id:long}")]
    public Task<IActionResult> Reservation(long id, [FromQuery] long collegeId) => Run("Get reservation", async () =>
    {
        College(collegeId);
        await _store.EnsureMissingTablesExist(collegeId);
        return (object)await _store.One("library_reservations", "reservation_id", id, collegeId);
    });

    [HttpPost("reservations")]
    public Task<IActionResult> CreateReservation([FromBody] LibraryReservationRequest r) => Run("Create reservation request", async () =>
    {
        College(r.CollegeId);
        var id = await _store.SaveReservation(null, r, Actor());
        return (object)await _store.One("library_reservations", "reservation_id", id, r.CollegeId);
    }, 201);

    [HttpPatch("reservations/{id:long}/status")]
    public Task<IActionResult> UpdateReservationStatus(long id, [FromQuery] long collegeId, [FromBody] LibraryReservationStatusRequest r) => Run("Update reservation status", async () =>
    {
        College(collegeId);
        await _store.SetReservationStatus(id, collegeId, r.Status, r.Remarks, Actor());
        return (object)await _store.One("library_reservations", "reservation_id", id, collegeId);
    });

    [HttpDelete("reservations/{id:long}")]
    public Task<IActionResult> DeleteReservation(long id, [FromQuery] long collegeId) => Run("Delete reservation", async () =>
    {
        College(collegeId);
        var deletedId = await _store.DeleteReservation(id, collegeId, Actor());
        return new { id = deletedId };
    });

    // ============================================================
    // MEMBERS: DIRECTORIES & LIBRARY MEMBERSHIP MANAGEMENT
    // ============================================================

    [HttpGet("members/students")]
    public Task<IActionResult> StudentDirectory([FromQuery] long collegeId, [FromQuery] string? search = null, [FromQuery] string? status = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List student library directory", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot access the campus member directory.", 403);
        College(collegeId); Page(page, pageSize);
        return await _store.ListStudentDirectoryAsync(collegeId, search, status, page, pageSize);
    });

    [HttpGet("members/faculty")]
    public Task<IActionResult> FacultyDirectory([FromQuery] long collegeId, [FromQuery] string? search = null, [FromQuery] string? status = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List faculty library directory", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot access the campus member directory.", 403);
        College(collegeId); Page(page, pageSize);
        return await _store.ListFacultyDirectoryAsync(collegeId, search, status, page, pageSize);
    });

    [HttpGet("memberships")]
    public Task<IActionResult> Memberships([FromQuery] long collegeId, [FromQuery] string? memberType = null, [FromQuery] string? status = null, [FromQuery] string? search = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List library memberships", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot list all library memberships.", 403);
        College(collegeId); Page(page, pageSize);
        return await _store.ListMembershipsAsync(collegeId, memberType, status, search, page, pageSize);
    });

    [HttpGet("memberships/{id:long}")]
    public Task<IActionResult> Membership(long id, [FromQuery] long collegeId) => Run("Get library membership", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot access arbitrary library memberships.", 403);
        College(collegeId);
        return (object)await _store.GetMembershipAsync(collegeId, id);
    });

    [HttpGet("memberships/profile")]
    public Task<IActionResult> MembershipByProfile([FromQuery] long collegeId, [FromQuery] string memberType, [FromQuery] long profileId) => Run("Get library membership by profile", async () =>
    {
        College(collegeId);
        if (IsStudentLibraryReader)
        {
            LibraryStore.Require(string.Equals(memberType?.Trim(), "Student", StringComparison.OrdinalIgnoreCase),
                "You can only access your own student library membership.", 403);
            profileId = (await ResolveLibraryStudentAsync(collegeId, profileId))!.Value;
        }
        return (object)await _store.GetMembershipByProfileAsync(collegeId, memberType!, profileId);
    });

    [HttpPost("memberships")]
    public Task<IActionResult> EnrollMembership([FromBody] LibraryMembershipEnrollRequest r) => Run("Enroll library membership", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot enroll library memberships.", 403);
        College(r.CollegeId);
        var id = await _store.EnrollMembershipAsync(r, Actor());
        return (object)await _store.GetMembershipAsync(r.CollegeId, id);
    }, 201);

    [HttpPatch("memberships/{id:long}/status")]
    public Task<IActionResult> UpdateMembershipStatus(long id, [FromQuery] long collegeId, [FromBody] LibraryMembershipStatusRequest r) => Run("Update library membership status", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot modify library membership status.", 403);
        College(collegeId);
        await _store.UpdateMembershipStatusAsync(id, collegeId, r.MembershipStatus, r.Remarks, Actor(), r.BorrowLimit);
        return (object)await _store.GetMembershipAsync(collegeId, id);
    });

    [HttpPatch("memberships/{id:long}/deactivate")]
    public Task<IActionResult> DeactivateMembership(long id, [FromQuery] long collegeId, [FromBody] LibraryMembershipStatusRequest? r = null) => Run("Deactivate library membership", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot deactivate library memberships.", 403);
        College(collegeId);
        await _store.UpdateMembershipStatusAsync(id, collegeId, "Inactive", r?.Remarks, Actor());
        return (object)await _store.GetMembershipAsync(collegeId, id);
    });

    [HttpPatch("memberships/{id:long}/reactivate")]
    public Task<IActionResult> ReactivateMembership(long id, [FromQuery] long collegeId, [FromBody] LibraryMembershipStatusRequest? r = null) => Run("Reactivate library membership", async () =>
    {
        LibraryStore.Require(!IsStudentLibraryReader, "Students cannot reactivate library memberships.", 403);
        College(collegeId);
        await _store.UpdateMembershipStatusAsync(id, collegeId, "Active", r?.Remarks, Actor());
        return (object)await _store.GetMembershipAsync(collegeId, id);
    });

    // ============================================================
    // MEMBERS: FACULTY LIBRARY ACCOUNTS
    // ============================================================

    [HttpGet("faculty-accounts")]
    public Task<IActionResult> FacultyAccounts([FromQuery] long collegeId, [FromQuery] string? status = null, [FromQuery] string? search = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List faculty library accounts", async () =>
    {
        College(collegeId); Page(page, pageSize);
        await _store.EnsureMissingTablesExist(collegeId);
        return await _store.Query("""
            SELECT * FROM library_faculty_accounts
            WHERE college_id=@collegeId
              AND (@status IS NULL OR membership_status=@status)
              AND (@search IS NULL OR name LIKE @term OR employee_id LIKE @term OR department LIKE @term)
            ORDER BY account_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, status = LibraryStore.Optional(status), search = LibraryStore.Optional(search), term = "%" + search?.Trim() + "%", pageSize, offset = (page - 1) * pageSize });
    });

    [HttpGet("faculty-accounts/{id:long}")]
    public Task<IActionResult> FacultyAccount(long id, [FromQuery] long collegeId) => Run("Get faculty library account", async () =>
    {
        College(collegeId);
        await _store.EnsureMissingTablesExist(collegeId);
        return (object)await _store.One("library_faculty_accounts", "account_id", id, collegeId);
    });

    [HttpPost("faculty-accounts")]
    public Task<IActionResult> CreateFacultyAccount([FromBody] LibraryFacultyAccountRequest r) => Run("Create faculty library account", async () =>
    {
        College(r.CollegeId);
        var id = await _store.SaveFacultyAccount(null, r, Actor());
        return (object)await _store.One("library_faculty_accounts", "account_id", id, r.CollegeId);
    }, 201);

    [HttpPut("faculty-accounts/{id:long}")]
    public Task<IActionResult> UpdateFacultyAccount(long id, [FromBody] LibraryFacultyAccountRequest r) => Run("Update faculty library account", async () =>
    {
        College(r.CollegeId);
        await _store.SaveFacultyAccount(id, r, Actor());
        return (object)await _store.One("library_faculty_accounts", "account_id", id, r.CollegeId);
    });

    [HttpDelete("faculty-accounts/{id:long}")]
    public Task<IActionResult> DeleteFacultyAccount(long id, [FromQuery] long collegeId) => Run("Delete faculty library account", async () =>
    {
        College(collegeId);
        var deletedId = await _store.DeleteFacultyAccount(id, collegeId, Actor());
        return new { id = deletedId };
    });

    // ============================================================
    // FINE MANAGEMENT: FINE RULES
    // ============================================================

    [HttpGet("fine-rules")]
    public Task<IActionResult> FineRules([FromQuery] long collegeId) => Run("Get fine rules", async () =>
    {
        College(collegeId);
        return await _store.GetFineRules(collegeId);
    });

    [HttpPost("fine-rules")]
    public Task<IActionResult> SaveFineRulesPost([FromBody] LibraryFineRulesRequest r) => Run("Save fine rules", async () =>
    {
        College(r.CollegeId);
        await _store.SaveFineRules(r, Actor());
        return await _store.GetFineRules(r.CollegeId);
    });

    [HttpPut("fine-rules")]
    public Task<IActionResult> SaveFineRulesPut([FromBody] LibraryFineRulesRequest r) => SaveFineRulesPost(r);

    // ============================================================
    // SETTINGS: LIBRARY PREFERENCES
    // ============================================================

    [HttpGet("settings")]
    public Task<IActionResult> Settings([FromQuery] long collegeId) => Run("Get library settings", async () =>
    {
        College(collegeId);
        if (!IsStudentLibraryReader) return await _store.GetSettings(collegeId);

        try
        {
            var settings = await _store.Query("""
                SELECT library_name,opening_time,closing_time,max_student_books,borrowing_days
                FROM library_settings WHERE college_id=@collegeId
                """, new { collegeId });
            return settings.Count == 0 ? new { } : (object)settings[0];
        }
        catch (MySqlException ex) when (ex.Number == 1146)
        {
            // Settings are optional for the student portal on older databases.
            return new { };
        }
    });

    [HttpPost("settings")]
    public Task<IActionResult> SaveSettingsPost([FromBody] LibrarySettingsRequest r) => Run("Save library settings", async () =>
    {
        College(r.CollegeId);
        await _store.SaveSettings(r, Actor());
        return await _store.GetSettings(r.CollegeId);
    });

    [HttpPut("settings")]
    public Task<IActionResult> SaveSettingsPut([FromBody] LibrarySettingsRequest r) => SaveSettingsPost(r);

    // ============================================================
    // NOTIFICATIONS
    // ============================================================

    [HttpGet("notifications")]
    public Task<IActionResult> Notifications([FromQuery] long collegeId, [FromQuery] bool unreadOnly = false, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("List notifications", async () =>
    {
        College(collegeId); Page(page, pageSize);
        await _store.EnsureMissingTablesExist(collegeId);
        return await _store.Query("""
            SELECT * FROM library_notifications
            WHERE college_id=@collegeId
              AND (@unreadOnly=0 OR is_read=0)
            ORDER BY notification_id DESC LIMIT @pageSize OFFSET @offset
            """, new { collegeId, unreadOnly, pageSize, offset = (page - 1) * pageSize });
    });

    [HttpPost("notifications")]
    public Task<IActionResult> CreateNotification([FromBody] LibraryNotificationRequest r) => Run("Create library notification", async () =>
    {
        LibraryStore.Require(!CollegeDataScope.HasRole(HttpContext, "LIBRARIAN"), "Librarians can receive and acknowledge library notifications but cannot create them.", 403);
        College(r.CollegeId);
        var id = await _store.CreateNotification(r, Actor());
        return (object)await _store.One("library_notifications", "notification_id", id, r.CollegeId);
    }, 201);

    [HttpPatch("notifications/{id:long}/read")]
    public Task<IActionResult> MarkNotificationAsRead(long id, [FromQuery] long collegeId) => Run("Mark notification read", async () =>
    {
        College(collegeId);
        await _store.MarkNotificationRead(id, collegeId, Actor());
        return (object)await _store.One("library_notifications", "notification_id", id, collegeId);
    });

    [HttpPost("notifications/mark-all-read")]
    public Task<IActionResult> MarkAllNotificationsAsRead([FromQuery] long collegeId) => Run("Mark all notifications read", async () =>
    {
        College(collegeId);
        var count = await _store.MarkAllNotificationsRead(collegeId, Actor());
        return new { count, message = "All notifications marked as read." };
    });

    // ============================================================
    // REPORTS & ANALYTICS
    // ============================================================

    [HttpGet("reports/summary")]
    public Task<IActionResult> ReportsSummary([FromQuery] long collegeId) => Run("Get library reports summary", async () =>
    {
        College(collegeId);
        return await _store.GetReportsSummary(collegeId);
    });

    [HttpGet("reports/most-borrowed")]
    public Task<IActionResult> MostBorrowedReport([FromQuery] long collegeId, [FromQuery] string? from = null, [FromQuery] string? to = null, [FromQuery] int limit = 10) => Run("Get most borrowed books report", async () =>
    {
        College(collegeId);
        return await _store.GetMostBorrowedBooks(collegeId, from, to, limit);
    });

    [HttpGet("reports/overdue")]
    public Task<IActionResult> OverdueReport([FromQuery] long collegeId, [FromQuery] int page = 1, [FromQuery] int pageSize = 50) => Run("Get overdue books report", async () =>
    {
        College(collegeId);
        return await _store.GetOverdueReport(collegeId, page, pageSize);
    });
}
