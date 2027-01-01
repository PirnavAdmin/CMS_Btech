using BTech.Models;
using CollegeManagement.API.Models.Canteen;
using Microsoft.EntityFrameworkCore;
using CanteenUser = CollegeManagement.API.Models.User;

namespace CollegeManagement.API.Data;

/// <summary>
/// EF Core mapping for imported Canteen entities only. Uses a tenant-only connection.
/// Kept separate from the existing UserRoleManagement.API.Data.AppDbContext.
/// </summary>
public sealed class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<CanteenUser> Users => Set<CanteenUser>();
    public DbSet<AcademicYear> AcademicYears => Set<AcademicYear>();
    public DbSet<CanteenCategory> CanteenCategories => Set<CanteenCategory>();
    public DbSet<CanteenOutlet> CanteenOutlets => Set<CanteenOutlet>();
    public DbSet<CanteenOutletSetting> CanteenOutletSettings => Set<CanteenOutletSetting>();
    public DbSet<CanteenStaffAssignment> CanteenStaffAssignments => Set<CanteenStaffAssignment>();
    public DbSet<CanteenMenuItem> CanteenMenuItems => Set<CanteenMenuItem>();
    public DbSet<CanteenMenuItemVariant> CanteenMenuItemVariants => Set<CanteenMenuItemVariant>();
    public DbSet<CanteenMenuItemAddon> CanteenMenuItemAddons => Set<CanteenMenuItemAddon>();
    public DbSet<CanteenOrder> CanteenOrders => Set<CanteenOrder>();
    public DbSet<CanteenOrderItem> CanteenOrderItems => Set<CanteenOrderItem>();
    public DbSet<CanteenOrderTimeline> CanteenOrderTimelines => Set<CanteenOrderTimeline>();
    public DbSet<CanteenPaymentTransaction> CanteenPaymentTransactions => Set<CanteenPaymentTransaction>();
    public DbSet<CanteenInventoryItem> CanteenInventoryItems => Set<CanteenInventoryItem>();
    public DbSet<CanteenWarehouse> CanteenWarehouses => Set<CanteenWarehouse>();
    public DbSet<CanteenStockMovement> CanteenStockMovements => Set<CanteenStockMovement>();
    public DbSet<CanteenStockRequest> CanteenStockRequests => Set<CanteenStockRequest>();
    public DbSet<CanteenSupplier> CanteenSuppliers => Set<CanteenSupplier>();
    public DbSet<CanteenPurchaseOrder> CanteenPurchaseOrders => Set<CanteenPurchaseOrder>();
    public DbSet<CanteenWallet> CanteenWallets => Set<CanteenWallet>();
    public DbSet<CanteenWalletTopUpRequest> CanteenWalletTopUpRequests => Set<CanteenWalletTopUpRequest>();
    public DbSet<CanteenWalletTransaction> CanteenWalletTransactions => Set<CanteenWalletTransaction>();
    public DbSet<CanteenFeedbackTicket> CanteenFeedbackTickets => Set<CanteenFeedbackTicket>();
    public DbSet<CanteenFeedbackHistory> CanteenFeedbackHistories => Set<CanteenFeedbackHistory>();
    public DbSet<CanteenSetting> CanteenSettings => Set<CanteenSetting>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.Entity<CanteenUser>(entity =>
        {
            entity.ToTable("users");
            entity.HasKey(u => u.UserId);
            entity.Property(u => u.UserId).HasColumnName("user_id").ValueGeneratedOnAdd();
            entity.Property(u => u.CollegeId).HasColumnName("college_id");
            entity.Property(u => u.FullName).HasColumnName("full_name");
            entity.Property(u => u.Email).HasColumnName("email");
            entity.Property(u => u.EmployeeUserId).HasColumnName("employee_user_id");
            entity.Property(u => u.CreatedAt).HasColumnName("created_at");
            entity.Property(u => u.IsActive).HasColumnName("status")
                .HasConversion<byte>(v => v ? (byte)1 : (byte)0, v => v == 1);
            entity.Ignore(u => u.Role);
            entity.Ignore(u => u.Student);
            entity.Ignore(u => u.Staff);
        });

        modelBuilder.Entity<AcademicYear>(entity =>
        {
            entity.ToTable("academicyears");
            entity.HasKey(a => a.AcademicYearId);
            entity.Property(a => a.AcademicYearId).HasColumnName("academic_year_id");
            entity.Property(a => a.CollegeId).HasColumnName("college_id");
            entity.Property(a => a.AcademicYearName).HasColumnName("academic_year_name");
            entity.Property(a => a.StartDate).HasColumnName("start_date");
            entity.Property(a => a.EndDate).HasColumnName("end_date");
            entity.Property(a => a.Status).HasColumnName("status");
            entity.Property(a => a.IsArchived).HasColumnName("is_archived");
            entity.Property(a => a.CreatedAt).HasColumnName("created_at");
            entity.Property(a => a.CreatedBy).HasColumnName("created_by");
            entity.Property(a => a.UpdatedAt).HasColumnName("updated_at");
            entity.Property(a => a.UpdatedBy).HasColumnName("updated_by");
            entity.Property(a => a.DeletedAt).HasColumnName("deleted_at");
            entity.Property(a => a.DeletedBy).HasColumnName("deleted_by");
        });
        // BTech has users, user_roles, students, employee_profiles, not the Inter
        // Users.Role / Users.Student / Users.Staff relationships.
        modelBuilder.Entity<CanteenOrder>().Ignore(o => o.User);
        modelBuilder.Entity<CanteenWallet>().Ignore(w => w.User);
        modelBuilder.Entity<CanteenWalletTopUpRequest>().Ignore(r => r.User);
        modelBuilder.Entity<CanteenWalletTransaction>().Ignore(t => t.User);
        modelBuilder.Entity<CanteenStaffAssignment>().Ignore(a => a.User);

        // College-level outlets/assignments deliberately have no campus. Keep
        // this nullable in EF as well as in the tenant schema; otherwise a NULL
        // row fails during result materialization with InvalidCastException.
        modelBuilder.Entity<CanteenOutlet>(entity =>
        {
            entity.Property(o => o.CampusId).HasColumnName("CampusId").IsRequired(false);
            entity.HasOne(o => o.Settings)
                .WithOne(s => s.Outlet)
                .HasForeignKey<CanteenOutletSetting>(s => s.OutletId)
                .IsRequired(false);
        });
        modelBuilder.Entity<CanteenStaffAssignment>(entity =>
        {
            entity.Property(a => a.CampusId).HasColumnName("CampusId").IsRequired(false);
        });
    }
}
