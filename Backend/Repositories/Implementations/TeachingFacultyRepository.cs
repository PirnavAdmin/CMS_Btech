using System.Data;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class TeachingFacultyRepository(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections) : ITeachingFacultyRepository
{
    private MySqlConnection CreateConnection() => tenantConnections.CreateConnection();
    public async Task<HashSet<long>> ExcludedAssignmentsAsync(long userId,long collegeId,CancellationToken cancellationToken)
    {
        await using var db=CreateConnection();
        return (await db.QueryAsync<long>(new CommandDefinition("""
            SELECT x.assignment_id FROM vw_elective_assignment_exclusions x
            JOIN students s ON s.student_id=x.student_id AND s.college_id=x.college_id
            WHERE s.user_id=@userId AND x.college_id=@collegeId
            """,new {userId,collegeId},cancellationToken:cancellationToken))).ToHashSet();
    }
    private static CommandDefinition Command(string procedure, object parameters, CancellationToken cancellationToken)
        => new(procedure, parameters, commandType: CommandType.StoredProcedure, cancellationToken: cancellationToken);
    public async Task<IReadOnlyList<T>> ListAsync<T>(string procedure, object parameters, CancellationToken cancellationToken)
    {
        await using var db = CreateConnection();
        await db.OpenAsync(cancellationToken);
        return (await db.QueryAsync<T>(Command(procedure, parameters, cancellationToken))).ToList();
    }
    public async Task<T> SingleAsync<T>(string procedure, object parameters, CancellationToken cancellationToken)
    {
        await using var db = CreateConnection();
        await db.OpenAsync(cancellationToken);
        return await db.QuerySingleAsync<T>(Command(procedure, parameters, cancellationToken));
    }
    public async Task ExecuteAsync(string procedure, object parameters, CancellationToken cancellationToken)
    {
        await using var db = CreateConnection();
        await db.OpenAsync(cancellationToken);
        await db.ExecuteAsync(Command(procedure, parameters, cancellationToken));
    }
}
