using System.Text.Json;

namespace BTech.MultiTenancy;

public static class MultiTenancyCliRunner
{
    private static readonly string[] CliFlags =
    {
        "--initialize-master",
        "--inspect-tenancy",
        "--provision-tenant",
        "--deploy-tenant-schema",
        "--sync-tenant-schemas",
        "--migrate-all-tenants",
        "--migrate-shared-to-tenants",
        "--verify-superadmin-e2e",
        "--verify-tenant-isolation"
    };

    public static bool HasCliCommand(string[] args) =>
        args.Any(a => CliFlags.Any(f => a.Equals(f, StringComparison.OrdinalIgnoreCase)));

    public static async Task<int> RunAsync(IServiceProvider rootServices, string[] args)
    {
        using var scope = rootServices.CreateScope();
        var sp = scope.ServiceProvider;

        if (HasFlag(args, "--deploy-tenant-schema"))
        {
            try
            {
                var deploymentArgs = SingleTenantSchemaDeploymentRules.ParseArguments(args);
                var deployment = await sp.GetRequiredService<TenantSchemaDeploymentService>().DeploySingleTenantAsync(
                    deploymentArgs.CollegeId, deploymentArgs.ScriptPaths, deploymentArgs.DryRun);
                Console.WriteLine(JsonSerializer.Serialize(deployment, new JsonSerializerOptions { WriteIndented = true }));
                return deployment.Success ? 0 : 1;
            }
            catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or FileNotFoundException or DirectoryNotFoundException)
            {
                Console.Error.WriteLine($"Single-tenant schema deployment rejected: {ex.Message}");
                return 1;
            }
        }

        if (HasFlag(args, "--initialize-master"))
        {
            var init = sp.GetRequiredService<TenantMasterInitializer>();
            await init.InitializeAsync();
            Console.WriteLine("Master database initialized successfully.");
            return 0;
        }

        if (HasFlag(args, "--inspect-tenancy"))
        {
            var init = sp.GetRequiredService<TenantMasterInitializer>();
            Console.WriteLine(await init.InspectTenancyAsync());
            return 0;
        }

        if (HasFlag(args, "--provision-tenant"))
        {
            var collegeId = ParseLongArg(args, "--college-id");
            if (!collegeId.HasValue || collegeId.Value <= 0)
            {
                Console.Error.WriteLine("Usage: --provision-tenant --college-id=<id> [--college-name=\"Name\"] [--college-code=\"CODE\"] [--org-id=<id>]");
                return 1;
            }

            var name = ParseStringArg(args, "--college-name") ?? $"College {collegeId.Value}";
            var code = ParseStringArg(args, "--college-code");
            var orgId = ParseLongArg(args, "--org-id");
            var prov = sp.GetRequiredService<ITenantProvisioningService>();
            var res = await prov.ProvisionTenantAsync(collegeId.Value, name, code, orgId, "cli");
            Console.WriteLine(JsonSerializer.Serialize(res, new JsonSerializerOptions { WriteIndented = true }));
            return res.Success ? 0 : 1;
        }

        if (HasFlag(args, "--sync-tenant-schemas") || HasFlag(args, "--migrate-all-tenants"))
        {
            var path = ParseStringArg(args, "--scripts");
            var deploy = sp.GetRequiredService<TenantSchemaDeploymentService>();
            var outcomes = await deploy.SyncAllActiveTenantsAsync(path);
            Console.WriteLine(JsonSerializer.Serialize(outcomes, new JsonSerializerOptions { WriteIndented = true }));
            return outcomes.All(o => o.Success) ? 0 : 1;
        }

        if (HasFlag(args, "--migrate-shared-to-tenants"))
        {
            var dryRun = HasFlag(args, "--dry-run");
            var all = HasFlag(args, "--all");
            var collegeId = ParseLongArg(args, "--college-id");
            if (!all && !collegeId.HasValue)
            {
                Console.Error.WriteLine("Specify either --college-id=<id> or --all (optionally with --dry-run).");
                return 1;
            }

            var migrator = sp.GetRequiredService<TenantMigrationService>();
            var reports = await migrator.MigrateAsync(collegeId, all, dryRun);
            var summary = reports.Select(r => new
            {
                r.CollegeId,
                r.CollegeName,
                r.TargetDatabase,
                r.DryRun,
                r.Success,
                r.TablesProcessed,
                r.TotalRowsCopied,
                r.ErrorMessage
            });
            Console.WriteLine(JsonSerializer.Serialize(summary, new JsonSerializerOptions { WriteIndented = true }));
            return reports.All(r => r.Success) ? 0 : 1;
        }

        if (HasFlag(args, "--verify-tenant-isolation"))
        {
            var verifier = sp.GetRequiredService<TenantIsolationVerificationService>();
            var report = await verifier.VerifyIsolationAsync();
            Console.WriteLine(JsonSerializer.Serialize(report, new JsonSerializerOptions { WriteIndented = true }));
            return report.Passed ? 0 : 1;
        }

        if (HasFlag(args, "--verify-superadmin-e2e"))
        {
            var verifier = sp.GetRequiredService<TenantIsolationVerificationService>();
            var report = await verifier.VerifySuperAdminE2EAsync();
            Console.WriteLine(JsonSerializer.Serialize(report, new JsonSerializerOptions { WriteIndented = true }));
            return report.Passed ? 0 : 1;
        }

        return 0;
    }

    private static bool HasFlag(string[] args, string flag) =>
        args.Any(a => a.Equals(flag, StringComparison.OrdinalIgnoreCase));

    private static string? ParseStringArg(string[] args, string prefix)
    {
        for (var i = 0; i < args.Length; i++)
        {
            if (args[i].StartsWith(prefix + "=", StringComparison.OrdinalIgnoreCase))
            {
                return args[i][(prefix.Length + 1)..];
            }
            if (args[i].Equals(prefix, StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
            {
                return args[i + 1];
            }
        }
        return null;
    }

    private static long? ParseLongArg(string[] args, string prefix)
    {
        var raw = ParseStringArg(args, prefix);
        return long.TryParse(raw, out var val) ? val : null;
    }
}
