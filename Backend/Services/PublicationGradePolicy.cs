using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace BTech.Services;

internal static class PublicationGradePolicy
{
    internal sealed record Band(string Code, decimal Minimum, decimal Maximum, decimal Points, bool IsPass)
    {
        internal decimal InclusiveMaximum => Maximum == 100m ? 100m : Maximum - 0.01m;

        internal string Version => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
            FormattableString.Invariant(
                $"{Minimum:0.00}|{Maximum:0.00}|{Points:0.00}|{(IsPass ? 1 : 0)}"))));
    }

    internal static long ReadAcademicYear(JsonElement policy)
    {
        if (policy.ValueKind != JsonValueKind.Object ||
            !policy.TryGetProperty("academicYearId", out var year) ||
            !long.TryParse(year.ToString(), NumberStyles.None, CultureInfo.InvariantCulture, out var yearId) ||
            yearId <= 0)
            throw new ArgumentException("Select a valid academic year.");

        return yearId;
    }

    internal static IReadOnlyList<Band> ReadBands(JsonElement policy)
    {
        if (policy.ValueKind != JsonValueKind.Object ||
            !policy.TryGetProperty("bands", out var bands) ||
            bands.ValueKind != JsonValueKind.Array || bands.GetArrayLength() is < 1 or > 100)
            throw new ArgumentException("Provide 1–100 grade bands.");

        var rules = new List<Band>(bands.GetArrayLength());
        foreach (var band in bands.EnumerateArray())
        {
            if (band.ValueKind != JsonValueKind.Object ||
                !ReadCode(band, out var code) ||
                !ReadDecimal(band, "min", out var minimum) || !ReadDecimal(band, "max", out var maximum) ||
                !ReadDecimal(band, "points", out var points) ||
                minimum < 0 || maximum > 100 || minimum >= maximum || points is < 0 or > 10 ||
                !band.TryGetProperty("pass", out var pass) ||
                pass.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                throw new ArgumentException(
                    "Each band requires a grade code of up to 20 characters, a valid 0–100 range, " +
                    "0–10 grade points, and a Pass or Fail value. Use up to two decimal places.");

            rules.Add(new Band(code, minimum, maximum, points, pass.GetBoolean()));
        }

        var sorted = rules.OrderBy(band => band.Minimum).ToArray();
        if (sorted.Select(band => band.Code).Distinct(StringComparer.Ordinal).Count() != sorted.Length ||
            sorted[0].Minimum != 0 || sorted[^1].Maximum != 100 ||
            sorted.Zip(sorted.Skip(1)).Any(pair => pair.First.Maximum != pair.Second.Minimum))
            throw new ArgumentException("Use unique grade codes and contiguous bands covering 0–100.");

        return sorted;
    }

    private static bool ReadCode(JsonElement band, out string code)
    {
        code = band.TryGetProperty("grade", out var grade) && grade.ValueKind == JsonValueKind.String
            ? grade.GetString()!.Trim().ToUpperInvariant()
            : "";
        return code.Length is > 0 and <= 20;
    }

    private static bool ReadDecimal(JsonElement band, string name, out decimal number)
    {
        number = default;
        return band.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number &&
            value.TryGetDecimal(out number) && decimal.Round(number, 2) == number;
    }
}
