namespace BTech.Repositories.Interfaces;

public interface ITeachingFacultyRepository
{
    Task<IReadOnlyList<T>> ListAsync<T>(string procedure, object parameters, CancellationToken cancellationToken);
    Task<T> SingleAsync<T>(string procedure, object parameters, CancellationToken cancellationToken);
    Task ExecuteAsync(string procedure, object parameters, CancellationToken cancellationToken);
}
