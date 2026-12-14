using BTech.DTOs.Rooms;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services.Implementations;

public sealed class RoomManagementService : IRoomManagementService
{
    private readonly IRoomManagementRepository _repository;
    private readonly ILogger<RoomManagementService> _logger;

    private static readonly string[] RoomTypes = ["Lecture Hall","Classroom","Computer Lab","Electronics Lab","Mechanical Workshop","Physics / Chemistry Lab","Seminar Hall","Tutorial Room","Auditorium","Drawing Hall"];
    private static readonly string[] BuildingBlocks = ["Main Academic Block","Science & Technology Block","Engineering Block A","Engineering Block B","Central Administration Block","R&D Innovation Hub","Workshop Complex"];
    private static readonly string[] Floors = ["Ground Floor","1st Floor","2nd Floor","3rd Floor","4th Floor","5th Floor"];
    private static readonly string[] Facilities = ["Projector & Screen","Smart Digital Board","Air Conditioned (AC)","High-Speed Wi-Fi","Audio & Microphone System","LAN Network Ports","Computer Workstations","Power Backup / UPS","CCTV Surveillance"];
    private static readonly string[] Statuses = ["Available","Allocated","Maintenance","Inactive"];

    public RoomManagementService(IRoomManagementRepository repository, ILogger<RoomManagementService> logger)
    {
        _repository = repository;
        _logger = logger;
    }

    public Task<List<RoomDirectoryDto>> GetRoomsAsync(long collegeId, string? search, string? roomType, string? buildingBlock, string? status)
    {
        EnsureCollege(collegeId);
        return _repository.GetRoomsAsync(collegeId, Clean(search), Clean(roomType), Clean(buildingBlock), NormalizeOptionalStatus(status));
    }

    public async Task<RoomDirectoryDto> GetRoomAsync(long classroomId, long collegeId)
    {
        EnsureCollege(collegeId);
        if (classroomId <= 0) throw new ArgumentException("A valid room id is required.");
        return await _repository.GetRoomAsync(classroomId, collegeId) ?? throw new KeyNotFoundException("Room not found.");
    }

    public async Task<RoomDirectoryDto> CreateRoomAsync(long collegeId, SaveRoomRequest request, long? actorUserId)
    {
        EnsureCollege(collegeId);
        await NormalizeAndValidateAsync(request, collegeId, null);
        var normalizedStatus = NormalizeStatus(request.Status, request.AssignedSectionId);
        if (request.AssignedSectionId.HasValue && normalizedStatus is "MAINTENANCE" or "INACTIVE")
        {
            var studentCount = await _repository.CountActiveStudentsAsync(request.AssignedSectionId.Value);
            if (studentCount > 0)
                throw new InvalidOperationException($"Cannot create an assigned room with status {ToDisplay(normalizedStatus)} while the selected section has {studentCount} active enrolled student(s). Deallocate or choose Available/Allocated status.");
        }
        var id = await _repository.CreateRoomAsync(collegeId, request, normalizedStatus, actorUserId);
        _logger.LogInformation("Room management create completed. ClassroomId={ClassroomId}, CollegeId={CollegeId}, ActorUserId={ActorUserId}", id, collegeId, actorUserId);
        return await GetRoomAsync(id, collegeId);
    }

    public async Task<RoomDirectoryDto> UpdateRoomAsync(long classroomId, long collegeId, SaveRoomRequest request, long? actorUserId)
    {
        var existing = await GetRoomAsync(classroomId, collegeId);
        if (existing.AssignedSectionId.HasValue && IsLaboratory(request.RoomType))
            throw new InvalidOperationException("Clear the existing dedicated assignment before editing or converting this laboratory.");
        if (existing.LabSections.Count > 0 && !IsLaboratory(request.RoomType))
            throw new InvalidOperationException("Clear laboratory section allocations before changing the room type.");
        if (existing.LabSections.Count > 0 && request.Capacity < existing.Capacity)
            throw new InvalidOperationException("Clear laboratory section allocations before reducing capacity, then reallocate eligible sections.");
        await NormalizeAndValidateAsync(request, collegeId, classroomId);
        var normalizedStatus = NormalizeStatus(request.Status, request.AssignedSectionId);
        if (request.AssignedSectionId.HasValue && normalizedStatus is "MAINTENANCE" or "INACTIVE")
        {
            var studentCount = await _repository.CountActiveStudentsAsync(request.AssignedSectionId.Value);
            if (studentCount > 0)
                throw new InvalidOperationException($"Cannot set room to {ToDisplay(normalizedStatus)} while section {existing.AssignedSection} has {studentCount} active enrolled student(s). Deallocate or transfer the section first.");
        }
        if (!await _repository.UpdateRoomAsync(classroomId, collegeId, request, normalizedStatus, actorUserId))
            throw new KeyNotFoundException("Room not found.");
        _logger.LogInformation("Room management update completed. ClassroomId={ClassroomId}, CollegeId={CollegeId}, ActorUserId={ActorUserId}", classroomId, collegeId, actorUserId);
        return await GetRoomAsync(classroomId, collegeId);
    }

    public async Task DeleteRoomAsync(long classroomId, long collegeId, long? actorUserId)
    {
        var room = await GetRoomAsync(classroomId, collegeId);
        if (room.LabSections.Count > 0)
            throw new InvalidOperationException("Clear laboratory section allocations before deleting the room.");
        if (room.AssignedSectionId.HasValue)
            throw new InvalidOperationException($"Deletion blocked: room '{room.RoomName}' is currently allocated to section '{room.AssignedSection}'. Deallocate or transfer the section first.");
        if (!await _repository.SoftDeleteRoomAsync(classroomId, collegeId, actorUserId))
            throw new KeyNotFoundException("Room not found.");
        _logger.LogInformation("Room deleted. ClassroomId={ClassroomId}, CollegeId={CollegeId}, ActorUserId={ActorUserId}", classroomId, collegeId, actorUserId);
    }

    public async Task<RoomDirectoryDto> AllocateRoomAsync(long classroomId, long collegeId, long sectionId, long? actorUserId)
    {
        var selectedRoom = await GetRoomAsync(classroomId, collegeId);
        if (IsLaboratory(selectedRoom.RoomType))
            throw new ArgumentException("Laboratories use timetable subject/section mappings, not dedicated classroom allocation.");
        if (sectionId <= 0) throw new ArgumentException("A valid section id is required.");
        if (!await _repository.SectionExistsAndActiveAsync(sectionId, collegeId)) throw new ArgumentException("The selected section does not exist or is inactive.");
        var conflict = await _repository.GetRoomByAllocatedSectionAsync(sectionId, collegeId, classroomId);
        if (conflict != null) throw new InvalidOperationException($"Section is already allocated to room {conflict.RoomNumber} ({conflict.RoomName}). A section can only have one assigned classroom.");
        var studentCount = await _repository.CountActiveStudentsAsync(sectionId);
        var room = selectedRoom;
        if (room.Capacity < studentCount)
            throw new InvalidOperationException($"Room capacity ({room.Capacity}) is lower than the section's active student count ({studentCount}). Choose a larger room.");
        await _repository.AllocateRoomAsync(classroomId, collegeId, sectionId, actorUserId);
        return await GetRoomAsync(classroomId, collegeId);
    }

    public async Task<List<LabSubjectMappingDto>> GetLabSubjectsAsync(long classroomId, long collegeId)
    {
        var room = await GetRoomAsync(classroomId, collegeId);
        if (!IsLaboratory(room.RoomType)) throw new ArgumentException("Subject mappings are only available for laboratories and seminar halls.");
        return await _repository.GetLabSubjectsAsync(classroomId, collegeId);
    }

    public async Task SaveLabSubjectsAsync(long classroomId, long collegeId, IReadOnlyList<LabSubjectMappingDto> mappings, long? actorUserId)
    {
        var room = await GetRoomAsync(classroomId, collegeId);
        if (!IsLaboratory(room.RoomType)) throw new ArgumentException("Subject mappings are only available for laboratories and seminar halls.");
        if (mappings.Count > 2000 || mappings.Any(x => x is null || x.SectionId <= 0 || x.SubjectId <= 0) || mappings.Select(x => (x.SectionId, x.SubjectId)).Distinct().Count() != mappings.Count)
            throw new ArgumentException("Provide up to 2000 distinct valid section and subject pairs.");
        await _repository.SaveLabSubjectsAsync(classroomId, collegeId, mappings, actorUserId);
    }

    public async Task<RoomDirectoryDto> SaveLabSectionsAsync(long classroomId, long collegeId, IReadOnlyList<long> sectionIds, long? actorUserId)
    {
        var room = await GetRoomAsync(classroomId, collegeId);
        if (!IsLaboratory(room.RoomType)) throw new ArgumentException("Multiple section allocation is only available for laboratories, workshops, drawing halls and seminar halls.");
        if (sectionIds.Count > 500 || sectionIds.Any(id => id <= 0) || sectionIds.Distinct().Count() != sectionIds.Count)
            throw new ArgumentException("Select up to 500 distinct valid section IDs.");
        await _repository.SaveLabSectionsAsync(classroomId, collegeId, sectionIds, actorUserId);
        return await GetRoomAsync(classroomId, collegeId);
    }

    public async Task<RoomDirectoryDto> DeallocateRoomAsync(long classroomId, long collegeId, long? actorUserId)
    {
        var room = await GetRoomAsync(classroomId, collegeId);
        if (IsLaboratory(room.RoomType)) return await SaveLabSectionsAsync(classroomId, collegeId, [], actorUserId);
        await _repository.DeallocateRoomAsync(classroomId, collegeId, actorUserId);
        return await GetRoomAsync(classroomId, collegeId);
    }

    public RoomOptionsDto GetOptions() => new()
    {
        RoomTypes = RoomTypes,
        BuildingBlocks = BuildingBlocks,
        Floors = Floors,
        Facilities = Facilities,
        Statuses = Statuses
    };

    private async Task NormalizeAndValidateAsync(SaveRoomRequest request, long collegeId, long? classroomId)
    {
        request.RoomNumber = request.RoomNumber?.Trim().ToUpperInvariant() ?? string.Empty;
        request.RoomName = request.RoomName?.Trim() ?? string.Empty;
        request.BuildingBlock = request.BuildingBlock?.Trim() ?? string.Empty;
        request.Floor = request.Floor?.Trim() ?? string.Empty;
        request.RoomType = request.RoomType?.Trim() ?? string.Empty;
        request.Department = string.IsNullOrWhiteSpace(request.Department) ? "General / Shared" : request.Department.Trim();
        request.Description = Clean(request.Description);
        request.Facilities ??= [];
        request.Facilities = request.Facilities.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        if (string.IsNullOrWhiteSpace(request.RoomNumber)) throw new ArgumentException("Room code / number is required.");
        if (string.IsNullOrWhiteSpace(request.RoomName)) throw new ArgumentException("Room display name is required.");
        if (string.IsNullOrWhiteSpace(request.BuildingBlock)) throw new ArgumentException("Building block is required.");
        if (string.IsNullOrWhiteSpace(request.Floor)) throw new ArgumentException("Floor is required.");
        if (string.IsNullOrWhiteSpace(request.RoomType)) throw new ArgumentException("Room type is required.");
        if (request.Capacity <= 0) throw new ArgumentException("Seating capacity must be greater than zero.");
        if (await _repository.RoomCodeExistsAsync(collegeId, request.RoomNumber, classroomId))
            throw new InvalidOperationException("A room with this code / number already exists.");
        _ = NormalizeStatus(request.Status, request.AssignedSectionId);
        if (request.AssignedSectionId.HasValue && IsLaboratory(request.RoomType))
            throw new ArgumentException("Laboratories must not be assigned as dedicated classrooms. Configure timetable lab mappings instead.");
        if (request.AssignedSectionId.HasValue)
        {
            if (!await _repository.SectionExistsAndActiveAsync(request.AssignedSectionId.Value, collegeId))
                throw new ArgumentException("The selected section does not exist or is inactive.");
            var assignedStudents = await _repository.CountActiveStudentsAsync(request.AssignedSectionId.Value);
            if (request.Capacity < assignedStudents)
                throw new InvalidOperationException($"Room capacity ({request.Capacity}) cannot be lower than the selected section's active student count ({assignedStudents}).");
        }
    }

    private static bool IsLaboratory(string roomType) =>
        System.Text.RegularExpressions.Regex.IsMatch(roomType ?? string.Empty, "lab|workshop|drawing|seminar\\s*hall", System.Text.RegularExpressions.RegexOptions.IgnoreCase);

    private static string NormalizeStatus(string? status, long? assignedSectionId)
    {
        var value = status?.Trim().ToUpperInvariant();
        value = value switch
        {
            "AVAILABLE" => "AVAILABLE",
            "ALLOCATED" => "ALLOCATED",
            "MAINTENANCE" => "MAINTENANCE",
            "INACTIVE" => "INACTIVE",
            _ => throw new ArgumentException("Room status must be Available, Allocated, Maintenance, or Inactive.")
        };
        if (assignedSectionId.HasValue && value == "AVAILABLE") value = "ALLOCATED";
        if (!assignedSectionId.HasValue && value == "ALLOCATED") value = "AVAILABLE";
        return value;
    }

    private static string? NormalizeOptionalStatus(string? status)
    {
        if (string.IsNullOrWhiteSpace(status)) return null;
        return status.Trim().ToUpperInvariant() switch
        {
            "AVAILABLE" => "AVAILABLE",
            "ALLOCATED" => "ALLOCATED",
            "MAINTENANCE" => "MAINTENANCE",
            "INACTIVE" => "INACTIVE",
            _ => throw new ArgumentException("Room status must be Available, Allocated, Maintenance, or Inactive.")
        };
    }

    private static string ToDisplay(string status) => status switch { "MAINTENANCE" => "Maintenance", "INACTIVE" => "Inactive", "ALLOCATED" => "Allocated", _ => "Available" };
    private static void EnsureCollege(long collegeId) { if (collegeId <= 0) throw new ArgumentException("A valid college id is required."); }
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
