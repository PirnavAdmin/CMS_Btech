using BTech.DTOs.Fees;
using System.Data.Common;

namespace BTech.Repositories.Interfaces;

public interface IFeeConcessionRepository
{
    Task<FeeConcessionPageDto> ListAsync(DbConnection connection, FeeConcessionQuery query, long collegeId, CancellationToken cancellationToken = default);
}
