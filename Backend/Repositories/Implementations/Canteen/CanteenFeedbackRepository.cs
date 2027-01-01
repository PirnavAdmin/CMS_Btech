using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BTech.MultiTenancy;
using CollegeManagement.API.Models.Canteen;
using CollegeManagement.API.Repositories.Interfaces.Canteen;
using Dapper;

namespace CollegeManagement.API.Repositories.Implementations.Canteen;

/// <summary>Tenant-local feedback; always constrains tickets by campus.</summary>
public sealed class CanteenFeedbackRepository : ICanteenFeedbackRepository
{
    private readonly ITenantConnectionFactory _factory;
    public CanteenFeedbackRepository(ITenantConnectionFactory factory) => _factory = factory;

    private static async Task LoadRelationsAsync(MySqlConnector.MySqlConnection c, IEnumerable<CanteenFeedbackTicket> tickets)
    {
        var list = tickets.ToList();
        if (list.Count == 0) return;
        var ids = list.Select(x => x.TicketId).ToArray();
        var histories = (await c.QueryAsync<CanteenFeedbackHistory>(
            "SELECT * FROM CanteenFeedbackHistories WHERE TicketId IN @ids ORDER BY Timestamp,HistoryId",
            new { ids })).ToLookup(x => x.TicketId);
        var outlets = (await c.QueryAsync<CanteenOutlet>(
            "SELECT * FROM CanteenOutlets WHERE OutletId IN @ids",
            new { ids = list.Select(x => x.OutletId).Distinct().ToArray() }))
            .ToDictionary(x => x.OutletId);
        foreach (var ticket in list)
        {
            ticket.History = histories[ticket.TicketId].ToList();
            if (outlets.TryGetValue(ticket.OutletId, out var outlet) &&
                outlet.CampusId == ticket.CampusId && outlet.CollegeId == ticket.CollegeId)
                ticket.Outlet = outlet;
        }
    }

    public async Task<IEnumerable<CanteenFeedbackTicket>> GetAllAsync(int collegeId, int? campusId, int? outletId = null, string? status = null, int? rating = null)
    {
        if (collegeId <= 0) throw new ArgumentOutOfRangeException(nameof(collegeId));
        await using var c = _factory.CreateConnection();
        var rows = (await c.QueryAsync<CanteenFeedbackTicket>(@"
            SELECT * FROM CanteenFeedbackTickets
            WHERE CollegeId=@collegeId
              AND (@campusId IS NULL OR CampusId=@campusId OR CampusId IS NULL)
              AND (@outletId IS NULL OR OutletId=@outletId)
              AND (@status IS NULL OR Status=@status)
              AND (@rating IS NULL OR Rating=@rating)
            ORDER BY CreatedAt DESC", new {
                collegeId,
                campusId,
                outletId = outletId > 0 ? outletId : null,
                status = string.IsNullOrWhiteSpace(status) || status.Equals("ALL",StringComparison.OrdinalIgnoreCase) ? null : status,
                rating = rating > 0 ? rating : null
            })).AsList();
        await LoadRelationsAsync(c,rows);
        return rows;
    }

    public async Task<CanteenFeedbackTicket?> GetByIdAsync(string id, int campusId)
    {
        await using var c = _factory.CreateConnection();
        var row = await c.QuerySingleOrDefaultAsync<CanteenFeedbackTicket>(
            "SELECT * FROM CanteenFeedbackTickets WHERE TicketId=@id AND CampusId=@campusId LIMIT 1",
            new { id, campusId });
        if (row != null) await LoadRelationsAsync(c,new[]{row});
        return row;
    }

    public async Task<CanteenFeedbackTicket> CreateAsync(CanteenFeedbackTicket ticket)
    {
        EnsureScope(ticket);
        await using var c = _factory.CreateConnection();
        await c.OpenAsync();
        await using var tx = await c.BeginTransactionAsync();
        try
        {
            var inserted = await c.ExecuteAsync(@"
                INSERT INTO CanteenFeedbackTickets
                  (TicketId,CollegeId,CampusId,OutletId,UserId,CustomerName,CustomerRole,CustomerEmail,
                   OrderId,OrderToken,Rating,ComplaintCategory,Comments,Status,ResolutionNotes,ResolvedBy,ResolvedAt,CreatedAt)
                SELECT @TicketId,@CollegeId,@CampusId,@OutletId,@UserId,@CustomerName,@CustomerRole,@CustomerEmail,
                       @OrderId,@OrderToken,@Rating,@ComplaintCategory,@Comments,@Status,@ResolutionNotes,@ResolvedBy,@ResolvedAt,@CreatedAt
                FROM CanteenOutlets o
                WHERE o.OutletId=@OutletId AND o.CollegeId=@CollegeId AND o.CampusId=@CampusId",
                ticket, tx);
            if (inserted != 1) throw new UnauthorizedAccessException("Outlet does not belong to the supplied college/campus.");
            await InsertNewHistoryAsync(c,tx,ticket);
            await tx.CommitAsync();
            return ticket;
        }
        catch { await tx.RollbackAsync(); throw; }
    }

    public async Task<CanteenFeedbackTicket> UpdateAsync(CanteenFeedbackTicket ticket)
    {
        EnsureScope(ticket);
        await using var c = _factory.CreateConnection();
        await c.OpenAsync();
        await using var tx = await c.BeginTransactionAsync();
        try
        {
            var count = await c.ExecuteAsync(@"
                UPDATE CanteenFeedbackTickets SET Status=@Status,ResolutionNotes=@ResolutionNotes,
                    ResolvedBy=@ResolvedBy,ResolvedAt=@ResolvedAt
                WHERE TicketId=@TicketId AND CollegeId=@CollegeId AND CampusId=@CampusId",ticket,tx);
            if (count != 1) throw new KeyNotFoundException("Feedback ticket not found in this college/campus.");
            await InsertNewHistoryAsync(c,tx,ticket);
            await tx.CommitAsync();
            return ticket;
        }
        catch { await tx.RollbackAsync(); throw; }
    }

    private static void EnsureScope(CanteenFeedbackTicket t)
    {
        if (t.CollegeId <= 0 || t.CampusId <= 0 || string.IsNullOrWhiteSpace(t.TicketId))
            throw new UnauthorizedAccessException("A valid scoped ticket is required.");
    }
    private static async Task InsertNewHistoryAsync(MySqlConnector.MySqlConnection c, MySqlConnector.MySqlTransaction tx,CanteenFeedbackTicket t)
    {
        foreach (var h in t.History.Where(x=>x.HistoryId==0))
        {
            if (!string.IsNullOrEmpty(h.TicketId) && h.TicketId!=t.TicketId)
                throw new InvalidOperationException("Feedback history references a different ticket.");
            h.TicketId=t.TicketId;
            h.HistoryId=await c.ExecuteScalarAsync<int>(@"
                INSERT INTO CanteenFeedbackHistories(TicketId,Status,Note,Timestamp)
                VALUES(@TicketId,@Status,@Note,@Timestamp); SELECT LAST_INSERT_ID();",h,tx);
        }
    }
}
