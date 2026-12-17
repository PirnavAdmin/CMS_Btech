using BTech.DTOs.Fees;
using System.Data.Common;

namespace BTech.Repositories.Interfaces;

public interface IExpenseRequestRepository
{
    Task<ExpenseRequestPageDto> ListAsync(DbConnection connection, ExpenseRequestQuery query, long collegeId, CancellationToken cancellationToken);
    Task<ExpenseRequestDto?> GetAsync(DbConnection connection, long expenseRequestId, long collegeId, CancellationToken cancellationToken);
    Task<ExpenseRequestDto> CreateAsync(DbConnection connection, ExpenseRequestCreateRequest request, long collegeId, long actorId, CancellationToken cancellationToken);
}
