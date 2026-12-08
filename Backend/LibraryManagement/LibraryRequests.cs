using System.ComponentModel.DataAnnotations;

namespace BTech.LibraryManagement;

public sealed class LibraryCategoryRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Required, StringLength(30)] public string CategoryCode { get; set; } = "";
    [Required, StringLength(100)] public string CategoryName { get; set; } = "";
    [StringLength(500)] public string? Description { get; set; }
    public bool Status { get; set; } = true;
}
public sealed class LibraryBookRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long CategoryId { get; set; }
    [StringLength(20)] public string? Isbn { get; set; }
    [Required, StringLength(50)] public string AccessionNo { get; set; } = "";
    [Required, StringLength(255)] public string Title { get; set; } = "";
    [Required, StringLength(200)] public string Author { get; set; } = "";
    [StringLength(200)] public string? Publisher { get; set; }
    [StringLength(50)] public string? Edition { get; set; }
    [Range(1901, 2155)] public int? PublicationYear { get; set; }
    [Required, StringLength(50)] public string Language { get; set; } = "English";
    [Range(1, int.MaxValue)] public int TotalCopies { get; set; } = 1;
    [StringLength(100)] public string? ShelfLocation { get; set; }
    [Range(typeof(decimal), "0", "99999999.99")] public decimal? Price { get; set; }
    [StringLength(1000)] public string? Description { get; set; }
    public bool Status { get; set; } = true;
}
public sealed class LibraryIssueRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long BookId { get; set; }
    [Range(1, long.MaxValue)] public long? StudentId { get; set; }
    [Range(1, long.MaxValue)] public long? FacultyId { get; set; }
    [Range(1, long.MaxValue)] public long? ProfileId { get; set; }
    [RegularExpression("^(Student|Faculty)$", ErrorMessage = "MemberType must be 'Student' or 'Faculty'.")]
    public string? MemberType { get; set; }
    public DateTime IssueDate { get; set; } = DateTime.Today;
    public DateTime DueDate { get; set; } = DateTime.Today.AddDays(14);
    [StringLength(500)] public string? Remarks { get; set; }
}
public sealed class LibraryReturnRequest
{
    public DateTime ReturnDate { get; set; } = DateTime.Today;
    [StringLength(500)] public string? Remarks { get; set; }
}
public sealed class LibraryFineRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long IssueId { get; set; }
    [Required, StringLength(255)] public string FineReason { get; set; } = "";
    [Range(typeof(decimal), "0.01", "99999999.99")] public decimal FineAmount { get; set; }
    public DateTime AssessedDate { get; set; } = DateTime.Today;
    [StringLength(500)] public string? Remarks { get; set; }
}
public sealed class LibraryFinePaymentRequest
{
    [Range(typeof(decimal), "0.01", "99999999.99")] public decimal Amount { get; set; }
    [Required, StringLength(50)] public string PaymentMethod { get; set; } = "CASH";
    [Required, StringLength(100)] public string ReceiptNo { get; set; } = "";
    public DateTime PaymentDate { get; set; } = DateTime.Today;
    [StringLength(500)] public string? Remarks { get; set; }
}
public sealed class LibraryFineWaiverRequest
{
    [Required, StringLength(500)] public string Reason { get; set; } = "";
}
public sealed class LibraryStatusRequest { public bool Status { get; set; } }

public sealed class LibraryRenewRequest
{
    [Required] public DateTime DueDate { get; set; } = DateTime.Today.AddDays(14);
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class LibraryAuthorPublisherRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Required, RegularExpression("^(Author|Publisher)$", ErrorMessage = "Type must be 'Author' or 'Publisher'.")]
    public string Type { get; set; } = "Author";
    [Required, StringLength(200)] public string Name { get; set; } = "";
    [StringLength(500)] public string? Books { get; set; }
}

public sealed class LibraryInventoryRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long BookId { get; set; }
    [Required, StringLength(50)] public string AccessionNo { get; set; } = "";
    [StringLength(100)] public string? ShelfLocation { get; set; }
    [RegularExpression("^(Available|Damaged|Lost|Missing|Withdrawn)$", ErrorMessage = "Condition must be Available, Damaged, Lost, Missing, or Withdrawn.")]
    public string Condition { get; set; } = "Available";
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class LibraryInventoryConditionRequest
{
    [Required, RegularExpression("^(Available|Damaged|Lost|Missing|Withdrawn)$", ErrorMessage = "Condition must be Available, Damaged, Lost, Missing, or Withdrawn.")]
    public string Condition { get; set; } = "Available";
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class LibraryReservationRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long BookId { get; set; }
    public long? StudentId { get; set; }
    public long? FacultyId { get; set; }
    public long? ProfileId { get; set; }
    [StringLength(200)] public string? MemberName { get; set; }
    [RegularExpression("^(Student|Faculty|Staff)$", ErrorMessage = "MemberType must be Student, Faculty, or Staff.")]
    public string MemberType { get; set; } = "Student";
    public DateTime RequestDate { get; set; } = DateTime.Today;
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class LibraryMembershipEnrollRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Required, RegularExpression("^(Student|Faculty)$", ErrorMessage = "MemberType must be 'Student' or 'Faculty'.")]
    public string MemberType { get; set; } = "Student";
    [Range(1, long.MaxValue)] public long ProfileId { get; set; }
    [RegularExpression("^(Active|Inactive|Suspended)$", ErrorMessage = "MembershipStatus must be Active, Inactive, or Suspended.")]
    public string MembershipStatus { get; set; } = "Active";
    [Range(1, 50)] public int? BorrowLimit { get; set; }
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class LibraryMembershipStatusRequest
{
    [Required, RegularExpression("^(Active|Inactive|Suspended)$", ErrorMessage = "MembershipStatus must be Active, Inactive, or Suspended.")]
    public string MembershipStatus { get; set; } = "Active";
    [Range(1, 50)] public int? BorrowLimit { get; set; }
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class LibraryReservationStatusRequest
{
    [Required, RegularExpression("^(Pending|Approved|Rejected|Cancelled|Fulfilled)$", ErrorMessage = "Status must be Pending, Approved, Rejected, Cancelled, or Fulfilled.")]
    public string Status { get; set; } = "Approved";
    [StringLength(500)] public string? Remarks { get; set; }
}

public sealed class LibraryFacultyAccountRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Required, StringLength(50)] public string EmployeeId { get; set; } = "";
    [Required, StringLength(200)] public string Name { get; set; } = "";
    [Required, StringLength(100)] public string Department { get; set; } = "";
    [RegularExpression("^(Active|Suspended|Inactive)$", ErrorMessage = "MembershipStatus must be Active, Suspended, or Inactive.")]
    public string MembershipStatus { get; set; } = "Active";
    [Range(1, 20)] public int BorrowLimit { get; set; } = 5;
}

public sealed class LibraryFineRulesRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Range(typeof(decimal), "0", "99999.99")] public decimal FinePerDay { get; set; } = 5.00m;
    [Range(0, 365)] public int GracePeriodDays { get; set; } = 0;
    [Range(typeof(decimal), "0", "999999.99")] public decimal MaximumFine { get; set; } = 500.00m;
    [Range(typeof(decimal), "0", "999999.99")] public decimal LostBookCharge { get; set; } = 1200.00m;
    [Range(typeof(decimal), "0", "999999.99")] public decimal DamagedBookCharge { get; set; } = 300.00m;
}

public sealed class LibrarySettingsRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Required, StringLength(200)] public string LibraryName { get; set; } = "Central Library";
    [Required, StringLength(10)] public string OpeningTime { get; set; } = "08:00";
    [Required, StringLength(10)] public string ClosingTime { get; set; } = "18:00";
    [Range(1, 50)] public int MaxStudentBooks { get; set; } = 3;
    [Range(1, 50)] public int MaxFacultyBooks { get; set; } = 5;
    [Range(1, 365)] public int BorrowingDays { get; set; } = 14;
    [Range(0, 10)] public int RenewalLimit { get; set; } = 2;
    [Range(0, 10)] public int ReservationLimit { get; set; } = 2;
}

public sealed class LibraryNotificationRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Required, StringLength(255)] public string Title { get; set; } = "";
    [Required, StringLength(1000)] public string Detail { get; set; } = "";
    [StringLength(50)] public string NotificationType { get; set; } = "GENERAL";
}

internal sealed class LibraryApiException : Exception
{
    public int StatusCode { get; }
    public LibraryApiException(int statusCode, string message) : base(message) => StatusCode = statusCode;
}
