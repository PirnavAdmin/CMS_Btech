using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Profile
{
    public class UpdateProfileRequestDto
    {
        [StringLength(150)]
        public string? FullName { get; set; }

        [EmailAddress]
        [StringLength(150)]
        public string? Email { get; set; }

        [Phone]
        [StringLength(15)]
        public string? Mobile { get; set; }

        public DateTime? DateOfBirth { get; set; }

        [StringLength(20)]
        public string? Gender { get; set; }

        public long? DepartmentId { get; set; }

        [StringLength(150)]
        public string? Designation { get; set; }

        [StringLength(500)]
        public string? Address { get; set; }
        public string? HouseNumber { get; set; }
        public string? PermanentHouseNumber { get; set; }
        public string? PermanentAddress { get; set; }
        public string? PermanentPincode { get; set; }
        public string? PermanentCity { get; set; }
        public string? PermanentDistrict { get; set; }
        public string? PermanentState { get; set; }
        public string? PermanentCountry { get; set; }


        [StringLength(10)]
        public string? Pincode { get; set; }

        [StringLength(100)]
        public string? City { get; set; }

        [StringLength(100)]
        public string? District { get; set; }

        [StringLength(100)]
        public string? State { get; set; }

        [StringLength(1000)]
        public string? AboutMe { get; set; }

        [StringLength(100)]
        public string? Country { get; set; }

        [StringLength(12)]
        public string? AadhaarNumber { get; set; }
        [StringLength(10)]
        public string? PanNumber { get; set; }
        [StringLength(120)]
        [RegularExpression(@"^$|^[A-Za-z][A-Za-z .&'-]{1,119}$", ErrorMessage = "Enter a valid bank name (letters only).")]
        public string? BankName { get; set; }
        [StringLength(60)]
        [RegularExpression(@"^$|^\d{9,18}$", ErrorMessage = "Enter a valid 9 to 18-digit bank account number.")]
        public string? BankAccountNumber { get; set; }
        [StringLength(11)]
        public string? IfscCode { get; set; }
        [StringLength(40)]
        public string? UanNumber { get; set; }
        [StringLength(30)]
        [RegularExpression(@"^$|^[A-Za-z0-9][A-Za-z0-9/-]{4,20}[A-Za-z0-9]$", ErrorMessage = "Enter a valid PF number (6 to 22 characters).")]
        public string? PfNumber { get; set; }

        // Alias for the current setup form; existing aboutMe clients keep working.
        [StringLength(1000)]
        public string? Bio { get; set; }

        public AssignedOrganizationUpdateDto? AssignedOrganization { get; set; }
    }
}
