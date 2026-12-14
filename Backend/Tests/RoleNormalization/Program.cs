using BTech.Services;

var facultyRoles = new[]
{
    "FACULTY", "TEACHING_FACULTY", "PROFESSOR", "ASSISTANT_PROFESSOR", "ASST_PROF",
    "ASSOCIATE_PROFESSOR", "ASSOC_PROF", "LECTURER", "LAB_FACULTY",
};

foreach (var role in facultyRoles)
{
    if (CanonicalRoleCode.Normalize(role) != "FACULTY")
        throw new Exception($"{role} was not normalized to FACULTY.");
}

if (CanonicalRoleCode.Normalize("HOD") != "HOD" ||
    CanonicalRoleCode.Normalize("NON_TEACHING") != "NON_TEACHING" ||
    CanonicalRoleCode.Normalize("STUDENT") != "STUDENT")
{
    throw new Exception("Non-faculty role normalization changed unexpectedly.");
}

Console.WriteLine($"PASS: {facultyRoles.Length} faculty role codes normalize consistently.");
