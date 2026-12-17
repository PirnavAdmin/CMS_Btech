using System.Data.Common;
using BTech.DTOs.Fees;

namespace BTech.Repositories.Interfaces;

public interface IStaffFinanceRequestRepository
{
    Task<long?> FindActiveEmployeeProfileIdAsync(DbConnection connection, long collegeId, long userId, CancellationToken cancellationToken);
    Task<StaffFinanceRequestPageDto> ListAsync(DbConnection connection, StaffFinanceRequestQuery query, long collegeId, CancellationToken cancellationToken);
    Task<StaffFinanceRequestDto?> GetAsync(DbConnection connection, long requestId, long collegeId, CancellationToken cancellationToken, DbTransaction? transaction = null);
    Task<StaffFinanceRequestDto> CreateAsync(DbConnection connection, StaffFinanceRequestCreateRequest request, long collegeId, long employeeProfileId, long actorId, CancellationToken cancellationToken);
}
