using BTech.DTOs.Hostel;

namespace BTech.Repositories.Interfaces;

public interface IHostelRepository
{
    // Dashboard & Lookup
    Task<HostelDashboardDto> GetDashboardAsync(HostelScope scope, CancellationToken ct);
    Task<IReadOnlyList<HostelStudentLookupDto>> SearchCollegeStudentsAsync(HostelScope scope, string? search, int limit, CancellationToken ct);

    // Blocks
    Task<HostelPageResult<HostelBlockDto>> ListBlocksAsync(HostelScope scope, string? search, string? type, string? status, int page, int pageSize, CancellationToken ct);
    Task<HostelBlockDto> GetBlockAsync(HostelScope scope, long blockId, CancellationToken ct);
    Task<HostelBlockDto> CreateBlockAsync(HostelScope scope, SaveHostelBlockRequest req, CancellationToken ct);
    Task<HostelBlockDto> UpdateBlockAsync(HostelScope scope, long blockId, SaveHostelBlockRequest req, CancellationToken ct);
    Task<HostelBlockDto> UpdateBlockStatusAsync(HostelScope scope, long blockId, string status, CancellationToken ct);
    Task DeleteBlockAsync(HostelScope scope, long blockId, CancellationToken ct);

    // Rooms & Beds
    Task<HostelPageResult<HostelRoomDto>> ListRoomsAsync(HostelScope scope, long? blockId, string? availability, string? status, string? roomType, string? acType, int? floor, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelRoomDto> GetRoomAsync(HostelScope scope, long roomId, CancellationToken ct);
    Task<HostelRoomDto> CreateRoomAsync(HostelScope scope, SaveHostelRoomRequest req, CancellationToken ct);
    Task<HostelRoomDto> UpdateRoomAsync(HostelScope scope, long roomId, SaveHostelRoomRequest req, CancellationToken ct);
    Task DeleteRoomAsync(HostelScope scope, long roomId, CancellationToken ct);
    Task<HostelBedDto> UpdateBedStatusAsync(HostelScope scope, long bedId, string status, CancellationToken ct);
    Task<IReadOnlyList<AvailableHostelBedDto>> ListAvailableBedsAsync(HostelScope scope, long? blockId, string? roomType, string? acType, CancellationToken ct);

    // Residents
    Task<HostelPageResult<HostelResidentDto>> ListResidentsAsync(HostelScope scope, long? blockId, string? branch, string? status, string? feeStatus, string? messPlan, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelResidentDto> GetResidentAsync(HostelScope scope, long residentId, CancellationToken ct);
    Task<HostelResidentDto> CreateResidentAsync(HostelScope scope, CreateHostelResidentRequest req, CancellationToken ct);
    Task<HostelResidentDto> UpdateResidentAsync(HostelScope scope, long residentId, UpdateHostelResidentRequest req, CancellationToken ct);
    Task<HostelResidentDto> CheckOutResidentAsync(HostelScope scope, long residentId, CancellationToken ct);

    // Allocations
    Task<HostelAllocationListResult> ListAllocationsAsync(HostelScope scope, string? status, string? requestType, long? preferredBlockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelAllocationDto> GetAllocationAsync(HostelScope scope, long allocationId, CancellationToken ct);
    Task<HostelAllocationDto> CreateAllocationAsync(HostelScope scope, CreateHostelAllocationRequest req, CancellationToken ct);
    Task<HostelAllocationDto> ApproveAllocationAsync(HostelScope scope, long allocationId, ApproveHostelAllocationRequest req, CancellationToken ct);
    Task<HostelAllocationDto> RejectAllocationAsync(HostelScope scope, long allocationId, RejectHostelAllocationRequest req, CancellationToken ct);

    // Attendance
    Task<HostelAttendanceSheetDto> GetAttendanceSheetAsync(HostelScope scope, DateTime date, long? blockId, string? search, CancellationToken ct);
    Task<HostelAttendanceRowDto> MarkAttendanceAsync(HostelScope scope, MarkHostelAttendanceRequest req, CancellationToken ct);
    Task<HostelAttendanceSheetDto> BulkMarkAttendanceAsync(HostelScope scope, BulkHostelAttendanceRequest req, CancellationToken ct);
    Task<HostelAttendanceSheetDto> MarkAllPresentAsync(HostelScope scope, MarkAllPresentRequest req, CancellationToken ct);

    // Outpasses
    Task<HostelOutpassListResult> ListOutpassesAsync(HostelScope scope, string? status, string? type, long? blockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelOutpassDto> CreateOutpassAsync(HostelScope scope, CreateHostelOutpassRequest req, CancellationToken ct);
    Task<HostelOutpassDto> ApproveAndOutOutpassAsync(HostelScope scope, long outpassId, ApproveOutpassRequest req, CancellationToken ct);
    Task<HostelOutpassDto> RejectOutpassAsync(HostelScope scope, long outpassId, OutpassDecisionRequest req, CancellationToken ct);
    Task<HostelOutpassDto> ReturnOutpassAsync(HostelScope scope, long outpassId, ReturnOutpassRequest req, CancellationToken ct);
    Task<HostelOutpassDto> UpdateOutpassStatusAsync(HostelScope scope, long outpassId, string status, string? remarks, CancellationToken ct);

    // Visitors
    Task<HostelVisitorListResult> ListVisitorsAsync(HostelScope scope, string? status, long? blockId, DateTime? visitDate, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelVisitorDto> CreateVisitorAsync(HostelScope scope, CreateHostelVisitorRequest req, CancellationToken ct);
    Task<HostelVisitorDto> CheckOutVisitorAsync(HostelScope scope, long visitorId, VisitorCheckoutRequest req, CancellationToken ct);

    // Mess & Rebates
    Task<HostelMessSummaryDto> GetMessSummaryAsync(HostelScope scope, CancellationToken ct);
    Task<IReadOnlyList<HostelMessMenuDayDto>> GetMessMenuAsync(HostelScope scope, CancellationToken ct);
    Task<HostelMessMenuDayDto> UpdateMessMenuDayAsync(HostelScope scope, string dayOfWeek, SaveMessMenuDayRequest req, CancellationToken ct);
    Task<HostelPageResult<HostelMessRebateDto>> ListMessRebatesAsync(HostelScope scope, string? status, long? blockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelMessRebateDto> CreateMessRebateAsync(HostelScope scope, CreateMessRebateRequest req, CancellationToken ct);
    Task<HostelMessRebateDto> DecideMessRebateAsync(HostelScope scope, long rebateId, string decision, RebateDecisionRequest req, CancellationToken ct);

    // Complaints
    Task<HostelComplaintListResult> ListComplaintsAsync(HostelScope scope, string? status, string? priority, string? category, long? blockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelComplaintDto> GetComplaintAsync(HostelScope scope, long complaintId, CancellationToken ct);
    Task<HostelComplaintDto> CreateComplaintAsync(HostelScope scope, SaveHostelComplaintRequest req, CancellationToken ct);
    Task<HostelComplaintDto> UpdateComplaintAsync(HostelScope scope, long complaintId, SaveHostelComplaintRequest req, CancellationToken ct);
    Task<HostelComplaintDto> AssignComplaintAsync(HostelScope scope, long complaintId, AssignHostelComplaintRequest req, CancellationToken ct);
    Task<HostelComplaintDto> ResolveComplaintAsync(HostelScope scope, long complaintId, ResolveHostelComplaintRequest req, CancellationToken ct);
    Task DeleteComplaintAsync(HostelScope scope, long complaintId, CancellationToken ct);

    // Fees & Receipts
    Task<HostelFeeListResult> ListFeesAsync(HostelScope scope, string? status, long? blockId, string? semester, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelFeeLedgerDto> GetFeeLedgerAsync(HostelScope scope, long feeLedgerId, CancellationToken ct);
    Task<HostelFeeLedgerDto> CreateFeeLedgerAsync(HostelScope scope, SaveHostelFeeLedgerRequest req, CancellationToken ct);
    Task<HostelFeeLedgerDto> UpdateFeeLedgerAsync(HostelScope scope, long feeLedgerId, SaveHostelFeeLedgerRequest req, CancellationToken ct);
    Task<HostelFeeLedgerDto> RecordFeePaymentAsync(HostelScope scope, long feeLedgerId, RecordHostelFeePaymentRequest req, CancellationToken ct);
    Task<IReadOnlyList<HostelFeeReceiptDto>> ListFeeReceiptsAsync(HostelScope scope, long feeLedgerId, CancellationToken ct);

    // Notices & Safety
    Task<HostelPageResult<HostelNoticeDto>> ListNoticesAsync(HostelScope scope, string? audience, string? category, bool? pinned, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelNoticeDto> CreateNoticeAsync(HostelScope scope, SaveHostelNoticeRequest req, CancellationToken ct);
    Task<HostelNoticeDto> UpdateNoticeAsync(HostelScope scope, long noticeId, SaveHostelNoticeRequest req, CancellationToken ct);
    Task<HostelNoticeDto> SetNoticePinAsync(HostelScope scope, long noticeId, bool pinned, CancellationToken ct);
    Task DeleteNoticeAsync(HostelScope scope, long noticeId, CancellationToken ct);
    Task<HostelSafetyInfoDto> GetSafetyInfoAsync(HostelScope scope, CancellationToken ct);
    Task<HostelSafetyInfoDto> SaveSafetyInfoAsync(HostelScope scope, SaveHostelSafetyInfoRequest req, CancellationToken ct);

    // Reports
    Task<HostelReportsSummaryDto> GetReportsSummaryAsync(HostelScope scope, CancellationToken ct);
}
