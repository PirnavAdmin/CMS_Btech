using System;

namespace BTech.Models
{
    public class EmployeeProfile
    {
        public long EmployeeProfileId { get; set; }

        public long UserId { get; set; }

        public DateTime? DateOfBirth { get; set; }

        public string? Gender { get; set; }

        public long? DepartmentId { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.NotMapped]
        public string? DepartmentName { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("country")]
        public string? Country { get; set; }
        public string Qualification { get; set; } = string.Empty;

        public string? Designation { get; set; }

        public string? Address { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("house_number")]
        public string? HouseNumber { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("permanent_house_number")]
        public string? PermanentHouseNumber { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("permanent_address")]
        public string? PermanentAddress { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("permanent_pincode")]
        public string? PermanentPincode { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("permanent_city")]
        public string? PermanentCity { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("permanent_district")]
        public string? PermanentDistrict { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("permanent_state")]
        public string? PermanentState { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("permanent_country")]
        public string? PermanentCountry { get; set; }


        public string? Pincode { get; set; }

        public string? City { get; set; }

        public string? District { get; set; }

        public string? State { get; set; }

        public string? AboutMe { get; set; }

        [System.ComponentModel.DataAnnotations.Schema.Column("aadhaar_number")]
        public string? AadhaarNumber { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("pan_number")]
        public string? PanNumber { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("bank_name")]
        public string? BankName { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("bank_account_number")]
        public string? BankAccountNumber { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("ifsc_code")]
        public string? IfscCode { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("uan_number")]
        public string? UanNumber { get; set; }
        [System.ComponentModel.DataAnnotations.Schema.Column("pf_number")]
        public string? PfNumber { get; set; }

        public string? ProfileImagePath { get; set; }

        public byte Status { get; set; }

        public DateTime CreatedAt { get; set; }

        public long? CreatedBy { get; set; }

        public DateTime? UpdatedAt { get; set; }

        public long? UpdatedBy { get; set; }

        public DateTime? DeletedAt { get; set; }

        public long? DeletedBy { get; set; }

        // Navigation properties
        public User? User { get; set; }

        public Department? Department { get; set; }
    }
}
