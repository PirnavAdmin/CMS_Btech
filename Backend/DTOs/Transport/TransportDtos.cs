namespace BTech.DTOs.Transport;

public sealed class TransportDashboardDto
{
    public int ActiveRoutes { get; set; }
    public int ActiveVehicles { get; set; }
    public int ActiveDrivers { get; set; }
    public int ActiveAttendants { get; set; }
    public int AssignedStudents { get; set; }
    public int ActiveVehicleAssignments { get; set; }
    public int MaintenanceAlerts { get; set; }
    public decimal TotalFeeAmount { get; set; }
    public decimal PaidFeeAmount { get; set; }
    public decimal PendingFeeAmount { get; set; }
}

public sealed class TransportRouteDto
{
    public long RouteId { get; set; }
    public long? CampusId { get; set; }
    public string RouteNumber { get; set; } = "";
    public string? RouteCode { get; set; }
    public string RouteName { get; set; } = "";
    public string StartLocation { get; set; } = "";
    public string EndLocation { get; set; } = "";
    public decimal DistanceKm { get; set; }
    public int EstimatedDurationMinutes { get; set; }
    public decimal MinRangeKm { get; set; }
    public decimal NonAcBaseFare { get; set; }
    public decimal NonAcRatePerKm { get; set; }
    public decimal AcBaseFare { get; set; }
    public decimal AcRatePerKm { get; set; }
    public decimal DefaultMonthlyFee { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; }
    public int StopCount { get; set; }
    public int AssignedStudentCount { get; set; }
}

public sealed class SaveTransportRouteRequest
{
    public long? CampusId { get; set; }
    public string RouteNumber { get; set; } = "";
    public string? RouteCode { get; set; }
    public string RouteName { get; set; } = "";
    public string StartLocation { get; set; } = "";
    public string EndLocation { get; set; } = "";
    public decimal DistanceKm { get; set; }
    public int EstimatedDurationMinutes { get; set; } = 30;
    public decimal MinRangeKm { get; set; } = 5;
    public decimal NonAcBaseFare { get; set; } = 1000;
    public decimal NonAcRatePerKm { get; set; } = 100;
    public decimal AcBaseFare { get; set; } = 1200;
    public decimal AcRatePerKm { get; set; } = 150;
    public decimal DefaultMonthlyFee { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class TransportPickupPointDto
{
    public long PickupPointId { get; set; }
    public long RouteId { get; set; }
    public string? RouteName { get; set; }
    public string? RouteNumber { get; set; }
    public long? CampusId { get; set; }
    public string StopName { get; set; } = "";
    public string? StopAddress { get; set; }
    public int StopOrder { get; set; }
    public string? PickupTime { get; set; }
    public string? DropTime { get; set; }
    public decimal? DistanceFromCollege { get; set; }
    public decimal? MonthlyFee { get; set; }
    public bool IsActive { get; set; }
}

public sealed class SaveTransportPickupPointRequest
{
    public long? CampusId { get; set; }
    public long RouteId { get; set; }
    public string StopName { get; set; } = "";
    public string? StopAddress { get; set; }
    public int StopOrder { get; set; } = 1;
    public string? PickupTime { get; set; }
    public string? DropTime { get; set; }
    public decimal? DistanceFromCollege { get; set; }
    public decimal? MonthlyFee { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class TransportVehicleDto
{
    public long VehicleId { get; set; }
    public long? CampusId { get; set; }
    public string VehicleNumber { get; set; } = "";
    public string? RegistrationNumber { get; set; }
    public string? VehicleName { get; set; }
    public string VehicleType { get; set; } = "Bus";
    public int Capacity { get; set; }
    public int? MaximumCapacity { get; set; }
    public string? Make { get; set; }
    public string? Model { get; set; }
    public int? YearOfManufacture { get; set; }
    public bool IsAc { get; set; }
    public string? GpsDeviceId { get; set; }
    public string? InsuranceNumber { get; set; }
    public DateTime? InsuranceExpiry { get; set; }
    public DateTime? FitnessExpiry { get; set; }
    public DateTime? PollutionExpiry { get; set; }
    public DateTime? RoadTaxExpiry { get; set; }
    public bool IsActive { get; set; }
}

public sealed class SaveTransportVehicleRequest
{
    public long? CampusId { get; set; }
    public string VehicleNumber { get; set; } = "";
    public string? RegistrationNumber { get; set; }
    public string? VehicleName { get; set; }
    public string VehicleType { get; set; } = "Bus";
    public int Capacity { get; set; } = 40;
    public int? MaximumCapacity { get; set; }
    public string? Make { get; set; }
    public string? Model { get; set; }
    public int? YearOfManufacture { get; set; }
    public bool IsAc { get; set; }
    public string? GpsDeviceId { get; set; }
    public string? InsuranceNumber { get; set; }
    public DateTime? InsuranceExpiry { get; set; }
    public DateTime? FitnessExpiry { get; set; }
    public DateTime? PollutionExpiry { get; set; }
    public DateTime? RoadTaxExpiry { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class TransportDriverDto
{
    public long DriverId { get; set; }
    public long? CampusId { get; set; }
    public long? StaffId { get; set; }
    public long? UserId { get; set; }
    public string? EmployeeId { get; set; }
    public string DriverName { get; set; } = "";
    public string? LicenseNo { get; set; }
    public DateTime? LicenseExpiry { get; set; }
    public string? MobileNo { get; set; }
    public string? AlternateMobileNo { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public int? ExperienceYears { get; set; }
    public string? BloodGroup { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactNumber { get; set; }
    public long? AssignedVehicleId { get; set; }
    public bool IsActive { get; set; }
}

public sealed class UpdateTransportDriverRequest
{
    public string? LicenseNo { get; set; }
    public DateTime? LicenseExpiry { get; set; }
    public string? MobileNo { get; set; }
    public string? AlternateMobileNo { get; set; }
    public string? Address { get; set; }
    public int? ExperienceYears { get; set; }
    public string? BloodGroup { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactNumber { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class SyncTransportStaffRequest
{
    public long StaffId { get; set; }
    public long? CampusId { get; set; }
    public string? LicenseNo { get; set; }
    public DateTime? LicenseExpiry { get; set; }
}

public sealed class TransportAttendantDto
{
    public long AttendantId { get; set; }
    public long? CampusId { get; set; }
    public long? StaffId { get; set; }
    public long? UserId { get; set; }
    public string? EmployeeId { get; set; }
    public string AttendantName { get; set; } = "";
    public string? MobileNo { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public bool IsActive { get; set; }
}

public sealed class TransportVehicleAssignmentDto
{
    public long AssignmentId { get; set; }
    public long? CampusId { get; set; }
    public long VehicleId { get; set; }
    public string? VehicleNumber { get; set; }
    public string? VehicleName { get; set; }
    public int Capacity { get; set; }
    public long RouteId { get; set; }
    public string? RouteNumber { get; set; }
    public string? RouteName { get; set; }
    public long DriverId { get; set; }
    public string? DriverName { get; set; }
    public string? DriverMobile { get; set; }
    public long? AttendantId { get; set; }
    public string? AttendantName { get; set; }
    public DateTime? EffectiveFrom { get; set; }
    public DateTime? EffectiveTo { get; set; }
    public string? Remarks { get; set; }
    public bool IsActive { get; set; }
    public int OccupiedSeats { get; set; }
}

public sealed class SaveTransportVehicleAssignmentRequest
{
    public long? CampusId { get; set; }
    public long VehicleId { get; set; }
    public long RouteId { get; set; }
    public long DriverId { get; set; }
    public long? AttendantId { get; set; }
    public DateTime? EffectiveFrom { get; set; }
    public DateTime? EffectiveTo { get; set; }
    public string? Remarks { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class StudentTransportAssignmentDto
{
    public long StudentTransportId { get; set; }
    public long? CampusId { get; set; }
    public long StudentId { get; set; }
    public string StudentName { get; set; } = "";
    public string? AdmissionNumber { get; set; }
    public string? RollNumber { get; set; }
    public string? CourseName { get; set; }
    public string? BranchName { get; set; }
    public long? AcademicYearId { get; set; }
    public long RouteId { get; set; }
    public string? RouteNumber { get; set; }
    public string? RouteName { get; set; }
    public long? PickupPointId { get; set; }
    public string? StopName { get; set; }
    public string? PickupTime { get; set; }
    public string? DropTime { get; set; }
    public long? VehicleAssignmentId { get; set; }
    public string? VehicleNumber { get; set; }
    public string? DriverName { get; set; }
    public string? DriverMobile { get; set; }
    public string TransportType { get; set; } = "BOTH";
    public decimal MonthlyFee { get; set; }
    public DateTime? EffectiveFrom { get; set; }
    public DateTime? EffectiveTo { get; set; }
    public string? Remarks { get; set; }
    public bool IsActive { get; set; }
}

public sealed class SaveStudentTransportAssignmentRequest
{
    public long? CampusId { get; set; }
    public long StudentId { get; set; }
    public long? AcademicYearId { get; set; }
    public long RouteId { get; set; }
    public long? PickupPointId { get; set; }
    public long? VehicleAssignmentId { get; set; }
    public string TransportType { get; set; } = "BOTH";
    public decimal? MonthlyFee { get; set; }
    public string? FeePeriod { get; set; }
    public DateTime? EffectiveFrom { get; set; }
    public DateTime? EffectiveTo { get; set; }
    public string? Remarks { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class TransportFeeDto
{
    public long TransportFeeId { get; set; }
    public long StudentTransportId { get; set; }
    public long StudentId { get; set; }
    public string StudentName { get; set; } = "";
    public string? AdmissionNumber { get; set; }
    public string? RollNumber { get; set; }
    public string? RouteName { get; set; }
    public string? StopName { get; set; }
    public string FeePeriod { get; set; } = "";
    public decimal Amount { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal BalanceAmount { get; set; }
    public DateTime DueDate { get; set; }
    public string Status { get; set; } = "Pending";
    public DateTime? PaidDate { get; set; }
}

public sealed class CollectTransportFeeRequest
{
    public decimal PaidAmount { get; set; }
}

public sealed class GenerateTransportFeesRequest
{
    public string FeePeriod { get; set; } = "";
    public DateTime? DueDate { get; set; }
    public long? RouteId { get; set; }
}

public sealed class StudentTransportDetailsDto
{
    public bool HasTransport { get; set; }
    public StudentTransportAssignmentDto? Assignment { get; set; }
    public List<TransportFeeDto> Fees { get; set; } = new();
    public decimal TotalFee { get; set; }
    public decimal PaidFee { get; set; }
    public decimal DueFee { get; set; }
    public TransportGpsDto? LatestGps { get; set; }
    public List<TransportNotificationDto> Notifications { get; set; } = new();
}

public sealed class TransportTripDto
{
    public long TripId { get; set; }
    public long? CampusId { get; set; }
    public long? AssignmentId { get; set; }
    public long VehicleId { get; set; }
    public string? VehicleNumber { get; set; }
    public long RouteId { get; set; }
    public string? RouteNumber { get; set; }
    public string? RouteName { get; set; }
    public long DriverId { get; set; }
    public string? DriverName { get; set; }
    public long? AttendantId { get; set; }
    public string? AttendantName { get; set; }
    public string TripType { get; set; } = "Morning";
    public DateTime TripDate { get; set; }
    public string? StartTime { get; set; }
    public string? EndTime { get; set; }
    public int StudentsPresent { get; set; }
    public string Status { get; set; } = "Scheduled";
}

public sealed class SaveTransportTripRequest
{
    public long? CampusId { get; set; }
    public long? AssignmentId { get; set; }
    public long? VehicleId { get; set; }
    public long? RouteId { get; set; }
    public long? DriverId { get; set; }
    public long? AttendantId { get; set; }
    public string TripType { get; set; } = "Morning";
    public DateTime TripDate { get; set; } = DateTime.Today;
    public string? StartTime { get; set; }
    public string? EndTime { get; set; }
    public string Status { get; set; } = "Scheduled";
}

public sealed class UpdateTripStatusRequest
{
    public string Status { get; set; } = "In Progress";
    public string? StartTime { get; set; }
    public string? EndTime { get; set; }
}

public sealed class TransportTripAttendanceRowDto
{
    public long? AttendanceId { get; set; }
    public long TripId { get; set; }
    public long StudentId { get; set; }
    public string StudentName { get; set; } = "";
    public string? AdmissionNumber { get; set; }
    public string? RollNumber { get; set; }
    public long? PickupPointId { get; set; }
    public string? StopName { get; set; }
    public DateTime AttendanceDate { get; set; }
    public string Status { get; set; } = "Pending";
    public DateTime? BoardedAt { get; set; }
}

public sealed class SaveTripAttendanceRequest
{
    public List<TripStudentAttendanceItem> Items { get; set; } = new();
}

public sealed class TripStudentAttendanceItem
{
    public long StudentId { get; set; }
    public long? PickupPointId { get; set; }
    public string Status { get; set; } = "Boarded";
}

public sealed class TransportMaintenanceDto
{
    public long MaintenanceId { get; set; }
    public long? CampusId { get; set; }
    public long VehicleId { get; set; }
    public string? VehicleNumber { get; set; }
    public string? VehicleName { get; set; }
    public string ServiceType { get; set; } = "";
    public DateTime ServiceDate { get; set; }
    public decimal Cost { get; set; }
    public string? VendorCenter { get; set; }
    public DateTime? NextServiceDue { get; set; }
    public string? Remarks { get; set; }
    public bool IsActive { get; set; }
}

public sealed class SaveTransportMaintenanceRequest
{
    public long? CampusId { get; set; }
    public long VehicleId { get; set; }
    public string ServiceType { get; set; } = "";
    public DateTime ServiceDate { get; set; } = DateTime.Today;
    public decimal Cost { get; set; }
    public string? VendorCenter { get; set; }
    public DateTime? NextServiceDue { get; set; }
    public string? Remarks { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class StaffTransportDutyDto
{
    public bool IsTransportStaff { get; set; }
    public string? DutyRole { get; set; }
    public TransportDriverDto? DriverProfile { get; set; }
    public TransportAttendantDto? AttendantProfile { get; set; }
    public List<TransportVehicleAssignmentDto> Assignments { get; set; } = new();
    public List<TransportPickupPointDto> PickupPoints { get; set; } = new();
    public List<TransportTripDto> Trips { get; set; } = new();
}

public sealed class TransportGpsPingRequest
{
    public long VehicleId { get; set; }
    public long? TripId { get; set; }
    public decimal Latitude { get; set; }
    public decimal Longitude { get; set; }
    public decimal SpeedKmh { get; set; }
    public string? LocationLabel { get; set; }
}

public sealed class TransportGpsDto
{
    public long GpsLogId { get; set; }
    public long VehicleId { get; set; }
    public string? VehicleNumber { get; set; }
    public string? GpsDeviceId { get; set; }
    public long? TripId { get; set; }
    public string? RouteNumber { get; set; }
    public string? RouteName { get; set; }
    public string? DriverName { get; set; }
    public decimal Latitude { get; set; }
    public decimal Longitude { get; set; }
    public decimal SpeedKmh { get; set; }
    public string? LocationLabel { get; set; }
    public DateTime RecordedAt { get; set; }
}

public sealed class TransportNotificationDto
{
    public long NotificationId { get; set; }
    public long? StudentId { get; set; }
    public long? TripId { get; set; }
    public string Title { get; set; } = "";
    public string Message { get; set; } = "";
    public string EventType { get; set; } = "TRIP_UPDATE";
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; }
}
