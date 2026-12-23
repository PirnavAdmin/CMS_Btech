using Dapper;
using BTech.DTOs.LabAssistant;
using BTech.DTOs.TimetableManagement;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;
using System.Data.Common;
using MySqlConnector;
using System.Text.Json;

namespace BTech.Services.Implementations;

public sealed class LabAssistantService(ILabAssistantRepository repository, ITimetableService timetable) : ILabAssistantService
{
    public Task<LabWorkspaceDto> WorkspaceAsync(long collegeId, long userId, DateTime date, int days, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        Require(date.Year is >= 2000 and <= 9998, "Choose a valid timetable date.");
        var laboratories = await repository.Laboratories(db, scope);
        await EnsureSafetyChecklist(db, scope, laboratories);
        var labNames = laboratories.Select(l => l.Name).Where(n => !string.IsNullOrWhiteSpace(n)).ToArray();
        var labEquipment = await repository.Equipment(db, scope);
        var adminEquipment = await repository.AdminAssignedEquipment(db, scope.CollegeId, scope.UserId, labNames);
        var equipment = labEquipment.Concat(adminEquipment).ToArray();
        var stock = await repository.Stock(db, scope);
        var stockRequests = await repository.StockRequests(db, scope);
        var maintenance = await repository.MaintenanceRequests(db, scope);
        var safety = await repository.SafetyItems(db, scope);
        var safetyHistory = await repository.SafetyHistory(db, scope);
        var sessions = new List<LabSessionDto>();
        var practicals = new List<LabPracticalDto>();
        for (var offset = 0; offset < days; offset++)
        {
            var sessionDate = date.Date.AddDays(offset);
            foreach (var row in await Sessions(scope, sessionDate))
            {
                var session = new LabSessionDto(row.TimetableEntryId, sessionDate.ToString("yyyy-MM-dd"), row.ClassroomId,
                    sessionDate.DayOfWeek.ToString(), $"{row.StartTime:hh\\:mm} - {row.EndTime:hh\\:mm}",
                    row.StartTime, row.EndTime, row.SubjectName, row.SectionName, row.FacultyName,
                    row.ClassroomName, row.SectionCapacity, "Scheduled");
                sessions.Add(session);
                var template = await Template(db, scope, row);
                if (template == null) continue;
                var checkedJson = await repository.CheckedSteps(db, new { scope.CollegeId, row.ClassroomId, row.TimetableEntryId, sessionDate });
                var progress = ReadProgress(checkedJson);
                var checklist = ReadList(template.Checklist);
                practicals.Add(new LabPracticalDto(session.Id, session.Date, session.ClassroomId, session.Subject,
                    session.Batch, session.Faculty, session.Lab, session.Time, session.Students,
                    template.RequiredSystems, ReadList(template.Materials), checklist, progress.Checked,
                    progress.Completed && checklist.All(progress.Checked.Contains) ? "Completed" :
                    checklist.All(progress.Checked.Contains) ? "Ready" :
                    progress.Checked.Length == 0 ? "Preparation Pending" : "In Preparation", progress.Remarks));
            }
        }
        return new LabWorkspaceDto(laboratories, sessions, equipment, stock, stockRequests, maintenance, practicals, safety, safetyHistory);
    }, ct);

    private static async Task EnsureSafetyChecklist(DbConnection db, LabAssistantScope scope, IEnumerable<LaboratoryDto> laboratories)
    {
        var common = new[]
        {
            "Electrical switches and sockets condition", "Electrical wiring condition", "UPS and power connections", "Power distribution board condition",
            "Computer systems working condition", "Monitor and CPU connections", "Power cables condition", "Equipment ventilation", "Equipment overheating",
            "Fire extinguisher availability", "Fire extinguisher expiry date", "Emergency exits accessibility", "First-aid kit availability", "Emergency safety instructions",
            "Laboratory cleanliness", "Air conditioning and ventilation", "Lighting condition", "Floor safety and cleanliness",
            "Safety instructions displayed", "Restricted electrical panel access", "Clear laboratory walkways"
        };
        foreach (var lab in laboratories)
        {
            var name = lab.Name;
            var computerLab = name.Contains("computer", StringComparison.OrdinalIgnoreCase) || name.Contains("programming", StringComparison.OrdinalIgnoreCase);
            var specific = name.Contains("chem", StringComparison.OrdinalIgnoreCase)
                ? new[] { "Chemical storage and container labels", "Personal protective equipment availability", "Fume hood and ventilation condition", "Chemical spill kit availability", "Chemical waste disposal" }
                : name.Contains("physics", StringComparison.OrdinalIgnoreCase)
                    ? new[] { "Experimental apparatus condition", "Moving parts and guards", "Electrical experiment connections", "Secure experimental setup", "Equipment calibration labels" }
                    : name.Contains("electronics", StringComparison.OrdinalIgnoreCase)
                        ? new[] { "Electrical equipment condition", "Circuit connections and insulation", "Bench power supply condition", "Soldering station safety", "Component storage and handling" }
                        : computerLab
                            ? new[] { "Computer systems working condition", "Monitor and CPU connections", "Power cables condition", "Equipment ventilation", "Equipment overheating", "UPS and power connections" }
                            : Array.Empty<string>();
            var applicableCommon = computerLab ? common : common.Where(item => !item.StartsWith("Computer ", StringComparison.OrdinalIgnoreCase)
                && !item.StartsWith("Monitor and CPU", StringComparison.OrdinalIgnoreCase));
            foreach (var item in applicableCommon.Concat(specific).Distinct(StringComparer.OrdinalIgnoreCase))
                await db.ExecuteAsync(new CommandDefinition("""
                    INSERT IGNORE INTO lab_safety_items (college_id, classroom_id, item)
                    SELECT @CollegeId, c.classroom_id, @Item FROM classrooms c
                    WHERE c.classroom_id=@ClassroomId AND c.college_id=@CollegeId AND c.deleted_at IS NULL
                      AND JSON_CONTAINS(@RoomIdsJson, CAST(c.classroom_id AS CHAR))
                    """, new { scope.CollegeId, ClassroomId = lab.Id, Item = item, scope.RoomIdsJson }));
        }
    }
    public Task<LabSavedDto> CreateEquipmentAsync(long collegeId, long userId, EquipmentInput input, CancellationToken ct) =>
    repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        Found(scope.RoomIds.Contains(input.ClassroomId));
        var assetCode = input.AssetCode.Trim().ToUpperInvariant();
        var name = input.Name.Trim();
        var condition = input.Condition.Trim();
        var availability = input.Availability.Trim();
        Require(assetCode.Length is >= 2 and <= 60 && name.Length is >= 2 and <= 160
            && input.Quantity is >= 1 and <= 100000
            && condition is "Good" or "Fair" or "Needs Repair"
            && availability is "Available" or "In Use" or "Unavailable",
            "Enter valid equipment details and choose one of your assigned laboratories.");

        try
        {
            var id = await repository.InsertEquipment(db, new
            {
                scope.CollegeId,
                input.ClassroomId,
                scope.RoomIdsJson,
                AssetCode = assetCode,
                Name = name,
                Brand = input.Brand?.Trim() ?? string.Empty,
                Model = input.Model?.Trim() ?? string.Empty,
                Serial = input.Serial?.Trim() ?? string.Empty,
                input.Quantity,
                Condition = condition,
                Availability = availability,
            });
            Found(id > 0);
            return new LabSavedDto(id, "Created");
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            throw new ContractException(409, "DUPLICATE_ASSET_CODE", "That asset ID is already in use. Enter a unique asset ID.");
        }
    }, ct);

    public Task<LabSavedDto> UpdateEquipmentAsync(long collegeId, long userId, long id, EquipmentInput input, CancellationToken ct) =>
        repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
        {
            Found(scope.RoomIds.Contains(input.ClassroomId));
            var assetCode = input.AssetCode.Trim();
            var name = input.Name.Trim();
            Require(assetCode.Length > 0 && name.Length > 0, "Asset code and equipment name are required.");

            var updated = await repository.UpdateEquipment(db, new
            {
                Id = id,
                scope.CollegeId,
                input.ClassroomId,
                AssetCode = assetCode,
                Name = name,
                Brand = input.Brand?.Trim() ?? "",
                Model = input.Model?.Trim() ?? "",
                Serial = input.Serial?.Trim() ?? "",
                input.Quantity,
                Condition = input.Condition.Trim(),
                Availability = input.Availability.Trim()
            });
            Found(updated > 0);
            return new LabSavedDto(id, "Updated");
        }, ct);

    public Task<LabSavedDto> DeleteEquipmentAsync(long collegeId, long userId, long id, CancellationToken ct) =>
        repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
        {
            var deleted = await db.ExecuteAsync(
                "DELETE FROM lab_equipment WHERE id=@Id AND college_id=@CollegeId AND classroom_id IN @RoomIds",
                new { Id = id, scope.CollegeId, RoomIds = scope.RoomIds });
            Found(deleted > 0);
            return new LabSavedDto(id, "Deleted");
        }, ct);
    public Task<LabUsageDto> StockUseAsync(long collegeId, long userId, long id, QuantityInput input, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        await using var tx = await db.BeginTransactionAsync(ct);
        var args = new { id, input.Quantity, scope.CollegeId, scope.RoomIdsJson, scope.UserId };
        var updated = await repository.DecrementStock(db, args, tx);
        if (updated == 0) throw new ContractException(409, "STOCK_UNAVAILABLE", "The item is unavailable or has insufficient stock.");
        var usageId = await repository.InsertUsage(db, args, tx);
        await tx.CommitAsync(ct);
        return new LabUsageDto(usageId);
    }, ct);

    public Task<LabSavedDto> StockRequestAsync(long collegeId, long userId, long id, StockRequestInput input, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        var reason = input.Reason.Trim();
        Require(reason.Length >= 5, "Enter a reason of at least five characters.");
        var inserted = await repository.InsertStockRequest(db, new { id, input.Quantity, reason, scope.CollegeId, scope.RoomIdsJson, scope.UserId });
        Found(inserted > 0);
        return new LabSavedDto(inserted, "Pending review");
    }, ct);

    public Task<LabSavedDto> MaintenanceAsync(long collegeId, long userId, MaintenanceInput input, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        var description = input.Description.Trim();
        Require(description.Length >= 8 && input.Priority is "Low" or "Medium" or "High" or "Critical",
            "Enter a valid priority and an issue description of at least eight characters.");
        var (imageType, imageData) = await ReadPhoto(input.Photo, ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        var args = new { input.EquipmentId, input.Priority, description, imageType, imageData, scope.CollegeId, scope.RoomIdsJson, scope.UserId };
        var equipment = await repository.LockEquipment(db, args, tx);
        Found(equipment.HasValue);
        var id = await repository.InsertMaintenance(db, args, tx);
        await repository.MarkEquipmentDamaged(db, args, tx);
        await tx.CommitAsync(ct);
        return new LabSavedDto(id, "Pending");
    }, ct);

    public Task<LabChecklistDto> PracticalAsync(long collegeId, long userId, long id, PracticalInput input, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        Require(input.Date.Year is >= 2000 and <= 9998, "Choose a valid session date.");
        var row = (await Sessions(scope, input.Date.Date)).SingleOrDefault(item => item.TimetableEntryId == id);
        Found(row != null);
        var template = await Template(db, scope, row!);
        Found(template != null);
        var allowed = ReadList(template!.Checklist);
        var steps = input.Checked.Distinct(StringComparer.Ordinal).ToArray();
        Require(steps.All(allowed.Contains), "The checklist contains an unknown step.");
        var sessionDate = input.Date.Date;
        var previous = ReadProgress(await repository.CheckedSteps(db,
            new { scope.CollegeId, row!.ClassroomId, row.TimetableEntryId, sessionDate }));
        var allChecked = allowed.All(steps.Contains);
        Require(input.Completed != true || allChecked, "Check every preparation step before marking the session complete.");
        var progress = new PracticalProgress(steps, input.Remarks?.Trim() ?? previous.Remarks,
            allChecked && (input.Completed ?? previous.Completed));
        await repository.SaveProgress(db, new { scope.CollegeId, row.ClassroomId, id, date = sessionDate,
            steps = JsonSerializer.Serialize(progress), scope.UserId });
        return new LabChecklistDto(id, steps);
    }, ct);

    public Task<LabPhoto> MaintenancePhotoAsync(long collegeId, long userId, long id, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        var photo = await repository.MaintenancePhoto(db, new { id, scope.CollegeId, scope.RoomIdsJson });
        Found(photo != null);
        return new LabPhoto(photo!.ContentType, photo.Bytes);
    }, ct);

    public Task<LabSavedDto> InspectionAsync(long collegeId, long userId, InspectionInput input, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        Found(scope.RoomIds.Contains(input.ClassroomId));
        Require(input.Period is "Daily" or "Monthly", "Choose Daily or Monthly inspection.");
        InspectionResult[] results;
        try
        {
            results = JsonSerializer.Deserialize<InspectionResult[]>(input.Results, new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? [];
        }
        catch (JsonException)
        {
            throw new ContractException(400, "INVALID_RESULTS", "Provide valid checklist results.");
        }
        var ids = await repository.SafetyItemIds(db, new { scope.CollegeId, input.ClassroomId });
        Require(results.Length > 0 && results.All(item => item is not null &&
                item.Status is "Pass" or "Attention" or "Critical" or "NotApplicable" && (item.Note?.Length ?? 0) <= 1000)
            && ids.Order().SequenceEqual(results.Select(item => item.ItemId).Order()),
            "Provide one valid result for each laboratory checklist item.");
        var (imageType, imageData) = await ReadPhoto(input.Photo, ct);
        var status = results.Any(item => item.Status == "Critical") ? "Critical issue reported" : "Submitted for supervisor review";
        var id = await repository.InsertInspection(db, new { scope.CollegeId, input.ClassroomId, scope.UserId, input.Period, status,
                results = JsonSerializer.Serialize(results, new JsonSerializerOptions(JsonSerializerDefaults.Web)), imageType, imageData });
        return new LabSavedDto(id, status);
    }, ct);

    public Task<LabInspectionDetailsDto> InspectionDetailsAsync(long collegeId, long userId, long id, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        var record = await repository.InspectionDetails(db, new { id, scope.CollegeId, scope.RoomIdsJson });
        Found(record != null);
        using var results = JsonDocument.Parse(record!.Results);
        return new LabInspectionDetailsDto(record.Id, record.ClassroomId, record.Date, record.InspectorId,
            record.Period, record.Status, record.HasEvidence, results.RootElement.Clone());
    }, ct);

    public Task<LabPhoto> InspectionPhotoAsync(long collegeId, long userId, long id, CancellationToken ct) => repository.WithScopeAsync(collegeId, userId, async (db, scope) =>
    {
        var photo = await repository.InspectionPhoto(db, new { id, scope.CollegeId, scope.RoomIdsJson });
        Found(photo != null);
        return new LabPhoto(photo!.ContentType, photo.Bytes);
    }, ct);

    private async Task<IEnumerable<TimetableViewRowDto>> Sessions(LabAssistantScope scope, DateTime date)
    {
        if (scope.RoomIds.Length == 0) return [];
        var response = await timetable.GetOccurrencesAsync(date, null, null, null, scope.CollegeId, false);
        return response.Classes.Where(row => row.ClassroomId.HasValue && scope.RoomIds.Contains(row.ClassroomId.Value));
    }

    private async Task<PracticalTemplate?> Template(DbConnection db, LabAssistantScope scope, TimetableViewRowDto row)
    {
        var parameters = new { scope.CollegeId, row.ClassroomId, row.SubjectId };
        var template = await repository.PracticalTemplate(db, parameters);
        if (template != null) return template;

        var labName = row.ClassroomName;
        var checklist = new List<string>
        {
            "Confirm the laboratory is open, clean, and ready for the scheduled session",
            "Check required equipment availability and record unavailable items",
            "Verify required software and configuration for the scheduled practical",
            "Prepare session materials and workstations",
            "Record setup issues and preparation remarks"
        };
        if (labName.Contains("computer", StringComparison.OrdinalIgnoreCase) || labName.Contains("programming", StringComparison.OrdinalIgnoreCase))
            checklist.InsertRange(1, ["Check computer and monitor connections", "Verify the required applications start correctly"]);
        else if (labName.Contains("electronics", StringComparison.OrdinalIgnoreCase))
            checklist.InsertRange(1, ["Check bench instruments and power supplies", "Inspect circuit leads and component connections"]);
        else if (labName.Contains("physics", StringComparison.OrdinalIgnoreCase))
            checklist.InsertRange(1, ["Check experimental apparatus and measuring instruments", "Secure the experimental setup"]);
        else if (labName.Contains("chem", StringComparison.OrdinalIgnoreCase))
            checklist.InsertRange(1, ["Prepare the configured practical materials", "Check required personal protective equipment"]);

        await db.ExecuteAsync(new CommandDefinition("""
            INSERT IGNORE INTO lab_practical_templates
                (college_id, classroom_id, subject_id, required_systems, materials, checklist)
            SELECT @CollegeId, c.classroom_id, @SubjectId, 0, @Materials, @Checklist
            FROM classrooms c
            WHERE c.classroom_id=@ClassroomId AND c.college_id=@CollegeId
              AND JSON_CONTAINS(@RoomIdsJson, CAST(c.classroom_id AS CHAR))
            """, new
        {
            scope.CollegeId,
            row.ClassroomId,
            row.SubjectId,
            Materials = "[]",
            Checklist = JsonSerializer.Serialize(checklist),
            scope.RoomIdsJson
        }));
        return await repository.PracticalTemplate(db, parameters);
    }

    private static string[] ReadList(string? json) =>
        json == null ? [] : JsonSerializer.Deserialize<string[]>(json) ?? [];

    private sealed record PracticalProgress(string[] Checked, string Remarks, bool Completed);

    private static PracticalProgress ReadProgress(string? json)
    {
        if (json == null) return new([], string.Empty, false);
        using var document = JsonDocument.Parse(json);
        return document.RootElement.ValueKind == JsonValueKind.Array
            ? new(ReadList(json), string.Empty, false)
            : document.RootElement.Deserialize<PracticalProgress>() ?? new([], string.Empty, false);
    }

    private static async Task<(string? Type, byte[]? Data)> ReadPhoto(IFormFile? photo, CancellationToken ct)
    {
        if (photo == null) return (null, null);
        Require(photo.Length is > 0 and <= LabAssistantUploadLimits.PhotoBytes, "Upload a JPEG or PNG of up to 2 MB.");
        using var stream = new MemoryStream();
        await photo.CopyToAsync(stream, ct);
        var bytes = stream.ToArray();
        if (bytes.AsSpan().StartsWith(new byte[] { 0xff, 0xd8, 0xff })) return ("image/jpeg", bytes);
        if (bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })) return ("image/png", bytes);
        throw new ContractException(400, "INVALID_PHOTO", "Upload a JPEG or PNG image.");
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new ContractException(400, "INVALID_LAB_REQUEST", message);
    }

    private static void Found(bool condition)
    {
        if (!condition) throw new ContractException(404, "LAB_RECORD_NOT_FOUND", "The assigned laboratory record was not found.");
    }
}
