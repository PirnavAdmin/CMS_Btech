using System.Collections.Concurrent;
using BTech.DTOs.Transport;
using BTech.Hubs;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/transport")]
public sealed class TransportController(ITenantConnectionFactory connections, IHubContext<TransportHub> transportHub) : ControllerBase
{
    private static readonly ConcurrentDictionary<string, bool> SeededPermissionDbs = new(StringComparer.OrdinalIgnoreCase);
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> SeedLocks = new(StringComparer.OrdinalIgnoreCase);

    private MySqlConnection Connection() => connections.CreateConnection();

    private async Task EnsurePermissionsSeededAsync(MySqlConnection db, long collegeId, CancellationToken ct)
    {
        var key = $"{db.Database}:{collegeId}";
        if (SeededPermissionDbs.ContainsKey(key)) return;

        var gate = SeedLocks.GetOrAdd(key, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        try
        {
            if (SeededPermissionDbs.ContainsKey(key)) return;

            await db.ExecuteAsync(new CommandDefinition("""
                INSERT IGNORE INTO permission_modules (module_key, status)
                VALUES ('transport', 1);

                INSERT IGNORE INTO role_permissions
                    (role_id, college_id, module_key, can_view, can_create, can_edit, can_delete, can_export)
                SELECT r.role_id, NULL, 'transport', 1, 1, 1, 1, 1
                FROM roles r
                WHERE r.role_code IN ('SUPER_ADMIN', 'COLLEGE_ADMIN', 'PRINCIPAL', 'TRANSPORT_MANAGER')
                  AND r.deleted_at IS NULL;
                """, cancellationToken: ct));

            SeededPermissionDbs.TryAdd(key, true);
        }
        finally
        {
            gate.Release();
        }
    }

    private async Task<MySqlConnection> OpenScopedAsync(long collegeId, CancellationToken ct)
    {
        var db = Connection();
        await db.OpenAsync(ct);
        await EnsurePermissionsSeededAsync(db, collegeId, ct);
        return db;
    }

    // -------------------------------------------------------------------------
    // 1. DASHBOARD KPIs
    // -------------------------------------------------------------------------
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard([FromQuery] long? campusId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var args = new { CollegeId = collegeId, CampusId = campusId };
        var dto = new TransportDashboardDto
        {
            ActiveRoutes = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM transport_routes WHERE college_id=@CollegeId AND deleted_at IS NULL AND is_active=1 AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            ActiveVehicles = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM transport_vehicles WHERE college_id=@CollegeId AND deleted_at IS NULL AND is_active=1 AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            ActiveDrivers = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM transport_drivers WHERE college_id=@CollegeId AND deleted_at IS NULL AND is_active=1 AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            ActiveAttendants = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM transport_attendants WHERE college_id=@CollegeId AND deleted_at IS NULL AND is_active=1 AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            AssignedStudents = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM student_transport_assignments WHERE college_id=@CollegeId AND deleted_at IS NULL AND is_active=1 AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            ActiveVehicleAssignments = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM transport_vehicle_assignments WHERE college_id=@CollegeId AND deleted_at IS NULL AND is_active=1 AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            MaintenanceAlerts = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                """
                SELECT COUNT(*) FROM transport_vehicles
                WHERE college_id=@CollegeId AND deleted_at IS NULL AND is_active=1
                  AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)
                  AND ((insurance_expiry IS NOT NULL AND insurance_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY))
                    OR (fitness_expiry IS NOT NULL AND fitness_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY))
                    OR (pollution_expiry IS NOT NULL AND pollution_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)))
                """,
                args, cancellationToken: ct)),
            TotalFeeAmount = await db.ExecuteScalarAsync<decimal>(new CommandDefinition(
                "SELECT COALESCE(SUM(amount),0) FROM transport_fees WHERE college_id=@CollegeId AND deleted_at IS NULL AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            PaidFeeAmount = await db.ExecuteScalarAsync<decimal>(new CommandDefinition(
                "SELECT COALESCE(SUM(paid_amount),0) FROM transport_fees WHERE college_id=@CollegeId AND deleted_at IS NULL AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
            PendingFeeAmount = await db.ExecuteScalarAsync<decimal>(new CommandDefinition(
                "SELECT COALESCE(SUM(balance_amount),0) FROM transport_fees WHERE college_id=@CollegeId AND deleted_at IS NULL AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)",
                args, cancellationToken: ct)),
        };
        return Ok(new { success = true, data = dto });
    }

    // -------------------------------------------------------------------------
    // 2. ROUTES
    // -------------------------------------------------------------------------
    [HttpGet("routes")]
    public async Task<IActionResult> ListRoutes([FromQuery] long? campusId, [FromQuery] string? search, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var q = string.IsNullOrWhiteSpace(search) ? null : search.Trim();
        var rows = await db.QueryAsync<TransportRouteDto>(new CommandDefinition("""
            SELECT r.route_id AS RouteId, r.campus_id AS CampusId, r.route_number AS RouteNumber,
                   r.route_code AS RouteCode, r.route_name AS RouteName, r.start_location AS StartLocation,
                   r.end_location AS EndLocation, r.distance_km AS DistanceKm,
                   r.estimated_duration_minutes AS EstimatedDurationMinutes, r.min_range_km AS MinRangeKm,
                   r.non_ac_base_fare AS NonAcBaseFare, r.non_ac_rate_per_km AS NonAcRatePerKm,
                   r.ac_base_fare AS AcBaseFare, r.ac_rate_per_km AS AcRatePerKm,
                   r.default_monthly_fee AS DefaultMonthlyFee, r.description AS Description,
                   r.is_active AS IsActive,
                   (SELECT COUNT(*) FROM transport_pickup_points p WHERE p.route_id=r.route_id AND p.deleted_at IS NULL) AS StopCount,
                   (SELECT COUNT(*) FROM student_transport_assignments s WHERE s.route_id=r.route_id AND s.is_active=1 AND s.deleted_at IS NULL) AS AssignedStudentCount
            FROM transport_routes r
            WHERE r.college_id=@CollegeId AND r.deleted_at IS NULL
              AND (@CampusId IS NULL OR r.campus_id=@CampusId OR r.campus_id IS NULL)
              AND (@Search IS NULL OR r.route_number LIKE CONCAT('%',@Search,'%')
                   OR r.route_name LIKE CONCAT('%',@Search,'%')
                   OR r.start_location LIKE CONCAT('%',@Search,'%')
                   OR r.end_location LIKE CONCAT('%',@Search,'%'))
            ORDER BY r.is_active DESC, r.route_number, r.route_id DESC
            """, new { CollegeId = collegeId, CampusId = campusId, Search = q }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("routes")]
    public async Task<IActionResult> CreateRoute([FromBody] SaveTransportRouteRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.RouteNumber) || string.IsNullOrWhiteSpace(req.RouteName) ||
            string.IsNullOrWhiteSpace(req.StartLocation) || string.IsNullOrWhiteSpace(req.EndLocation))
            return BadRequest(new { success = false, message = "Route number, route name, start location, and end location are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var dup = await db.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM transport_routes WHERE college_id=@CollegeId AND route_number=@RouteNumber AND deleted_at IS NULL",
            new { CollegeId = collegeId, RouteNumber = req.RouteNumber.Trim() }, cancellationToken: ct));
        if (dup > 0) return Conflict(new { success = false, message = $"Route number '{req.RouteNumber.Trim()}' already exists." });

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_routes
                (college_id, campus_id, route_number, route_code, route_name, start_location, end_location,
                 distance_km, estimated_duration_minutes, min_range_km, non_ac_base_fare, non_ac_rate_per_km,
                 ac_base_fare, ac_rate_per_km, default_monthly_fee, description, is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @RouteNumber, @RouteCode, @RouteName, @StartLocation, @EndLocation,
                 @DistanceKm, @EstimatedDurationMinutes, @MinRangeKm, @NonAcBaseFare, @NonAcRatePerKm,
                 @AcBaseFare, @AcRatePerKm, @DefaultMonthlyFee, @Description, @IsActive, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            req.CampusId,
            RouteNumber = req.RouteNumber.Trim(),
            RouteCode = string.IsNullOrWhiteSpace(req.RouteCode) ? req.RouteNumber.Trim().ToUpperInvariant() : req.RouteCode.Trim().ToUpperInvariant(),
            RouteName = req.RouteName.Trim(),
            StartLocation = req.StartLocation.Trim(),
            EndLocation = req.EndLocation.Trim(),
            req.DistanceKm,
            req.EstimatedDurationMinutes,
            req.MinRangeKm,
            req.NonAcBaseFare,
            req.NonAcRatePerKm,
            req.AcBaseFare,
            req.AcRatePerKm,
            req.DefaultMonthlyFee,
            Description = req.Description?.Trim(),
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        return StatusCode(201, new { success = true, data = new { routeId = id } });
    }

    [HttpPut("routes/{routeId:long:min(1)}")]
    public async Task<IActionResult> UpdateRoute(long routeId, [FromBody] SaveTransportRouteRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.RouteNumber) || string.IsNullOrWhiteSpace(req.RouteName) ||
            string.IsNullOrWhiteSpace(req.StartLocation) || string.IsNullOrWhiteSpace(req.EndLocation))
            return BadRequest(new { success = false, message = "Route number, route name, start location, and end location are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var rows = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE transport_routes
            SET campus_id=@CampusId, route_number=@RouteNumber, route_code=@RouteCode, route_name=@RouteName,
                start_location=@StartLocation, end_location=@EndLocation, distance_km=@DistanceKm,
                estimated_duration_minutes=@EstimatedDurationMinutes, min_range_km=@MinRangeKm,
                non_ac_base_fare=@NonAcBaseFare, non_ac_rate_per_km=@NonAcRatePerKm,
                ac_base_fare=@AcBaseFare, ac_rate_per_km=@AcRatePerKm, default_monthly_fee=@DefaultMonthlyFee,
                description=@Description, is_active=@IsActive, updated_by=@Actor
            WHERE route_id=@RouteId AND college_id=@CollegeId AND deleted_at IS NULL
            """, new
        {
            RouteId = routeId,
            CollegeId = collegeId,
            req.CampusId,
            RouteNumber = req.RouteNumber.Trim(),
            RouteCode = string.IsNullOrWhiteSpace(req.RouteCode) ? req.RouteNumber.Trim().ToUpperInvariant() : req.RouteCode.Trim().ToUpperInvariant(),
            RouteName = req.RouteName.Trim(),
            StartLocation = req.StartLocation.Trim(),
            EndLocation = req.EndLocation.Trim(),
            req.DistanceKm,
            req.EstimatedDurationMinutes,
            req.MinRangeKm,
            req.NonAcBaseFare,
            req.NonAcRatePerKm,
            req.AcBaseFare,
            req.AcRatePerKm,
            req.DefaultMonthlyFee,
            Description = req.Description?.Trim(),
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        return rows == 0 ? NotFound(new { success = false, message = "Route not found." }) : Ok(new { success = true });
    }

    [HttpDelete("routes/{routeId:long:min(1)}")]
    public async Task<IActionResult> DeleteRoute(long routeId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var activeStudents = await db.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM student_transport_assignments WHERE route_id=@RouteId AND college_id=@CollegeId AND is_active=1 AND deleted_at IS NULL",
            new { RouteId = routeId, CollegeId = collegeId }, cancellationToken: ct));
        if (activeStudents > 0)
            return Conflict(new { success = false, message = "Reassign or deactivate active students on this route before deleting it." });

        var rows = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_routes SET deleted_at=UTC_TIMESTAMP(), updated_by=@Actor, is_active=0 WHERE route_id=@RouteId AND college_id=@CollegeId AND deleted_at IS NULL",
            new { RouteId = routeId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));

        return rows == 0 ? NotFound(new { success = false, message = "Route not found." }) : Ok(new { success = true });
    }

    // -------------------------------------------------------------------------
    // 3. PICKUP POINTS (STOPS)
    // -------------------------------------------------------------------------
    [HttpGet("pickup-points")]
    public async Task<IActionResult> ListPickupPoints([FromQuery] long? routeId, [FromQuery] long? campusId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.QueryAsync<TransportPickupPointDto>(new CommandDefinition("""
            SELECT p.pickup_point_id AS PickupPointId, p.route_id AS RouteId,
                   r.route_name AS RouteName, r.route_number AS RouteNumber, p.campus_id AS CampusId,
                   p.stop_name AS StopName, p.stop_address AS StopAddress, p.stop_order AS StopOrder,
                   TIME_FORMAT(p.pickup_time, '%H:%i') AS PickupTime,
                   TIME_FORMAT(p.drop_time, '%H:%i') AS DropTime,
                   p.distance_from_college AS DistanceFromCollege, p.monthly_fee AS MonthlyFee,
                   p.is_active AS IsActive
            FROM transport_pickup_points p
            JOIN transport_routes r ON r.route_id=p.route_id AND r.deleted_at IS NULL
            WHERE p.college_id=@CollegeId AND p.deleted_at IS NULL
              AND (@RouteId IS NULL OR p.route_id=@RouteId)
              AND (@CampusId IS NULL OR p.campus_id=@CampusId OR p.campus_id IS NULL)
            ORDER BY r.route_number, p.stop_order, p.pickup_point_id
            """, new { CollegeId = collegeId, RouteId = routeId, CampusId = campusId }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("pickup-points")]
    public async Task<IActionResult> CreatePickupPoint([FromBody] SaveTransportPickupPointRequest req, CancellationToken ct)
    {
        if (req.RouteId <= 0 || string.IsNullOrWhiteSpace(req.StopName))
            return BadRequest(new { success = false, message = "Route and stop name are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_pickup_points
                (college_id, campus_id, route_id, stop_name, stop_address, stop_order,
                 pickup_time, drop_time, distance_from_college, monthly_fee, is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @RouteId, @StopName, @StopAddress, @StopOrder,
                 NULLIF(@PickupTime,''), NULLIF(@DropTime,''), @DistanceFromCollege, @MonthlyFee, @IsActive, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            req.CampusId,
            req.RouteId,
            StopName = req.StopName.Trim(),
            StopAddress = req.StopAddress?.Trim(),
            req.StopOrder,
            PickupTime = req.PickupTime?.Trim(),
            DropTime = req.DropTime?.Trim(),
            req.DistanceFromCollege,
            req.MonthlyFee,
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        return StatusCode(201, new { success = true, data = new { pickupPointId = id } });
    }

    [HttpPut("pickup-points/{pickupPointId:long:min(1)}")]
    public async Task<IActionResult> UpdatePickupPoint(long pickupPointId, [FromBody] SaveTransportPickupPointRequest req, CancellationToken ct)
    {
        if (req.RouteId <= 0 || string.IsNullOrWhiteSpace(req.StopName))
            return BadRequest(new { success = false, message = "Route and stop name are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var rows = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE transport_pickup_points
            SET campus_id=@CampusId, route_id=@RouteId, stop_name=@StopName, stop_address=@StopAddress,
                stop_order=@StopOrder, pickup_time=NULLIF(@PickupTime,''), drop_time=NULLIF(@DropTime,''),
                distance_from_college=@DistanceFromCollege, monthly_fee=@MonthlyFee, is_active=@IsActive, updated_by=@Actor
            WHERE pickup_point_id=@PickupPointId AND college_id=@CollegeId AND deleted_at IS NULL
            """, new
        {
            PickupPointId = pickupPointId,
            CollegeId = collegeId,
            req.CampusId,
            req.RouteId,
            StopName = req.StopName.Trim(),
            StopAddress = req.StopAddress?.Trim(),
            req.StopOrder,
            PickupTime = req.PickupTime?.Trim(),
            DropTime = req.DropTime?.Trim(),
            req.DistanceFromCollege,
            req.MonthlyFee,
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        return rows == 0 ? NotFound(new { success = false, message = "Pickup point not found." }) : Ok(new { success = true });
    }

    [HttpDelete("pickup-points/{pickupPointId:long:min(1)}")]
    public async Task<IActionResult> DeletePickupPoint(long pickupPointId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var rows = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_pickup_points SET deleted_at=UTC_TIMESTAMP(), updated_by=@Actor, is_active=0 WHERE pickup_point_id=@PickupPointId AND college_id=@CollegeId AND deleted_at IS NULL",
            new { PickupPointId = pickupPointId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));
        return rows == 0 ? NotFound(new { success = false, message = "Pickup point not found." }) : Ok(new { success = true });
    }

    // -------------------------------------------------------------------------
    // 4. VEHICLES
    // -------------------------------------------------------------------------
    [HttpGet("vehicles")]
    public async Task<IActionResult> ListVehicles([FromQuery] long? campusId, [FromQuery] string? search, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var q = string.IsNullOrWhiteSpace(search) ? null : search.Trim();
        var rows = await db.QueryAsync<TransportVehicleDto>(new CommandDefinition("""
            SELECT vehicle_id AS VehicleId, campus_id AS CampusId, vehicle_number AS VehicleNumber,
                   registration_number AS RegistrationNumber, vehicle_name AS VehicleName,
                   vehicle_type AS VehicleType, capacity AS Capacity, maximum_capacity AS MaximumCapacity,
                   make AS Make, model AS Model, year_of_manufacture AS YearOfManufacture,
                   is_ac AS IsAc, gps_device_id AS GpsDeviceId, insurance_number AS InsuranceNumber,
                   insurance_expiry AS InsuranceExpiry, fitness_expiry AS FitnessExpiry,
                   pollution_expiry AS PollutionExpiry, road_tax_expiry AS RoadTaxExpiry,
                   is_active AS IsActive
            FROM transport_vehicles
            WHERE college_id=@CollegeId AND deleted_at IS NULL
              AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)
              AND (@Search IS NULL OR vehicle_number LIKE CONCAT('%',@Search,'%')
                   OR registration_number LIKE CONCAT('%',@Search,'%')
                   OR vehicle_name LIKE CONCAT('%',@Search,'%'))
            ORDER BY is_active DESC, vehicle_number, vehicle_id DESC
            """, new { CollegeId = collegeId, CampusId = campusId, Search = q }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("vehicles")]
    public async Task<IActionResult> CreateVehicle([FromBody] SaveTransportVehicleRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.VehicleNumber) || req.Capacity <= 0)
            return BadRequest(new { success = false, message = "Vehicle number and positive seating capacity are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var dup = await db.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM transport_vehicles WHERE college_id=@CollegeId AND vehicle_number=@VehicleNumber AND deleted_at IS NULL",
            new { CollegeId = collegeId, VehicleNumber = req.VehicleNumber.Trim().ToUpperInvariant() }, cancellationToken: ct));
        if (dup > 0) return Conflict(new { success = false, message = $"Vehicle '{req.VehicleNumber.Trim()}' already exists." });

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_vehicles
                (college_id, campus_id, vehicle_number, registration_number, vehicle_name, vehicle_type,
                 capacity, maximum_capacity, make, model, year_of_manufacture, is_ac, gps_device_id,
                 insurance_number, insurance_expiry, fitness_expiry, pollution_expiry, road_tax_expiry,
                 is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @VehicleNumber, @RegistrationNumber, @VehicleName, @VehicleType,
                 @Capacity, @MaximumCapacity, @Make, @Model, @YearOfManufacture, @IsAc, @GpsDeviceId,
                 @InsuranceNumber, @InsuranceExpiry, @FitnessExpiry, @PollutionExpiry, @RoadTaxExpiry,
                 @IsActive, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            req.CampusId,
            VehicleNumber = req.VehicleNumber.Trim().ToUpperInvariant(),
            RegistrationNumber = req.RegistrationNumber?.Trim().ToUpperInvariant(),
            VehicleName = req.VehicleName?.Trim(),
            VehicleType = string.IsNullOrWhiteSpace(req.VehicleType) ? "Bus" : req.VehicleType.Trim(),
            req.Capacity,
            MaximumCapacity = req.MaximumCapacity ?? req.Capacity,
            Make = req.Make?.Trim(),
            Model = req.Model?.Trim(),
            req.YearOfManufacture,
            IsAc = req.IsAc ? 1 : 0,
            GpsDeviceId = req.GpsDeviceId?.Trim(),
            InsuranceNumber = req.InsuranceNumber?.Trim(),
            req.InsuranceExpiry,
            req.FitnessExpiry,
            req.PollutionExpiry,
            req.RoadTaxExpiry,
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        return StatusCode(201, new { success = true, data = new { vehicleId = id } });
    }

    [HttpPut("vehicles/{vehicleId:long:min(1)}")]
    public async Task<IActionResult> UpdateVehicle(long vehicleId, [FromBody] SaveTransportVehicleRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.VehicleNumber) || req.Capacity <= 0)
            return BadRequest(new { success = false, message = "Vehicle number and positive seating capacity are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var rows = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE transport_vehicles
            SET campus_id=@CampusId, vehicle_number=@VehicleNumber, registration_number=@RegistrationNumber,
                vehicle_name=@VehicleName, vehicle_type=@VehicleType, capacity=@Capacity,
                maximum_capacity=@MaximumCapacity, make=@Make, model=@Model, year_of_manufacture=@YearOfManufacture,
                is_ac=@IsAc, gps_device_id=@GpsDeviceId, insurance_number=@InsuranceNumber,
                insurance_expiry=@InsuranceExpiry, fitness_expiry=@FitnessExpiry,
                pollution_expiry=@PollutionExpiry, road_tax_expiry=@RoadTaxExpiry,
                is_active=@IsActive, updated_by=@Actor
            WHERE vehicle_id=@VehicleId AND college_id=@CollegeId AND deleted_at IS NULL
            """, new
        {
            VehicleId = vehicleId,
            CollegeId = collegeId,
            req.CampusId,
            VehicleNumber = req.VehicleNumber.Trim().ToUpperInvariant(),
            RegistrationNumber = req.RegistrationNumber?.Trim().ToUpperInvariant(),
            VehicleName = req.VehicleName?.Trim(),
            VehicleType = string.IsNullOrWhiteSpace(req.VehicleType) ? "Bus" : req.VehicleType.Trim(),
            req.Capacity,
            MaximumCapacity = req.MaximumCapacity ?? req.Capacity,
            Make = req.Make?.Trim(),
            Model = req.Model?.Trim(),
            req.YearOfManufacture,
            IsAc = req.IsAc ? 1 : 0,
            GpsDeviceId = req.GpsDeviceId?.Trim(),
            InsuranceNumber = req.InsuranceNumber?.Trim(),
            req.InsuranceExpiry,
            req.FitnessExpiry,
            req.PollutionExpiry,
            req.RoadTaxExpiry,
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        return rows == 0 ? NotFound(new { success = false, message = "Vehicle not found." }) : Ok(new { success = true });
    }

    [HttpDelete("vehicles/{vehicleId:long:min(1)}")]
    public async Task<IActionResult> DeleteVehicle(long vehicleId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var rows = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_vehicles SET deleted_at=UTC_TIMESTAMP(), updated_by=@Actor, is_active=0 WHERE vehicle_id=@VehicleId AND college_id=@CollegeId AND deleted_at IS NULL",
            new { VehicleId = vehicleId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));
        return rows == 0 ? NotFound(new { success = false, message = "Vehicle not found." }) : Ok(new { success = true });
    }

    // -------------------------------------------------------------------------
    // 5. DRIVERS & ATTENDANTS (SYNCED FROM STAFF DIRECTORY)
    // -------------------------------------------------------------------------
    [HttpGet("staff-candidates")]
    public async Task<IActionResult> StaffCandidates(CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.QueryAsync(new CommandDefinition("""
            SELECT f.faculty_id AS staffId, f.user_id AS userId, f.faculty_code AS employeeId,
                   f.faculty_name AS fullName, f.designation AS designation,
                   f.mobile AS mobile, f.official_email AS email
            FROM faculty f
            WHERE f.college_id=@CollegeId AND f.status=1 AND f.deleted_at IS NULL
            ORDER BY f.faculty_name
            """, new { CollegeId = collegeId }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpGet("drivers")]
    public async Task<IActionResult> ListDrivers([FromQuery] long? campusId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.QueryAsync<TransportDriverDto>(new CommandDefinition("""
            SELECT driver_id AS DriverId, campus_id AS CampusId, staff_id AS StaffId, user_id AS UserId,
                   employee_id AS EmployeeId, driver_name AS DriverName, license_no AS LicenseNo,
                   license_expiry AS LicenseExpiry, mobile_no AS MobileNo, alternate_mobile_no AS AlternateMobileNo,
                   email AS Email, address AS Address, experience_years AS ExperienceYears,
                   blood_group AS BloodGroup, emergency_contact_name AS EmergencyContactName,
                   emergency_contact_number AS EmergencyContactNumber,
                   assigned_vehicle_id AS AssignedVehicleId, is_active AS IsActive
            FROM transport_drivers
            WHERE college_id=@CollegeId AND deleted_at IS NULL
              AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)
            ORDER BY is_active DESC, driver_name
            """, new { CollegeId = collegeId, CampusId = campusId }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("drivers")]
    public IActionResult BlockStandaloneDriverCreate() =>
        Conflict(new
        {
            success = false,
            message = "Drivers must be created in Faculty & Staff (Non-Teaching Staff) and synced into Transport."
        });

    [HttpPost("drivers/sync-from-staff")]
    public async Task<IActionResult> SyncDriverFromStaff([FromBody] SyncTransportStaffRequest req, CancellationToken ct)
    {
        if (req.StaffId <= 0) return BadRequest(new { success = false, message = "Select a staff member." });
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var staff = await db.QuerySingleOrDefaultAsync<(long FacultyId, long UserId, string FacultyCode, string FacultyName, string? Mobile, string? Email, decimal? ExperienceYears)>(
            new CommandDefinition("""
                SELECT faculty_id, user_id, faculty_code, faculty_name, mobile, official_email, experience_years
                FROM faculty
                WHERE faculty_id=@StaffId AND college_id=@CollegeId AND status=1 AND deleted_at IS NULL
                """, new { req.StaffId, CollegeId = collegeId }, cancellationToken: ct));

        if (staff.FacultyId == 0)
            return NotFound(new { success = false, message = "Active staff record not found in this college." });

        var existingId = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
            "SELECT driver_id FROM transport_drivers WHERE staff_id=@StaffId AND college_id=@CollegeId AND deleted_at IS NULL LIMIT 1",
            new { req.StaffId, CollegeId = collegeId }, cancellationToken: ct));

        if (existingId.HasValue)
        {
            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE transport_drivers
                SET driver_name=@Name, mobile_no=COALESCE(NULLIF(@Mobile,''), mobile_no),
                    email=COALESCE(NULLIF(@Email,''), email),
                    license_no=COALESCE(NULLIF(@LicenseNo,''), license_no),
                    license_expiry=COALESCE(@LicenseExpiry, license_expiry),
                    is_active=1, updated_by=@Actor
                WHERE driver_id=@Id
                """, new
            {
                Id = existingId.Value,
                Name = staff.FacultyName,
                Mobile = staff.Mobile,
                Email = staff.Email,
                LicenseNo = req.LicenseNo?.Trim(),
                req.LicenseExpiry,
                Actor = actor
            }, cancellationToken: ct));
            return Ok(new { success = true, data = new { driverId = existingId.Value } });
        }

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_drivers
                (college_id, campus_id, staff_id, user_id, employee_id, driver_name, license_no,
                 license_expiry, mobile_no, email, experience_years, is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @StaffId, @UserId, @EmpCode, @Name, @LicenseNo,
                 @LicenseExpiry, @Mobile, @Email, @Exp, 1, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            req.CampusId,
            StaffId = staff.FacultyId,
            staff.UserId,
            EmpCode = staff.FacultyCode,
            Name = staff.FacultyName,
            LicenseNo = req.LicenseNo?.Trim(),
            req.LicenseExpiry,
            Mobile = staff.Mobile,
            Email = staff.Email,
            Exp = staff.ExperienceYears.HasValue ? (int)Math.Round(staff.ExperienceYears.Value) : (int?)null,
            Actor = actor
        }, cancellationToken: ct));

        return StatusCode(201, new { success = true, data = new { driverId = id } });
    }

    [HttpPut("drivers/{driverId:long:min(1)}")]
    public async Task<IActionResult> UpdateDriver(long driverId, [FromBody] UpdateTransportDriverRequest req, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var rows = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE transport_drivers
            SET license_no=@LicenseNo, license_expiry=@LicenseExpiry, mobile_no=@MobileNo,
                alternate_mobile_no=@AlternateMobileNo, address=@Address, experience_years=@ExperienceYears,
                blood_group=@BloodGroup, emergency_contact_name=@EmergencyContactName,
                emergency_contact_number=@EmergencyContactNumber, is_active=@IsActive, updated_by=@Actor
            WHERE driver_id=@DriverId AND college_id=@CollegeId AND deleted_at IS NULL
            """, new
        {
            DriverId = driverId,
            CollegeId = collegeId,
            LicenseNo = req.LicenseNo?.Trim(),
            req.LicenseExpiry,
            MobileNo = req.MobileNo?.Trim(),
            AlternateMobileNo = req.AlternateMobileNo?.Trim(),
            Address = req.Address?.Trim(),
            req.ExperienceYears,
            BloodGroup = req.BloodGroup?.Trim(),
            EmergencyContactName = req.EmergencyContactName?.Trim(),
            EmergencyContactNumber = req.EmergencyContactNumber?.Trim(),
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        return rows == 0 ? NotFound(new { success = false, message = "Driver not found." }) : Ok(new { success = true });
    }

    [HttpDelete("drivers/{driverId:long:min(1)}")]
    public async Task<IActionResult> DeleteDriver(long driverId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_drivers SET deleted_at=UTC_TIMESTAMP(), updated_by=@Actor, is_active=0 WHERE driver_id=@DriverId AND college_id=@CollegeId AND deleted_at IS NULL",
            new { DriverId = driverId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));
        return rows == 0 ? NotFound(new { success = false, message = "Driver not found." }) : Ok(new { success = true });
    }

    [HttpGet("attendants")]
    public async Task<IActionResult> ListAttendants([FromQuery] long? campusId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.QueryAsync<TransportAttendantDto>(new CommandDefinition("""
            SELECT attendant_id AS AttendantId, campus_id AS CampusId, staff_id AS StaffId, user_id AS UserId,
                   employee_id AS EmployeeId, attendant_name AS AttendantName, mobile_no AS MobileNo,
                   email AS Email, address AS Address, is_active AS IsActive
            FROM transport_attendants
            WHERE college_id=@CollegeId AND deleted_at IS NULL
              AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)
            ORDER BY is_active DESC, attendant_name
            """, new { CollegeId = collegeId, CampusId = campusId }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("attendants/sync-from-staff")]
    public async Task<IActionResult> SyncAttendantFromStaff([FromBody] SyncTransportStaffRequest req, CancellationToken ct)
    {
        if (req.StaffId <= 0) return BadRequest(new { success = false, message = "Select a staff member." });
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var staff = await db.QuerySingleOrDefaultAsync<(long FacultyId, long UserId, string FacultyCode, string FacultyName, string? Mobile, string? Email)>(
            new CommandDefinition("""
                SELECT faculty_id, user_id, faculty_code, faculty_name, mobile, official_email
                FROM faculty
                WHERE faculty_id=@StaffId AND college_id=@CollegeId AND status=1 AND deleted_at IS NULL
                """, new { req.StaffId, CollegeId = collegeId }, cancellationToken: ct));

        if (staff.FacultyId == 0)
            return NotFound(new { success = false, message = "Active staff record not found in this college." });

        var existingId = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
            "SELECT attendant_id FROM transport_attendants WHERE staff_id=@StaffId AND college_id=@CollegeId AND deleted_at IS NULL LIMIT 1",
            new { req.StaffId, CollegeId = collegeId }, cancellationToken: ct));

        if (existingId.HasValue)
        {
            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE transport_attendants SET attendant_name=@Name, mobile_no=COALESCE(NULLIF(@Mobile,''), mobile_no), email=COALESCE(NULLIF(@Email,''), email), is_active=1, updated_by=@Actor WHERE attendant_id=@Id",
                new { Id = existingId.Value, Name = staff.FacultyName, Mobile = staff.Mobile, Email = staff.Email, Actor = actor }, cancellationToken: ct));
            return Ok(new { success = true, data = new { attendantId = existingId.Value } });
        }

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_attendants
                (college_id, campus_id, staff_id, user_id, employee_id, attendant_name, mobile_no, email, is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @StaffId, @UserId, @EmpCode, @Name, @Mobile, @Email, 1, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            req.CampusId,
            StaffId = staff.FacultyId,
            staff.UserId,
            EmpCode = staff.FacultyCode,
            Name = staff.FacultyName,
            Mobile = staff.Mobile,
            Email = staff.Email,
            Actor = actor
        }, cancellationToken: ct));

        return StatusCode(201, new { success = true, data = new { attendantId = id } });
    }

    [HttpDelete("attendants/{attendantId:long:min(1)}")]
    public async Task<IActionResult> DeleteAttendant(long attendantId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_attendants SET deleted_at=UTC_TIMESTAMP(), updated_by=@Actor, is_active=0 WHERE attendant_id=@AttendantId AND college_id=@CollegeId AND deleted_at IS NULL",
            new { AttendantId = attendantId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));
        return rows == 0 ? NotFound(new { success = false, message = "Attendant not found." }) : Ok(new { success = true });
    }

    // -------------------------------------------------------------------------
    // 6. VEHICLE - DRIVER - ROUTE ASSIGNMENTS
    // -------------------------------------------------------------------------
    [HttpGet("vehicle-assignments")]
    public async Task<IActionResult> ListVehicleAssignments([FromQuery] long? campusId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.QueryAsync<TransportVehicleAssignmentDto>(new CommandDefinition("""
            SELECT va.assignment_id AS AssignmentId, va.campus_id AS CampusId,
                   va.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber, v.vehicle_name AS VehicleName, v.capacity AS Capacity,
                   va.route_id AS RouteId, r.route_number AS RouteNumber, r.route_name AS RouteName,
                   va.driver_id AS DriverId, d.driver_name AS DriverName, d.mobile_no AS DriverMobile,
                   va.attendant_id AS AttendantId, atn.attendant_name AS AttendantName,
                   va.effective_from AS EffectiveFrom, va.effective_to AS EffectiveTo,
                   va.remarks AS Remarks, va.is_active AS IsActive,
                   (SELECT COUNT(*) FROM student_transport_assignments sta WHERE sta.vehicle_assignment_id=va.assignment_id AND sta.is_active=1 AND sta.deleted_at IS NULL) AS OccupiedSeats
            FROM transport_vehicle_assignments va
            JOIN transport_vehicles v ON v.vehicle_id=va.vehicle_id AND v.deleted_at IS NULL
            JOIN transport_routes r ON r.route_id=va.route_id AND r.deleted_at IS NULL
            JOIN transport_drivers d ON d.driver_id=va.driver_id AND d.deleted_at IS NULL
            LEFT JOIN transport_attendants atn ON atn.attendant_id=va.attendant_id AND atn.deleted_at IS NULL
            WHERE va.college_id=@CollegeId AND va.deleted_at IS NULL
              AND (@CampusId IS NULL OR va.campus_id=@CampusId OR va.campus_id IS NULL)
            ORDER BY va.is_active DESC, va.assignment_id DESC
            """, new { CollegeId = collegeId, CampusId = campusId }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("vehicle-assignments")]
    public async Task<IActionResult> CreateVehicleAssignment([FromBody] SaveTransportVehicleAssignmentRequest req, CancellationToken ct)
    {
        if (req.VehicleId <= 0 || req.RouteId <= 0 || req.DriverId <= 0)
            return BadRequest(new { success = false, message = "Vehicle, route, and driver are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        if (req.IsActive)
        {
            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE transport_vehicle_assignments SET is_active=0, updated_by=@Actor WHERE college_id=@CollegeId AND vehicle_id=@VehicleId AND is_active=1 AND deleted_at IS NULL",
                new { CollegeId = collegeId, req.VehicleId, Actor = actor }, cancellationToken: ct));
        }

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_vehicle_assignments
                (college_id, campus_id, vehicle_id, route_id, driver_id, attendant_id,
                 effective_from, effective_to, remarks, is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @VehicleId, @RouteId, @DriverId, @AttendantId,
                 @EffectiveFrom, @EffectiveTo, @Remarks, @IsActive, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            req.CampusId,
            req.VehicleId,
            req.RouteId,
            req.DriverId,
            req.AttendantId,
            req.EffectiveFrom,
            req.EffectiveTo,
            Remarks = req.Remarks?.Trim(),
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_drivers SET assigned_vehicle_id=@VehicleId WHERE driver_id=@DriverId AND college_id=@CollegeId",
            new { req.VehicleId, req.DriverId, CollegeId = collegeId }, cancellationToken: ct));

        return StatusCode(201, new { success = true, data = new { assignmentId = id } });
    }

    [HttpDelete("vehicle-assignments/{assignmentId:long:min(1)}")]
    public async Task<IActionResult> DeleteVehicleAssignment(long assignmentId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_vehicle_assignments SET deleted_at=UTC_TIMESTAMP(), updated_by=@Actor, is_active=0 WHERE assignment_id=@AssignmentId AND college_id=@CollegeId AND deleted_at IS NULL",
            new { AssignmentId = assignmentId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));
        return rows == 0 ? NotFound(new { success = false, message = "Vehicle assignment not found." }) : Ok(new { success = true });
    }

    // -------------------------------------------------------------------------
    // 7. STUDENT TRANSPORT ALLOCATIONS & FEES
    // -------------------------------------------------------------------------
    [HttpGet("student-candidates")]
    public async Task<IActionResult> StudentCandidates([FromQuery] string? search, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var q = string.IsNullOrWhiteSpace(search) ? null : search.Trim();
        var rows = await db.QueryAsync(new CommandDefinition("""
            SELECT st.student_id AS studentId, st.student_code AS admissionNumber,
                   st.full_name AS fullName, st.mobile AS mobile, st.academic_year_id AS academicYearId,
                   c.course_name AS courseName, b.branch_name AS branchName
            FROM students st
            LEFT JOIN courses c ON c.course_id=st.course_id
            LEFT JOIN branches b ON b.branch_id=st.branch_id
            WHERE st.college_id=@CollegeId AND st.status=1 AND st.deleted_at IS NULL
              AND (@Search IS NULL OR st.full_name LIKE CONCAT('%',@Search,'%')
                   OR st.student_code LIKE CONCAT('%',@Search,'%'))
            ORDER BY st.full_name
            LIMIT 100
            """, new { CollegeId = collegeId, Search = q }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpGet("student-assignments")]
    public async Task<IActionResult> ListStudentAssignments([FromQuery] long? campusId, [FromQuery] long? routeId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.QueryAsync<StudentTransportAssignmentDto>(new CommandDefinition("""
            SELECT sta.student_transport_id AS StudentTransportId, sta.campus_id AS CampusId,
                   sta.student_id AS StudentId, st.full_name AS StudentName, st.student_code AS AdmissionNumber,
                   st.student_code AS RollNumber, c.course_name AS CourseName, b.branch_name AS BranchName,
                   sta.academic_year_id AS AcademicYearId, sta.route_id AS RouteId,
                   r.route_number AS RouteNumber, r.route_name AS RouteName,
                   sta.pickup_point_id AS PickupPointId, p.stop_name AS StopName,
                   TIME_FORMAT(p.pickup_time, '%H:%i') AS PickupTime,
                   TIME_FORMAT(p.drop_time, '%H:%i') AS DropTime,
                   sta.vehicle_assignment_id AS VehicleAssignmentId,
                   v.vehicle_number AS VehicleNumber, d.driver_name AS DriverName, d.mobile_no AS DriverMobile,
                   sta.transport_type AS TransportType, sta.monthly_fee AS MonthlyFee,
                   sta.effective_from AS EffectiveFrom, sta.effective_to AS EffectiveTo,
                   sta.remarks AS Remarks, sta.is_active AS IsActive
            FROM student_transport_assignments sta
            JOIN students st ON st.student_id=sta.student_id AND st.deleted_at IS NULL
            LEFT JOIN courses c ON c.course_id=st.course_id
            LEFT JOIN branches b ON b.branch_id=st.branch_id
            JOIN transport_routes r ON r.route_id=sta.route_id AND r.deleted_at IS NULL
            LEFT JOIN transport_pickup_points p ON p.pickup_point_id=sta.pickup_point_id AND p.deleted_at IS NULL
            LEFT JOIN transport_vehicle_assignments va ON va.assignment_id=sta.vehicle_assignment_id AND va.deleted_at IS NULL
            LEFT JOIN transport_vehicles v ON v.vehicle_id=va.vehicle_id AND v.deleted_at IS NULL
            LEFT JOIN transport_drivers d ON d.driver_id=va.driver_id AND d.deleted_at IS NULL
            WHERE sta.college_id=@CollegeId AND sta.deleted_at IS NULL
              AND (@CampusId IS NULL OR sta.campus_id=@CampusId OR sta.campus_id IS NULL)
              AND (@RouteId IS NULL OR sta.route_id=@RouteId)
            ORDER BY sta.is_active DESC, sta.student_transport_id DESC
            """, new { CollegeId = collegeId, CampusId = campusId, RouteId = routeId }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("student-assignments")]
    public async Task<IActionResult> AssignStudent([FromBody] SaveStudentTransportAssignmentRequest req, CancellationToken ct)
    {
        if (req.StudentId <= 0 || req.RouteId <= 0)
            return BadRequest(new { success = false, message = "Student and route are required." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        if (req.VehicleAssignmentId.HasValue && req.VehicleAssignmentId.Value > 0)
        {
            var capCheck = await db.QuerySingleOrDefaultAsync<(int Capacity, int Occupied)>(new CommandDefinition("""
                SELECT v.capacity AS Capacity,
                       (SELECT COUNT(*) FROM student_transport_assignments s
                        WHERE s.vehicle_assignment_id=va.assignment_id AND s.is_active=1 AND s.deleted_at IS NULL AND s.student_id<>@StudentId) AS Occupied
                FROM transport_vehicle_assignments va
                JOIN transport_vehicles v ON v.vehicle_id=va.vehicle_id
                WHERE va.assignment_id=@VaId AND va.college_id=@CollegeId AND va.deleted_at IS NULL
                """, new { VaId = req.VehicleAssignmentId.Value, CollegeId = collegeId, req.StudentId }, cancellationToken: ct));

            if (capCheck.Capacity > 0 && capCheck.Occupied >= capCheck.Capacity)
                return Conflict(new { success = false, message = $"Selected bus is at full capacity ({capCheck.Occupied}/{capCheck.Capacity} seats)." });
        }

        // Resolve fee from request -> pickup point -> route default
        var resolvedFee = req.MonthlyFee;
        if (!resolvedFee.HasValue && req.PickupPointId.HasValue)
            resolvedFee = await db.ExecuteScalarAsync<decimal?>(new CommandDefinition(
                "SELECT monthly_fee FROM transport_pickup_points WHERE pickup_point_id=@Id AND college_id=@CollegeId AND deleted_at IS NULL",
                new { Id = req.PickupPointId.Value, CollegeId = collegeId }, cancellationToken: ct));
        if (!resolvedFee.HasValue || resolvedFee.Value <= 0)
            resolvedFee = await db.ExecuteScalarAsync<decimal?>(new CommandDefinition(
                "SELECT default_monthly_fee FROM transport_routes WHERE route_id=@Id AND college_id=@CollegeId AND deleted_at IS NULL",
                new { Id = req.RouteId, CollegeId = collegeId }, cancellationToken: ct)) ?? 0m;

        // Auto-deactivate previous active assignment for this student
        await db.ExecuteAsync(new CommandDefinition(
            "UPDATE student_transport_assignments SET is_active=0, updated_by=@Actor WHERE college_id=@CollegeId AND student_id=@StudentId AND is_active=1 AND deleted_at IS NULL",
            new { CollegeId = collegeId, req.StudentId, Actor = actor }, cancellationToken: ct));

        var transportType = (req.TransportType ?? "BOTH").Trim().ToUpperInvariant();
        if (transportType is not ("PICKUP" or "DROP" or "BOTH")) transportType = "BOTH";

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO student_transport_assignments
                (college_id, campus_id, student_id, academic_year_id, route_id, pickup_point_id,
                 vehicle_assignment_id, transport_type, monthly_fee, effective_from, effective_to,
                 remarks, is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @StudentId, @AcademicYearId, @RouteId, @PickupPointId,
                 @VehicleAssignmentId, @TransportType, @MonthlyFee, @EffectiveFrom, @EffectiveTo,
                 @Remarks, @IsActive, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            req.CampusId,
            req.StudentId,
            req.AcademicYearId,
            req.RouteId,
            req.PickupPointId,
            req.VehicleAssignmentId,
            TransportType = transportType,
            MonthlyFee = resolvedFee.Value,
            req.EffectiveFrom,
            req.EffectiveTo,
            Remarks = req.Remarks?.Trim(),
            IsActive = req.IsActive ? 1 : 0,
            Actor = actor
        }, cancellationToken: ct));

        if (resolvedFee.Value > 0 && req.IsActive)
        {
            var period = string.IsNullOrWhiteSpace(req.FeePeriod) ? DateTime.UtcNow.ToString("yyyy-MM") : req.FeePeriod.Trim();
            await db.ExecuteAsync(new CommandDefinition("""
                INSERT IGNORE INTO transport_fees
                    (college_id, campus_id, student_transport_id, student_id, academic_year_id,
                     fee_period, amount, paid_amount, balance_amount, due_date, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @StaId, @StudentId, @AcademicYearId,
                     @Period, @Amount, 0, @Amount, DATE_ADD(CURDATE(), INTERVAL 15 DAY), 'Pending', @Actor)
                """, new
            {
                CollegeId = collegeId,
                req.CampusId,
                StaId = id,
                req.StudentId,
                req.AcademicYearId,
                Period = period,
                Amount = resolvedFee.Value,
                Actor = actor
            }, cancellationToken: ct));
        }

        return StatusCode(201, new { success = true, data = new { studentTransportId = id } });
    }

    [HttpDelete("student-assignments/{studentTransportId:long:min(1)}")]
    public async Task<IActionResult> DeleteStudentAssignment(long studentTransportId, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);
        var rows = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE student_transport_assignments SET deleted_at=UTC_TIMESTAMP(), updated_by=@Actor, is_active=0 WHERE student_transport_id=@Id AND college_id=@CollegeId AND deleted_at IS NULL",
            new { Id = studentTransportId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));
        return rows == 0 ? NotFound(new { success = false, message = "Student transport assignment not found." }) : Ok(new { success = true });
    }

    // -------------------------------------------------------------------------
    // 8. TRANSPORT FEES
    // -------------------------------------------------------------------------
    [HttpGet("fees")]
    public async Task<IActionResult> ListFees([FromQuery] long? campusId, [FromQuery] string? status, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(collegeId, ct);
        var s = string.IsNullOrWhiteSpace(status) ? null : status.Trim();
        var rows = await db.QueryAsync<TransportFeeDto>(new CommandDefinition("""
            SELECT f.transport_fee_id AS TransportFeeId, f.student_transport_id AS StudentTransportId,
                   f.student_id AS StudentId, st.full_name AS StudentName,
                   st.student_code AS AdmissionNumber, st.student_code AS RollNumber,
                   r.route_name AS RouteName, p.stop_name AS StopName,
                   f.fee_period AS FeePeriod, f.amount AS Amount, f.paid_amount AS PaidAmount,
                   f.balance_amount AS BalanceAmount, f.due_date AS DueDate, f.status AS Status, f.paid_date AS PaidDate
            FROM transport_fees f
            JOIN students st ON st.student_id=f.student_id AND st.deleted_at IS NULL
            JOIN student_transport_assignments sta ON sta.student_transport_id=f.student_transport_id
            LEFT JOIN transport_routes r ON r.route_id=sta.route_id
            LEFT JOIN transport_pickup_points p ON p.pickup_point_id=sta.pickup_point_id
            WHERE f.college_id=@CollegeId AND f.deleted_at IS NULL
              AND (@CampusId IS NULL OR f.campus_id=@CampusId OR f.campus_id IS NULL)
              AND (@Status IS NULL OR f.status=@Status)
            ORDER BY f.due_date DESC, f.transport_fee_id DESC
            """, new { CollegeId = collegeId, CampusId = campusId, Status = s }, cancellationToken: ct));
        return Ok(new { success = true, data = rows });
    }

    [HttpPost("fees/{feeId:long:min(1)}/collect")]
    public async Task<IActionResult> CollectFee(long feeId, [FromBody] CollectTransportFeeRequest req, CancellationToken ct)
    {
        if (req.PaidAmount <= 0)
            return BadRequest(new { success = false, message = "Payment amount must be positive." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var fee = await db.QuerySingleOrDefaultAsync<(decimal Amount, decimal Paid, decimal Balance)>(
            new CommandDefinition("SELECT amount, paid_amount, balance_amount FROM transport_fees WHERE transport_fee_id=@FeeId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { FeeId = feeId, CollegeId = collegeId }, cancellationToken: ct));
        if (fee.Amount <= 0) return NotFound(new { success = false, message = "Transport fee record not found." });
        if (req.PaidAmount > fee.Balance)
            return BadRequest(new { success = false, message = $"Payment exceeds remaining balance ({fee.Balance:N2})." });

        var newPaid = fee.Paid + req.PaidAmount;
        var newBal = Math.Max(0m, fee.Amount - newPaid);
        var nextStatus = newBal == 0 ? "Paid" : "Partial";

        await db.ExecuteAsync(new CommandDefinition("""
            UPDATE transport_fees
            SET paid_amount=@Paid, balance_amount=@Balance, status=@Status,
                paid_date=CASE WHEN @Status='Paid' THEN UTC_TIMESTAMP() ELSE paid_date END,
                updated_by=@Actor
            WHERE transport_fee_id=@FeeId AND college_id=@CollegeId
            """, new { Paid = newPaid, Balance = newBal, Status = nextStatus, Actor = actor, FeeId = feeId, CollegeId = collegeId }, cancellationToken: ct));

        return Ok(new { success = true, data = new { paidAmount = newPaid, balanceAmount = newBal, status = nextStatus } });
    }

    [HttpPost("fees/generate")]
    public async Task<IActionResult> GeneratePeriodFees([FromBody] GenerateTransportFeesRequest req, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);
        if (string.IsNullOrWhiteSpace(req.FeePeriod))
            return BadRequest(new { success = false, message = "FeePeriod is required (e.g. Jan 2027)." });

        var period = req.FeePeriod.Trim();
        var dueDate = (req.DueDate ?? DateTime.UtcNow.AddDays(10)).Date;
        await using var db = await OpenScopedAsync(cid, ct);

        var activePasses = (await db.QueryAsync<(long StudentTransportId, long? CampusId, long StudentId, long? AcademicYearId, decimal MonthlyFee)>(
            new CommandDefinition("""
                SELECT student_transport_id AS StudentTransportId, campus_id AS CampusId,
                       student_id AS StudentId, academic_year_id AS AcademicYearId, monthly_fee AS MonthlyFee
                FROM student_transport_assignments
                WHERE college_id = @CollegeId AND is_active = 1 AND deleted_at IS NULL
                  AND monthly_fee > 0
                  AND (@RouteId IS NULL OR route_id = @RouteId)
                """, new { CollegeId = cid, req.RouteId }, cancellationToken: ct))).ToList();

        var generated = 0;
        var skipped = 0;
        foreach (var pass in activePasses)
        {
            var exists = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
                SELECT COUNT(1) FROM transport_fees
                WHERE college_id = @CollegeId
                  AND student_transport_id = @StudentTransportId
                  AND fee_period = @FeePeriod
                  AND deleted_at IS NULL
                """, new
            {
                CollegeId = cid,
                pass.StudentTransportId,
                FeePeriod = period
            }, cancellationToken: ct));

            if (exists > 0)
            {
                skipped++;
                continue;
            }

            var inserted = await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO transport_fees
                    (college_id, campus_id, student_transport_id, student_id, academic_year_id, fee_period, amount, paid_amount, balance_amount, due_date, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @StudentTransportId, @StudentId, @AcademicYearId, @FeePeriod, @Amount, 0, @Amount, @DueDate, 'Pending', @Actor)
                """, new
            {
                CollegeId = cid,
                pass.CampusId,
                pass.StudentTransportId,
                pass.StudentId,
                pass.AcademicYearId,
                FeePeriod = period,
                Amount = pass.MonthlyFee,
                DueDate = dueDate,
                Actor = actor
            }, cancellationToken: ct));

            if (inserted > 0) generated++;
            else skipped++;
        }

        return Ok(new { success = true, data = new { generatedCount = generated, skippedCount = skipped, feePeriod = period } });
    }

    // -------------------------------------------------------------------------
    // 9. STUDENT PORTAL READ-ONLY DETAILS
    // -------------------------------------------------------------------------
    [HttpGet("student/details")]
    public async Task<IActionResult> StudentDetails(CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var userId = CollegeDataScope.Actor(HttpContext);
        await using var db = await OpenScopedAsync(collegeId, ct);

        var studentId = await db.ExecuteScalarAsync<long?>(new CommandDefinition("""
            SELECT student_id FROM students
            WHERE user_id=@UserId AND college_id=@CollegeId AND status=1 AND deleted_at IS NULL
            ORDER BY student_id DESC LIMIT 1
            """, new { UserId = userId, CollegeId = collegeId }, cancellationToken: ct));

        if (!studentId.HasValue)
            return Ok(new { success = true, data = new StudentTransportDetailsDto { HasTransport = false } });

        var assignment = await db.QuerySingleOrDefaultAsync<StudentTransportAssignmentDto>(new CommandDefinition("""
            SELECT sta.student_transport_id AS StudentTransportId, sta.campus_id AS CampusId,
                   sta.student_id AS StudentId, st.full_name AS StudentName, st.student_code AS AdmissionNumber,
                   st.student_code AS RollNumber, c.course_name AS CourseName, b.branch_name AS BranchName,
                   sta.academic_year_id AS AcademicYearId, sta.route_id AS RouteId,
                   r.route_number AS RouteNumber, r.route_name AS RouteName,
                   sta.pickup_point_id AS PickupPointId, p.stop_name AS StopName,
                   TIME_FORMAT(p.pickup_time, '%H:%i') AS PickupTime,
                   TIME_FORMAT(p.drop_time, '%H:%i') AS DropTime,
                   sta.vehicle_assignment_id AS VehicleAssignmentId,
                   v.vehicle_number AS VehicleNumber, d.driver_name AS DriverName, d.mobile_no AS DriverMobile,
                   sta.transport_type AS TransportType, sta.monthly_fee AS MonthlyFee,
                   sta.effective_from AS EffectiveFrom, sta.effective_to AS EffectiveTo,
                   sta.remarks AS Remarks, sta.is_active AS IsActive
            FROM student_transport_assignments sta
            JOIN students st ON st.student_id=sta.student_id
            LEFT JOIN courses c ON c.course_id=st.course_id
            LEFT JOIN branches b ON b.branch_id=st.branch_id
            JOIN transport_routes r ON r.route_id=sta.route_id
            LEFT JOIN transport_pickup_points p ON p.pickup_point_id=sta.pickup_point_id
            LEFT JOIN transport_vehicle_assignments va ON va.assignment_id=sta.vehicle_assignment_id
            LEFT JOIN transport_vehicles v ON v.vehicle_id=va.vehicle_id
            LEFT JOIN transport_drivers d ON d.driver_id=va.driver_id
            WHERE sta.student_id=@StudentId AND sta.college_id=@CollegeId AND sta.is_active=1 AND sta.deleted_at IS NULL
            ORDER BY sta.student_transport_id DESC LIMIT 1
            """, new { StudentId = studentId.Value, CollegeId = collegeId }, cancellationToken: ct));

        var fees = (await db.QueryAsync<TransportFeeDto>(new CommandDefinition("""
            SELECT f.transport_fee_id AS TransportFeeId, f.student_transport_id AS StudentTransportId,
                   f.student_id AS StudentId, st.full_name AS StudentName,
                   f.fee_period AS FeePeriod, f.amount AS Amount, f.paid_amount AS PaidAmount,
                   f.balance_amount AS BalanceAmount, f.due_date AS DueDate, f.status AS Status, f.paid_date AS PaidDate
            FROM transport_fees f
            JOIN students st ON st.student_id=f.student_id
            WHERE f.student_id=@StudentId AND f.college_id=@CollegeId AND f.deleted_at IS NULL
            ORDER BY f.due_date DESC, f.transport_fee_id DESC
            """, new { StudentId = studentId.Value, CollegeId = collegeId }, cancellationToken: ct))).ToList();

        TransportGpsDto? latestGps = null;
        if (assignment?.VehicleAssignmentId is > 0)
        {
            latestGps = await db.QueryFirstOrDefaultAsync<TransportGpsDto>(new CommandDefinition("""
                SELECT g.gps_log_id AS GpsLogId, g.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber, v.gps_device_id AS GpsDeviceId,
                       g.trip_id AS TripId, r.route_number AS RouteNumber, r.route_name AS RouteName, d.driver_name AS DriverName,
                       g.latitude AS Latitude, g.longitude AS Longitude, g.speed_kmh AS SpeedKmh,
                       g.location_label AS LocationLabel, g.recorded_at AS RecordedAt
                FROM transport_vehicle_assignments va
                JOIN transport_vehicles v ON v.vehicle_id = va.vehicle_id
                JOIN transport_routes r ON r.route_id = va.route_id
                JOIN transport_drivers d ON d.driver_id = va.driver_id
                JOIN transport_gps_logs g ON g.vehicle_id = va.vehicle_id AND g.college_id = va.college_id
                WHERE va.assignment_id = @AssignmentId AND va.college_id = @CollegeId
                ORDER BY g.recorded_at DESC, g.gps_log_id DESC
                LIMIT 1
                """, new { AssignmentId = assignment.VehicleAssignmentId.Value, CollegeId = collegeId }, cancellationToken: ct));
        }

        var notifications = (await db.QueryAsync<TransportNotificationDto>(new CommandDefinition("""
            SELECT notification_id AS NotificationId, student_id AS StudentId, trip_id AS TripId,
                   title AS Title, message AS Message, event_type AS EventType, is_read AS IsRead, created_at AS CreatedAt
            FROM transport_notifications
            WHERE college_id = @CollegeId AND (student_id = @StudentId OR student_id IS NULL)
            ORDER BY notification_id DESC
            LIMIT 15
            """, new { CollegeId = collegeId, StudentId = studentId.Value }, cancellationToken: ct))).ToList();

        return Ok(new
        {
            success = true,
            data = new StudentTransportDetailsDto
            {
                HasTransport = assignment != null,
                Assignment = assignment,
                Fees = fees,
                TotalFee = fees.Sum(x => x.Amount),
                PaidFee = fees.Sum(x => x.PaidAmount),
                DueFee = fees.Sum(x => x.BalanceAmount),
                LatestGps = latestGps,
                Notifications = notifications
            }
        });
    }

    // -------------------------------------------------------------------------
    // Phase 2: Daily Trips, Student Boarding Attendance & Vehicle Maintenance
    // -------------------------------------------------------------------------
    [HttpGet("trips")]
    public async Task<IActionResult> GetTrips([FromQuery] long? collegeId, [FromQuery] DateTime? date, [FromQuery] string? status, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

        await using var db = await OpenScopedAsync(cid, ct);
        var rows = await db.QueryAsync<TransportTripDto>(new CommandDefinition("""
            SELECT t.trip_id AS TripId, t.campus_id AS CampusId, t.assignment_id AS AssignmentId,
                   t.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber,
                   t.route_id AS RouteId, r.route_number AS RouteNumber, r.route_name AS RouteName,
                   t.driver_id AS DriverId, d.driver_name AS DriverName,
                   t.attendant_id AS AttendantId, a.attendant_name AS AttendantName,
                   t.trip_type AS TripType, t.trip_date AS TripDate,
                   t.start_time AS StartTime, t.end_time AS EndTime,
                   t.students_present AS StudentsPresent, t.status AS Status
            FROM transport_trips t
            JOIN transport_vehicles v ON v.vehicle_id = t.vehicle_id
            JOIN transport_routes r ON r.route_id = t.route_id
            JOIN transport_drivers d ON d.driver_id = t.driver_id
            LEFT JOIN transport_attendants a ON a.attendant_id = t.attendant_id
            WHERE t.college_id = @CollegeId AND t.deleted_at IS NULL
              AND (@TripDate IS NULL OR t.trip_date = DATE(@TripDate))
              AND (@Status IS NULL OR @Status = '' OR t.status = @Status)
            ORDER BY t.trip_date DESC, t.trip_id DESC
            """, new { CollegeId = cid, TripDate = date, Status = status }, cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }

    [HttpPost("trips")]
    public async Task<IActionResult> CreateTrip([FromBody] SaveTransportTripRequest req, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

        await using var db = await OpenScopedAsync(cid, ct);
        long vehicleId = req.VehicleId ?? 0;
        long routeId = req.RouteId ?? 0;
        long driverId = req.DriverId ?? 0;
        long? attendantId = req.AttendantId;

        if (req.AssignmentId.HasValue && req.AssignmentId.Value > 0)
        {
            var va = await db.QueryFirstOrDefaultAsync<(long VehicleId, long RouteId, long DriverId, long? AttendantId)?>(
                new CommandDefinition("""
                    SELECT vehicle_id AS VehicleId, route_id AS RouteId, driver_id AS DriverId, attendant_id AS AttendantId
                    FROM transport_vehicle_assignments
                    WHERE assignment_id = @AssignmentId AND college_id = @CollegeId AND deleted_at IS NULL
                    """, new { AssignmentId = req.AssignmentId.Value, CollegeId = cid }, cancellationToken: ct));
            if (va == null) return BadRequest(new { success = false, message = "Vehicle assignment not found." });
            vehicleId = va.Value.VehicleId;
            routeId = va.Value.RouteId;
            driverId = va.Value.DriverId;
            attendantId ??= va.Value.AttendantId;
        }

        if (vehicleId <= 0 || routeId <= 0 || driverId <= 0)
            return BadRequest(new { success = false, message = "Vehicle, route, and driver (or a valid assignment) are required." });

        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_trips
                (college_id, campus_id, assignment_id, vehicle_id, route_id, driver_id, attendant_id, trip_type, trip_date, start_time, end_time, status, created_by)
            VALUES
                (@CollegeId, @CampusId, @AssignmentId, @VehicleId, @RouteId, @DriverId, @AttendantId, @TripType, DATE(@TripDate), @StartTime, @EndTime, @Status, @UserId);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = cid,
            req.CampusId,
            req.AssignmentId,
            VehicleId = vehicleId,
            RouteId = routeId,
            DriverId = driverId,
            AttendantId = attendantId,
            TripType = string.IsNullOrWhiteSpace(req.TripType) ? "Morning" : req.TripType.Trim(),
            req.TripDate,
            req.StartTime,
            req.EndTime,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "Scheduled" : req.Status.Trim(),
            UserId = CollegeDataScope.Actor(HttpContext)
        }, cancellationToken: ct));

        return Ok(new { success = true, data = new { tripId = id } });
    }

    [HttpPut("trips/{tripId:long:min(1)}/status")]
    public async Task<IActionResult> UpdateTripStatus(long tripId, [FromBody] UpdateTripStatusRequest req, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

        await using var db = await OpenScopedAsync(cid, ct);
        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE transport_trips
            SET status = @Status,
                start_time = COALESCE(@StartTime, start_time),
                end_time = COALESCE(@EndTime, end_time),
                updated_by = @UserId
            WHERE trip_id = @TripId AND college_id = @CollegeId AND deleted_at IS NULL
            """, new
        {
            TripId = tripId,
            CollegeId = cid,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "In Progress" : req.Status.Trim(),
            req.StartTime,
            req.EndTime,
            UserId = CollegeDataScope.Actor(HttpContext)
        }, cancellationToken: ct));

        if (affected == 0) return NotFound(new { success = false, message = "Trip not found." });

        var nextStatus = string.IsNullOrWhiteSpace(req.Status) ? "In Progress" : req.Status.Trim();
        var title = $"Bus Trip {nextStatus}";
        var message = $"Trip #{tripId} is now {nextStatus}.";
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO transport_notifications (college_id, trip_id, title, message, event_type)
            VALUES (@CollegeId, @TripId, @Title, @Message, 'TRIP_STATUS')
            """, new { CollegeId = cid, TripId = tripId, Title = title, Message = message }, cancellationToken: ct));

        await transportHub.Clients.Group($"transport-college-{cid}").SendAsync("TransportNotification", new
        {
            collegeId = cid,
            tripId,
            title,
            message,
            eventType = "TRIP_STATUS",
            createdAt = DateTime.UtcNow
        }, ct);

        return Ok(new { success = true, message = "Trip status updated." });
    }

    [HttpDelete("trips/{tripId:long:min(1)}")]
    public async Task<IActionResult> DeleteTrip(long tripId, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(cid, ct);
        var affected = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_trips SET deleted_at = NOW(), updated_by = @UserId WHERE trip_id = @TripId AND college_id = @CollegeId AND deleted_at IS NULL",
            new { TripId = tripId, CollegeId = cid, UserId = CollegeDataScope.Actor(HttpContext) }, cancellationToken: ct));
        if (affected == 0) return NotFound(new { success = false, message = "Trip not found." });
        return Ok(new { success = true, message = "Trip deleted." });
    }

    [HttpGet("trips/{tripId:long:min(1)}/attendance")]
    public async Task<IActionResult> GetTripAttendance(long tripId, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(cid, ct);
        var trip = await db.QueryFirstOrDefaultAsync<(long RouteId, long? AssignmentId, DateTime TripDate)?>(
            new CommandDefinition(
                "SELECT route_id AS RouteId, assignment_id AS AssignmentId, trip_date AS TripDate FROM transport_trips WHERE trip_id = @TripId AND college_id = @CollegeId AND deleted_at IS NULL",
                new { TripId = tripId, CollegeId = cid }, cancellationToken: ct));
        if (trip == null) return NotFound(new { success = false, message = "Trip not found." });

        var rows = await db.QueryAsync<TransportTripAttendanceRowDto>(new CommandDefinition("""
            SELECT tsa.attendance_id AS AttendanceId,
                   @TripId AS TripId,
                   sta.student_id AS StudentId,
                   st.full_name AS StudentName,
                   st.student_code AS AdmissionNumber,
                   st.student_code AS RollNumber,
                   sta.pickup_point_id AS PickupPointId,
                   p.stop_name AS StopName,
                   DATE(@TripDate) AS AttendanceDate,
                   COALESCE(tsa.status, 'Pending') AS Status,
                   tsa.boarded_at AS BoardedAt
            FROM student_transport_assignments sta
            JOIN students st ON st.student_id = sta.student_id AND st.deleted_at IS NULL
            LEFT JOIN transport_pickup_points p ON p.pickup_point_id = sta.pickup_point_id
            LEFT JOIN transport_student_attendances tsa
              ON tsa.trip_id = @TripId AND tsa.student_id = sta.student_id AND tsa.attendance_date = DATE(@TripDate)
            WHERE sta.college_id = @CollegeId
              AND sta.is_active = 1
              AND sta.deleted_at IS NULL
              AND sta.route_id = @RouteId
              AND (@AssignmentId IS NULL OR sta.vehicle_assignment_id IS NULL OR sta.vehicle_assignment_id = @AssignmentId)
            ORDER BY COALESCE(p.stop_order, 999), st.full_name
            """, new
        {
            TripId = tripId,
            CollegeId = cid,
            trip.Value.RouteId,
            trip.Value.AssignmentId,
            trip.Value.TripDate
        }, cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }

    [HttpPost("trips/{tripId:long:min(1)}/attendance")]
    public async Task<IActionResult> SaveTripAttendance(long tripId, [FromBody] SaveTripAttendanceRequest req, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(cid, ct);
        var trip = await db.QueryFirstOrDefaultAsync<(long? CampusId, DateTime TripDate)?>(
            new CommandDefinition(
                "SELECT campus_id AS CampusId, trip_date AS TripDate FROM transport_trips WHERE trip_id = @TripId AND college_id = @CollegeId AND deleted_at IS NULL",
                new { TripId = tripId, CollegeId = cid }, cancellationToken: ct));
        if (trip == null) return NotFound(new { success = false, message = "Trip not found." });

        await using var tx = await db.BeginTransactionAsync(ct);
        foreach (var item in req.Items)
        {
            var status = string.IsNullOrWhiteSpace(item.Status) ? "Pending" : item.Status.Trim();
            var boarded = status is "Boarded" or "Dropped" or "Present" ? DateTime.UtcNow : (DateTime?)null;
            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO transport_student_attendances
                    (college_id, campus_id, trip_id, student_id, pickup_point_id, attendance_date, status, boarded_at)
                VALUES
                    (@CollegeId, @CampusId, @TripId, @StudentId, @PickupPointId, DATE(@TripDate), @Status, @BoardedAt)
                ON DUPLICATE KEY UPDATE
                    pickup_point_id = VALUES(pickup_point_id),
                    status = VALUES(status),
                    boarded_at = COALESCE(VALUES(boarded_at), boarded_at)
                """, new
            {
                CollegeId = cid,
                trip.Value.CampusId,
                TripId = tripId,
                item.StudentId,
                item.PickupPointId,
                trip.Value.TripDate,
                Status = status,
                BoardedAt = boarded
            }, transaction: tx, cancellationToken: ct));
        }

        var presentCount = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
            SELECT COUNT(*)
            FROM transport_student_attendances
            WHERE trip_id = @TripId AND college_id = @CollegeId AND attendance_date = DATE(@TripDate)
              AND status IN ('Boarded', 'Dropped', 'Present')
            """, new { TripId = tripId, CollegeId = cid, trip.Value.TripDate }, transaction: tx, cancellationToken: ct));

        await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_trips SET students_present = @Count, updated_by = @UserId WHERE trip_id = @TripId AND college_id = @CollegeId",
            new { Count = presentCount, UserId = CollegeDataScope.Actor(HttpContext), TripId = tripId, CollegeId = cid }, transaction: tx, cancellationToken: ct));

        await tx.CommitAsync(ct);

        var markedCount = req.Items.Count(x => x.Status is "Boarded" or "Dropped" or "Present");
        if (markedCount > 0)
        {
            var title = "Boarding Attendance Updated";
            var msg = $"{markedCount} student(s) marked Boarded/Dropped on Trip #{tripId}.";
            foreach (var item in req.Items.Where(x => x.Status is "Boarded" or "Dropped" or "Present"))
            {
                await db.ExecuteAsync(new CommandDefinition("""
                    INSERT INTO transport_notifications (college_id, student_id, trip_id, title, message, event_type)
                    VALUES (@CollegeId, @StudentId, @TripId, @Title, @Message, 'BOARDING')
                    """, new
                {
                    CollegeId = cid,
                    item.StudentId,
                    TripId = tripId,
                    Title = $"Bus {item.Status}",
                    Message = $"You were marked {item.Status} on Trip #{tripId}."
                }, cancellationToken: ct));
            }
            await transportHub.Clients.Group($"transport-college-{cid}").SendAsync("TransportNotification", new
            {
                collegeId = cid,
                tripId,
                title,
                message = msg,
                eventType = "BOARDING",
                createdAt = DateTime.UtcNow
            }, ct);
        }

        return Ok(new { success = true, data = new { tripId, studentsPresent = presentCount } });
    }

    [HttpGet("maintenances")]
    public async Task<IActionResult> GetMaintenances([FromQuery] long? collegeId, [FromQuery] long? vehicleId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

        await using var db = await OpenScopedAsync(cid, ct);
        var rows = await db.QueryAsync<TransportMaintenanceDto>(new CommandDefinition("""
            SELECT m.maintenance_id AS MaintenanceId, m.campus_id AS CampusId,
                   m.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber, v.vehicle_name AS VehicleName,
                   m.service_type AS ServiceType, m.service_date AS ServiceDate,
                   m.cost AS Cost, m.vendor_center AS VendorCenter,
                   m.next_service_due AS NextServiceDue, m.remarks AS Remarks, m.is_active AS IsActive
            FROM transport_vehicle_maintenances m
            JOIN transport_vehicles v ON v.vehicle_id = m.vehicle_id
            WHERE m.college_id = @CollegeId AND m.deleted_at IS NULL
              AND (@VehicleId IS NULL OR m.vehicle_id = @VehicleId)
            ORDER BY m.service_date DESC, m.maintenance_id DESC
            """, new { CollegeId = cid, VehicleId = vehicleId }, cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }

    [HttpPost("maintenances")]
    public async Task<IActionResult> CreateMaintenance([FromBody] SaveTransportMaintenanceRequest req, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        if (cid <= 0 || req.VehicleId <= 0 || string.IsNullOrWhiteSpace(req.ServiceType))
            return BadRequest(new { success = false, message = "Vehicle and service type are required." });

        await using var db = await OpenScopedAsync(cid, ct);
        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_vehicle_maintenances
                (college_id, campus_id, vehicle_id, service_type, service_date, cost, vendor_center, next_service_due, remarks, is_active, created_by)
            VALUES
                (@CollegeId, @CampusId, @VehicleId, @ServiceType, DATE(@ServiceDate), @Cost, @VendorCenter, @NextServiceDue, @Remarks, @IsActive, @UserId);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = cid,
            req.CampusId,
            req.VehicleId,
            ServiceType = req.ServiceType.Trim(),
            req.ServiceDate,
            req.Cost,
            req.VendorCenter,
            req.NextServiceDue,
            req.Remarks,
            req.IsActive,
            UserId = CollegeDataScope.Actor(HttpContext)
        }, cancellationToken: ct));

        return Ok(new { success = true, data = new { maintenanceId = id } });
    }

    [HttpPut("maintenances/{maintenanceId:long:min(1)}")]
    public async Task<IActionResult> UpdateMaintenance(long maintenanceId, [FromBody] SaveTransportMaintenanceRequest req, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(cid, ct);
        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE transport_vehicle_maintenances
            SET vehicle_id = @VehicleId,
                service_type = @ServiceType,
                service_date = DATE(@ServiceDate),
                cost = @Cost,
                vendor_center = @VendorCenter,
                next_service_due = @NextServiceDue,
                remarks = @Remarks,
                is_active = @IsActive,
                updated_by = @UserId
            WHERE maintenance_id = @MaintenanceId AND college_id = @CollegeId AND deleted_at IS NULL
            """, new
        {
            MaintenanceId = maintenanceId,
            CollegeId = cid,
            req.VehicleId,
            ServiceType = req.ServiceType.Trim(),
            req.ServiceDate,
            req.Cost,
            req.VendorCenter,
            req.NextServiceDue,
            req.Remarks,
            req.IsActive,
            UserId = CollegeDataScope.Actor(HttpContext)
        }, cancellationToken: ct));

        if (affected == 0) return NotFound(new { success = false, message = "Maintenance record not found." });
        return Ok(new { success = true, message = "Maintenance record updated." });
    }

    [HttpDelete("maintenances/{maintenanceId:long:min(1)}")]
    public async Task<IActionResult> DeleteMaintenance(long maintenanceId, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(cid, ct);
        var affected = await db.ExecuteAsync(new CommandDefinition(
            "UPDATE transport_vehicle_maintenances SET deleted_at = NOW(), updated_by = @UserId WHERE maintenance_id = @MaintenanceId AND college_id = @CollegeId AND deleted_at IS NULL",
            new { MaintenanceId = maintenanceId, CollegeId = cid, UserId = CollegeDataScope.Actor(HttpContext) }, cancellationToken: ct));
        if (affected == 0) return NotFound(new { success = false, message = "Maintenance record not found." });
        return Ok(new { success = true, message = "Maintenance record deleted." });
    }

    // -------------------------------------------------------------------------
    // Phase 3: Staff / Driver / Attendant My Duty Portal
    // -------------------------------------------------------------------------
    [HttpGet("staff/my-duty")]
    public async Task<IActionResult> GetStaffMyDuty(CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var userId = CollegeDataScope.Actor(HttpContext);
        if (userId <= 0)
            return Unauthorized(new { success = false, message = "Signed-in user context is required." });

        await using var db = await OpenScopedAsync(cid, ct);

        var facultyId = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
            "SELECT faculty_id FROM faculty WHERE user_id = @UserId AND college_id = @CollegeId AND deleted_at IS NULL LIMIT 1",
            new { UserId = userId, CollegeId = cid }, cancellationToken: ct));

        var driver = await db.QueryFirstOrDefaultAsync<TransportDriverDto>(new CommandDefinition("""
            SELECT driver_id AS DriverId, campus_id AS CampusId, staff_id AS StaffId, user_id AS UserId,
                   employee_id AS EmployeeId, driver_name AS DriverName, license_no AS LicenseNo,
                   license_expiry AS LicenseExpiry, mobile_no AS MobileNo, alternate_mobile_no AS AlternateMobileNo,
                   email AS Email, address AS Address, experience_years AS ExperienceYears,
                   blood_group AS BloodGroup, emergency_contact_name AS EmergencyContactName,
                   emergency_contact_number AS EmergencyContactNumber, assigned_vehicle_id AS AssignedVehicleId,
                   is_active AS IsActive
            FROM transport_drivers
            WHERE college_id = @CollegeId AND deleted_at IS NULL
              AND (user_id = @UserId OR (@FacultyId IS NOT NULL AND staff_id = @FacultyId))
            LIMIT 1
            """, new { CollegeId = cid, UserId = userId, FacultyId = facultyId }, cancellationToken: ct));

        var attendant = await db.QueryFirstOrDefaultAsync<TransportAttendantDto>(new CommandDefinition("""
            SELECT attendant_id AS AttendantId, campus_id AS CampusId, staff_id AS StaffId, user_id AS UserId,
                   employee_id AS EmployeeId, attendant_name AS AttendantName, mobile_no AS MobileNo,
                   email AS Email, address AS Address, is_active AS IsActive
            FROM transport_attendants
            WHERE college_id = @CollegeId AND deleted_at IS NULL
              AND (user_id = @UserId OR (@FacultyId IS NOT NULL AND staff_id = @FacultyId))
            LIMIT 1
            """, new { CollegeId = cid, UserId = userId, FacultyId = facultyId }, cancellationToken: ct));

        if (driver == null && attendant == null)
        {
            return Ok(new { success = true, data = new StaffTransportDutyDto { IsTransportStaff = false } });
        }

        var assignments = (await db.QueryAsync<TransportVehicleAssignmentDto>(new CommandDefinition("""
            SELECT va.assignment_id AS AssignmentId, va.campus_id AS CampusId,
                   va.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber, v.vehicle_name AS VehicleName, v.capacity AS Capacity,
                   va.route_id AS RouteId, r.route_number AS RouteNumber, r.route_name AS RouteName,
                   va.driver_id AS DriverId, d.driver_name AS DriverName, d.mobile_no AS DriverMobile,
                   va.attendant_id AS AttendantId, a.attendant_name AS AttendantName,
                   va.effective_from AS EffectiveFrom, va.effective_to AS EffectiveTo,
                   va.remarks AS Remarks, va.is_active AS IsActive,
                   (SELECT COUNT(*) FROM student_transport_assignments sta
                    WHERE sta.vehicle_assignment_id = va.assignment_id AND sta.is_active = 1 AND sta.deleted_at IS NULL) AS OccupiedSeats
            FROM transport_vehicle_assignments va
            JOIN transport_vehicles v ON v.vehicle_id = va.vehicle_id
            JOIN transport_routes r ON r.route_id = va.route_id
            JOIN transport_drivers d ON d.driver_id = va.driver_id
            LEFT JOIN transport_attendants a ON a.attendant_id = va.attendant_id
            WHERE va.college_id = @CollegeId AND va.is_active = 1 AND va.deleted_at IS NULL
              AND ((@DriverId IS NOT NULL AND va.driver_id = @DriverId)
                OR (@AttendantId IS NOT NULL AND va.attendant_id = @AttendantId))
            ORDER BY va.assignment_id DESC
            """, new { CollegeId = cid, DriverId = driver?.DriverId, AttendantId = attendant?.AttendantId }, cancellationToken: ct))).ToList();

        var routeIds = assignments.Select(a => a.RouteId).Distinct().ToArray();
        var pickupPoints = routeIds.Length == 0
            ? new List<TransportPickupPointDto>()
            : (await db.QueryAsync<TransportPickupPointDto>(new CommandDefinition("""
                SELECT p.pickup_point_id AS PickupPointId, p.route_id AS RouteId, r.route_name AS RouteName, r.route_number AS RouteNumber,
                       p.campus_id AS CampusId, p.stop_name AS StopName, p.stop_address AS StopAddress, p.stop_order AS StopOrder,
                       TIME_FORMAT(p.pickup_time, '%H:%i') AS PickupTime, TIME_FORMAT(p.drop_time, '%H:%i') AS DropTime,
                       p.distance_from_college AS DistanceFromCollege, p.monthly_fee AS MonthlyFee, p.is_active AS IsActive
                FROM transport_pickup_points p
                JOIN transport_routes r ON r.route_id = p.route_id
                WHERE p.college_id = @CollegeId AND p.deleted_at IS NULL AND p.route_id IN @RouteIds
                ORDER BY p.route_id, p.stop_order
                """, new { CollegeId = cid, RouteIds = routeIds }, cancellationToken: ct))).ToList();

        var trips = (await db.QueryAsync<TransportTripDto>(new CommandDefinition("""
            SELECT t.trip_id AS TripId, t.campus_id AS CampusId, t.assignment_id AS AssignmentId,
                   t.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber,
                   t.route_id AS RouteId, r.route_number AS RouteNumber, r.route_name AS RouteName,
                   t.driver_id AS DriverId, d.driver_name AS DriverName,
                   t.attendant_id AS AttendantId, a.attendant_name AS AttendantName,
                   t.trip_type AS TripType, t.trip_date AS TripDate,
                   t.start_time AS StartTime, t.end_time AS EndTime,
                   t.students_present AS StudentsPresent, t.status AS Status
            FROM transport_trips t
            JOIN transport_vehicles v ON v.vehicle_id = t.vehicle_id
            JOIN transport_routes r ON r.route_id = t.route_id
            JOIN transport_drivers d ON d.driver_id = t.driver_id
            LEFT JOIN transport_attendants a ON a.attendant_id = t.attendant_id
            WHERE t.college_id = @CollegeId AND t.deleted_at IS NULL
              AND ((@DriverId IS NOT NULL AND t.driver_id = @DriverId)
                OR (@AttendantId IS NOT NULL AND t.attendant_id = @AttendantId))
            ORDER BY t.trip_date DESC, t.trip_id DESC
            LIMIT 30
            """, new { CollegeId = cid, DriverId = driver?.DriverId, AttendantId = attendant?.AttendantId }, cancellationToken: ct))).ToList();

        return Ok(new
        {
            success = true,
            data = new StaffTransportDutyDto
            {
                IsTransportStaff = true,
                DutyRole = driver != null && attendant != null ? "Driver & Attendant" : driver != null ? "Driver" : "Attendant",
                DriverProfile = driver,
                AttendantProfile = attendant,
                Assignments = assignments,
                PickupPoints = pickupPoints,
                Trips = trips
            }
        });
    }

    // -------------------------------------------------------------------------
    // Phase 3B: Live GPS Tracking & SignalR Real-Time Notifications
    // -------------------------------------------------------------------------
    [HttpPost("gps/ping")]
    public async Task<IActionResult> PostGpsPing([FromBody] TransportGpsPingRequest req, [FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        if (req.VehicleId <= 0)
            return BadRequest(new { success = false, message = "VehicleId is required." });

        await using var db = await OpenScopedAsync(cid, ct);
        var pingId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO transport_gps_logs (college_id, vehicle_id, trip_id, latitude, longitude, speed_kmh, location_label, recorded_by)
            VALUES (@CollegeId, @VehicleId, @TripId, @Latitude, @Longitude, @SpeedKmh, @LocationLabel, @Actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = cid,
            req.VehicleId,
            req.TripId,
            req.Latitude,
            req.Longitude,
            req.SpeedKmh,
            LocationLabel = string.IsNullOrWhiteSpace(req.LocationLabel) ? "Live GPS Ping" : req.LocationLabel.Trim(),
            Actor = CollegeDataScope.Actor(HttpContext)
        }, cancellationToken: ct));

        var payload = await db.QueryFirstOrDefaultAsync<TransportGpsDto>(new CommandDefinition("""
            SELECT g.gps_log_id AS GpsLogId, g.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber, v.gps_device_id AS GpsDeviceId,
                   g.trip_id AS TripId, r.route_number AS RouteNumber, r.route_name AS RouteName, d.driver_name AS DriverName,
                   g.latitude AS Latitude, g.longitude AS Longitude, g.speed_kmh AS SpeedKmh,
                   g.location_label AS LocationLabel, g.recorded_at AS RecordedAt
            FROM transport_gps_logs g
            JOIN transport_vehicles v ON v.vehicle_id = g.vehicle_id
            LEFT JOIN transport_trips t ON t.trip_id = g.trip_id
            LEFT JOIN transport_routes r ON r.route_id = t.route_id
            LEFT JOIN transport_drivers d ON d.driver_id = t.driver_id
            WHERE g.gps_log_id = @PingId
            """, new { PingId = pingId }, cancellationToken: ct));

        if (payload != null)
        {
            await transportHub.Clients.Group($"transport-college-{cid}").SendAsync("TransportLocationUpdated", payload, ct);
            if (req.TripId is > 0)
                await transportHub.Clients.Group($"transport-trip-{req.TripId.Value}").SendAsync("TransportLocationUpdated", payload, ct);
        }

        return Ok(new { success = true, data = payload });
    }

    [HttpGet("gps/live")]
    public async Task<IActionResult> GetLiveGps([FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(cid, ct);
        var rows = await db.QueryAsync<TransportGpsDto>(new CommandDefinition("""
            SELECT g.gps_log_id AS GpsLogId, g.vehicle_id AS VehicleId, v.vehicle_number AS VehicleNumber, v.gps_device_id AS GpsDeviceId,
                   g.trip_id AS TripId, r.route_number AS RouteNumber, r.route_name AS RouteName, d.driver_name AS DriverName,
                   g.latitude AS Latitude, g.longitude AS Longitude, g.speed_kmh AS SpeedKmh,
                   g.location_label AS LocationLabel, g.recorded_at AS RecordedAt
            FROM transport_gps_logs g
            JOIN (
                SELECT vehicle_id, MAX(gps_log_id) AS max_id
                FROM transport_gps_logs
                WHERE college_id = @CollegeId
                GROUP BY vehicle_id
            ) latest ON latest.max_id = g.gps_log_id
            JOIN transport_vehicles v ON v.vehicle_id = g.vehicle_id
            LEFT JOIN transport_trips t ON t.trip_id = g.trip_id
            LEFT JOIN transport_routes r ON r.route_id = t.route_id
            LEFT JOIN transport_drivers d ON d.driver_id = t.driver_id
            WHERE g.college_id = @CollegeId
            ORDER BY g.recorded_at DESC
            """, new { CollegeId = cid }, cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }

    [HttpGet("notifications")]
    public async Task<IActionResult> GetNotifications([FromQuery] long? collegeId, CancellationToken ct)
    {
        var cid = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        await using var db = await OpenScopedAsync(cid, ct);
        var rows = await db.QueryAsync<TransportNotificationDto>(new CommandDefinition("""
            SELECT notification_id AS NotificationId, student_id AS StudentId, trip_id AS TripId,
                   title AS Title, message AS Message, event_type AS EventType, is_read AS IsRead, created_at AS CreatedAt
            FROM transport_notifications
            WHERE college_id = @CollegeId
            ORDER BY notification_id DESC
            LIMIT 30
            """, new { CollegeId = cid }, cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }
}
