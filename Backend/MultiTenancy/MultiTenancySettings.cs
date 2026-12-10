namespace BTech.MultiTenancy;

public sealed class MultiTenancySettings
{
    public const string SectionName = "MultiTenancy";

    public bool Enabled { get; set; } = true;
    public string MasterDatabase { get; set; } = "cms_btech_master";
    public string TenantDatabasePrefix { get; set; } = "cms_btech_college_";
    public bool FallbackToDefaultConnection { get; set; } = false;
    public uint MaxPoolSizePerTenant { get; set; } = 25;
    public int TenantCacheSeconds { get; set; } = 120;
    public string UploadsRootPath { get; set; } = "Uploads";
    public string CleanTemplateSqlPath { get; set; } = "Database/Templates/cms_btech_clean_template.sql";
}
