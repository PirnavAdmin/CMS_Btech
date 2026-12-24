using BTech.Data;
using BTech.DTOs.Faculty;
using BTech.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Dapper;
using System.Data;

namespace BTech.Services
{
    public class FacultyProfileService : IFacultyProfileService
    {
        private readonly ApplicationDbContext _context;

        public FacultyProfileService(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<FacultyProfileResponseDto?> GetFacultyProfileAsync(
            long facultyId)
        {
            // Read the payroll identity fields from the current faculty/user
            // tables. Some older tenants do not have the legacy
            // faculty_profiles table, but do have employee_profiles.
            var connection = _context.Database.GetDbConnection();
            var closeConnection = connection.State != ConnectionState.Open;
            if (closeConnection) await connection.OpenAsync();
            try
            {
                var payrollDetails = await connection.QueryFirstOrDefaultAsync<dynamic>(
                    "SELECT f.faculty_id AS FacultyId, f.user_id AS UserId, ep.aadhaar_number AS AadhaarNumber, ep.pan_number AS PanNumber, ep.bank_name AS BankName, ep.bank_account_number AS BankAccountNumber, ep.ifsc_code AS IfscCode, ep.uan_number AS UanNumber, ep.pf_number AS PfNumber FROM faculty f LEFT JOIN employee_profiles ep ON ep.user_id = f.user_id AND ep.deleted_at IS NULL WHERE f.faculty_id = @FacultyId AND f.deleted_at IS NULL LIMIT 1",
                    new { FacultyId = facultyId });
                if (payrollDetails != null)
                {
                    return new FacultyProfileResponseDto
                    {
                        FacultyId = payrollDetails.FacultyId,
                        UserId = payrollDetails.UserId,
                        AadhaarNumber = payrollDetails.AadhaarNumber,
                        PanNumber = payrollDetails.PanNumber,
                        BankName = payrollDetails.BankName,
                        BankAccountNumber = payrollDetails.BankAccountNumber,
                        IfscCode = payrollDetails.IfscCode,
                        UanNumber = payrollDetails.UanNumber,
                        PfNumber = payrollDetails.PfNumber
                    };
                }
            }
            finally
            {
                if (closeConnection) await connection.CloseAsync();
            }

            var profile = await _context.FacultyProfiles
                .AsNoTracking()
                .FirstOrDefaultAsync(x =>
                    x.FacultyId == facultyId &&
                    x.DeletedAt == null);

            if (profile == null)
                return null;

            var payroll = await _context.EmployeeProfiles.AsNoTracking()
                .FirstOrDefaultAsync(x => x.UserId == profile.UserId && x.DeletedAt == null);

            return new FacultyProfileResponseDto
            {
                FacultyProfileId = profile.FacultyProfileId,
                FacultyId = profile.FacultyId,
                UserId = profile.UserId,

                DateOfBirth = profile.DateOfBirth,
                Gender = profile.Gender,

                HouseNumber = profile.HouseNumber,
                Address = profile.Address,
                Pincode = profile.Pincode,
                City = profile.City,
                District = profile.District,
                State = profile.State,
                Country = profile.Country,

                PermanentHouseNumber = profile.PermanentHouseNumber,
                PermanentAddress = profile.PermanentAddress,
                PermanentPincode = profile.PermanentPincode,
                PermanentCity = profile.PermanentCity,
                PermanentDistrict = profile.PermanentDistrict,
                PermanentState = profile.PermanentState,
                PermanentCountry = profile.PermanentCountry,

                AboutMe = profile.AboutMe,
                ProfileImagePath = profile.ProfileImagePath,

                EmergencyContactName = profile.EmergencyContactName,
                EmergencyContactNumber = profile.EmergencyContactNumber,
                EmergencyContactRelation = profile.EmergencyContactRelation,

                Status = profile.Status,
                AadhaarNumber = payroll?.AadhaarNumber,
                PanNumber = payroll?.PanNumber,
                BankName = payroll?.BankName,
                BankAccountNumber = payroll?.BankAccountNumber,
                IfscCode = payroll?.IfscCode,
                UanNumber = payroll?.UanNumber,
                PfNumber = payroll?.PfNumber
            };
        }

        public async Task<bool> UpdateFacultyProfileAsync(
            long facultyId,
            FacultyProfileUpdateDto request,
            string? updatedBy)
        {
            var profile = await _context.FacultyProfiles
                .FirstOrDefaultAsync(x =>
                    x.FacultyId == facultyId &&
                    x.DeletedAt == null);

            if (profile == null)
                throw new Exception("Faculty profile not found.");

            profile.DateOfBirth = request.DateOfBirth;
            profile.Gender = request.Gender;

            profile.HouseNumber = request.HouseNumber;
            profile.Address = request.Address;
            profile.Pincode = request.Pincode;
            profile.City = request.City;
            profile.District = request.District;
            profile.State = request.State;
            profile.Country = request.Country;

            profile.PermanentHouseNumber = request.PermanentHouseNumber;
            profile.PermanentAddress = request.PermanentAddress;
            profile.PermanentPincode = request.PermanentPincode;
            profile.PermanentCity = request.PermanentCity;
            profile.PermanentDistrict = request.PermanentDistrict;
            profile.PermanentState = request.PermanentState;
            profile.PermanentCountry = request.PermanentCountry;

            profile.AboutMe = request.AboutMe;

            profile.EmergencyContactName =
                request.EmergencyContactName;

            profile.EmergencyContactNumber =
                request.EmergencyContactNumber;

            profile.EmergencyContactRelation =
                request.EmergencyContactRelation;

            profile.Status = request.Status;
            profile.UpdatedAt = DateTime.UtcNow;

            if (long.TryParse(updatedBy, out var updatedById))
            {
                profile.UpdatedBy = updatedById;
            }

            await _context.SaveChangesAsync();

            return true;
        }
    }
}
