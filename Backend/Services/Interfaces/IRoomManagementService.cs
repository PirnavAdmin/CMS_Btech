using BTech.DTOs.Rooms;

namespace BTech.Services.Interfaces;

public interface IRoomManagementService
{
    Task<List<RoomDirectoryDto>> GetRoomsAsync(long collegeId, string? search, string? roomType, string? buildingBlock, string? status);
    Task<List<LabSubjectMappingDto>> GetLabSubjectsAsync(long classroomId, long collegeId);
    Task SaveLabSubjectsAsync(long classroomId, long collegeId, IReadOnlyList<LabSubjectMappingDto> mappings, long? actorUserId);
    Task<RoomDirectoryDto> GetRoomAsync(long classroomId, long collegeId);
    Task<RoomDirectoryDto> CreateRoomAsync(long collegeId, SaveRoomRequest request, long? actorUserId);
    Task<RoomDirectoryDto> UpdateRoomAsync(long classroomId, long collegeId, SaveRoomRequest request, long? actorUserId);
    Task DeleteRoomAsync(long classroomId, long collegeId, long? actorUserId);
    Task<RoomDirectoryDto> AllocateRoomAsync(long classroomId, long collegeId, long sectionId, long? actorUserId);
    Task<RoomDirectoryDto> SaveLabSectionsAsync(long classroomId, long collegeId, IReadOnlyList<long> sectionIds, long? actorUserId);
    Task<RoomDirectoryDto> DeallocateRoomAsync(long classroomId, long collegeId, long? actorUserId);
    RoomOptionsDto GetOptions();
}
