using System.Globalization;
using System.Text.RegularExpressions;

namespace BTech.Announcements;

public static partial class AnnouncementCircularNumber
{
    public static string MapCategoryCode(string? normalizedCategory) =>
        (normalizedCategory ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "examination" or "exam" => "EXAM",
            "holiday" => "HOL",
            "academic" => "ACAD",
            "events" or "event" => "EVT",
            "important" => "IMP",
            _ => "GEN",
        };

    public static string NormalizeCollegeCode(string? rawCollegeCode, long collegeId)
    {
        var cleaned = CollegeCodeSanitizerRegex().Replace((rawCollegeCode ?? string.Empty).Trim().ToUpperInvariant(), "");
        return string.IsNullOrWhiteSpace(cleaned)
            ? $"COL{collegeId.ToString(CultureInfo.InvariantCulture)}"
            : cleaned[..Math.Min(cleaned.Length, 20)];
    }

    public static string NormalizeAcademicYearCode(string? academicYearName, DateTime fallbackDate)
    {
        var raw = (academicYearName ?? string.Empty).Trim();
        if (!string.IsNullOrWhiteSpace(raw))
        {
            var fourToFour = FourToFourYearRegex().Match(raw);
            if (fourToFour.Success)
            {
                return $"{fourToFour.Groups[1].Value}-{fourToFour.Groups[2].Value[2..]}";
            }

            var fourToTwo = FourToTwoYearRegex().Match(raw);
            if (fourToTwo.Success)
            {
                return $"{fourToTwo.Groups[1].Value}-{fourToTwo.Groups[2].Value}";
            }

            var sanitized = AcademicYearSanitizerRegex().Replace(raw.ToUpperInvariant(), "");
            if (!string.IsNullOrWhiteSpace(sanitized))
            {
                return sanitized[..Math.Min(sanitized.Length, 20)];
            }
        }

        var startYear = fallbackDate.Month >= 4 ? fallbackDate.Year : fallbackDate.Year - 1;
        var endYearShort = (startYear + 1) % 100;
        return $"{startYear.ToString(CultureInfo.InvariantCulture)}-{endYearShort:D2}";
    }

    public static string Format(string collegeCode, string categoryCode, string academicYearCode, int sequence)
    {
        var safeSeq = Math.Max(1, sequence);
        return $"{collegeCode}/{categoryCode}/{academicYearCode}/{safeSeq:D3}";
    }

    [GeneratedRegex(@"[^A-Z0-9\-_]")]
    private static partial Regex CollegeCodeSanitizerRegex();

    [GeneratedRegex(@"^(\d{4})\s*[-/]\s*(\d{4})$")]
    private static partial Regex FourToFourYearRegex();

    [GeneratedRegex(@"^(\d{4})\s*[-/]\s*(\d{2})$")]
    private static partial Regex FourToTwoYearRegex();

    [GeneratedRegex(@"[^A-Z0-9\-]")]
    private static partial Regex AcademicYearSanitizerRegex();
}
