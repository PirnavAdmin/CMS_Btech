using System.Text.Json;
using BTech.Services;
using BTech.Services.Interfaces;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
namespace BTech.Controllers.V1.AdditionalModules;
[ApiController,Authorize,Route("api/v1/results")]
public sealed class ResultsAdditionalController(IConfiguration config,IResultService service) : ControllerBase
{
 [HttpGet("register")]
 public async Task<IActionResult> GetRegister(CancellationToken cancellationToken)
 {
  var collegeId = CollegeDataScope.Resolve(HttpContext, required: true);
  var studentUserId = CollegeDataScope.HasRole(HttpContext, "STUDENT") ? CollegeDataScope.Actor(HttpContext) : (long?)null;
  var factory = HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>();
  await using var connection = factory.CreateConnection();
  var rows = await connection.QueryAsync(new CommandDefinition("""
      WITH result_rows AS (
      SELECT er.student_id AS studentId, e.exam_id AS examId, e.academic_year_id AS academicYearId,
          e.exam_name AS examName, ay.academic_year_name AS academicYearName,
          s.full_name AS studentName, s.student_code AS rollNumber,
          SUM(er.marks_obtained) AS marksObtained, SUM(er.maximum_marks) AS maximumMarks,
          ROUND(SUM(er.marks_obtained) * 100 / NULLIF(SUM(er.maximum_marks), 0), 2) AS percentage,
          CASE
              WHEN MAX(er.result_status = 'WITHHELD') = 1 THEN 'Withheld'
              WHEN MAX(er.result_status = 'PENDING') = 1 THEN 'Pending'
              WHEN MAX(er.result_status IN ('FAIL', 'ABSENT') OR er.is_absent = 1) = 1 THEN 'Failed'
              ELSE 'Passed'
          END AS resultStatus
      FROM exam_results er
      JOIN exam_schedules es ON es.exam_schedule_id = er.exam_schedule_id AND es.deleted_at IS NULL
      JOIN exams e ON e.exam_id = es.exam_id AND e.deleted_at IS NULL
      JOIN students s ON s.student_id = er.student_id AND s.college_id = e.college_id AND s.deleted_at IS NULL
      LEFT JOIN academicyears ay ON ay.academic_year_id = e.academic_year_id AND (ay.college_id IS NULL OR ay.college_id = e.college_id)
      WHERE er.deleted_at IS NULL AND e.college_id = @collegeId
          AND (@studentUserId IS NULL OR s.user_id = @studentUserId)
          AND er.attempt_number = (
              SELECT MAX(latest.attempt_number) FROM exam_results latest
              WHERE latest.student_id = er.student_id AND latest.exam_schedule_id = er.exam_schedule_id
                  AND latest.deleted_at IS NULL
          )
      GROUP BY er.student_id, e.exam_id, e.academic_year_id, e.exam_name, ay.academic_year_name, s.full_name, s.student_code
      HAVING @studentUserId IS NULL OR (SUM(er.published_at IS NULL) = 0 AND SUM(er.result_status IN ('PENDING', 'WITHHELD')) = 0)
      )
      SELECT result_rows.*,
          (SELECT g.grade_code FROM grades g
           WHERE g.college_id = @collegeId AND g.status = 1 AND g.deleted_at IS NULL
               AND result_rows.percentage BETWEEN g.min_percentage AND g.max_percentage
           ORDER BY g.min_percentage DESC, g.grade_id
           LIMIT 1) AS overallGrade
      FROM result_rows
      ORDER BY examId DESC, studentName, studentId
      """, new { collegeId, studentUserId }, cancellationToken: cancellationToken));
  return Ok(new { success = true, data = rows });
 }

 [HttpGet]
 public async Task<IActionResult> GetAll([FromQuery] long? academicYearId,[FromQuery] int page=1,[FromQuery] int pageSize=100,CancellationToken ct=default)
 {
  if(page<1||pageSize<1||pageSize>100)return BadRequest(new{success=false,message="Use page >= 1 and pageSize between 1 and 100."});
  var scope=CollegeDataScope.Resolve(HttpContext);var own=CollegeDataScope.HasRole(HttpContext,"STUDENT")?CollegeDataScope.Actor(HttpContext):(long?)null;
  await using var c=new MySqlConnection(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
  var groups=(await c.QueryAsync(new CommandDefinition("""
   SELECT er.student_id AS studentId,es.exam_id AS examId,e.college_id AS collegeId,e.academic_year_id AS academicYearId,
    e.exam_name AS examName,s.full_name AS studentName,s.student_code AS rollNumber,MAX(er.published_at) AS publishedAt
   FROM exam_results er JOIN exam_schedules es ON es.exam_schedule_id=er.exam_schedule_id
   JOIN exams e ON e.exam_id=es.exam_id JOIN students s ON s.student_id=er.student_id AND s.college_id=e.college_id
   WHERE er.deleted_at IS NULL AND es.deleted_at IS NULL AND e.deleted_at IS NULL AND s.deleted_at IS NULL
    AND (@scope IS NULL OR e.college_id=@scope) AND (@academicYearId IS NULL OR e.academic_year_id=@academicYearId)
    AND (@own IS NULL OR s.user_id=@own)
    AND er.attempt_number=(SELECT MAX(latest.attempt_number) FROM exam_results latest WHERE latest.student_id=er.student_id AND latest.exam_schedule_id=er.exam_schedule_id AND latest.deleted_at IS NULL)
   GROUP BY er.student_id,es.exam_id,e.college_id,e.academic_year_id,e.exam_name,s.full_name,s.student_code
   HAVING SUM(er.published_at IS NULL)=0 AND SUM(er.result_status IN ('PENDING','WITHHELD'))=0
   ORDER BY es.exam_id DESC,er.student_id
   """,new{scope,own,academicYearId},cancellationToken:ct))).AsList();
  var rows=new List<object>();
  foreach(var group in groups.Skip((int)Math.Min((long)(page-1)*pageSize,groups.Count)).Take(pageSize))
  {
   long studentId=group.studentId,examId=group.examId;
   var result=await service.GetAsync(studentId,examId);
   rows.Add(new{id=$"{studentId}:{examId}",studentId,examId,collegeId=(long)group.collegeId,academicYearId=(long)group.academicYearId,
    examName=(string)group.examName,status="Published",publishedAt=group.publishedAt,result.Sgpa,result.Cgpa,result.Percentage,result.OverallGrade,
    records=result.Subjects.Select(subject=>new{studentId,studentName=(string)group.studentName,rollNumber=(string)group.rollNumber,subject.SubjectId,subject.SubjectCode,subject.SubjectName,
     totalMarks=subject.MarksObtained,subject.MaximumMarks,subject.Percentage,subject.Grade,subject.GradePoint,subject.Credits,status=subject.ResultStatus})});
  }
  return Ok(new{success=true,data=rows,page,pageSize,totalCount=groups.Count,totalPages=(int)Math.Ceiling((double)groups.Count/pageSize)});
 }
 [HttpGet("students/{studentId:long}/transcript")]
 public Task<IActionResult> Transcript(long studentId)=>throw CollegeDataScope.NotImplemented("Official transcript generation");
 public sealed record PublishRequest(long ExamId, long? CollegeId);

 [HttpPost("publish")]
 public async Task<IActionResult> Publish([FromBody] PublishRequest body, CancellationToken ct)
 {
  if (CollegeDataScope.HasRole(HttpContext, "STUDENT") ||
      !(CollegeDataScope.IsSuper(HttpContext) || CollegeDataScope.HasRole(HttpContext, "COLLEGE_ADMIN") ||
        CollegeDataScope.HasRole(HttpContext, "PRINCIPAL")))
   throw new ContractException(403, "RESULT_PUBLICATION_FORBIDDEN", "Only authorized administrators can publish examination results.");

  if (body.ExamId <= 0)
   throw new ContractException(400, "INVALID_EXAM", "Select an examination before publishing.");

  var collegeId = CollegeDataScope.Resolve(HttpContext, body.CollegeId, required: true)!.Value;
  var actorId = CollegeDataScope.Actor(HttpContext);
  var factory = HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>();
  var result = await ResultPublication.PublishAsync(factory, body.ExamId, collegeId, actorId, HttpContext.TraceIdentifier, ct);
  return Ok(new
  {
   success = true,
   message = result.PublishedCount == 0 ? "Results are already published." : "Examination results published successfully.",
   data = new { examId = body.ExamId, collegeId, result.PublishedCount, result.StudentCount, result.AlreadyPublishedCount }
  });
 }
 [HttpPost] public Task<IActionResult> Import([FromBody] JsonElement body)=>throw CollegeDataScope.NotImplemented("Result sheet import; use the examination result entry workflow");
 [HttpGet("publication-history")] public Task<IActionResult> PublicationHistory()=>throw CollegeDataScope.NotImplemented("Result publication history");
 [HttpGet("{id:long}")] public Task<IActionResult> GetById(long id)=>throw CollegeDataScope.NotImplemented("Supplemental official-result details; use the student/exam result endpoint");
 [HttpPost("{id:long}/approve")] public Task<IActionResult> Approve(long id)=>throw CollegeDataScope.NotImplemented("Institutional result approval");
 [HttpPost("{id:long}/revoke-publication")] public Task<IActionResult> Revoke(long id)=>throw CollegeDataScope.NotImplemented("Result publication revocation");
}
