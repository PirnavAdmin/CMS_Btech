using BTech.DTOs.Hostel;

namespace BTech.Services.Interfaces;

public interface IHostelService
{
    Task<HostelDashboardDto> GetDashboardAsync(HttpContext context, long? campusId, CancellationToken ct);
    Task<IReadOnlyList<HostelStudentLookupDto>> SearchCollegeStudentsAsync(HttpContext context, string? search, int limit, CancellationToken ct);

    Task<HostelPageResult<HostelBlockDto>> ListBlocksAsync(HttpContext context, long? campusId, string? search, string? type, string? status, int page, int pageSize, CancellationToken ct);
    Task<HostelBlockDto> GetBlockAsync(HttpContext context, long blockId, CancellationToken ct);
    Task<HostelBlockDto> CreateBlockAsync(HttpContext context, SaveHostelBlockRequest req, CancellationToken ct);
    Task<HostelBlockDto> UpdateBlockAsync(HttpContext context, long blockId, SaveHostelBlockRequest req, CancellationToken ct);
    Task<HostelBlockDto> UpdateBlockStatusAsync(HttpContext context, long blockId, string status, CancellationToken ct);
    Task DeleteBlockAsync(HttpContext context, long blockId, CancellationToken ct);

    Task<HostelPageResult<HostelRoomDto>> ListRoomsAsync(HttpContext context, long? campusId, long? blockId, string? availability, string? status, string? roomType, string? acType, int? floor, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelRoomDto> GetRoomAsync(HttpContext context, long roomId, CancellationToken ct);
    Task<HostelRoomDto> CreateRoomAsync(HttpContext context, SaveHostelRoomRequest req, CancellationToken ct);
    Task<HostelRoomDto> UpdateRoomAsync(HttpContext context, long roomId, SaveHostelRoomRequest req, CancellationToken ct);
    Task DeleteRoomAsync(HttpContext context, long roomId, CancellationToken ct);
    Task<HostelBedDto> UpdateBedStatusAsync(HttpContext context, long bedId, string status, CancellationToken ct);
    Task<IReadOnlyList<AvailableHostelBedDto>> ListAvailableBedsAsync(HttpContext context, long? campusId, long? blockId, string? roomType, string? acType, CancellationToken ct);

    Task<HostelPageResult<HostelResidentDto>> ListResidentsAsync(HttpContext context, long? campusId, long? blockId, string? branch, string? status, string? feeStatus, string? messPlan, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelResidentDto> GetResidentAsync(HttpContext context, long residentId, CancellationToken ct);
    Task<HostelResidentDto> CreateResidentAsync(HttpContext context, CreateHostelResidentRequest req, CancellationToken ct);
    Task<HostelResidentDto> UpdateResidentAsync(HttpContext context, long residentId, UpdateHostelResidentRequest req, CancellationToken ct);
    Task<HostelResidentDto> CheckOutResidentAsync(HttpContext context, long residentId, CancellationToken ct);

    Task<HostelAllocationListResult> ListAllocationsAsync(HttpContext context, long? campusId, string? status, string? requestType, long? preferredBlockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelAllocationDto> GetAllocationAsync(HttpContext context, long allocationId, CancellationToken ct);
    Task<HostelAllocationDto> CreateAllocationAsync(HttpContext context, CreateHostelAllocationRequest req, CancellationToken ct);
    Task<HostelAllocationDto> ApproveAllocationAsync(HttpContext context, long allocationId, ApproveHostelAllocationRequest req, CancellationToken ct);
    Task<HostelAllocationDto> RejectAllocationAsync(HttpContext context, long allocationId, RejectHostelAllocationRequest req, CancellationToken ct);

    Task<HostelAttendanceSheetDto> GetAttendanceSheetAsync(HttpContext context, DateTime? date, long? blockId, string? search, CancellationToken ct);
    Task<HostelAttendanceRowDto> MarkAttendanceAsync(HttpContext context, MarkHostelAttendanceRequest req, CancellationToken ct);
    Task<HostelAttendanceSheetDto> BulkMarkAttendanceAsync(HttpContext context, BulkHostelAttendanceRequest req, CancellationToken ct);
    Task<HostelAttendanceSheetDto> MarkAllPresentAsync(HttpContext context, MarkAllPresentRequest req, CancellationToken ct);

    Task<HostelOutpassListResult> ListOutpassesAsync(HttpContext context, long? campusId, string? status, string? type, long? blockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelOutpassDto> CreateOutpassAsync(HttpContext context, CreateHostelOutpassRequest req, CancellationToken ct);
    Task<HostelOutpassDto> ApproveAndOutOutpassAsync(HttpContext context, long outpassId, ApproveOutpassRequest req, CancellationToken ct);
    Task<HostelOutpassDto> RejectOutpassAsync(HttpContext context, long outpassId, OutpassDecisionRequest req, CancellationToken ct);
    Task<HostelOutpassDto> ReturnOutpassAsync(HttpContext context, long outpassId, ReturnOutpassRequest req, CancellationToken ct);
    Task<HostelOutpassDto> UpdateOutpassStatusAsync(HttpContext context, long outpassId, string status, string? remarks, CancellationToken ct);

    Task<HostelVisitorListResult> ListVisitorsAsync(HttpContext context, long? campusId, string? status, long? blockId, DateTime? visitDate, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelVisitorDto> CreateVisitorAsync(HttpContext context, CreateHostelVisitorRequest req, CancellationToken ct);
    Task<HostelVisitorDto> CheckOutVisitorAsync(HttpContext context, long visitorId, VisitorCheckoutRequest req, CancellationToken ct);

    Task<HostelMessSummaryDto> GetMessSummaryAsync(HttpContext context, CancellationToken ct);
    Task<IReadOnlyList<HostelMessMenuDayDto>> GetMessMenuAsync(HttpContext context, CancellationToken ct);
    Task<HostelMessMenuDayDto> UpdateMessMenuDayAsync(HttpContext context, string dayOfWeek, SaveMessMenuDayRequest req, CancellationToken ct);
    Task<HostelPageResult<HostelMessRebateDto>> ListMessRebatesAsync(HttpContext context, string? status, long? blockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelMessRebateDto> CreateMessRebateAsync(HttpContext context, CreateMessRebateRequest req, CancellationToken ct);
    Task<HostelMessRebateDto> DecideMessRebateAsync(HttpContext context, long rebateId, string decision, RebateDecisionRequest req, CancellationToken ct);

    Task<HostelComplaintListResult> ListComplaintsAsync(HttpContext context, long? campusId, string? status, string? priority, string? category, long? blockId, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelComplaintDto> GetComplaintAsync(HttpContext context, long complaintId, CancellationToken ct);
    Task<HostelComplaintDto> CreateComplaintAsync(HttpContext context, SaveHostelComplaintRequest req, CancellationToken ct);
    Task<HostelComplaintDto> UpdateComplaintAsync(HttpContext context, long complaintId, SaveHostelComplaintRequest req, CancellationToken ct);
    Task<HostelComplaintDto> AssignComplaintAsync(HttpContext context, long complaintId, AssignHostelComplaintRequest req, CancellationToken ct);
    Task<HostelComplaintDto> ResolveComplaintAsync(HttpContext context, long complaintId, ResolveHostelComplaintRequest req, CancellationToken ct);
    Task DeleteComplaintAsync(HttpContext context, long complaintId, CancellationToken ct);

    Task<HostelFeeListResult> ListFeesAsync(HttpContext context, long? campusId, string? status, long? blockId, string? semester, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelFeeLedgerDto> GetFeeLedgerAsync(HttpContext context, long feeLedgerId, CancellationToken ct);
    Task<HostelFeeLedgerDto> CreateFeeLedgerAsync(HttpContext context, SaveHostelFeeLedgerRequest req, CancellationToken ct);
    Task<HostelFeeLedgerDto> UpdateFeeLedgerAsync(HttpContext context, long feeLedgerId, SaveHostelFeeLedgerRequest req, CancellationToken ct);
    Task<HostelFeeLedgerDto> RecordFeePaymentAsync(HttpContext context, long feeLedgerId, RecordHostelFeePaymentRequest req, CancellationToken ct);
    Task<IReadOnlyList<HostelFeeReceiptDto>> ListFeeReceiptsAsync(HttpContext context, long feeLedgerId, CancellationToken ct);

    Task<HostelPageResult<HostelNoticeDto>> ListNoticesAsync(HttpContext context, long? campusId, string? audience, string? category, bool? pinned, string? search, int page, int pageSize, CancellationToken ct);
    Task<HostelNoticeDto> CreateNoticeAsync(HttpContext context, SaveHostelNoticeRequest req, CancellationToken ct);
    Task<HostelNoticeDto> UpdateNoticeAsync(HttpContext context, long noticeId, SaveHostelNoticeRequest req, CancellationToken ct);
    Task<HostelNoticeDto> SetNoticePinAsync(HttpContext context, long noticeId, bool pinned, CancellationToken ct);
    Task DeleteNoticeAsync(HttpContext context, long noticeId, CancellationToken ct);
    Task<HostelSafetyInfoDto> GetSafetyInfoAsync(HttpContext context, CancellationToken ct);
    Task<HostelSafetyInfoDto> SaveSafetyInfoAsync(HttpContext context, SaveHostelSafetyInfoRequest req, CancellationToken ct);

    Task<HostelReportsSummaryDto> GetReportsSummaryAsync(HttpContext context, long? campusId, CancellationToken ct);
    Task<(string FileName, string CsvContent)> ExportReportCsvAsync(HttpContext context, long? campusId, string reportType, CancellationToken ct);
}
