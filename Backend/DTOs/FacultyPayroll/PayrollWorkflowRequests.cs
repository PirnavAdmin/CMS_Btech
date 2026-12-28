using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.FacultyPayroll;

public sealed class PayrollSalaryRequest
{
    [Range(1, long.MaxValue)] public long CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long FacultyId { get; set; }
    [Required] public string PayrollMonth { get; set; } = "";
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal GrossSalary { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Deductions { get; set; }
    public DateTime PayDate { get; set; }
    public int? RevisionNo { get; set; }
    public long? StructureId { get; set; }
    public decimal? BasicSalary { get; set; }
    public decimal? Hra { get; set; }
    public decimal? Da { get; set; }
    public decimal? ConveyanceAllowance { get; set; }
    public decimal? MedicalAllowance { get; set; }
    public decimal? OtherAllowances { get; set; }
    public decimal? Pf { get; set; }
    public decimal? ProfessionalTax { get; set; }
    public decimal? Tds { get; set; }
    public decimal? Esi { get; set; }
    public decimal? OtherDeductions { get; set; }
}

public class PayrollRevisionRequest
{
    [Range(1, int.MaxValue)] public int RevisionNo { get; set; }
}

public sealed class PayrollPaymentRequest : PayrollRevisionRequest
{
    [Required, StringLength(120)] public string PaymentReference { get; set; } = "";
}

public sealed class SalaryStructureRequest
{
    public long? CollegeId { get; set; }
    [Required, StringLength(150)] public string StructureName { get; set; } = "";
    [StringLength(40)] public string StaffType { get; set; } = "Teaching";
    [StringLength(120)] public string? Department { get; set; }
    [StringLength(120)] public string? Designation { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal BasicPay { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Hra { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Da { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal ConveyanceAllowance { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal MedicalAllowance { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal OtherAllowance { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Pf { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal ProfessionalTax { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Tds { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Esi { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal OtherDeductions { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class SalaryAssignmentRequest
{
    public long? CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long FacultyId { get; set; }
    public long? StructureId { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal BasicPay { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Hra { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Da { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal ConveyanceAllowance { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal MedicalAllowance { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal OtherAllowance { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Pf { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal ProfessionalTax { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Tds { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal Esi { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal OtherDeductions { get; set; }
    [StringLength(120)] public string? BankName { get; set; }
    [StringLength(60)] public string? BankAccountNo { get; set; }
    [StringLength(30)] public string? IfscCode { get; set; }
    [StringLength(30)] public string? PanNumber { get; set; }
    [StringLength(40)] public string? UanNumber { get; set; }
    [StringLength(20)] public string Status { get; set; } = "Active";
}

public sealed class FacultySalaryAssignmentStatusRequest
{
    [Required, StringLength(20)] public string Status { get; set; } = "Active";
}

public sealed class BulkGeneratePayslipsRequest
{
    public long? CollegeId { get; set; }
    [Required] public string PayrollMonth { get; set; } = "";
    public DateTime? PayDate { get; set; }
    public List<long>? FacultyIds { get; set; }
}

public sealed class FacultySalaryRevisionRequest
{
    public long? CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long FacultyId { get; set; }
    [Range(typeof(decimal), "0", "9999999999.99")] public decimal PreviousGross { get; set; }
    [Range(typeof(decimal), "0.01", "9999999999.99")] public decimal NewGross { get; set; }
    public DateTime EffectiveFrom { get; set; }
    [StringLength(500)] public string? Reason { get; set; }
}

public sealed class FacultyBonusRequest
{
    public long? CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long FacultyId { get; set; }
    [Required, StringLength(80)] public string BonusType { get; set; } = "Festival";
    [Range(typeof(decimal), "0.01", "9999999999.99")] public decimal Amount { get; set; }
    [Required, StringLength(7)] public string PayrollMonth { get; set; } = "";
    [StringLength(500)] public string? Reason { get; set; }
}

public sealed class FacultySalaryAdvanceRequest
{
    public long? CollegeId { get; set; }
    [Range(1, long.MaxValue)] public long FacultyId { get; set; }
    [Required, StringLength(80)] public string AdvanceType { get; set; } = "Salary Advance";
    [Range(typeof(decimal), "0.01", "9999999999.99")] public decimal Amount { get; set; }
    [Range(1, 60)] public int Installments { get; set; } = 1;
    [StringLength(500)] public string? Reason { get; set; }
}
