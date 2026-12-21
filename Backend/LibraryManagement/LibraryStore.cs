using System.Text.Json;
using Dapper;
using MySqlConnector;

namespace BTech.LibraryManagement;

// Every mutation and its history entry share one transaction. Controllers are
// auto-discovered; the module requires no changes to Program.cs or EF mappings.
internal sealed class LibraryStore
{
    private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
    public LibraryStore(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections) => _tenantConnections = tenantConnections;

    internal static void Require(bool condition, string message, int status = 400)
    { if (!condition) throw new LibraryApiException(status, message); }
    internal static string Text(string? value, string name)
    { Require(!string.IsNullOrWhiteSpace(value), $"{name} is required."); return value!.Trim(); }
    internal static string? Optional(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    internal static void Money(decimal value)
    { Require(value >= 0 && value <= 99999999.99m && decimal.Round(value, 2) == value, "Amount must be nonnegative with at most two decimal places."); }
    private static void Date(DateTime value, string name)
    { Require(value.Year >= 1000 && value.Date <= DateTime.Today, $"{name} must be a valid date no later than today."); }

    public async Task<IReadOnlyList<dynamic>> Query(string sql, object args)
    {
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        return (await db.QueryAsync(sql, args)).AsList();
    }
    public async Task<dynamic> One(string table, string key, long id, long collegeId)
    {
        // Table/key originate only from internal, fixed literals.
        var rows = await Query($"SELECT * FROM {table} WHERE {key}=@id AND college_id=@collegeId", new { id, collegeId });
        Require(rows.Count > 0, "Record not found.", 404);
        return rows[0];
    }
    private async Task<T> Write<T>(Func<MySqlConnection, MySqlTransaction, Task<T>> operation)
    {
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        await using var tx = await db.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted);
        try { var result = await operation(db, tx); await tx.CommitAsync(); return result; }
        catch { await tx.RollbackAsync(); throw; }
    }
    private static async Task Audit(MySqlConnection db, MySqlTransaction tx, long collegeId,
        long actor, string entity, long id, string action, object details,
        long? bookId = null, long? studentId = null, long? issueId = null, long? fineId = null,
        string? memberType = null, long? facultyId = null, long? profileId = null)
    {
        var resolvedProfileId = profileId ?? studentId ?? facultyId;
        var resolvedMemberType = memberType ?? (facultyId.HasValue && !studentId.HasValue ? "Faculty" : studentId.HasValue ? "Student" : null);
        await db.ExecuteAsync("""
            INSERT INTO library_history (college_id,entity_type,entity_id,book_id,student_id,member_type,faculty_id,profile_id,issue_id,fine_id,action,details,performed_by)
            VALUES (@collegeId,@entity,@id,@bookId,@studentId,@resolvedMemberType,@facultyId,@resolvedProfileId,@issueId,@fineId,@action,@json,@actor)
            """, new { collegeId, entity, id, bookId, studentId, resolvedMemberType, facultyId, resolvedProfileId, issueId, fineId, action, json = JsonSerializer.Serialize(details), actor }, tx);
    }

    internal static string NormalizeMemberType(string? raw)
    {
        var cleaned = (raw ?? string.Empty).Trim();
        if (cleaned.Equals("Student", StringComparison.OrdinalIgnoreCase)) return "Student";
        if (cleaned.Equals("Faculty", StringComparison.OrdinalIgnoreCase)) return "Faculty";
        throw new LibraryApiException(400, "MemberType must be 'Student' or 'Faculty'.");
    }

    private static (string MemberType, long ProfileId, long? StudentId, long? FacultyId) ResolveMemberTarget(
        long? studentId, long? facultyId, long? profileId, string? memberType)
    {
        string resolvedType;
        if (!string.IsNullOrWhiteSpace(memberType))
        {
            resolvedType = NormalizeMemberType(memberType);
        }
        else if (facultyId.HasValue && !studentId.HasValue && !profileId.HasValue)
        {
            resolvedType = "Faculty";
        }
        else
        {
            resolvedType = "Student";
        }

        var resolvedProfileId = resolvedType == "Faculty"
            ? (profileId ?? facultyId)
            : (profileId ?? studentId);
        Require(resolvedProfileId.HasValue && resolvedProfileId.Value > 0,
            $"{resolvedType} profile ID is required.");

        return (
            resolvedType,
            resolvedProfileId!.Value,
            resolvedType == "Student" ? resolvedProfileId.Value : null,
            resolvedType == "Faculty" ? resolvedProfileId.Value : null
        );
    }
    private static async Task<dynamic> Lock(MySqlConnection db, MySqlTransaction tx, string table, string key, long id, long collegeId)
    {
        var row = await db.QuerySingleOrDefaultAsync($"SELECT * FROM {table} WHERE {key}=@id AND college_id=@collegeId FOR UPDATE", new { id, collegeId }, tx);
        Require(row != null, "Record not found in this college.", 404);
        return row!;
    }


    // Seed the standard book categories only when this college has no categories.
    // INSERT IGNORE plus the table's college-scoped unique keys makes concurrent
    // first requests safe and prevents duplicate default rows.
    public async Task EnsureDefaultCategories(long collegeId)
    {
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        await db.ExecuteAsync("""
            INSERT IGNORE INTO library_categories
                (college_id, category_code, category_name, description, status)
            SELECT @collegeId, defaults.category_code, defaults.category_name,
                   defaults.description, 1
            FROM (
                SELECT 'PROG' AS category_code, 'Programming' AS category_name,
                       'Programming languages, software development and coding.' AS description
                UNION ALL SELECT 'CS', 'Computer Science', 'Computer science, algorithms and computing.'
                UNION ALL SELECT 'MATH', 'Mathematics', 'Engineering and applied mathematics.'
                UNION ALL SELECT 'PHY', 'Physics', 'Physics and applied science.'
                UNION ALL SELECT 'ELEC', 'Electronics', 'Electronics, circuits and communication.'
                UNION ALL SELECT 'MECH', 'Mechanical', 'Mechanical engineering and related subjects.'
                UNION ALL SELECT 'CIVIL', 'Civil', 'Civil engineering, construction and structures.'
                UNION ALL SELECT 'ENG', 'English', 'English language, grammar and literature.'
                UNION ALL SELECT 'GK', 'General Knowledge', 'General knowledge and competitive examinations.'
            ) AS defaults
            WHERE NOT EXISTS (
                SELECT 1 FROM library_categories existing
                WHERE existing.college_id = @collegeId
            )
            """, new { collegeId });
    }

    public Task<long> SaveCategory(long? id, LibraryCategoryRequest r, long actor) => Write(async (db, tx) =>
    {
        r.CategoryCode = Text(r.CategoryCode, "CategoryCode"); r.CategoryName = Text(r.CategoryName, "CategoryName");
        if (id.HasValue) await Lock(db, tx, "library_categories", "category_id", id.Value, r.CollegeId);
        var duplicate = await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM library_categories WHERE college_id=@CollegeId AND (@id IS NULL OR category_id<>@id) AND (LOWER(TRIM(category_code))=LOWER(@CategoryCode) OR LOWER(TRIM(category_name))=LOWER(@CategoryName))", new { r.CollegeId, r.CategoryCode, r.CategoryName, id }, tx);
        Require(duplicate == 0, "Category code or name already exists.", 409);
        var args = new { r.CollegeId, r.CategoryCode, r.CategoryName, Description = Optional(r.Description), r.Status, actor, id };
        if (id.HasValue)
            await db.ExecuteAsync("UPDATE library_categories SET category_code=@CategoryCode,category_name=@CategoryName,description=@Description,status=@Status,updated_by=@actor WHERE category_id=@id AND college_id=@CollegeId", args, tx);
        else
            id = await db.ExecuteScalarAsync<long>("INSERT INTO library_categories (college_id,category_code,category_name,description,status,created_by) VALUES (@CollegeId,@CategoryCode,@CategoryName,@Description,@Status,@actor); SELECT LAST_INSERT_ID();", args, tx);
        await Audit(db, tx, r.CollegeId, actor, "CATEGORY", id!.Value, args.id.HasValue ? "UPDATED" : "CREATED", r);
        return id.Value;
    });
    public Task<long> SaveBook(long? id, LibraryBookRequest r, long actor) => Write(async (db, tx) =>
    {
        r.AccessionNo = Text(r.AccessionNo, "AccessionNo"); r.Title = Text(r.Title, "Title");
        r.Author = Text(r.Author, "Author"); r.Language = Text(r.Language, "Language"); r.Isbn = Optional(r.Isbn);
        if (r.Price.HasValue) Money(r.Price.Value);
        dynamic? old = null;
        if (id.HasValue) old = await Lock(db, tx, "library_books", "book_id", id.Value, r.CollegeId);
        var category = await Lock(db, tx, "library_categories", "category_id", r.CategoryId, r.CollegeId);
        Require(Convert.ToInt32(category.status) == 1, "Category must be active.");
        var duplicate = await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM library_books WHERE (@id IS NULL OR book_id<>@id) AND ((college_id=@CollegeId AND LOWER(TRIM(accession_no))=LOWER(@AccessionNo)) OR (@Isbn IS NOT NULL AND isbn=@Isbn))", new { r.CollegeId, r.AccessionNo, r.Isbn, id }, tx);
        Require(duplicate == 0, "Accession number or ISBN already exists.", 409);
        // Preserve copies already in circulation; never accept availableCopies from a client.
        int outstanding = old == null ? 0 : Convert.ToInt32(old.total_copies) - Convert.ToInt32(old.available_copies);
        Require(r.TotalCopies >= outstanding, "TotalCopies cannot be less than copies already issued.", 409);
        var available = r.TotalCopies - outstanding;
        var args = new { r.CollegeId, r.CategoryId, r.Isbn, r.AccessionNo, r.Title, r.Author,
            Publisher = Optional(r.Publisher), Edition = Optional(r.Edition), r.PublicationYear, r.Language,
            r.TotalCopies, available, ShelfLocation = Optional(r.ShelfLocation), r.Price,
            Description = Optional(r.Description), r.Status, actor, id };
        if (id.HasValue)
            await db.ExecuteAsync("""
                UPDATE library_books SET category_id=@CategoryId,isbn=@Isbn,accession_no=@AccessionNo,title=@Title,author=@Author,
                publisher=@Publisher,edition=@Edition,publication_year=@PublicationYear,language=@Language,total_copies=@TotalCopies,
                available_copies=@available,shelf_location=@ShelfLocation,price=@Price,description=@Description,status=@Status,updated_by=@actor
                WHERE book_id=@id AND college_id=@CollegeId
                """, args, tx);
        else
            id = await db.ExecuteScalarAsync<long>("""
                INSERT INTO library_books (college_id,category_id,isbn,accession_no,title,author,publisher,edition,publication_year,
                language,total_copies,available_copies,shelf_location,price,description,status,created_by)
                VALUES (@CollegeId,@CategoryId,@Isbn,@AccessionNo,@Title,@Author,@Publisher,@Edition,@PublicationYear,
                @Language,@TotalCopies,@available,@ShelfLocation,@Price,@Description,@Status,@actor); SELECT LAST_INSERT_ID();
                """, args, tx);
        await Audit(db, tx, r.CollegeId, actor, "BOOK", id!.Value, args.id.HasValue ? "UPDATED" : "CREATED", r, bookId: id);
        return id.Value;
    });
    public Task<long> SetStatus(string entity, long id, long collegeId, bool status, long actor) => Write(async (db, tx) =>
    {
        var isBook = entity == "BOOK";
        var table = isBook ? "library_books" : "library_categories";
        var key = isBook ? "book_id" : "category_id";
        await Lock(db, tx, table, key, id, collegeId);
        await db.ExecuteAsync($"UPDATE {table} SET status=@status,updated_by=@actor WHERE {key}=@id AND college_id=@collegeId", new { status, actor, id, collegeId }, tx);
        await Audit(db, tx, collegeId, actor, entity, id, "STATUS_CHANGED", new { status }, bookId: isBook ? id : null);
        return id;
    });
    public Task<long> Delete(string entity, long id, long collegeId, long actor) => Write(async (db, tx) =>
    {
        var isBook = entity == "BOOK";
        var table = isBook ? "library_books" : "library_categories";
        var key = isBook ? "book_id" : "category_id";
        var old = await Lock(db, tx, table, key, id, collegeId);
        var count = await db.ExecuteScalarAsync<int>(isBook
            ? "SELECT COUNT(*) FROM library_issues WHERE book_id=@id"
            : "SELECT COUNT(*) FROM library_books WHERE category_id=@id", new { id }, tx);
        Require(count == 0, isBook ? "Book has issue history. Deactivate it instead." : "Category contains books. Deactivate it instead.", 409);
        await Audit(db, tx, collegeId, actor, entity, id, "DELETED", (object)old, bookId: isBook ? id : null);
        await db.ExecuteAsync($"DELETE FROM {table} WHERE {key}=@id AND college_id=@collegeId", new { id, collegeId }, tx);
        return id;
    });
    public Task<long> Issue(LibraryIssueRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        Date(r.IssueDate, "IssueDate"); Require(r.DueDate.Date >= r.IssueDate.Date, "DueDate cannot be before IssueDate.");
        var (memberType, profileId, studentId, facultyId) = ResolveMemberTarget(r.StudentId, r.FacultyId, r.ProfileId, r.MemberType);

        var book = await Lock(db, tx, "library_books", "book_id", r.BookId, r.CollegeId);
        var category = await Lock(db, tx, "library_categories", "category_id", Convert.ToInt64(book.category_id), r.CollegeId);
        Require(Convert.ToInt32(book.status) == 1 && Convert.ToInt32(category.status) == 1, "Book and category must be active.", 409);
        Require(Convert.ToInt32(book.available_copies) > 0, "No copies available.", 409);

        var profileExists = memberType == "Student"
            ? await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM students WHERE student_id=@profileId AND college_id=@CollegeId AND deleted_at IS NULL", new { profileId, r.CollegeId }, tx)
            : await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM faculty WHERE faculty_id=@profileId AND college_id=@CollegeId AND deleted_at IS NULL", new { profileId, r.CollegeId }, tx);
        Require(profileExists > 0, $"{memberType} not found in this college.", 404);

        var membership = await db.QuerySingleOrDefaultAsync<(long MembershipId, string MembershipStatus, int? BorrowLimit)?>(
            """
            SELECT membership_id AS MembershipId, membership_status AS MembershipStatus, borrow_limit AS BorrowLimit
            FROM library_memberships
            WHERE college_id=@CollegeId AND member_type=@memberType AND profile_id=@profileId
            FOR UPDATE
            """, new { r.CollegeId, memberType, profileId }, tx);
        Require(membership is not null, $"{memberType} is not enrolled in the library. Enroll the member before issuing books.", 403);
        Require(string.Equals(membership!.Value.MembershipStatus, "Active", StringComparison.OrdinalIgnoreCase),
            $"Library membership is {membership.Value.MembershipStatus}. Only Active library members can borrow books.", 403);

        var activeLoans = await db.ExecuteScalarAsync<int>(
            """
            SELECT COUNT(*) FROM library_issues
            WHERE college_id=@CollegeId AND status IN ('ISSUED','OVERDUE')
              AND ((member_type=@memberType AND profile_id=@profileId) OR (@memberType='Student' AND profile_id IS NULL AND student_id=@profileId))
            """, new { r.CollegeId, memberType, profileId }, tx);

        var defaultLimit = memberType == "Faculty"
            ? (await db.ExecuteScalarAsync<int?>("SELECT max_faculty_books FROM library_settings WHERE college_id=@CollegeId LIMIT 1", new { r.CollegeId }, tx) ?? 5)
            : (await db.ExecuteScalarAsync<int?>("SELECT max_student_books FROM library_settings WHERE college_id=@CollegeId LIMIT 1", new { r.CollegeId }, tx) ?? 3);
        var effectiveLimit = membership.Value.BorrowLimit ?? defaultLimit;
        Require(activeLoans < effectiveLimit, $"Borrow limit ({effectiveLimit}) reached for this {memberType.ToLowerInvariant()}.", 409);

        var duplicateIssue = await db.ExecuteScalarAsync<int>(
            """
            SELECT COUNT(*) FROM library_issues
            WHERE college_id=@CollegeId AND book_id=@BookId AND status IN ('ISSUED','OVERDUE')
              AND ((member_type=@memberType AND profile_id=@profileId) OR (@memberType='Student' AND profile_id IS NULL AND student_id=@profileId))
            """, new { r.CollegeId, r.BookId, memberType, profileId }, tx);
        Require(duplicateIssue == 0, $"{memberType} already has an active issue for this book.", 409);

        var id = await db.ExecuteScalarAsync<long>("""
            INSERT INTO library_issues (college_id,book_id,student_id,member_type,faculty_id,profile_id,issued_by,issue_date,due_date,remarks)
            VALUES (@CollegeId,@BookId,@studentId,@memberType,@facultyId,@profileId,@actor,@issueDate,@dueDate,@Remarks); SELECT LAST_INSERT_ID();
            """, new { r.CollegeId, r.BookId, studentId, memberType, facultyId, profileId, actor, issueDate = r.IssueDate.Date, dueDate = r.DueDate.Date, r.Remarks }, tx);
        if (memberType.Equals("Faculty", StringComparison.OrdinalIgnoreCase) && facultyId.HasValue)
        {
            await db.ExecuteAsync(@"INSERT INTO faculty_module_notifications
                (college_id,faculty_id,module_key,title,message,target_route,entity_type,entity_id,created_by)
                SELECT @CollegeId,@FacultyId,'library','Library item issued',
                       CONCAT('A library item has been issued to you until ',DATE_FORMAT(@DueDate,'%Y-%m-%d'),'.'),
                       '/faculty-portal/library','library_issue',@IssueId,@Actor;",
                new { CollegeId = r.CollegeId, FacultyId = facultyId.Value, DueDate = r.DueDate.Date, IssueId = id, Actor = actor }, tx);
        }
        await db.ExecuteAsync("UPDATE library_books SET available_copies=available_copies-1,updated_by=@actor WHERE book_id=@BookId", new { actor, r.BookId }, tx);
        await Audit(db, tx, r.CollegeId, actor, "ISSUE", id, "ISSUED", new { r.CollegeId, r.BookId, memberType, profileId, studentId, facultyId, r.IssueDate, r.DueDate, r.Remarks },
            r.BookId, studentId, id, memberType: memberType, facultyId: facultyId, profileId: profileId);
        return id;
    });
    public Task<long> Return(long id, long collegeId, LibraryReturnRequest r, long actor) => Write(async (db, tx) =>
    {
        Date(r.ReturnDate, "ReturnDate");
        // Resolve the immutable book id first; then consistently lock book before issue.
        var bookId = await db.QuerySingleOrDefaultAsync<long?>("SELECT book_id FROM library_issues WHERE issue_id=@id AND college_id=@collegeId", new { id, collegeId }, tx);
        Require(bookId.HasValue, "Issue not found.", 404);
        var book = await Lock(db, tx, "library_books", "book_id", bookId!.Value, collegeId);
        var issue = await Lock(db, tx, "library_issues", "issue_id", id, collegeId);
        Require((string)issue.status is "ISSUED" or "OVERDUE", "Only active issues can be returned; this issue is already closed.", 409);
        Require(r.ReturnDate.Date >= ((DateTime)issue.issue_date).Date, "ReturnDate cannot be before IssueDate.");
        Require(Convert.ToInt32(book.available_copies) < Convert.ToInt32(book.total_copies), "Stock is inconsistent. Correct the stock before returning.", 409);
        await db.ExecuteAsync("UPDATE library_issues SET return_date=@date,returned_by=@actor,status='RETURNED',remarks=COALESCE(@Remarks,remarks) WHERE issue_id=@id", new { date = r.ReturnDate.Date, actor, r.Remarks, id }, tx);
        await db.ExecuteAsync("UPDATE library_books SET available_copies=available_copies+1,updated_by=@actor WHERE book_id=@bookId", new { actor, bookId }, tx);
        await Audit(db, tx, collegeId, actor, "ISSUE", id, "RETURNED", r, bookId, (long?)issue.student_id, id,
            memberType: (string?)issue.member_type, facultyId: (long?)issue.faculty_id, profileId: (long?)issue.profile_id);
        return id;
    });
    public Task<long> AssessFine(LibraryFineRequest r, long actor) => Write(async (db, tx) =>
    {
        Money(r.FineAmount); Require(r.FineAmount > 0, "FineAmount must be positive.");
        Date(r.AssessedDate, "AssessedDate"); r.FineReason = Text(r.FineReason, "FineReason");
        var issue = await Lock(db, tx, "library_issues", "issue_id", r.IssueId, r.CollegeId);
        Require(r.AssessedDate.Date >= ((DateTime)issue.issue_date).Date, "AssessedDate cannot be before IssueDate.");
        Require((string)issue.status != "CANCELLED", "Cannot assess a fine on a cancelled issue.");
        Require(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM library_fines WHERE issue_id=@IssueId", r, tx) == 0, "A fine already exists for this issue.", 409);
        var id = await db.ExecuteScalarAsync<long>("""
            INSERT INTO library_fines (college_id,issue_id,fine_reason,fine_amount,assessed_date,remarks,created_by)
            VALUES (@CollegeId,@IssueId,@FineReason,@FineAmount,@date,@Remarks,@actor); SELECT LAST_INSERT_ID();
            """, new { r.CollegeId, r.IssueId, r.FineReason, r.FineAmount, date = r.AssessedDate.Date, r.Remarks, actor }, tx);
        await Audit(db, tx, r.CollegeId, actor, "FINE", id, "ASSESSED", r, Convert.ToInt64(issue.book_id), (long?)issue.student_id, r.IssueId, id,
            memberType: (string?)issue.member_type, facultyId: (long?)issue.faculty_id, profileId: (long?)issue.profile_id);
        return id;
    });
    public Task<long> PayFine(long id, long collegeId, LibraryFinePaymentRequest r, long actor) => Write(async (db, tx) =>
    {
        Money(r.Amount); Require(r.Amount > 0, "Amount must be positive."); Date(r.PaymentDate, "PaymentDate");
        r.PaymentMethod = Text(r.PaymentMethod, "PaymentMethod").ToUpperInvariant(); r.ReceiptNo = Text(r.ReceiptNo, "ReceiptNo");
        Require(new[] { "CASH", "UPI", "CARD", "BANK_TRANSFER", "CHEQUE", "ONLINE" }.Contains(r.PaymentMethod), "Unsupported PaymentMethod.");
        var fine = await Lock(db, tx, "library_fines", "fine_id", id, collegeId);
        Require((string)fine.status is "UNPAID" or "PARTIALLY_PAID", "Fine is already paid or waived.", 409);
        Require(r.PaymentDate.Date >= ((DateTime)fine.assessed_date).Date, "PaymentDate cannot be before AssessedDate.");
        decimal paid = Convert.ToDecimal(fine.paid_amount) + r.Amount;
        Require(paid <= Convert.ToDecimal(fine.fine_amount), "Payment exceeds the outstanding balance.", 409);
        await db.ExecuteAsync("""
            INSERT INTO library_fine_payments (college_id,fine_id,amount,payment_method,receipt_no,payment_date,remarks,received_by)
            VALUES (@collegeId,@id,@Amount,@PaymentMethod,@ReceiptNo,@date,@Remarks,@actor)
            """, new { collegeId, id, r.Amount, r.PaymentMethod, r.ReceiptNo, date = r.PaymentDate.Date, r.Remarks, actor }, tx);
        var status = paid == Convert.ToDecimal(fine.fine_amount) ? "PAID" : "PARTIALLY_PAID";
        await db.ExecuteAsync("UPDATE library_fines SET paid_amount=@paid,status=@status,paid_date=@date,payment_method=@PaymentMethod,updated_by=@actor WHERE fine_id=@id", new { paid, status, date = r.PaymentDate.Date, r.PaymentMethod, actor, id }, tx);
        var issue = await db.QuerySingleAsync("SELECT book_id,student_id,member_type,faculty_id,profile_id FROM library_issues WHERE issue_id=@issueId", new { issueId = (long)fine.issue_id }, tx);
        await Audit(db, tx, collegeId, actor, "FINE", id, "PAYMENT_RECEIVED", r, Convert.ToInt64(issue.book_id), (long?)issue.student_id, Convert.ToInt64(fine.issue_id), id,
            memberType: (string?)issue.member_type, facultyId: (long?)issue.faculty_id, profileId: (long?)issue.profile_id);
        return id;
    });
    public Task<long> WaiveFine(long id, long collegeId, LibraryFineWaiverRequest r, long actor) => Write(async (db, tx) =>
    {
        r.Reason = Text(r.Reason, "Reason");
        var fine = await Lock(db, tx, "library_fines", "fine_id", id, collegeId);
        Require((string)fine.status is "UNPAID" or "PARTIALLY_PAID", "Fine is already paid or waived.", 409);
        await db.ExecuteAsync("UPDATE library_fines SET status='WAIVED',remarks=@Reason,updated_by=@actor WHERE fine_id=@id", new { r.Reason, actor, id }, tx);
        var issue = await db.QuerySingleAsync("SELECT book_id,student_id,member_type,faculty_id,profile_id FROM library_issues WHERE issue_id=@issueId", new { issueId = (long)fine.issue_id }, tx);
        await Audit(db, tx, collegeId, actor, "FINE", id, "BALANCE_WAIVED", new { r.Reason, waivedAmount = Convert.ToDecimal(fine.fine_amount) - Convert.ToDecimal(fine.paid_amount) }, Convert.ToInt64(issue.book_id), (long?)issue.student_id, Convert.ToInt64(fine.issue_id), id,
            memberType: (string?)issue.member_type, facultyId: (long?)issue.faculty_id, profileId: (long?)issue.profile_id);
        return id;
    });

    // ============================================================
    // MISSING OPERATIONS FOR LIBRARIAN PORTAL
    // ============================================================

    public async Task EnsureMissingTablesExist(long collegeId)
    {
        try
        {
            await using var db = _tenantConnections.CreateConnection();
            await db.OpenAsync();
            await db.ExecuteAsync("""
                CREATE TABLE IF NOT EXISTS library_authors_publishers (
                    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    type VARCHAR(30) NOT NULL,
                    name VARCHAR(200) NOT NULL,
                    books VARCHAR(500) NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    created_by BIGINT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    KEY idx_library_ap_college (college_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

                CREATE TABLE IF NOT EXISTS library_inventory (
                    inventory_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    book_id BIGINT NOT NULL,
                    accession_no VARCHAR(50) NOT NULL,
                    shelf_location VARCHAR(100) NULL,
                    `condition` VARCHAR(30) NOT NULL DEFAULT 'Available',
                    remarks VARCHAR(500) NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    created_by BIGINT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    UNIQUE KEY uq_library_inv_acc (college_id, accession_no),
                    KEY idx_library_inv_college (college_id),
                    KEY idx_library_inv_book (book_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

                CREATE TABLE IF NOT EXISTS library_reservations (
                    reservation_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    book_id BIGINT NOT NULL,
                    student_id BIGINT NULL,
                    faculty_id BIGINT NULL,
                    member_name VARCHAR(200) NULL,
                    member_type VARCHAR(50) NOT NULL DEFAULT 'Student',
                    request_date DATE NOT NULL,
                    status VARCHAR(30) NOT NULL DEFAULT 'Pending',
                    remarks VARCHAR(500) NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    created_by BIGINT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    KEY idx_library_res_college (college_id),
                    KEY idx_library_res_book (book_id),
                    KEY idx_library_res_status (status)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

                CREATE TABLE IF NOT EXISTS library_faculty_accounts (
                    account_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    employee_id VARCHAR(50) NOT NULL,
                    name VARCHAR(200) NOT NULL,
                    department VARCHAR(100) NOT NULL,
                    membership_status VARCHAR(30) NOT NULL DEFAULT 'Active',
                    borrow_limit INT NOT NULL DEFAULT 5,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    created_by BIGINT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    UNIQUE KEY uq_library_fac_emp (college_id, employee_id),
                    KEY idx_library_fac_college (college_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

                CREATE TABLE IF NOT EXISTS library_fine_rules (
                    rule_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    fine_per_day DECIMAL(10,2) NOT NULL DEFAULT 5.00,
                    grace_period_days INT NOT NULL DEFAULT 0,
                    maximum_fine DECIMAL(10,2) NOT NULL DEFAULT 500.00,
                    lost_book_charge DECIMAL(10,2) NOT NULL DEFAULT 1200.00,
                    damaged_book_charge DECIMAL(10,2) NOT NULL DEFAULT 300.00,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    UNIQUE KEY uq_library_fine_rules_col (college_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

                CREATE TABLE IF NOT EXISTS library_settings (
                    setting_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    library_name VARCHAR(200) NOT NULL DEFAULT 'Central Library',
                    opening_time VARCHAR(10) NOT NULL DEFAULT '08:00',
                    closing_time VARCHAR(10) NOT NULL DEFAULT '18:00',
                    max_student_books INT NOT NULL DEFAULT 3,
                    max_faculty_books INT NOT NULL DEFAULT 5,
                    borrowing_days INT NOT NULL DEFAULT 14,
                    renewal_limit INT NOT NULL DEFAULT 2,
                    reservation_limit INT NOT NULL DEFAULT 2,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    UNIQUE KEY uq_library_settings_col (college_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

                CREATE TABLE IF NOT EXISTS library_notifications (
                    notification_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    title VARCHAR(255) NOT NULL,
                    detail VARCHAR(1000) NOT NULL,
                    notification_type VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
                    is_read TINYINT(1) NOT NULL DEFAULT 0,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    read_at DATETIME NULL,
                    created_by BIGINT NULL,
                    KEY idx_library_notif_col (college_id),
                    KEY idx_library_notif_read (is_read)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

                CREATE TABLE IF NOT EXISTS library_memberships (
                    membership_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    member_type VARCHAR(20) NOT NULL,
                    profile_id BIGINT NOT NULL,
                    member_code VARCHAR(50) NULL,
                    member_name VARCHAR(200) NOT NULL,
                    department VARCHAR(150) NULL,
                    membership_status VARCHAR(20) NOT NULL DEFAULT 'Active',
                    borrow_limit INT NULL,
                    enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    deactivated_at DATETIME NULL,
                    remarks VARCHAR(500) NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    created_by BIGINT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    UNIQUE KEY uq_library_member_profile (college_id, member_type, profile_id),
                    KEY idx_library_member_college_status (college_id, member_type, membership_status),
                    KEY idx_library_member_code (college_id, member_code)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
                """);
        }
        catch { }
    }

    public Task<long> RenewIssue(long id, long collegeId, LibraryRenewRequest r, long actor) => Write(async (db, tx) =>
    {
        var issue = await Lock(db, tx, "library_issues", "issue_id", id, collegeId);
        Require((string)issue.status is "ISSUED" or "OVERDUE", "Only active or overdue issues can be renewed.", 409);
        Require(r.DueDate.Date >= DateTime.Today, "New due date cannot be in the past.");
        Require(r.DueDate.Date > ((DateTime)issue.issue_date).Date, "New due date must be after the issue date.");
        var oldDueDate = (DateTime)issue.due_date;
        await db.ExecuteAsync("UPDATE library_issues SET due_date=@dueDate, status='ISSUED', remarks=COALESCE(@remarks, remarks) WHERE issue_id=@id AND college_id=@collegeId",
            new { dueDate = r.DueDate.Date, remarks = Optional(r.Remarks), id, collegeId }, tx);
        await Audit(db, tx, collegeId, actor, "ISSUE", id, "RENEWED", new { oldDueDate, newDueDate = r.DueDate.Date, r.Remarks },
            Convert.ToInt64(issue.book_id), (long?)issue.student_id, id,
            memberType: (string?)issue.member_type, facultyId: (long?)issue.faculty_id, profileId: (long?)issue.profile_id);
        return id;
    });

    public Task<long> SaveAuthorPublisher(long? id, LibraryAuthorPublisherRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        r.Name = Text(r.Name, "Name");
        r.Type = Text(r.Type, "Type");
        Require(r.Type is "Author" or "Publisher", "Type must be 'Author' or 'Publisher'.");
        if (id.HasValue) await Lock(db, tx, "library_authors_publishers", "id", id.Value, r.CollegeId);
        var args = new { r.CollegeId, r.Type, r.Name, Books = Optional(r.Books), actor, id };
        if (id.HasValue)
        {
            await db.ExecuteAsync("UPDATE library_authors_publishers SET type=@Type, name=@Name, books=@Books, updated_by=@actor WHERE id=@id AND college_id=@CollegeId", args, tx);
        }
        else
        {
            id = await db.ExecuteScalarAsync<long>("INSERT INTO library_authors_publishers (college_id, type, name, books, created_by) VALUES (@CollegeId, @Type, @Name, @Books, @actor); SELECT LAST_INSERT_ID();", args, tx);
        }
        await Audit(db, tx, r.CollegeId, actor, "AUTHOR_PUBLISHER", id!.Value, args.id.HasValue ? "UPDATED" : "CREATED", r);
        return id.Value;
    });

    public Task<long> DeleteAuthorPublisher(long id, long collegeId, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        var old = await Lock(db, tx, "library_authors_publishers", "id", id, collegeId);
        await db.ExecuteAsync("DELETE FROM library_authors_publishers WHERE id=@id AND college_id=@collegeId", new { id, collegeId }, tx);
        await Audit(db, tx, collegeId, actor, "AUTHOR_PUBLISHER", id, "DELETED", (object)old);
        return id;
    });

    public Task<long> SaveInventoryCopy(long? id, LibraryInventoryRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        r.AccessionNo = Text(r.AccessionNo, "AccessionNo");
        var book = await Lock(db, tx, "library_books", "book_id", r.BookId, r.CollegeId);
        if (id.HasValue) await Lock(db, tx, "library_inventory", "inventory_id", id.Value, r.CollegeId);
        var duplicate = await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM library_inventory WHERE college_id=@CollegeId AND (@id IS NULL OR inventory_id<>@id) AND LOWER(TRIM(accession_no))=LOWER(@AccessionNo)", new { r.CollegeId, r.AccessionNo, id }, tx);
        Require(duplicate == 0, "Accession number already exists in inventory.", 409);
        var args = new { r.CollegeId, r.BookId, r.AccessionNo, ShelfLocation = Optional(r.ShelfLocation) ?? (string?)book.shelf_location, Condition = Optional(r.Condition) ?? "Available", Remarks = Optional(r.Remarks), actor, id };
        if (id.HasValue)
        {
            await db.ExecuteAsync("UPDATE library_inventory SET accession_no=@AccessionNo, shelf_location=@ShelfLocation, `condition`=@Condition, remarks=@Remarks, updated_by=@actor WHERE inventory_id=@id AND college_id=@CollegeId", args, tx);
        }
        else
        {
            id = await db.ExecuteScalarAsync<long>("INSERT INTO library_inventory (college_id, book_id, accession_no, shelf_location, `condition`, remarks, created_by) VALUES (@CollegeId, @BookId, @AccessionNo, @ShelfLocation, @Condition, @Remarks, @actor); SELECT LAST_INSERT_ID();", args, tx);
            await db.ExecuteAsync("UPDATE library_books SET total_copies = total_copies + 1, available_copies = available_copies + 1 WHERE book_id=@BookId", new { r.BookId }, tx);
        }
        await Audit(db, tx, r.CollegeId, actor, "INVENTORY", id!.Value, args.id.HasValue ? "UPDATED" : "CREATED", r, bookId: r.BookId);
        return id.Value;
    });

    public Task<long> SetInventoryCondition(long id, long collegeId, string condition, string? remarks, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        condition = Text(condition, "Condition");
        Require(new[] { "Available", "Damaged", "Lost", "Missing", "Withdrawn" }.Contains(condition), "Invalid inventory condition.");
        var item = await Lock(db, tx, "library_inventory", "inventory_id", id, collegeId);
        var oldCondition = (string)item.condition;
        var bookId = Convert.ToInt64(item.book_id);
        await db.ExecuteAsync("UPDATE library_inventory SET `condition`=@condition, remarks=COALESCE(@remarks, remarks), updated_by=@actor WHERE inventory_id=@id AND college_id=@collegeId", new { condition, remarks = Optional(remarks), actor, id, collegeId }, tx);
        if (oldCondition == "Available" && condition != "Available")
            await db.ExecuteAsync("UPDATE library_books SET available_copies = GREATEST(0, available_copies - 1) WHERE book_id=@bookId", new { bookId }, tx);
        else if (oldCondition != "Available" && condition == "Available")
            await db.ExecuteAsync("UPDATE library_books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE book_id=@bookId", new { bookId }, tx);
        await Audit(db, tx, collegeId, actor, "INVENTORY", id, "CONDITION_CHANGED", new { oldCondition, newCondition = condition, remarks }, bookId: bookId);
        return id;
    });

    public Task<long> DeleteInventoryCopy(long id, long collegeId, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        var item = await Lock(db, tx, "library_inventory", "inventory_id", id, collegeId);
        var bookId = Convert.ToInt64(item.book_id);
        var isAvailable = (string)item.condition == "Available";
        await db.ExecuteAsync("DELETE FROM library_inventory WHERE inventory_id=@id AND college_id=@collegeId", new { id, collegeId }, tx);
        await db.ExecuteAsync("UPDATE library_books SET total_copies = GREATEST(1, total_copies - 1)" + (isAvailable ? ", available_copies = GREATEST(0, available_copies - 1)" : "") + " WHERE book_id=@bookId", new { bookId }, tx);
        await Audit(db, tx, collegeId, actor, "INVENTORY", id, "DELETED", (object)item, bookId: bookId);
        return id;
    });

    public Task<long> SaveReservation(long? id, LibraryReservationRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        var book = await Lock(db, tx, "library_books", "book_id", r.BookId, r.CollegeId);
        Require(Convert.ToInt32(book.status) == 1, "Book must be active to reserve.", 409);

        var (memberType, profileId, studentId, facultyId) = ResolveMemberTarget(r.StudentId, r.FacultyId, r.ProfileId, r.MemberType);
        var profileName = memberType == "Student"
            ? await db.QuerySingleOrDefaultAsync<string>("SELECT full_name FROM students WHERE student_id=@profileId AND college_id=@CollegeId AND deleted_at IS NULL", new { profileId, r.CollegeId }, tx)
            : await db.QuerySingleOrDefaultAsync<string>("SELECT faculty_name FROM faculty WHERE faculty_id=@profileId AND college_id=@CollegeId AND deleted_at IS NULL", new { profileId, r.CollegeId }, tx);
        Require(!string.IsNullOrWhiteSpace(profileName), $"{memberType} not found in this college.", 404);

        var membershipStatus = await db.QuerySingleOrDefaultAsync<string?>(
            """
            SELECT membership_status
            FROM library_memberships
            WHERE college_id=@CollegeId AND member_type=@memberType AND profile_id=@profileId
            LIMIT 1
            """, new { r.CollegeId, memberType, profileId }, tx);
        Require(!string.IsNullOrWhiteSpace(membershipStatus),
            $"{memberType} is not enrolled in the library. Enroll the member before creating reservations.", 403);
        Require(string.Equals(membershipStatus, "Active", StringComparison.OrdinalIgnoreCase),
            $"Library membership is {membershipStatus}. Only Active library members can reserve books.", 403);

        var memberName = Optional(r.MemberName) ?? profileName!;
        var args = new { r.CollegeId, r.BookId, studentId, facultyId, profileId, MemberName = memberName, MemberType = memberType, RequestDate = r.RequestDate.Date, Remarks = Optional(r.Remarks), actor, id };
        if (id.HasValue)
        {
            await db.ExecuteAsync("UPDATE library_reservations SET book_id=@BookId, student_id=@studentId, faculty_id=@facultyId, profile_id=@profileId, member_name=@MemberName, member_type=@MemberType, request_date=@RequestDate, remarks=@Remarks, updated_by=@actor WHERE reservation_id=@id AND college_id=@CollegeId", args, tx);
        }
        else
        {
            id = await db.ExecuteScalarAsync<long>("INSERT INTO library_reservations (college_id, book_id, student_id, faculty_id, profile_id, member_name, member_type, request_date, status, remarks, created_by) VALUES (@CollegeId, @BookId, @studentId, @facultyId, @profileId, @MemberName, @MemberType, @RequestDate, 'Pending', @Remarks, @actor); SELECT LAST_INSERT_ID();", args, tx);
            await db.ExecuteAsync("""
                INSERT INTO library_notifications (college_id, title, detail, notification_type, is_read, created_by)
                VALUES (@CollegeId, 'New reservation request', @Detail, 'RESERVATION', 0, @actor)
                """, new
            {
                r.CollegeId,
                Detail = $"{memberType} member {memberName} requested '{Convert.ToString(book.title) ?? "a book"}'.",
                actor,
            }, tx);
        }
        await Audit(db, tx, r.CollegeId, actor, "RESERVATION", id!.Value, args.id.HasValue ? "UPDATED" : "REQUESTED", args,
            bookId: r.BookId, studentId: studentId, memberType: memberType, facultyId: facultyId, profileId: profileId);
        return id.Value;
    });

    public Task<long> SetReservationStatus(long id, long collegeId, string status, string? remarks, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        status = Text(status, "Status");
        Require(new[] { "Pending", "Approved", "Rejected", "Cancelled", "Fulfilled" }.Contains(status), "Invalid reservation status.");
        var item = await Lock(db, tx, "library_reservations", "reservation_id", id, collegeId);
        await db.ExecuteAsync("UPDATE library_reservations SET status=@status, remarks=COALESCE(@remarks, remarks), updated_by=@actor WHERE reservation_id=@id AND college_id=@collegeId", new { status, remarks = Optional(remarks), actor, id, collegeId }, tx);
        await Audit(db, tx, collegeId, actor, "RESERVATION", id, status.ToUpperInvariant(), new { status, remarks }, bookId: Convert.ToInt64(item.book_id), studentId: (long?)item.student_id);
        return id;
    });

    public Task<long> DeleteReservation(long id, long collegeId, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        var old = await Lock(db, tx, "library_reservations", "reservation_id", id, collegeId);
        await db.ExecuteAsync("DELETE FROM library_reservations WHERE reservation_id=@id AND college_id=@collegeId", new { id, collegeId }, tx);
        await Audit(db, tx, collegeId, actor, "RESERVATION", id, "DELETED", (object)old);
        return id;
    });

    public Task<long> SaveFacultyAccount(long? id, LibraryFacultyAccountRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        r.EmployeeId = Text(r.EmployeeId, "EmployeeId");
        r.Name = Text(r.Name, "Name");
        r.Department = Text(r.Department, "Department");
        Require(new[] { "Active", "Suspended", "Inactive" }.Contains(r.MembershipStatus), "Invalid membership status.");
        Require(r.BorrowLimit is >= 1 and <= 20, "Borrow limit must be between 1 and 20.");
        if (id.HasValue) await Lock(db, tx, "library_faculty_accounts", "account_id", id.Value, r.CollegeId);
        var duplicate = await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM library_faculty_accounts WHERE college_id=@CollegeId AND (@id IS NULL OR account_id<>@id) AND LOWER(TRIM(employee_id))=LOWER(@EmployeeId)", new { r.CollegeId, r.EmployeeId, id }, tx);
        Require(duplicate == 0, "Employee ID already registered in faculty library accounts.", 409);
        var args = new { r.CollegeId, r.EmployeeId, r.Name, r.Department, r.MembershipStatus, r.BorrowLimit, actor, id };
        if (id.HasValue)
        {
            await db.ExecuteAsync("UPDATE library_faculty_accounts SET employee_id=@EmployeeId, name=@Name, department=@Department, membership_status=@MembershipStatus, borrow_limit=@BorrowLimit, updated_by=@actor WHERE account_id=@id AND college_id=@CollegeId", args, tx);
        }
        else
        {
            id = await db.ExecuteScalarAsync<long>("INSERT INTO library_faculty_accounts (college_id, employee_id, name, department, membership_status, borrow_limit, created_by) VALUES (@CollegeId, @EmployeeId, @Name, @Department, @MembershipStatus, @BorrowLimit, @actor); SELECT LAST_INSERT_ID();", args, tx);
        }
        await Audit(db, tx, r.CollegeId, actor, "FACULTY_ACCOUNT", id!.Value, args.id.HasValue ? "UPDATED" : "CREATED", r);
        return id.Value;
    });

    public Task<long> DeleteFacultyAccount(long id, long collegeId, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        var old = await Lock(db, tx, "library_faculty_accounts", "account_id", id, collegeId);
        await db.ExecuteAsync("DELETE FROM library_faculty_accounts WHERE account_id=@id AND college_id=@collegeId", new { id, collegeId }, tx);
        await Audit(db, tx, collegeId, actor, "FACULTY_ACCOUNT", id, "DELETED", (object)old);
        return id;
    });

    public async Task<dynamic> GetFineRules(long collegeId)
    {
        await EnsureMissingTablesExist(collegeId);
        var rows = await Query("SELECT * FROM library_fine_rules WHERE college_id=@collegeId", new { collegeId });
        if (rows.Count > 0) return rows[0];
        return new { rule_id = 0L, college_id = collegeId, fine_per_day = 5.00m, grace_period_days = 0, maximum_fine = 500.00m, lost_book_charge = 1200.00m, damaged_book_charge = 300.00m };
    }

    public Task<long> SaveFineRules(LibraryFineRulesRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        Require(r.FinePerDay >= 0, "FinePerDay cannot be negative.");
        Require(r.GracePeriodDays >= 0, "GracePeriodDays cannot be negative.");
        Require(r.MaximumFine >= 0, "MaximumFine cannot be negative.");
        Require(r.LostBookCharge >= 0, "LostBookCharge cannot be negative.");
        Require(r.DamagedBookCharge >= 0, "DamagedBookCharge cannot be negative.");
        await db.ExecuteAsync("""
            INSERT INTO library_fine_rules (college_id, fine_per_day, grace_period_days, maximum_fine, lost_book_charge, damaged_book_charge, updated_by)
            VALUES (@CollegeId, @FinePerDay, @GracePeriodDays, @MaximumFine, @LostBookCharge, @DamagedBookCharge, @actor)
            ON DUPLICATE KEY UPDATE fine_per_day=@FinePerDay, grace_period_days=@GracePeriodDays, maximum_fine=@MaximumFine,
                                    lost_book_charge=@LostBookCharge, damaged_book_charge=@DamagedBookCharge, updated_by=@actor, updated_at=CURRENT_TIMESTAMP;
            """, new { r.CollegeId, r.FinePerDay, r.GracePeriodDays, r.MaximumFine, r.LostBookCharge, r.DamagedBookCharge, actor }, tx);
        var id = await db.ExecuteScalarAsync<long>("SELECT rule_id FROM library_fine_rules WHERE college_id=@CollegeId", new { r.CollegeId }, tx);
        await Audit(db, tx, r.CollegeId, actor, "FINE_RULES", id, "CONFIGURED", r);
        return id;
    });

    public async Task<dynamic> GetSettings(long collegeId)
    {
        await EnsureMissingTablesExist(collegeId);
        var rows = await Query("SELECT * FROM library_settings WHERE college_id=@collegeId", new { collegeId });
        if (rows.Count > 0) return rows[0];
        return new { setting_id = 0L, college_id = collegeId, library_name = "Central Library", opening_time = "08:00", closing_time = "18:00", max_student_books = 3, max_faculty_books = 5, borrowing_days = 14, renewal_limit = 2, reservation_limit = 2 };
    }

    public Task<long> SaveSettings(LibrarySettingsRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        r.LibraryName = Text(r.LibraryName, "LibraryName");
        r.OpeningTime = Text(r.OpeningTime, "OpeningTime");
        r.ClosingTime = Text(r.ClosingTime, "ClosingTime");
        Require(r.MaxStudentBooks is >= 1 and <= 50, "MaxStudentBooks must be 1–50.");
        Require(r.MaxFacultyBooks is >= 1 and <= 50, "MaxFacultyBooks must be 1–50.");
        Require(r.BorrowingDays is >= 1 and <= 365, "BorrowingDays must be 1–365.");
        Require(r.RenewalLimit is >= 0 and <= 10, "RenewalLimit must be 0–10.");
        Require(r.ReservationLimit is >= 0 and <= 10, "ReservationLimit must be 0–10.");
        await db.ExecuteAsync("""
            INSERT INTO library_settings (college_id, library_name, opening_time, closing_time, max_student_books, max_faculty_books, borrowing_days, renewal_limit, reservation_limit, updated_by)
            VALUES (@CollegeId, @LibraryName, @OpeningTime, @ClosingTime, @MaxStudentBooks, @MaxFacultyBooks, @BorrowingDays, @RenewalLimit, @ReservationLimit, @actor)
            ON DUPLICATE KEY UPDATE library_name=@LibraryName, opening_time=@OpeningTime, closing_time=@ClosingTime,
                                    max_student_books=@MaxStudentBooks, max_faculty_books=@MaxFacultyBooks,
                                    borrowing_days=@BorrowingDays, renewal_limit=@RenewalLimit, reservation_limit=@ReservationLimit,
                                    updated_by=@actor, updated_at=CURRENT_TIMESTAMP;
            """, new { r.CollegeId, r.LibraryName, r.OpeningTime, r.ClosingTime, r.MaxStudentBooks, r.MaxFacultyBooks, r.BorrowingDays, r.RenewalLimit, r.ReservationLimit, actor }, tx);
        var id = await db.ExecuteScalarAsync<long>("SELECT setting_id FROM library_settings WHERE college_id=@CollegeId", new { r.CollegeId }, tx);
        await Audit(db, tx, r.CollegeId, actor, "SETTINGS", id, "CONFIGURED", r);
        return id;
    });

    public Task<long> CreateNotification(LibraryNotificationRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        r.Title = Text(r.Title, "Title");
        r.Detail = Text(r.Detail, "Detail");
        var id = await db.ExecuteScalarAsync<long>("""
            INSERT INTO library_notifications (college_id, title, detail, notification_type, is_read, created_by)
            VALUES (@CollegeId, @Title, @Detail, @NotificationType, 0, @actor); SELECT LAST_INSERT_ID();
            """, new { r.CollegeId, r.Title, r.Detail, NotificationType = Optional(r.NotificationType) ?? "GENERAL", actor }, tx);
        return id;
    });

    public Task<long> MarkNotificationRead(long id, long collegeId, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        await db.ExecuteAsync("UPDATE library_notifications SET is_read=1, read_at=CURRENT_TIMESTAMP WHERE notification_id=@id AND college_id=@collegeId", new { id, collegeId }, tx);
        return id;
    });

    public Task<int> MarkAllNotificationsRead(long collegeId, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        return await db.ExecuteAsync("UPDATE library_notifications SET is_read=1, read_at=CURRENT_TIMESTAMP WHERE college_id=@collegeId AND is_read=0", new { collegeId }, tx);
    });

    public async Task<object> StockVerification(long collegeId)
    {
        await EnsureMissingTablesExist(collegeId);
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        var counts = await db.QuerySingleOrDefaultAsync("""
            SELECT
                COALESCE(SUM(total_copies), 0) AS catalogTotalCopies,
                COALESCE(SUM(available_copies), 0) AS catalogAvailableCopies,
                COUNT(book_id) AS totalTitles
            FROM library_books WHERE college_id=@collegeId
            """, new { collegeId });
        var invCounts = await db.QuerySingleOrDefaultAsync("""
            SELECT
                COUNT(*) AS totalRegisteredCopies,
                SUM(`condition`='Available') AS availableCopies,
                SUM(`condition`='Damaged') AS damagedCopies,
                SUM(`condition`='Lost') AS lostCopies,
                SUM(`condition`='Missing') AS missingCopies,
                SUM(`condition`='Withdrawn') AS withdrawnCopies
            FROM library_inventory WHERE college_id=@collegeId
            """, new { collegeId });
        return new
        {
            totalTitles = Convert.ToInt64(counts?.totalTitles ?? 0),
            catalogTotalCopies = Convert.ToInt64(counts?.catalogTotalCopies ?? 0),
            catalogAvailableCopies = Convert.ToInt64(counts?.catalogAvailableCopies ?? 0),
            totalRegisteredCopies = Convert.ToInt64(invCounts?.totalRegisteredCopies ?? 0),
            availableCopies = Convert.ToInt64(invCounts?.availableCopies ?? 0),
            damagedCopies = Convert.ToInt64(invCounts?.damagedCopies ?? 0),
            lostCopies = Convert.ToInt64(invCounts?.lostCopies ?? 0),
            missingCopies = Convert.ToInt64(invCounts?.missingCopies ?? 0),
            withdrawnCopies = Convert.ToInt64(invCounts?.withdrawnCopies ?? 0)
        };
    }

    public async Task<object> GetReportsSummary(long collegeId)
    {
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        var books = await db.QuerySingleOrDefaultAsync("""
            SELECT COUNT(book_id) AS totalBooks, COALESCE(SUM(total_copies), 0) AS totalCopies, COALESCE(SUM(available_copies), 0) AS availableCopies
            FROM library_books WHERE college_id=@collegeId
            """, new { collegeId });
        var issues = await db.QuerySingleOrDefaultAsync("""
            SELECT
                COUNT(*) AS totalIssues,
                SUM(status='ISSUED' AND due_date >= CURDATE()) AS activeIssues,
                SUM(status='ISSUED' AND due_date < CURDATE() OR status='OVERDUE') AS overdueIssues,
                SUM(status='RETURNED') AS returnedIssues,
                SUM(status='LOST') AS lostIssues
            FROM library_issues WHERE college_id=@collegeId
            """, new { collegeId });
        var fines = await db.QuerySingleOrDefaultAsync("""
            SELECT
                COUNT(*) AS totalFines,
                COALESCE(SUM(fine_amount), 0) AS totalFineAmount,
                COALESCE(SUM(paid_amount), 0) AS totalPaidAmount,
                COALESCE(SUM(CASE WHEN status='WAIVED' THEN 0 ELSE fine_amount - paid_amount END), 0) AS totalOutstandingAmount
            FROM library_fines WHERE college_id=@collegeId
            """, new { collegeId });
        var borrowers = await db.ExecuteScalarAsync<long>("SELECT COUNT(DISTINCT CONCAT(COALESCE(member_type,'Student'), ':', COALESCE(profile_id, student_id))) FROM library_issues WHERE college_id=@collegeId", new { collegeId });
        return new
        {
            totalBooks = Convert.ToInt64(books?.totalBooks ?? 0),
            totalCopies = Convert.ToInt64(books?.totalCopies ?? 0),
            availableCopies = Convert.ToInt64(books?.availableCopies ?? 0),
            issuedCopies = Convert.ToInt64(books?.totalCopies ?? 0) - Convert.ToInt64(books?.availableCopies ?? 0),
            totalIssues = Convert.ToInt64(issues?.totalIssues ?? 0),
            activeIssues = Convert.ToInt64(issues?.activeIssues ?? 0),
            overdueIssues = Convert.ToInt64(issues?.overdueIssues ?? 0),
            returnedIssues = Convert.ToInt64(issues?.returnedIssues ?? 0),
            lostIssues = Convert.ToInt64(issues?.lostIssues ?? 0),
            activeBorrowers = borrowers,
            totalFinesAssessed = Convert.ToDecimal(fines?.totalFineAmount ?? 0),
            totalFinesCollected = Convert.ToDecimal(fines?.totalPaidAmount ?? 0),
            totalFinesOutstanding = Convert.ToDecimal(fines?.totalOutstandingAmount ?? 0)
        };
    }

    public async Task<object> GetMostBorrowedBooks(long collegeId, string? from, string? to, int limit)
    {
        limit = Math.Clamp(limit, 1, 100);
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        return await db.QueryAsync("""
            SELECT b.book_id AS bookId, b.title AS bookTitle, b.author, c.category_name AS category,
                   COUNT(i.issue_id) AS loanCount, MAX(i.issue_date) AS lastIssueDate
            FROM library_issues i
            JOIN library_books b ON b.book_id=i.book_id
            JOIN library_categories c ON c.category_id=b.category_id
            WHERE i.college_id=@collegeId
              AND (@from IS NULL OR i.issue_date >= @from)
              AND (@to IS NULL OR i.issue_date <= @to)
            GROUP BY b.book_id, b.title, b.author, c.category_name
            ORDER BY loanCount DESC, b.title ASC
            LIMIT @limit
            """, new { collegeId, from = Optional(from), to = Optional(to), limit });
    }

    public async Task<object> GetOverdueReport(long collegeId, int page, int pageSize)
    {
        Require(page >= 1 && pageSize is >= 1 and <= 200, "page must be >= 1 and pageSize must be 1–200.");
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        var where = """
            WHERE i.college_id=@collegeId
              AND (i.status='OVERDUE' OR (i.status='ISSUED' AND i.due_date < CURDATE()))
            """;
        var total = await db.ExecuteScalarAsync<long>("SELECT COUNT(*) FROM library_issues i " + where, new { collegeId });
        var items = await db.QueryAsync("""
            SELECT i.issue_id AS issueId, i.book_id AS bookId, b.title AS bookTitle, b.accession_no AS accessionNo,
                   COALESCE(i.member_type, 'Student') AS memberType,
                   COALESCE(i.profile_id, i.student_id) AS profileId,
                   i.student_id AS studentId, i.faculty_id AS facultyId,
                   COALESCE(s.student_code, f.faculty_code) AS memberCode,
                   COALESCE(s.full_name, f.faculty_name) AS memberName,
                   s.student_code AS studentCode, s.full_name AS studentName,
                   i.issue_date AS issueDate, i.due_date AS dueDate,
                   DATEDIFF(CURDATE(), i.due_date) AS overdueDays,
                   fines.fine_amount AS fineAmount, fines.paid_amount AS paidAmount, fines.status AS fineStatus
            FROM library_issues i
            JOIN library_books b ON b.book_id=i.book_id
            LEFT JOIN students s ON s.student_id=i.student_id AND i.member_type='Student'
            LEFT JOIN faculty f ON f.faculty_id=COALESCE(i.faculty_id, i.profile_id) AND i.member_type='Faculty'
            LEFT JOIN library_fines fines ON fines.issue_id=i.issue_id
            """ + where + " ORDER BY i.due_date ASC LIMIT @pageSize OFFSET @offset",
            new { collegeId, pageSize, offset = (page - 1) * pageSize });
        return new { items, totalRecords = total, pageNumber = page, pageSize };
    }

    // ============================================================
    // LIBRARY MEMBERSHIP & PROFILE DIRECTORIES
    // ============================================================

    public async Task<object> ListStudentDirectoryAsync(long collegeId, string? search, string? statusFilter, int page, int pageSize)
    {
        await EnsureMissingTablesExist(collegeId);
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();

        var cleanSearch = Optional(search);
        var term = cleanSearch is null ? null : $"%{cleanSearch}%";
        var cleanStatus = Optional(statusFilter);

        var where = """
            WHERE s.college_id = @collegeId
              AND s.deleted_at IS NULL
              AND s.status = 1
              AND (@cleanSearch IS NULL OR s.full_name LIKE @term OR s.student_code LIKE @term OR d.department_name LIKE @term OR b.branch_name LIKE @term OR c.course_name LIKE @term)
              AND (
                  @cleanStatus IS NULL
                  OR (@cleanStatus = 'NotEnrolled' AND m.membership_id IS NULL)
                  OR (@cleanStatus = 'Enrolled' AND m.membership_id IS NOT NULL)
                  OR m.membership_status = @cleanStatus
              )
            """;

        var total = await db.ExecuteScalarAsync<long>($"""
            SELECT COUNT(*)
            FROM students s
            LEFT JOIN branches b ON b.branch_id = s.branch_id AND b.deleted_at IS NULL
            LEFT JOIN departments d ON d.department_id = b.department_id AND d.college_id = s.college_id AND d.deleted_at IS NULL
            LEFT JOIN courses c ON c.course_id = s.course_id AND c.college_id = s.college_id AND c.deleted_at IS NULL
            LEFT JOIN library_memberships m ON m.college_id = s.college_id AND m.member_type = 'Student' AND m.profile_id = s.student_id
            {where}
            """, new { collegeId, cleanSearch, term, cleanStatus });

        var items = (await db.QueryAsync($"""
            SELECT s.student_id AS profileId,
                   'Student' AS memberType,
                   s.student_code AS memberCode,
                   s.full_name AS name,
                   COALESCE(d.department_name, b.branch_name, c.course_name) AS department,
                   c.course_name AS courseName,
                   b.branch_name AS branchName,
                   s.email AS email,
                   s.mobile AS mobile,
                   m.membership_id AS membershipId,
                   COALESCE(m.membership_status, 'NotEnrolled') AS membershipStatus,
                   m.enrolled_at AS enrolledAt,
                   m.deactivated_at AS deactivatedAt,
                   m.borrow_limit AS borrowLimit,
                   (
                       SELECT COUNT(*)
                       FROM library_issues li
                       WHERE li.college_id = s.college_id
                         AND li.status IN ('ISSUED', 'OVERDUE')
                         AND ((li.member_type = 'Student' AND li.profile_id = s.student_id) OR (li.profile_id IS NULL AND li.student_id = s.student_id))
                   ) AS activeLoanCount
            FROM students s
            LEFT JOIN branches b ON b.branch_id = s.branch_id AND b.deleted_at IS NULL
            LEFT JOIN departments d ON d.department_id = b.department_id AND d.college_id = s.college_id AND d.deleted_at IS NULL
            LEFT JOIN courses c ON c.course_id = s.course_id AND c.college_id = s.college_id AND c.deleted_at IS NULL
            LEFT JOIN library_memberships m ON m.college_id = s.college_id AND m.member_type = 'Student' AND m.profile_id = s.student_id
            {where}
            ORDER BY s.full_name ASC, s.student_id DESC
            LIMIT @pageSize OFFSET @offset
            """, new { collegeId, cleanSearch, term, cleanStatus, pageSize, offset = (page - 1) * pageSize })).AsList();

        return new { items, totalRecords = total, pageNumber = page, pageSize };
    }

    public async Task<object> ListFacultyDirectoryAsync(long collegeId, string? search, string? statusFilter, int page, int pageSize)
    {
        await EnsureMissingTablesExist(collegeId);
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();

        var cleanSearch = Optional(search);
        var term = cleanSearch is null ? null : $"%{cleanSearch}%";
        var cleanStatus = Optional(statusFilter);

        var where = """
            WHERE f.college_id = @collegeId
              AND f.deleted_at IS NULL
              AND f.status = 1
              AND (@cleanSearch IS NULL OR f.faculty_name LIKE @term OR f.faculty_code LIKE @term OR d.department_name LIKE @term OR f.designation LIKE @term)
              AND (
                  @cleanStatus IS NULL
                  OR (@cleanStatus = 'NotEnrolled' AND m.membership_id IS NULL)
                  OR (@cleanStatus = 'Enrolled' AND m.membership_id IS NOT NULL)
                  OR m.membership_status = @cleanStatus
              )
            """;

        var total = await db.ExecuteScalarAsync<long>($"""
            SELECT COUNT(*)
            FROM faculty f
            LEFT JOIN departments d ON d.department_id = f.department_id AND d.college_id = f.college_id AND d.deleted_at IS NULL
            LEFT JOIN library_memberships m ON m.college_id = f.college_id AND m.member_type = 'Faculty' AND m.profile_id = f.faculty_id
            {where}
            """, new { collegeId, cleanSearch, term, cleanStatus });

        var items = (await db.QueryAsync($"""
            SELECT f.faculty_id AS profileId,
                   'Faculty' AS memberType,
                   f.faculty_code AS memberCode,
                   f.faculty_name AS name,
                   d.department_name AS department,
                   f.designation AS designation,
                   f.official_email AS email,
                   f.mobile AS mobile,
                   m.membership_id AS membershipId,
                   COALESCE(m.membership_status, 'NotEnrolled') AS membershipStatus,
                   m.enrolled_at AS enrolledAt,
                   m.deactivated_at AS deactivatedAt,
                   m.borrow_limit AS borrowLimit,
                   (
                       SELECT COUNT(*)
                       FROM library_issues li
                       WHERE li.college_id = f.college_id
                         AND li.status IN ('ISSUED', 'OVERDUE')
                         AND li.member_type = 'Faculty'
                         AND (li.profile_id = f.faculty_id OR li.faculty_id = f.faculty_id)
                   ) AS activeLoanCount
            FROM faculty f
            LEFT JOIN departments d ON d.department_id = f.department_id AND d.college_id = f.college_id AND d.deleted_at IS NULL
            LEFT JOIN library_memberships m ON m.college_id = f.college_id AND m.member_type = 'Faculty' AND m.profile_id = f.faculty_id
            {where}
            ORDER BY f.faculty_name ASC, f.faculty_id DESC
            LIMIT @pageSize OFFSET @offset
            """, new { collegeId, cleanSearch, term, cleanStatus, pageSize, offset = (page - 1) * pageSize })).AsList();

        return new { items, totalRecords = total, pageNumber = page, pageSize };
    }

    public async Task<object> ListMembershipsAsync(long collegeId, string? memberType, string? status, string? search, int page, int pageSize)
    {
        await EnsureMissingTablesExist(collegeId);
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();

        var cleanType = string.IsNullOrWhiteSpace(memberType) ? null : NormalizeMemberType(memberType);
        var cleanStatus = Optional(status);
        var cleanSearch = Optional(search);
        var term = cleanSearch is null ? null : $"%{cleanSearch}%";

        var where = """
            WHERE m.college_id = @collegeId
              AND (@cleanType IS NULL OR m.member_type = @cleanType)
              AND (@cleanStatus IS NULL OR m.membership_status = @cleanStatus)
              AND (@cleanSearch IS NULL OR m.member_name LIKE @term OR m.member_code LIKE @term OR m.department LIKE @term)
            """;

        var total = await db.ExecuteScalarAsync<long>($"SELECT COUNT(*) FROM library_memberships m {where}",
            new { collegeId, cleanType, cleanStatus, cleanSearch, term });

        var items = (await db.QueryAsync($"""
            SELECT m.membership_id AS membershipId,
                   m.college_id AS collegeId,
                   m.member_type AS memberType,
                   m.profile_id AS profileId,
                   COALESCE(s.student_code, f.faculty_code, m.member_code) AS memberCode,
                   COALESCE(s.full_name, f.faculty_name, m.member_name) AS name,
                   COALESCE(sd.department_name, sb.branch_name, sc.course_name, fd.department_name, m.department) AS department,
                   m.membership_status AS membershipStatus,
                   COALESCE(m.borrow_limit, CASE WHEN m.member_type = 'Faculty' THEN COALESCE(ls.max_faculty_books, 5) ELSE COALESCE(ls.max_student_books, 3) END) AS borrowLimit,
                   m.enrolled_at AS enrolledAt,
                   m.deactivated_at AS deactivatedAt,
                   m.remarks AS remarks,
                   (
                       SELECT COUNT(*)
                       FROM library_issues li
                       WHERE li.college_id = m.college_id
                         AND li.status IN ('ISSUED', 'OVERDUE')
                         AND ((li.member_type = m.member_type AND li.profile_id = m.profile_id) OR (m.member_type = 'Student' AND li.profile_id IS NULL AND li.student_id = m.profile_id))
                   ) AS activeLoanCount
            FROM library_memberships m
            LEFT JOIN library_settings ls ON ls.college_id = m.college_id
            LEFT JOIN students s ON m.member_type = 'Student' AND s.student_id = m.profile_id AND s.college_id = m.college_id
            LEFT JOIN branches sb ON sb.branch_id = s.branch_id AND sb.deleted_at IS NULL
            LEFT JOIN departments sd ON sd.department_id = sb.department_id AND sd.college_id = s.college_id AND sd.deleted_at IS NULL
            LEFT JOIN courses sc ON sc.course_id = s.course_id AND sc.college_id = s.college_id AND sc.deleted_at IS NULL
            LEFT JOIN faculty f ON m.member_type = 'Faculty' AND f.faculty_id = m.profile_id AND f.college_id = m.college_id
            LEFT JOIN departments fd ON fd.department_id = f.department_id AND fd.college_id = f.college_id AND fd.deleted_at IS NULL
            {where}
            ORDER BY m.membership_id DESC
            LIMIT @pageSize OFFSET @offset
            """, new { collegeId, cleanType, cleanStatus, cleanSearch, term, pageSize, offset = (page - 1) * pageSize })).AsList();

        return new { items, totalRecords = total, pageNumber = page, pageSize };
    }

    public async Task<dynamic> GetMembershipAsync(long collegeId, long membershipId)
    {
        await EnsureMissingTablesExist(collegeId);
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        var row = await db.QuerySingleOrDefaultAsync("""
            SELECT m.membership_id AS membershipId,
                   m.college_id AS collegeId,
                   m.member_type AS memberType,
                   m.profile_id AS profileId,
                   COALESCE(s.student_code, f.faculty_code, m.member_code) AS memberCode,
                   COALESCE(s.full_name, f.faculty_name, m.member_name) AS name,
                   COALESCE(sd.department_name, sb.branch_name, sc.course_name, fd.department_name, m.department) AS department,
                   m.membership_status AS membershipStatus,
                   COALESCE(m.borrow_limit, CASE WHEN m.member_type = 'Faculty' THEN COALESCE(ls.max_faculty_books, 5) ELSE COALESCE(ls.max_student_books, 3) END) AS borrowLimit,
                   m.enrolled_at AS enrolledAt,
                   m.deactivated_at AS deactivatedAt,
                   m.remarks AS remarks,
                   (
                       SELECT COUNT(*)
                       FROM library_issues li
                       WHERE li.college_id = m.college_id
                         AND li.status IN ('ISSUED', 'OVERDUE')
                         AND ((li.member_type = m.member_type AND li.profile_id = m.profile_id) OR (m.member_type = 'Student' AND li.profile_id IS NULL AND li.student_id = m.profile_id))
                   ) AS activeLoanCount,
                   (
                       SELECT COALESCE(SUM(CASE WHEN lf.status = 'WAIVED' THEN 0 ELSE lf.fine_amount - lf.paid_amount END), 0)
                       FROM library_fines lf
                       JOIN library_issues li ON li.issue_id = lf.issue_id
                       WHERE lf.college_id = m.college_id
                         AND lf.status IN ('UNPAID', 'PARTIALLY_PAID')
                         AND ((li.member_type = m.member_type AND li.profile_id = m.profile_id) OR (m.member_type = 'Student' AND li.profile_id IS NULL AND li.student_id = m.profile_id))
                   ) AS outstandingFineAmount
            FROM library_memberships m
            LEFT JOIN library_settings ls ON ls.college_id = m.college_id
            LEFT JOIN students s ON m.member_type = 'Student' AND s.student_id = m.profile_id AND s.college_id = m.college_id
            LEFT JOIN branches sb ON sb.branch_id = s.branch_id AND sb.deleted_at IS NULL
            LEFT JOIN departments sd ON sd.department_id = sb.department_id AND sd.college_id = s.college_id AND sd.deleted_at IS NULL
            LEFT JOIN courses sc ON sc.course_id = s.course_id AND sc.college_id = s.college_id AND sc.deleted_at IS NULL
            LEFT JOIN faculty f ON m.member_type = 'Faculty' AND f.faculty_id = m.profile_id AND f.college_id = m.college_id
            LEFT JOIN departments fd ON fd.department_id = f.department_id AND fd.college_id = f.college_id AND fd.deleted_at IS NULL
            WHERE m.membership_id = @membershipId AND m.college_id = @collegeId
            LIMIT 1
            """, new { collegeId, membershipId });
        Require(row is not null, "Library membership not found in this college.", 404);
        return row!;
    }

    public async Task<dynamic> GetMembershipByProfileAsync(long collegeId, string memberType, long profileId)
    {
        var normalizedType = NormalizeMemberType(memberType);
        await EnsureMissingTablesExist(collegeId);
        await using var db = _tenantConnections.CreateConnection();
        await db.OpenAsync();
        var membershipId = await db.QuerySingleOrDefaultAsync<long?>("""
            SELECT membership_id
            FROM library_memberships
            WHERE college_id = @collegeId AND member_type = @normalizedType AND profile_id = @profileId
            LIMIT 1
            """, new { collegeId, normalizedType, profileId });
        Require(membershipId.HasValue, $"{normalizedType} is not enrolled in the library.", 404);
        return await GetMembershipAsync(collegeId, membershipId!.Value);
    }

    public Task<long> EnrollMembershipAsync(LibraryMembershipEnrollRequest r, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(r.CollegeId);
        var memberType = NormalizeMemberType(r.MemberType);
        Require(r.ProfileId > 0, "ProfileId must be positive.");
        var status = Text(r.MembershipStatus, "MembershipStatus");
        Require(status is "Active" or "Inactive" or "Suspended", "MembershipStatus must be Active, Inactive, or Suspended.");
        if (r.BorrowLimit.HasValue) Require(r.BorrowLimit.Value is >= 1 and <= 50, "BorrowLimit must be between 1 and 50.");

        string? memberCode = null;
        string? memberName = null;
        string? department = null;

        if (memberType == "Student")
        {
            var stu = await db.QuerySingleOrDefaultAsync<(string? Code, string Name, string? Dept)?>(
                """
                SELECT s.student_code AS Code, s.full_name AS Name,
                       COALESCE(d.department_name, b.branch_name, c.course_name) AS Dept
                FROM students s
                LEFT JOIN branches b ON b.branch_id = s.branch_id AND b.deleted_at IS NULL
                LEFT JOIN departments d ON d.department_id = b.department_id AND d.college_id = s.college_id AND d.deleted_at IS NULL
                LEFT JOIN courses c ON c.course_id = s.course_id AND c.college_id = s.college_id AND c.deleted_at IS NULL
                WHERE s.student_id = @ProfileId AND s.college_id = @CollegeId AND s.deleted_at IS NULL AND s.status = 1
                LIMIT 1
                """, new { r.ProfileId, r.CollegeId }, tx);
            Require(stu is not null, "Active student profile not found in this college.", 404);
            memberCode = stu!.Value.Code;
            memberName = stu.Value.Name;
            department = stu.Value.Dept;
        }
        else
        {
            var fac = await db.QuerySingleOrDefaultAsync<(string? Code, string Name, string? Dept)?>(
                """
                SELECT f.faculty_code AS Code, f.faculty_name AS Name, d.department_name AS Dept
                FROM faculty f
                LEFT JOIN departments d ON d.department_id = f.department_id AND d.college_id = f.college_id AND d.deleted_at IS NULL
                WHERE f.faculty_id = @ProfileId AND f.college_id = @CollegeId AND f.deleted_at IS NULL AND f.status = 1
                LIMIT 1
                """, new { r.ProfileId, r.CollegeId }, tx);
            Require(fac is not null, "Active faculty profile not found in this college.", 404);
            memberCode = fac!.Value.Code;
            memberName = fac.Value.Name;
            department = fac.Value.Dept;
        }

        var existingId = await db.QuerySingleOrDefaultAsync<long?>(
            """
            SELECT membership_id
            FROM library_memberships
            WHERE college_id = @CollegeId AND member_type = @memberType AND profile_id = @ProfileId
            FOR UPDATE
            """, new { r.CollegeId, memberType, r.ProfileId }, tx);
        Require(!existingId.HasValue, $"{memberType} is already enrolled in the library for this college.", 409);

        var id = await db.ExecuteScalarAsync<long>("""
            INSERT INTO library_memberships (
                college_id, member_type, profile_id, member_code, member_name, department,
                membership_status, borrow_limit, enrolled_at, deactivated_at, remarks, created_by
            ) VALUES (
                @CollegeId, @memberType, @ProfileId, @memberCode, @memberName, @department,
                @status, @BorrowLimit, CURRENT_TIMESTAMP, @deactivatedAt, @Remarks, @actor
            );
            SELECT LAST_INSERT_ID();
            """, new
        {
            r.CollegeId,
            memberType,
            r.ProfileId,
            memberCode,
            memberName,
            department,
            status,
            r.BorrowLimit,
            deactivatedAt = status == "Active" ? (DateTime?)null : DateTime.Now,
            Remarks = Optional(r.Remarks),
            actor,
        }, tx);

        await Audit(db, tx, r.CollegeId, actor, "MEMBERSHIP", id, "ENROLLED",
            new { r.CollegeId, memberType, r.ProfileId, memberCode, memberName, status, r.BorrowLimit, r.Remarks },
            studentId: memberType == "Student" ? r.ProfileId : null,
            memberType: memberType,
            facultyId: memberType == "Faculty" ? r.ProfileId : null,
            profileId: r.ProfileId);
        return id;
    });

    public Task<long> UpdateMembershipStatusAsync(long membershipId, long collegeId, string newStatus, string? remarks, long actor) => Write(async (db, tx) =>
    {
        await EnsureMissingTablesExist(collegeId);
        newStatus = Text(newStatus, "MembershipStatus");
        Require(newStatus is "Active" or "Inactive" or "Suspended", "MembershipStatus must be Active, Inactive, or Suspended.");

        var row = await Lock(db, tx, "library_memberships", "membership_id", membershipId, collegeId);
        var oldStatus = (string)row.membership_status;
        var memberType = (string)row.member_type;
        var profileId = Convert.ToInt64(row.profile_id);

        await db.ExecuteAsync("""
            UPDATE library_memberships
            SET membership_status = @newStatus,
                deactivated_at = CASE WHEN @newStatus = 'Active' THEN NULL ELSE COALESCE(deactivated_at, CURRENT_TIMESTAMP) END,
                remarks = COALESCE(@remarks, remarks),
                updated_by = @actor
            WHERE membership_id = @membershipId AND college_id = @collegeId
            """, new { newStatus, remarks = Optional(remarks), actor, membershipId, collegeId }, tx);

        var action = newStatus switch
        {
            "Active" => oldStatus == "Active" ? "STATUS_UPDATED" : "REACTIVATED",
            "Inactive" => "DEACTIVATED",
            _ => "SUSPENDED"
        };

        await Audit(db, tx, collegeId, actor, "MEMBERSHIP", membershipId, action,
            new { oldStatus, newStatus, remarks = Optional(remarks) },
            studentId: memberType == "Student" ? profileId : null,
            memberType: memberType,
            facultyId: memberType == "Faculty" ? profileId : null,
            profileId: profileId);
        return membershipId;
    });
}
