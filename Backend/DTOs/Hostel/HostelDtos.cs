using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Hostel;

public sealed record HostelScope(long CollegeId, long? CampusId, long ActorId);

public sealed class HostelPageResult<T>
{
    public IReadOnlyList<T> Items { get; init; } = Array.Empty<T>();
    public int TotalCount { get; init; }
    public int Page { get; init; }
    public int PageSize { get; init; }
}

// -------------------------------------------------------------------------
// 1. DASHBOARD & STUDENT LOOKUP
// -------------------------------------------------------------------------

public sealed class HostelDashboardDto
{
    public int TotalBlocks { get; init; }
    public int TotalRooms { get; init; }
    public int TotalBeds { get; init; }
    public int OccupiedBeds { get; init; }
    public int AvailableBeds { get; init; }
    public int MaintenanceBeds { get; init; }
    public int OccupancyPercent { get; init; }
    public int ActiveResidents { get; init; }
    public int PendingAllocations { get; init; }
    public int PendingOutpasses { get; init; }
    public int ActiveOutpasses { get; init; }
    public int OverdueOutpasses { get; init; }
    public int OpenComplaints { get; init; }
    public int UrgentComplaints { get; init; }
    public int VisitorsInside { get; init; }
    public decimal TotalBilled { get; init; }
    public decimal TotalPaid { get; init; }
    public decimal TotalDue { get; init; }
    public int PaidPercent { get; init; }
    public IReadOnlyList<HostelBlockSummaryDto> BlockOccupancy { get; init; } = Array.Empty<HostelBlockSummaryDto>();
    public IReadOnlyList<HostelQueueItemDto> ActionQueue { get; init; } = Array.Empty<HostelQueueItemDto>();
    public IReadOnlyList<HostelNoticeDto> PinnedNotices { get; init; } = Array.Empty<HostelNoticeDto>();
}

public sealed class HostelBlockSummaryDto
{
    public long BlockId { get; init; }
    public string Code { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Type { get; init; } = string.Empty;
    public string Warden { get; init; } = string.Empty;
    public string? WardenPhone { get; init; }
    public int BedTotal { get; init; }
    public int BedOccupied { get; init; }
    public int BedAvailable { get; init; }
    public int OccupancyPercent { get; init; }
}

public sealed class HostelQueueItemDto
{
    public string Category { get; init; } = string.Empty;
    public long RecordId { get; init; }
    public string Code { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Subtitle { get; init; } = string.Empty;
    public string Badge { get; init; } = string.Empty;
}

public sealed class HostelStudentLookupDto
{
    public long StudentId { get; init; }
    public string RollNo { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string? Gender { get; init; }
    public string? Branch { get; init; }
    public string? Phone { get; init; }
    public string? Email { get; init; }
    public string? AcademicYear { get; init; }
}

// -------------------------------------------------------------------------
// 2. HOSTEL BLOCKS
// -------------------------------------------------------------------------

public sealed class HostelBlockDto
{
    public long BlockId { get; init; }
    public long CollegeId { get; init; }
    public long? CampusId { get; init; }
    public string Code { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Type { get; init; } = string.Empty;
    public int Floors { get; init; }
    public string Warden { get; init; } = string.Empty;
    public string? WardenPhone { get; init; }
    public string? Email { get; init; }
    public long? WardenUserId { get; init; }
    public int TotalRoomsPlanned { get; init; }
    public int RoomCount { get; init; }
    public decimal MonthlyRent { get; init; }
    public decimal MessFee { get; init; }
    public IReadOnlyList<string> Facilities { get; init; } = Array.Empty<string>();
    public string? Established { get; init; }
    public string? Notes { get; init; }
    public string Status { get; init; } = "Active";
    public int BedTotal { get; init; }
    public int BedOccupied { get; init; }
    public int BedAvailable { get; init; }
    public int OccupancyPercent { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime? UpdatedAt { get; init; }
}

public sealed class SaveHostelBlockRequest
{
    public long? CampusId { get; set; }

    [Required, StringLength(30)]
    public string Code { get; set; } = string.Empty;

    [Required, StringLength(150)]
    public string Name { get; set; } = string.Empty;

    [Required, StringLength(30)]
    public string Type { get; set; } = "Boys Hostel";

    [Range(1, 30)]
    public int Floors { get; set; } = 1;

    [Required, StringLength(150)]
    public string Warden { get; set; } = string.Empty;

    [StringLength(30)]
    public string? WardenPhone { get; set; }

    [EmailAddress, StringLength(150)]
    public string? Email { get; set; }

    public long? WardenUserId { get; set; }

    [Range(0, 10000)]
    public int TotalRoomsPlanned { get; set; }

    [Range(0, 1000000)]
    public decimal MonthlyRent { get; set; }

    [Range(0, 1000000)]
    public decimal MessFee { get; set; }

    public IReadOnlyList<string>? Facilities { get; set; }

    [StringLength(10)]
    public string? Established { get; set; }

    [StringLength(1000)]
    public string? Notes { get; set; }

    [StringLength(20)]
    public string Status { get; set; } = "Active";
}

public sealed class UpdateHostelStatusRequest
{
    [Required, StringLength(20)]
    public string Status { get; set; } = string.Empty;
}

// -------------------------------------------------------------------------
// 3. ROOMS & BED MATRIX
// -------------------------------------------------------------------------

public sealed class HostelBedDto
{
    public long BedId { get; init; }
    public long RoomId { get; init; }
    public string BedCode { get; init; } = string.Empty;
    public string Label { get; init; } = string.Empty;
    public string Status { get; init; } = "Available";
    public long? ResidentId { get; init; }
    public string? StudentName { get; init; }
    public string? RollNo { get; init; }
    public string? Branch { get; init; }
    public string? Year { get; init; }
    public string? Phone { get; init; }
    public string? Guardian { get; init; }
    public string? FeeStatus { get; init; }
}

public sealed class HostelRoomDto
{
    public long RoomId { get; init; }
    public long CollegeId { get; init; }
    public long? CampusId { get; init; }
    public long BlockId { get; init; }
    public string BlockCode { get; init; } = string.Empty;
    public string BlockName { get; init; } = string.Empty;
    public string Number { get; init; } = string.Empty;
    public int Floor { get; init; }
    public string RoomType { get; init; } = string.Empty;
    public string AcType { get; init; } = string.Empty;
    public decimal Fee { get; init; }
    public int Capacity { get; init; }
    public string Status { get; init; } = "Active";
    public string? Notes { get; init; }
    public int OccupiedBeds { get; init; }
    public int AvailableBeds { get; init; }
    public IReadOnlyList<HostelBedDto> Beds { get; init; } = Array.Empty<HostelBedDto>();
}

public sealed class AvailableHostelBedDto
{
    public long BedId { get; init; }
    public long RoomId { get; init; }
    public long BlockId { get; init; }
    public string BlockCode { get; init; } = string.Empty;
    public string BlockName { get; init; } = string.Empty;
    public string RoomNo { get; init; } = string.Empty;
    public string BedLabel { get; init; } = string.Empty;
    public string RoomType { get; init; } = string.Empty;
    public string AcType { get; init; } = string.Empty;
    public decimal MonthlyFee { get; init; }
    public string DisplayLabel { get; init; } = string.Empty;
}

public sealed class SaveHostelRoomRequest
{
    [Range(1, long.MaxValue)]
    public long BlockId { get; set; }

    [Required, StringLength(40)]
    public string Number { get; set; } = string.Empty;

    [Range(0, 30)]
    public int Floor { get; set; } = 1;

    [Required, StringLength(30)]
    public string RoomType { get; set; } = "Double";

    [Required, StringLength(20)]
    public string AcType { get; set; } = "Non-AC";

    [Range(0, 1000000)]
    public decimal Fee { get; set; }

    [StringLength(20)]
    public string Status { get; set; } = "Active";

    [StringLength(500)]
    public string? Notes { get; set; }
}

// -------------------------------------------------------------------------
// 4. RESIDENTS DIRECTORY
// -------------------------------------------------------------------------

public sealed class HostelResidentDto
{
    public long ResidentId { get; init; }
    public long CollegeId { get; init; }
    public long? CampusId { get; init; }
    public long? StudentId { get; init; }
    public string RollNo { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Gender { get; init; } = string.Empty;
    public string? Branch { get; init; }
    public string? Year { get; init; }
    public string? Phone { get; init; }
    public string? Email { get; init; }
    public string? Guardian { get; init; }
    public string? GuardianPhone { get; init; }
    public long BlockId { get; init; }
    public string BlockCode { get; init; } = string.Empty;
    public string BlockName { get; init; } = string.Empty;
    public long RoomId { get; init; }
    public string RoomNo { get; init; } = string.Empty;
    public long? BedId { get; init; }
    public string BedLabel { get; init; } = string.Empty;
    public string MessPlan { get; init; } = "Veg";
    public string FeeStatus { get; init; } = "Partial";
    public DateTime CheckIn { get; init; }
    public DateTime? CheckOut { get; init; }
    public string Status { get; init; } = "Active";
}

public sealed class CreateHostelResidentRequest
{
    public long? StudentId { get; set; }

    [Required, StringLength(50)]
    public string RollNo { get; set; } = string.Empty;

    [Required, StringLength(150)]
    public string Name { get; set; } = string.Empty;

    [Required, StringLength(20)]
    public string Gender { get; set; } = "Male";

    [StringLength(100)]
    public string? Branch { get; set; }

    [StringLength(50)]
    public string? Year { get; set; }

    [StringLength(30)]
    public string? Phone { get; set; }

    [EmailAddress, StringLength(150)]
    public string? Email { get; set; }

    [StringLength(150)]
    public string? Guardian { get; set; }

    [StringLength(30)]
    public string? GuardianPhone { get; set; }

    [Range(1, long.MaxValue)]
    public long BedId { get; set; }

    [StringLength(30)]
    public string MessPlan { get; set; } = "Veg";

    public DateTime? CheckInDate { get; set; }
}

public sealed class UpdateHostelResidentRequest
{
    [Required, StringLength(150)]
    public string Name { get; set; } = string.Empty;

    [StringLength(100)]
    public string? Branch { get; set; }

    [StringLength(50)]
    public string? Year { get; set; }

    [StringLength(30)]
    public string? Phone { get; set; }

    [EmailAddress, StringLength(150)]
    public string? Email { get; set; }

    [StringLength(150)]
    public string? Guardian { get; set; }

    [StringLength(30)]
    public string? GuardianPhone { get; set; }

    [StringLength(30)]
    public string MessPlan { get; set; } = "Veg";
}

// -------------------------------------------------------------------------
// 5. ROOM ALLOCATIONS
// -------------------------------------------------------------------------

public sealed class HostelAllocationDto
{
    public long AllocationId { get; init; }
    public string RequestCode { get; init; } = string.Empty;
    public long? StudentId { get; init; }
    public long? ResidentId { get; init; }
    public string StudentName { get; init; } = string.Empty;
    public string RollNo { get; init; } = string.Empty;
    public string Gender { get; init; } = string.Empty;
    public string? Branch { get; init; }
    public string? Year { get; init; }
    public string? Phone { get; init; }
    public string? Email { get; init; }
    public string? Guardian { get; init; }
    public string? GuardianPhone { get; init; }
    public string RequestType { get; init; } = string.Empty;
    public long? PreferredBlockId { get; init; }
    public string? PreferredBlockName { get; init; }
    public string? PreferredType { get; init; }
    public DateTime SubmittedOn { get; init; }
    public string Reason { get; init; } = string.Empty;
    public string Status { get; init; } = "Pending";
    public long? AssignedRoomId { get; init; }
    public long? AssignedBedId { get; init; }
    public string? AssignedRoom { get; init; }
    public string? Notes { get; init; }
}

public sealed class HostelAllocationListResult
{
    public IReadOnlyList<HostelAllocationDto> Items { get; init; } = Array.Empty<HostelAllocationDto>();
    public int TotalCount { get; init; }
    public int Page { get; init; }
    public int PageSize { get; init; }
    public int PendingCount { get; init; }
    public int ApprovedCount { get; init; }
    public int RejectedCount { get; init; }
}

public sealed class CreateHostelAllocationRequest
{
    public long? StudentId { get; set; }
    public long? ResidentId { get; set; }

    [Required, StringLength(150)]
    public string StudentName { get; set; } = string.Empty;

    [Required, StringLength(50)]
    public string RollNo { get; set; } = string.Empty;

    [Required, StringLength(20)]
    public string Gender { get; set; } = "Male";

    [StringLength(100)]
    public string? Branch { get; set; }

    [StringLength(50)]
    public string? Year { get; set; }

    [StringLength(30)]
    public string? Phone { get; set; }

    [EmailAddress, StringLength(150)]
    public string? Email { get; set; }

    [StringLength(150)]
    public string? Guardian { get; set; }

    [StringLength(30)]
    public string? GuardianPhone { get; set; }

    [Required, StringLength(30)]
    public string RequestType { get; set; } = "New Allocation";

    public long? PreferredBlockId { get; set; }

    [StringLength(80)]
    public string? PreferredType { get; set; }

    [Required, StringLength(1000)]
    public string Reason { get; set; } = string.Empty;
}

public sealed class ApproveHostelAllocationRequest
{
    [Range(1, long.MaxValue)]
    public long BedId { get; set; }

    [StringLength(30)]
    public string? MessPlan { get; set; }

    [StringLength(500)]
    public string? Notes { get; set; }
}

public sealed class RejectHostelAllocationRequest
{
    [StringLength(500)]
    public string? Notes { get; set; }
}

// -------------------------------------------------------------------------
// 6. DAILY OPERATIONS: ATTENDANCE, OUTPASSES, VISITORS
// -------------------------------------------------------------------------

public sealed class HostelAttendanceRowDto
{
    public long ResidentId { get; init; }
    public string RollNo { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public long BlockId { get; init; }
    public string BlockName { get; init; } = string.Empty;
    public string RoomNo { get; init; } = string.Empty;
    public string BedLabel { get; init; } = string.Empty;
    public string? Branch { get; init; }
    public string? Year { get; init; }
    public string Status { get; init; } = "Present";
    public bool IsMarked { get; init; }
    public string? Remarks { get; init; }
}

public sealed class HostelAttendanceSheetDto
{
    public string Date { get; init; } = string.Empty;
    public int PresentCount { get; init; }
    public int AbsentCount { get; init; }
    public int OutpassCount { get; init; }
    public int MedicalCount { get; init; }
    public IReadOnlyList<HostelAttendanceRowDto> Residents { get; init; } = Array.Empty<HostelAttendanceRowDto>();
}

public sealed class MarkHostelAttendanceRequest
{
    [Required]
    public DateTime Date { get; set; }

    [Range(1, long.MaxValue)]
    public long ResidentId { get; set; }

    [Required, StringLength(20)]
    public string Status { get; set; } = "Present";

    [StringLength(300)]
    public string? Remarks { get; set; }
}

public sealed class BulkHostelAttendanceRequest
{
    [Required]
    public DateTime Date { get; set; }

    [Required, MinLength(1)]
    public IReadOnlyList<BulkAttendanceItem> Items { get; set; } = Array.Empty<BulkAttendanceItem>();
}

public sealed class BulkAttendanceItem
{
    [Range(1, long.MaxValue)]
    public long ResidentId { get; set; }

    [Required, StringLength(20)]
    public string Status { get; set; } = "Present";

    [StringLength(300)]
    public string? Remarks { get; set; }
}

public sealed class MarkAllPresentRequest
{
    [Required]
    public DateTime Date { get; set; }
    public long? BlockId { get; set; }
}

public sealed class HostelOutpassDto
{
    public long OutpassId { get; init; }
    public string OutpassCode { get; init; } = string.Empty;
    public long ResidentId { get; init; }
    public string StudentName { get; init; } = string.Empty;
    public string RollNo { get; init; } = string.Empty;
    public long BlockId { get; init; }
    public string BlockName { get; init; } = string.Empty;
    public string RoomNo { get; init; } = string.Empty;
    public string Type { get; init; } = string.Empty;
    public DateTime FromDate { get; init; }
    public DateTime ToDate { get; init; }
    public string? OutTime { get; init; }
    public string? ReturnTime { get; init; }
    public string Destination { get; init; } = string.Empty;
    public string Reason { get; init; } = string.Empty;
    public bool ParentVerified { get; init; }
    public string Status { get; init; } = "Pending";
    public string? Remarks { get; init; }
}

public sealed class HostelOutpassListResult
{
    public IReadOnlyList<HostelOutpassDto> Items { get; init; } = Array.Empty<HostelOutpassDto>();
    public int TotalCount { get; init; }
    public int Page { get; init; }
    public int PageSize { get; init; }
    public int PendingCount { get; init; }
    public int OutCount { get; init; }
    public int OverdueCount { get; init; }
    public int ReturnedCount { get; init; }
    public int RejectedCount { get; init; }
}

public sealed class CreateHostelOutpassRequest
{
    [Range(1, long.MaxValue)]
    public long ResidentId { get; set; }

    [Required, StringLength(40)]
    public string Type { get; set; } = "Day Out";

    [Required]
    public DateTime FromDate { get; set; }

    [Required]
    public DateTime ToDate { get; set; }

    [Required, StringLength(250)]
    public string Destination { get; set; } = string.Empty;

    [Required, StringLength(1000)]
    public string Reason { get; set; } = string.Empty;

    public bool ParentVerified { get; set; }
}

public sealed class ApproveOutpassRequest
{
    [StringLength(30)]
    public string? OutTime { get; set; }
    public bool ParentVerified { get; set; } = true;
    [StringLength(500)]
    public string? Remarks { get; set; }
}

public sealed class ReturnOutpassRequest
{
    [StringLength(30)]
    public string? ReturnTime { get; set; }
    [StringLength(500)]
    public string? Remarks { get; set; }
}

public sealed class OutpassDecisionRequest
{
    [StringLength(500)]
    public string? Remarks { get; set; }
}

public sealed class HostelVisitorDto
{
    public long VisitorId { get; init; }
    public string PassCode { get; init; } = string.Empty;
    public string VisitorName { get; init; } = string.Empty;
    public string Relation { get; init; } = string.Empty;
    public string Phone { get; init; } = string.Empty;
    public long ResidentId { get; init; }
    public string StudentName { get; init; } = string.Empty;
    public string RollNo { get; init; } = string.Empty;
    public long BlockId { get; init; }
    public string BlockName { get; init; } = string.Empty;
    public string RoomNo { get; init; } = string.Empty;
    public string IdProof { get; init; } = string.Empty;
    public string Purpose { get; init; } = string.Empty;
    public DateTime Date { get; init; }
    public string CheckIn { get; init; } = string.Empty;
    public string? CheckOut { get; init; }
    public string Status { get; init; } = "Inside";
}

public sealed class HostelVisitorListResult
{
    public IReadOnlyList<HostelVisitorDto> Items { get; init; } = Array.Empty<HostelVisitorDto>();
    public int TotalCount { get; init; }
    public int Page { get; init; }
    public int PageSize { get; init; }
    public int InsideCount { get; init; }
    public int CheckedOutCount { get; init; }
}

public sealed class CreateHostelVisitorRequest
{
    [Required, StringLength(150)]
    public string VisitorName { get; set; } = string.Empty;

    [Required, StringLength(60)]
    public string Relation { get; set; } = "Father";

    [Required, StringLength(30)]
    public string Phone { get; set; } = string.Empty;

    [Range(1, long.MaxValue)]
    public long ResidentId { get; set; }

    [Required, StringLength(120)]
    public string IdProof { get; set; } = string.Empty;

    [Required, StringLength(500)]
    public string Purpose { get; set; } = string.Empty;

    public DateTime? Date { get; set; }

    [StringLength(30)]
    public string? CheckIn { get; set; }
}

public sealed class VisitorCheckoutRequest
{
    [StringLength(30)]
    public string? CheckOut { get; set; }
}

// -------------------------------------------------------------------------
// 7. MESS & FACILITIES (MESS MENU, REBATES, COMPLAINTS)
// -------------------------------------------------------------------------

public sealed class HostelMessSummaryDto
{
    public int TotalMembers { get; init; }
    public int VegCount { get; init; }
    public int NonVegCount { get; init; }
    public int VegEggCount { get; init; }
    public int PendingRebates { get; init; }
}

public sealed class HostelMessMenuDayDto
{
    public string Day { get; init; } = string.Empty;
    public int DayOrder { get; init; }
    public string Breakfast { get; init; } = string.Empty;
    public string Lunch { get; init; } = string.Empty;
    public string Snacks { get; init; } = string.Empty;
    public string Dinner { get; init; } = string.Empty;
}

public sealed class SaveMessMenuDayRequest
{
    [StringLength(500)]
    public string? Breakfast { get; set; }
    [StringLength(500)]
    public string? Lunch { get; set; }
    [StringLength(500)]
    public string? Snacks { get; set; }
    [StringLength(500)]
    public string? Dinner { get; set; }
}

public sealed class HostelMessRebateDto
{
    public long RebateId { get; init; }
    public string RebateCode { get; init; } = string.Empty;
    public long ResidentId { get; init; }
    public string StudentName { get; init; } = string.Empty;
    public string RollNo { get; init; } = string.Empty;
    public long BlockId { get; init; }
    public string BlockName { get; init; } = string.Empty;
    public DateTime FromDate { get; init; }
    public DateTime ToDate { get; init; }
    public int Days { get; init; }
    public decimal Amount { get; init; }
    public string Reason { get; init; } = string.Empty;
    public string Status { get; init; } = "Pending";
    public string? DecisionNotes { get; init; }
}

public sealed class CreateMessRebateRequest
{
    [Range(1, long.MaxValue)]
    public long ResidentId { get; set; }

    [Required]
    public DateTime FromDate { get; set; }

    [Required]
    public DateTime ToDate { get; set; }

    [Range(0, 100000)]
    public decimal Amount { get; set; }

    [Required, StringLength(500)]
    public string Reason { get; set; } = string.Empty;
}

public sealed class RebateDecisionRequest
{
    [StringLength(500)]
    public string? Notes { get; set; }
}

public sealed class HostelComplaintDto
{
    public long ComplaintId { get; init; }
    public string TicketCode { get; init; } = string.Empty;
    public long? ResidentId { get; init; }
    public string StudentName { get; init; } = string.Empty;
    public long BlockId { get; init; }
    public string BlockName { get; init; } = string.Empty;
    public string RoomNo { get; init; } = string.Empty;
    public string Category { get; init; } = string.Empty;
    public string Priority { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string? Description { get; init; }
    public DateTime RaisedOn { get; init; }
    public string? AssignedTo { get; init; }
    public string Status { get; init; } = "Open";
    public string? Resolution { get; init; }
    public DateTime? ResolvedAt { get; init; }
}

public sealed class HostelComplaintListResult
{
    public IReadOnlyList<HostelComplaintDto> Items { get; init; } = Array.Empty<HostelComplaintDto>();
    public int TotalCount { get; init; }
    public int Page { get; init; }
    public int PageSize { get; init; }
    public int OpenCount { get; init; }
}

public sealed class SaveHostelComplaintRequest
{
    public long? ResidentId { get; set; }

    [Required, StringLength(150)]
    public string StudentName { get; set; } = string.Empty;

    [Range(1, long.MaxValue)]
    public long BlockId { get; set; }

    [Required, StringLength(40)]
    public string RoomNo { get; set; } = string.Empty;

    [Required, StringLength(60)]
    public string Category { get; set; } = "Electrical";

    [Required, StringLength(20)]
    public string Priority { get; set; } = "Normal";

    [Required, StringLength(200)]
    public string Title { get; set; } = string.Empty;

    [StringLength(1500)]
    public string? Description { get; set; }
}

public sealed class AssignHostelComplaintRequest
{
    [Required, StringLength(150)]
    public string AssignedTo { get; set; } = string.Empty;

    [StringLength(20)]
    public string Status { get; set; } = "In Progress";
}

public sealed class ResolveHostelComplaintRequest
{
    [Required, StringLength(1500)]
    public string Resolution { get; set; } = string.Empty;
}

// -------------------------------------------------------------------------
// 8. FEES, NOTICES & SAFETY
// -------------------------------------------------------------------------

public sealed class HostelFeeReceiptDto
{
    public long ReceiptId { get; init; }
    public string ReceiptNo { get; init; } = string.Empty;
    public DateTime Date { get; init; }
    public decimal Amount { get; init; }
    public string Mode { get; init; } = string.Empty;
    public string? ReferenceNo { get; init; }
    public string? Remarks { get; init; }
}

public sealed class HostelFeeLedgerDto
{
    public long FeeLedgerId { get; init; }
    public string LedgerCode { get; init; } = string.Empty;
    public long ResidentId { get; init; }
    public long? StudentId { get; init; }
    public string StudentName { get; init; } = string.Empty;
    public string RollNo { get; init; } = string.Empty;
    public long BlockId { get; init; }
    public string BlockName { get; init; } = string.Empty;
    public string RoomNo { get; init; } = string.Empty;
    public string Semester { get; init; } = string.Empty;
    public long? AcademicYearId { get; init; }
    public decimal HostelRent { get; init; }
    public decimal MessFee { get; init; }
    public decimal Total { get; init; }
    public decimal Paid { get; init; }
    public decimal Balance { get; init; }
    public DateTime DueDate { get; init; }
    public string Status { get; init; } = "Partial";
    public IReadOnlyList<HostelFeeReceiptDto> Receipts { get; init; } = Array.Empty<HostelFeeReceiptDto>();
}

public sealed class HostelFeeListResult
{
    public IReadOnlyList<HostelFeeLedgerDto> Items { get; init; } = Array.Empty<HostelFeeLedgerDto>();
    public int TotalCount { get; init; }
    public int Page { get; init; }
    public int PageSize { get; init; }
    public decimal TotalBilled { get; init; }
    public decimal TotalPaid { get; init; }
    public decimal TotalDue { get; init; }
    public int OverdueCount { get; init; }
}

public sealed class SaveHostelFeeLedgerRequest
{
    [Range(1, long.MaxValue)]
    public long ResidentId { get; set; }

    [Required, StringLength(80)]
    public string Semester { get; set; } = string.Empty;

    public long? AcademicYearId { get; set; }

    [Range(0, 1000000)]
    public decimal HostelRent { get; set; }

    [Range(0, 1000000)]
    public decimal MessFee { get; set; }

    [Required]
    public DateTime DueDate { get; set; }
}

public sealed class RecordHostelFeePaymentRequest
{
    [Range(0.01, 10000000)]
    public decimal Amount { get; set; }

    [Required, StringLength(30)]
    public string Mode { get; set; } = "UPI";

    public DateTime? PaymentDate { get; set; }

    [StringLength(100)]
    public string? ReferenceNo { get; set; }

    [StringLength(300)]
    public string? Remarks { get; set; }
}

public sealed class HostelNoticeDto
{
    public long NoticeId { get; init; }
    public string NoticeCode { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Audience { get; init; } = string.Empty;
    public string Category { get; init; } = string.Empty;
    public DateTime Date { get; init; }
    public bool Pinned { get; init; }
    public string Body { get; init; } = string.Empty;
}

public sealed class SaveHostelNoticeRequest
{
    [Required, StringLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required, StringLength(80)]
    public string Audience { get; set; } = "All Hostels";

    [Required, StringLength(60)]
    public string Category { get; set; } = "Rule Update";

    public DateTime? Date { get; set; }

    public bool Pinned { get; set; }

    [Required, StringLength(4000)]
    public string Body { get; set; } = string.Empty;
}

public sealed class TogglePinNoticeRequest
{
    public bool Pinned { get; set; }
}

public sealed class HostelSafetyInfoDto
{
    public string? BoysCurfew { get; init; }
    public string? GirlsCurfew { get; init; }
    public string? VisitingHours { get; init; }
    public string? SecurityControlPhone { get; init; }
    public string? AntiRaggingHelpline { get; init; }
    public string? AmbulancePhone { get; init; }
    public IReadOnlyList<string> AdditionalRules { get; init; } = Array.Empty<string>();
    public DateTime? UpdatedAt { get; init; }
}

public sealed class SaveHostelSafetyInfoRequest
{
    [StringLength(120)]
    public string? BoysCurfew { get; set; }
    [StringLength(120)]
    public string? GirlsCurfew { get; set; }
    [StringLength(200)]
    public string? VisitingHours { get; set; }
    [StringLength(80)]
    public string? SecurityControlPhone { get; set; }
    [StringLength(80)]
    public string? AntiRaggingHelpline { get; set; }
    [StringLength(80)]
    public string? AmbulancePhone { get; set; }
    public IReadOnlyList<string>? AdditionalRules { get; set; }
}

// -------------------------------------------------------------------------
// 9. HOSTEL REPORTS
// -------------------------------------------------------------------------

public sealed class HostelReportBlockMatrixRowDto
{
    public long BlockId { get; init; }
    public string Code { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Type { get; init; } = string.Empty;
    public string Warden { get; init; } = string.Empty;
    public int TotalBeds { get; init; }
    public int Occupied { get; init; }
    public int Vacant { get; init; }
    public int OccupancyPercent { get; init; }
    public decimal Billed { get; init; }
    public decimal Collected { get; init; }
    public decimal Pending { get; init; }
    public int OpenComplaints { get; init; }
}

public sealed class HostelReportsSummaryDto
{
    public int TotalBlocks { get; init; }
    public int TotalBeds { get; init; }
    public int OccupiedBeds { get; init; }
    public int VacantBeds { get; init; }
    public int OverallOccupancyPercent { get; init; }
    public decimal TotalBilled { get; init; }
    public decimal TotalCollected { get; init; }
    public decimal TotalPending { get; init; }
    public int OpenComplaints { get; init; }
    public IReadOnlyList<HostelReportBlockMatrixRowDto> Blocks { get; init; } = Array.Empty<HostelReportBlockMatrixRowDto>();
}
