namespace BTech.Repositories.Interfaces;

public interface ITeachingFacultyRepository
{
    Task<HashSet<long>> ExcludedAssignmentsAsync(long userId,long collegeId,CancellationToken cancellationToken);
    Task<IReadOnlyList<T>> ListAsync<T>(string procedure, object parameters, CancellationToken cancellationToken);
    Task<T> SingleAsync<T>(string procedure, object parameters, CancellationToken cancellationToken);
    Task ExecuteAsync(string procedure, object parameters, CancellationToken cancellationToken);
}
