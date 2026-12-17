using BTech.DTOs.Fees;
using System.Data.Common;

namespace BTech.Repositories.Interfaces;

public interface IFinanceVendorRepository
{
    Task<FinanceVendorPageDto> ListAsync(DbConnection connection, FinanceVendorQuery query, long collegeId, CancellationToken cancellationToken);
    Task<FinanceVendorDto?> GetAsync(DbConnection connection, long vendorId, long collegeId, CancellationToken cancellationToken);
    Task<FinanceVendorDto> CreateAsync(DbConnection connection, FinanceVendorWriteRequest request, long collegeId, long actorId, CancellationToken cancellationToken);
    Task<FinanceVendorDto?> UpdateAsync(DbConnection connection, long vendorId, FinanceVendorWriteRequest request, long collegeId, long actorId, CancellationToken cancellationToken);
}
