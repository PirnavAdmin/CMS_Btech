using System.Data;
using Dapper;

namespace BTech.Data;

internal static class AdmissionEmailChecks
{
    internal static Task<bool> IsAdministratorAsync(IDbConnection connection, string email, IDbTransaction? transaction) =>
        connection.ExecuteScalarAsync<bool>("""
            SELECT EXISTS (
                SELECT 1 FROM users u
                JOIN user_roles ur ON ur.user_id = u.user_id
                JOIN roles r ON r.role_id = ur.role_id
                WHERE u.deleted_at IS NULL AND LOWER(TRIM(u.email)) = LOWER(TRIM(@email))
                  AND ur.removed_at IS NULL AND ur.status = 1 AND r.deleted_at IS NULL
                  AND REPLACE(REPLACE(REPLACE(UPPER(TRIM(r.role_code)), '_', ''), '-', ''), ' ', '')
                      IN ('ADMIN','COLLEGEADMIN','SUPERADMIN','ADMINISTRATOR','COLLEGEADMINISTRATOR','SUPERADMINISTRATOR')
            )
            """, new { email }, transaction);

    internal static Task<bool> IsStudentAsync(IDbConnection connection, string email, IDbTransaction? transaction, long? admissionId = null) =>
        connection.ExecuteScalarAsync<bool>("""
            SELECT EXISTS (
                SELECT 1 FROM studentadmissions
                WHERE IsDeleted = 0 AND (@admissionId IS NULL OR AdmissionId <> @admissionId)
                  AND LOWER(TRIM(COALESCE(NULLIF(TRIM(StudentEmail), ''), Email))) = LOWER(TRIM(@email))
            )
            """, new { email, admissionId }, transaction);
}
