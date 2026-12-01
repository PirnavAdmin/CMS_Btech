using System.Data;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class TeachingFacultyRepository(IConfiguration configuration) : ITeachingFacultyRepository
{
    private MySqlConnection CreateConnection() => new(configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("DefaultConnection is missing."));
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
