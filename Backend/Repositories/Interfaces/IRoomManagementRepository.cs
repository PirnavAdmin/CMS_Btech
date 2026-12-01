using BTech.DTOs.Rooms;

namespace BTech.Repositories.Interfaces;

public interface IRoomManagementRepository
{
    Task<List<LabSubjectMappingDto>> GetLabSubjectsAsync(long classroomId, long collegeId);
    Task SaveLabSubjectsAsync(long classroomId, long collegeId, IReadOnlyList<LabSubjectMappingDto> mappings, long? actorUserId);
    Task<List<RoomDirectoryDto>> GetRoomsAsync(long collegeId, string? search, string? roomType, string? buildingBlock, string? availabilityStatus);
    Task<RoomDirectoryDto?> GetRoomAsync(long classroomId, long collegeId);
    Task<bool> RoomCodeExistsAsync(long collegeId, string roomNumber, long? excludeClassroomId = null);
    Task<long> CreateRoomAsync(long collegeId, SaveRoomRequest request, string normalizedStatus, long? actorUserId);
    Task<bool> UpdateRoomAsync(long classroomId, long collegeId, SaveRoomRequest request, string normalizedStatus, long? actorUserId);
    Task<bool> SoftDeleteRoomAsync(long classroomId, long collegeId, long? actorUserId);
    Task AllocateRoomAsync(long classroomId, long collegeId, long sectionId, long? actorUserId);
    Task SaveLabSectionsAsync(long classroomId, long collegeId, IReadOnlyList<long> sectionIds, long? actorUserId);
    Task DeallocateRoomAsync(long classroomId, long collegeId, long? actorUserId);
    Task<int> CountActiveStudentsAsync(long sectionId);
    Task<bool> SectionExistsAndActiveAsync(long sectionId, long collegeId);
    Task<RoomDirectoryDto?> GetRoomByAllocatedSectionAsync(long sectionId, long collegeId, long? excludeClassroomId = null);
}
