using System.Globalization;
using System.Text;
using BTech.CampusManagement;
using BTech.DTOs.Hostel;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services.Implementations;

public sealed class HostelService(IHostelRepository repository) : IHostelService
{
    private static HostelScope ResolveScope(HttpContext context, long? campusId = null)
    {
        var collegeId = CollegeDataScope.Resolve(context, required: true)!.Value;
        var actorId = CollegeDataScope.Actor(context);
        var campus = CampusWorkspaceScope.From(context);
        if (campus is not null && campus.CollegeId != collegeId)
            throw new ContractException(403, "CAMPUS_SCOPE_MISMATCH", "The selected campus does not belong to this college.");

        var effectiveCampusId = campusId ?? campus?.CampusId;
        if (effectiveCampusId is <= 0) effectiveCampusId = null;
        return new HostelScope(collegeId, effectiveCampusId, actorId);
    }

    public Task<HostelDashboardDto> GetDashboardAsync(HttpContext context, long? campusId, CancellationToken ct)
        => repository.GetDashboardAsync(ResolveScope(context, campusId), ct);

    public Task<IReadOnlyList<HostelStudentLookupDto>> SearchCollegeStudentsAsync(HttpContext context, string? search, int limit, CancellationToken ct)
        => repository.SearchCollegeStudentsAsync(ResolveScope(context), search, limit, ct);

    public Task<HostelPageResult<HostelBlockDto>> ListBlocksAsync(HttpContext context, long? campusId, string? search, string? type, string? status, int page, int pageSize, CancellationToken ct)
        => repository.ListBlocksAsync(ResolveScope(context, campusId), search, type, status, page, pageSize, ct);

    public Task<HostelBlockDto> GetBlockAsync(HttpContext context, long blockId, CancellationToken ct)
        => repository.GetBlockAsync(ResolveScope(context), blockId, ct);

    public Task<HostelBlockDto> CreateBlockAsync(HttpContext context, SaveHostelBlockRequest req, CancellationToken ct)
        => repository.CreateBlockAsync(ResolveScope(context, req.CampusId), req, ct);

    public Task<HostelBlockDto> UpdateBlockAsync(HttpContext context, long blockId, SaveHostelBlockRequest req, CancellationToken ct)
        => repository.UpdateBlockAsync(ResolveScope(context, req.CampusId), blockId, req, ct);

    public Task<HostelBlockDto> UpdateBlockStatusAsync(HttpContext context, long blockId, string status, CancellationToken ct)
        => repository.UpdateBlockStatusAsync(ResolveScope(context), blockId, status, ct);

    public Task DeleteBlockAsync(HttpContext context, long blockId, CancellationToken ct)
        => repository.DeleteBlockAsync(ResolveScope(context), blockId, ct);

    public Task<HostelPageResult<HostelRoomDto>> ListRoomsAsync(HttpContext context, long? campusId, long? blockId, string? availability, string? status, string? roomType, string? acType, int? floor, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListRoomsAsync(ResolveScope(context, campusId), blockId, availability, status, roomType, acType, floor, search, page, pageSize, ct);

    public Task<HostelRoomDto> GetRoomAsync(HttpContext context, long roomId, CancellationToken ct)
        => repository.GetRoomAsync(ResolveScope(context), roomId, ct);

    public Task<HostelRoomDto> CreateRoomAsync(HttpContext context, SaveHostelRoomRequest req, CancellationToken ct)
        => repository.CreateRoomAsync(ResolveScope(context), req, ct);

    public Task<HostelRoomDto> UpdateRoomAsync(HttpContext context, long roomId, SaveHostelRoomRequest req, CancellationToken ct)
        => repository.UpdateRoomAsync(ResolveScope(context), roomId, req, ct);

    public Task DeleteRoomAsync(HttpContext context, long roomId, CancellationToken ct)
        => repository.DeleteRoomAsync(ResolveScope(context), roomId, ct);

    public Task<HostelBedDto> UpdateBedStatusAsync(HttpContext context, long bedId, string status, CancellationToken ct)
        => repository.UpdateBedStatusAsync(ResolveScope(context), bedId, status, ct);

    public Task<IReadOnlyList<AvailableHostelBedDto>> ListAvailableBedsAsync(HttpContext context, long? campusId, long? blockId, string? roomType, string? acType, CancellationToken ct)
        => repository.ListAvailableBedsAsync(ResolveScope(context, campusId), blockId, roomType, acType, ct);

    public Task<HostelPageResult<HostelResidentDto>> ListResidentsAsync(HttpContext context, long? campusId, long? blockId, string? branch, string? status, string? feeStatus, string? messPlan, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListResidentsAsync(ResolveScope(context, campusId), blockId, branch, status, feeStatus, messPlan, search, page, pageSize, ct);

    public Task<HostelResidentDto> GetResidentAsync(HttpContext context, long residentId, CancellationToken ct)
        => repository.GetResidentAsync(ResolveScope(context), residentId, ct);

    public Task<HostelResidentDto> CreateResidentAsync(HttpContext context, CreateHostelResidentRequest req, CancellationToken ct)
        => repository.CreateResidentAsync(ResolveScope(context), req, ct);

    public Task<HostelResidentDto> UpdateResidentAsync(HttpContext context, long residentId, UpdateHostelResidentRequest req, CancellationToken ct)
        => repository.UpdateResidentAsync(ResolveScope(context), residentId, req, ct);

    public Task<HostelResidentDto> CheckOutResidentAsync(HttpContext context, long residentId, CancellationToken ct)
        => repository.CheckOutResidentAsync(ResolveScope(context), residentId, ct);

    public Task<HostelAllocationListResult> ListAllocationsAsync(HttpContext context, long? campusId, string? status, string? requestType, long? preferredBlockId, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListAllocationsAsync(ResolveScope(context, campusId), status, requestType, preferredBlockId, search, page, pageSize, ct);

    public Task<HostelAllocationDto> GetAllocationAsync(HttpContext context, long allocationId, CancellationToken ct)
        => repository.GetAllocationAsync(ResolveScope(context), allocationId, ct);

    public Task<HostelAllocationDto> CreateAllocationAsync(HttpContext context, CreateHostelAllocationRequest req, CancellationToken ct)
        => repository.CreateAllocationAsync(ResolveScope(context), req, ct);

    public Task<HostelAllocationDto> ApproveAllocationAsync(HttpContext context, long allocationId, ApproveHostelAllocationRequest req, CancellationToken ct)
        => repository.ApproveAllocationAsync(ResolveScope(context), allocationId, req, ct);

    public Task<HostelAllocationDto> RejectAllocationAsync(HttpContext context, long allocationId, RejectHostelAllocationRequest req, CancellationToken ct)
        => repository.RejectAllocationAsync(ResolveScope(context), allocationId, req, ct);

    public Task<HostelAttendanceSheetDto> GetAttendanceSheetAsync(HttpContext context, DateTime? date, long? blockId, string? search, CancellationToken ct)
        => repository.GetAttendanceSheetAsync(ResolveScope(context), date ?? DateTime.UtcNow.Date, blockId, search, ct);

    public Task<HostelAttendanceRowDto> MarkAttendanceAsync(HttpContext context, MarkHostelAttendanceRequest req, CancellationToken ct)
        => repository.MarkAttendanceAsync(ResolveScope(context), req, ct);

    public Task<HostelAttendanceSheetDto> BulkMarkAttendanceAsync(HttpContext context, BulkHostelAttendanceRequest req, CancellationToken ct)
        => repository.BulkMarkAttendanceAsync(ResolveScope(context), req, ct);

    public Task<HostelAttendanceSheetDto> MarkAllPresentAsync(HttpContext context, MarkAllPresentRequest req, CancellationToken ct)
        => repository.MarkAllPresentAsync(ResolveScope(context), req, ct);

    public Task<HostelOutpassListResult> ListOutpassesAsync(HttpContext context, long? campusId, string? status, string? type, long? blockId, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListOutpassesAsync(ResolveScope(context, campusId), status, type, blockId, search, page, pageSize, ct);

    public Task<HostelOutpassDto> CreateOutpassAsync(HttpContext context, CreateHostelOutpassRequest req, CancellationToken ct)
        => repository.CreateOutpassAsync(ResolveScope(context), req, ct);

    public Task<HostelOutpassDto> ApproveAndOutOutpassAsync(HttpContext context, long outpassId, ApproveOutpassRequest req, CancellationToken ct)
        => repository.ApproveAndOutOutpassAsync(ResolveScope(context), outpassId, req, ct);

    public Task<HostelOutpassDto> RejectOutpassAsync(HttpContext context, long outpassId, OutpassDecisionRequest req, CancellationToken ct)
        => repository.RejectOutpassAsync(ResolveScope(context), outpassId, req, ct);

    public Task<HostelOutpassDto> ReturnOutpassAsync(HttpContext context, long outpassId, ReturnOutpassRequest req, CancellationToken ct)
        => repository.ReturnOutpassAsync(ResolveScope(context), outpassId, req, ct);

    public Task<HostelOutpassDto> UpdateOutpassStatusAsync(HttpContext context, long outpassId, string status, string? remarks, CancellationToken ct)
        => repository.UpdateOutpassStatusAsync(ResolveScope(context), outpassId, status, remarks, ct);

    public Task<HostelVisitorListResult> ListVisitorsAsync(HttpContext context, long? campusId, string? status, long? blockId, DateTime? visitDate, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListVisitorsAsync(ResolveScope(context, campusId), status, blockId, visitDate, search, page, pageSize, ct);

    public Task<HostelVisitorDto> CreateVisitorAsync(HttpContext context, CreateHostelVisitorRequest req, CancellationToken ct)
        => repository.CreateVisitorAsync(ResolveScope(context), req, ct);

    public Task<HostelVisitorDto> CheckOutVisitorAsync(HttpContext context, long visitorId, VisitorCheckoutRequest req, CancellationToken ct)
        => repository.CheckOutVisitorAsync(ResolveScope(context), visitorId, req, ct);

    public Task<HostelMessSummaryDto> GetMessSummaryAsync(HttpContext context, CancellationToken ct)
        => repository.GetMessSummaryAsync(ResolveScope(context), ct);

    public Task<IReadOnlyList<HostelMessMenuDayDto>> GetMessMenuAsync(HttpContext context, CancellationToken ct)
        => repository.GetMessMenuAsync(ResolveScope(context), ct);

    public Task<HostelMessMenuDayDto> UpdateMessMenuDayAsync(HttpContext context, string dayOfWeek, SaveMessMenuDayRequest req, CancellationToken ct)
        => repository.UpdateMessMenuDayAsync(ResolveScope(context), dayOfWeek, req, ct);

    public Task<HostelPageResult<HostelMessRebateDto>> ListMessRebatesAsync(HttpContext context, string? status, long? blockId, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListMessRebatesAsync(ResolveScope(context), status, blockId, search, page, pageSize, ct);

    public Task<HostelMessRebateDto> CreateMessRebateAsync(HttpContext context, CreateMessRebateRequest req, CancellationToken ct)
        => repository.CreateMessRebateAsync(ResolveScope(context), req, ct);

    public Task<HostelMessRebateDto> DecideMessRebateAsync(HttpContext context, long rebateId, string decision, RebateDecisionRequest req, CancellationToken ct)
        => repository.DecideMessRebateAsync(ResolveScope(context), rebateId, decision, req, ct);

    public Task<HostelComplaintListResult> ListComplaintsAsync(HttpContext context, long? campusId, string? status, string? priority, string? category, long? blockId, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListComplaintsAsync(ResolveScope(context, campusId), status, priority, category, blockId, search, page, pageSize, ct);

    public Task<HostelComplaintDto> GetComplaintAsync(HttpContext context, long complaintId, CancellationToken ct)
        => repository.GetComplaintAsync(ResolveScope(context), complaintId, ct);

    public Task<HostelComplaintDto> CreateComplaintAsync(HttpContext context, SaveHostelComplaintRequest req, CancellationToken ct)
        => repository.CreateComplaintAsync(ResolveScope(context), req, ct);

    public Task<HostelComplaintDto> UpdateComplaintAsync(HttpContext context, long complaintId, SaveHostelComplaintRequest req, CancellationToken ct)
        => repository.UpdateComplaintAsync(ResolveScope(context), complaintId, req, ct);

    public Task<HostelComplaintDto> AssignComplaintAsync(HttpContext context, long complaintId, AssignHostelComplaintRequest req, CancellationToken ct)
        => repository.AssignComplaintAsync(ResolveScope(context), complaintId, req, ct);

    public Task<HostelComplaintDto> ResolveComplaintAsync(HttpContext context, long complaintId, ResolveHostelComplaintRequest req, CancellationToken ct)
        => repository.ResolveComplaintAsync(ResolveScope(context), complaintId, req, ct);

    public Task DeleteComplaintAsync(HttpContext context, long complaintId, CancellationToken ct)
        => repository.DeleteComplaintAsync(ResolveScope(context), complaintId, ct);

    public Task<HostelFeeListResult> ListFeesAsync(HttpContext context, long? campusId, string? status, long? blockId, string? semester, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListFeesAsync(ResolveScope(context, campusId), status, blockId, semester, search, page, pageSize, ct);

    public Task<HostelFeeLedgerDto> GetFeeLedgerAsync(HttpContext context, long feeLedgerId, CancellationToken ct)
        => repository.GetFeeLedgerAsync(ResolveScope(context), feeLedgerId, ct);

    public Task<HostelFeeLedgerDto> CreateFeeLedgerAsync(HttpContext context, SaveHostelFeeLedgerRequest req, CancellationToken ct)
        => repository.CreateFeeLedgerAsync(ResolveScope(context), req, ct);

    public Task<HostelFeeLedgerDto> UpdateFeeLedgerAsync(HttpContext context, long feeLedgerId, SaveHostelFeeLedgerRequest req, CancellationToken ct)
        => repository.UpdateFeeLedgerAsync(ResolveScope(context), feeLedgerId, req, ct);

    public Task<HostelFeeLedgerDto> RecordFeePaymentAsync(HttpContext context, long feeLedgerId, RecordHostelFeePaymentRequest req, CancellationToken ct)
        => repository.RecordFeePaymentAsync(ResolveScope(context), feeLedgerId, req, ct);

    public Task<IReadOnlyList<HostelFeeReceiptDto>> ListFeeReceiptsAsync(HttpContext context, long feeLedgerId, CancellationToken ct)
        => repository.ListFeeReceiptsAsync(ResolveScope(context), feeLedgerId, ct);

    public Task<HostelPageResult<HostelNoticeDto>> ListNoticesAsync(HttpContext context, long? campusId, string? audience, string? category, bool? pinned, string? search, int page, int pageSize, CancellationToken ct)
        => repository.ListNoticesAsync(ResolveScope(context, campusId), audience, category, pinned, search, page, pageSize, ct);

    public Task<HostelNoticeDto> CreateNoticeAsync(HttpContext context, SaveHostelNoticeRequest req, CancellationToken ct)
        => repository.CreateNoticeAsync(ResolveScope(context), req, ct);

    public Task<HostelNoticeDto> UpdateNoticeAsync(HttpContext context, long noticeId, SaveHostelNoticeRequest req, CancellationToken ct)
        => repository.UpdateNoticeAsync(ResolveScope(context), noticeId, req, ct);

    public Task<HostelNoticeDto> SetNoticePinAsync(HttpContext context, long noticeId, bool pinned, CancellationToken ct)
        => repository.SetNoticePinAsync(ResolveScope(context), noticeId, pinned, ct);

    public Task DeleteNoticeAsync(HttpContext context, long noticeId, CancellationToken ct)
        => repository.DeleteNoticeAsync(ResolveScope(context), noticeId, ct);

    public Task<HostelSafetyInfoDto> GetSafetyInfoAsync(HttpContext context, CancellationToken ct)
        => repository.GetSafetyInfoAsync(ResolveScope(context), ct);

    public Task<HostelSafetyInfoDto> SaveSafetyInfoAsync(HttpContext context, SaveHostelSafetyInfoRequest req, CancellationToken ct)
        => repository.SaveSafetyInfoAsync(ResolveScope(context), req, ct);

    public Task<HostelReportsSummaryDto> GetReportsSummaryAsync(HttpContext context, long? campusId, CancellationToken ct)
        => repository.GetReportsSummaryAsync(ResolveScope(context, campusId), ct);

    public async Task<(string FileName, string CsvContent)> ExportReportCsvAsync(HttpContext context, long? campusId, string reportType, CancellationToken ct)
    {
        var scope = ResolveScope(context, campusId);
        var kind = reportType.Trim().ToLowerInvariant();

        switch (kind)
        {
            case "occupancy":
            {
                var summary = await repository.GetReportsSummaryAsync(scope, ct);
                var sb = BuildCsv(["Code", "Block", "Type", "Warden", "Total Beds", "Occupied", "Vacant", "Occupancy %", "Billed", "Collected", "Pending", "Open Issues"],
                    summary.Blocks.Select(b => new object?[] { b.Code, b.Name, b.Type, b.Warden, b.TotalBeds, b.Occupied, b.Vacant, b.OccupancyPercent, b.Billed, b.Collected, b.Pending, b.OpenComplaints }));
                return ("hostel-occupancy-report.csv", sb);
            }
            case "fees":
            {
                var page = await repository.ListFeesAsync(scope, null, null, null, null, 1, 200, ct);
                var sb = BuildCsv(["Ledger Code", "Roll No", "Student", "Block", "Room", "Semester", "Hostel Rent", "Mess Fee", "Total", "Paid", "Balance", "Due Date", "Status"],
                    page.Items.Select(f => new object?[] { f.LedgerCode, f.RollNo, f.StudentName, f.BlockName, f.RoomNo, f.Semester, f.HostelRent, f.MessFee, f.Total, f.Paid, f.Balance, f.DueDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), f.Status }));
                return ("hostel-fee-report.csv", sb);
            }
            case "complaints":
            {
                var page = await repository.ListComplaintsAsync(scope, null, null, null, null, null, 1, 200, ct);
                var sb = BuildCsv(["Ticket", "Block", "Room", "Category", "Priority", "Title", "Reported By", "Raised On", "Assigned To", "Status", "Resolution"],
                    page.Items.Select(c => new object?[] { c.TicketCode, c.BlockName, c.RoomNo, c.Category, c.Priority, c.Title, c.StudentName, c.RaisedOn.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), c.AssignedTo, c.Status, c.Resolution }));
                return ("hostel-complaints-report.csv", sb);
            }
            case "outpasses":
            {
                var page = await repository.ListOutpassesAsync(scope, null, null, null, null, 1, 200, ct);
                var sb = BuildCsv(["Outpass", "Roll No", "Student", "Room", "Type", "From Date", "To Date", "Out Time", "Return Time", "Destination", "Parent Verified", "Status"],
                    page.Items.Select(o => new object?[] { o.OutpassCode, o.RollNo, o.StudentName, o.RoomNo, o.Type, o.FromDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), o.ToDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), o.OutTime, o.ReturnTime, o.Destination, o.ParentVerified ? "Yes" : "No", o.Status }));
                return ("hostel-outpass-report.csv", sb);
            }
            case "visitors":
            {
                var page = await repository.ListVisitorsAsync(scope, null, null, null, null, 1, 200, ct);
                var sb = BuildCsv(["Pass", "Visitor", "Relation", "Phone", "Student", "Roll No", "Room", "ID Proof", "Purpose", "Date", "Check In", "Check Out", "Status"],
                    page.Items.Select(v => new object?[] { v.PassCode, v.VisitorName, v.Relation, v.Phone, v.StudentName, v.RollNo, v.RoomNo, v.IdProof, v.Purpose, v.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), v.CheckIn, v.CheckOut, v.Status }));
                return ("hostel-visitors-report.csv", sb);
            }
            case "residents":
            {
                var page = await repository.ListResidentsAsync(scope, null, null, null, null, null, null, 1, 200, ct);
                var sb = BuildCsv(["Roll No", "Name", "Gender", "Branch", "Year", "Block", "Room", "Bed", "Mess Plan", "Guardian", "Guardian Phone", "Fee Status", "Status"],
                    page.Items.Select(r => new object?[] { r.RollNo, r.Name, r.Gender, r.Branch, r.Year, r.BlockName, r.RoomNo, r.BedLabel, r.MessPlan, r.Guardian, r.GuardianPhone, r.FeeStatus, r.Status }));
                return ("hostel-residents-report.csv", sb);
            }
            default:
                throw new ContractException(400, "HOSTEL_UNKNOWN_REPORT", "Supported report types: occupancy, fees, complaints, outpasses, visitors, residents.");
        }
    }

    private static string BuildCsv(string[] headers, IEnumerable<object?[]> rows)
    {
        static string Escape(object? val)
        {
            var s = Convert.ToString(val, CultureInfo.InvariantCulture) ?? string.Empty;
            return s.IndexOfAny([',', '"', '\n', '\r']) >= 0 ? $"\"{s.Replace("\"", "\"\"")}\"" : s;
        }

        var sb = new StringBuilder();
        sb.AppendLine(string.Join(',', headers.Select(Escape)));
        foreach (var row in rows)
            sb.AppendLine(string.Join(',', row.Select(Escape)));
        return sb.ToString();
    }
}
