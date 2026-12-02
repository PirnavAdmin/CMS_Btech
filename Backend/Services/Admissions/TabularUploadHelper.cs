using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ClosedXML.Excel;

namespace BTech.Services.Admissions;

public sealed class TabularParsedRow
{
    public int RowNumber { get; init; }
    public Dictionary<string, string> Values { get; init; } = new(StringComparer.OrdinalIgnoreCase);
}

public static class TabularUploadHelper
{
    public static string NormalizeHeader(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        return Regex.Replace(raw.Trim().ToLowerInvariant(), @"[^a-z0-9]+", "");
    }

    public static string DetectFormat(string fileName)
    {
        var ext = Path.GetExtension(fileName ?? string.Empty).Trim().ToLowerInvariant();
        return ext switch
        {
            ".csv" => "CSV",
            ".xlsx" => "XLSX",
            _ => throw new ContractException(400, "UNSUPPORTED_FILE_FORMAT", "Only .csv and .xlsx files are supported.")
        };
    }

    public static async Task<(string Format, List<TabularParsedRow> Rows)> ParseFileAsync(IFormFile file, CancellationToken ct = default)
    {
        if (file == null || file.Length == 0)
            throw new ContractException(400, "EMPTY_FILE", "Select a non-empty .csv or .xlsx file.");
        if (file.Length > 10 * 1024 * 1024)
            throw new ContractException(400, "FILE_TOO_LARGE", "Uploaded file must not exceed 10 MB.");

        var format = DetectFormat(file.FileName);
        await using var stream = file.OpenReadStream();
        if (format == "CSV")
        {
            using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
            var text = await reader.ReadToEndAsync(ct);
            return (format, ParseCsv(text));
        }

        using var ms = new MemoryStream();
        await stream.CopyToAsync(ms, ct);
        ms.Position = 0;
        return (format, ParseXlsx(ms));
    }

    private static List<TabularParsedRow> ParseCsv(string text)
    {
        var table = new List<List<string>>();
        var currentRow = new List<string>();
        var currentField = new StringBuilder();
        var inQuotes = false;

        for (var i = 0; i < text.Length; i++)
        {
            var ch = text[i];
            if (inQuotes)
            {
                if (ch == '"')
                {
                    if (i + 1 < text.Length && text[i + 1] == '"')
                    {
                        currentField.Append('"');
                        i++;
                    }
                    else
                    {
                        inQuotes = false;
                    }
                }
                else
                {
                    currentField.Append(ch);
                }
            }
            else
            {
                if (ch == '"')
                {
                    inQuotes = true;
                }
                else if (ch == ',')
                {
                    currentRow.Add(currentField.ToString().Trim());
                    currentField.Clear();
                }
                else if (ch == '\r' || ch == '\n')
                {
                    if (ch == '\r' && i + 1 < text.Length && text[i + 1] == '\n') i++;
                    currentRow.Add(currentField.ToString().Trim());
                    currentField.Clear();
                    if (currentRow.Any(cell => !string.IsNullOrWhiteSpace(cell)))
                        table.Add(currentRow);
                    currentRow = new List<string>();
                }
                else
                {
                    currentField.Append(ch);
                }
            }
        }

        currentRow.Add(currentField.ToString().Trim());
        if (currentRow.Any(cell => !string.IsNullOrWhiteSpace(cell)))
            table.Add(currentRow);

        return MapHeaderRows(table);
    }

    private static List<TabularParsedRow> ParseXlsx(Stream stream)
    {
        XLWorkbook workbook;
        try
        {
            workbook = new XLWorkbook(stream);
        }
        catch (Exception ex) when (ex is FileFormatException or InvalidDataException or ArgumentException or FormatException)
        {
            throw new ContractException(400, "INVALID_XLSX_FILE", "The uploaded .xlsx file could not be read. Re-save it as a valid Excel (.xlsx) workbook and try again.");
        }

        using (workbook)
        {
            var worksheet = workbook.Worksheets.FirstOrDefault(w =>
                    w.Name.Equals("Fee Reimbursement", StringComparison.OrdinalIgnoreCase) ||
                    w.Name.Equals("Admission Import", StringComparison.OrdinalIgnoreCase))
                ?? workbook.Worksheets.FirstOrDefault(w =>
                    w.RangeUsed() != null &&
                    !w.Name.Equals("Instructions", StringComparison.OrdinalIgnoreCase) &&
                    !w.Name.Equals("Configured Reference", StringComparison.OrdinalIgnoreCase))
                ?? workbook.Worksheets.FirstOrDefault()
                ?? throw new ContractException(400, "INVALID_WORKBOOK", "The Excel workbook does not contain any worksheets.");

            var usedRange = worksheet.RangeUsed();
            if (usedRange == null)
                return new List<TabularParsedRow>();

            var firstRow = usedRange.FirstRow().RowNumber();
            var lastRow = usedRange.LastRow().RowNumber();
            var firstCol = usedRange.FirstColumn().ColumnNumber();
            var lastCol = usedRange.LastColumn().ColumnNumber();

            var table = new List<List<string>>();
            var rowNumbers = new List<int>();
            for (var r = firstRow; r <= lastRow; r++)
            {
                var rowCells = new List<string>(lastCol - firstCol + 1);
                for (var c = firstCol; c <= lastCol; c++)
                {
                    var cell = worksheet.Cell(r, c);
                    rowCells.Add(FormatCellValue(cell));
                }
                if (rowCells.Any(val => !string.IsNullOrWhiteSpace(val)))
                {
                    table.Add(rowCells);
                    rowNumbers.Add(r);
                }
            }

            return MapHeaderRows(table, rowNumbers);
        }
    }

    private static string FormatCellValue(IXLCell cell)
    {
        if (cell.IsEmpty()) return string.Empty;
        if (cell.DataType == XLDataType.DateTime && cell.TryGetValue(out DateTime dt))
            return dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        if (cell.DataType == XLDataType.Number && cell.TryGetValue(out double num))
            return num.ToString("G15", CultureInfo.InvariantCulture);
        return cell.GetFormattedString().Trim();
    }

    private static List<TabularParsedRow> MapHeaderRows(List<List<string>> table, List<int>? sourceRowNumbers = null)
    {
        if (table.Count == 0)
            throw new ContractException(400, "EMPTY_DATA", "The uploaded file contains no header or data rows.");

        var headerRow = table[0];
        var headerKeys = headerRow.Select(NormalizeHeader).ToList();
        if (headerKeys.All(string.IsNullOrEmpty))
            throw new ContractException(400, "INVALID_HEADERS", "The first row must contain valid column headers.");

        var rows = new List<TabularParsedRow>(Math.Max(0, table.Count - 1));
        for (var i = 1; i < table.Count; i++)
        {
            var rawRow = table[i];
            var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (var c = 0; c < headerKeys.Count; c++)
            {
                var key = headerKeys[c];
                if (string.IsNullOrEmpty(key)) continue;
                var val = c < rawRow.Count ? rawRow[c].Trim() : string.Empty;
                if (!dict.ContainsKey(key))
                    dict[key] = val;
            }
            var rowNum = sourceRowNumbers != null && i < sourceRowNumbers.Count ? sourceRowNumbers[i] : i + 1;
            rows.Add(new TabularParsedRow { RowNumber = rowNum, Values = dict });
        }

        return rows;
    }

    public static string? Pick(Dictionary<string, string> values, params string[] candidateHeaders)
    {
        foreach (var candidate in candidateHeaders)
        {
            var norm = NormalizeHeader(candidate);
            if (values.TryGetValue(norm, out var val) && !string.IsNullOrWhiteSpace(val))
                return val.Trim();
        }
        return null;
    }

    public static byte[] BuildCsvBytes(IReadOnlyList<string> headers, IEnumerable<IReadOnlyList<string?>> rows)
    {
        var sb = new StringBuilder();
        sb.Append(string.Join(",", headers.Select(EscapeCsvCell))).Append("\r\n");
        foreach (var row in rows)
            sb.Append(string.Join(",", row.Select(EscapeCsvCell))).Append("\r\n");
        return Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
    }

    public static byte[] BuildXlsxBytes(
        string sheetName,
        IReadOnlyList<string> headers,
        IEnumerable<IReadOnlyList<string?>> rows,
        string? notesSheetName = null,
        IEnumerable<IReadOnlyList<string>>? notesRows = null)
    {
        using var workbook = new XLWorkbook();
        var sheet = workbook.Worksheets.Add(sheetName);
        for (var c = 0; c < headers.Count; c++)
        {
            var cell = sheet.Cell(1, c + 1);
            cell.Value = TruncateForExcel(headers[c]);
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#EEF4FF");
            cell.Style.Border.BottomBorder = XLBorderStyleValues.Thin;
        }

        var rowIndex = 2;
        foreach (var row in rows)
        {
            for (var c = 0; c < headers.Count; c++)
            {
                var raw = c < row.Count ? (row[c] ?? string.Empty) : string.Empty;
                sheet.Cell(rowIndex, c + 1).Value = TruncateForExcel(NeutralizeFormula(raw));
            }
            rowIndex++;
        }

        try { sheet.Columns().AdjustToContents(1, Math.Max(1, rowIndex - 1), 8, 42); }
        catch { sheet.Columns(1, Math.Max(1, headers.Count)).Width = 24; }

        if (!string.IsNullOrWhiteSpace(notesSheetName) && notesRows != null)
        {
            var notes = workbook.Worksheets.Add(notesSheetName);
            var nRow = 1;
            foreach (var nr in notesRows)
            {
                for (var c = 0; c < nr.Count; c++)
                {
                    var cell = notes.Cell(nRow, c + 1);
                    cell.Value = TruncateForExcel(NeutralizeFormula(nr[c]));
                    if (nRow == 1) cell.Style.Font.Bold = true;
                }
                nRow++;
            }
            try { notes.Columns().AdjustToContents(1, Math.Max(1, nRow - 1), 10, 60); }
            catch { notes.Columns(1, 2).Width = 42; }
        }

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }

    private static string TruncateForExcel(string value)
    {
        if (string.IsNullOrEmpty(value) || value.Length <= 32000) return value;
        return value[..32000] + "...";
    }

    private static string NeutralizeFormula(string value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        return value[0] is '=' or '+' or '-' or '@' or '\t' or '\r' ? "'" + value : value;
    }

    private static string EscapeCsvCell(string? value)
    {
        var safe = NeutralizeFormula(value ?? string.Empty);
        if (safe.Contains('"') || safe.Contains(',') || safe.Contains('\n') || safe.Contains('\r'))
            return "\"" + safe.Replace("\"", "\"\"") + "\"";
        return safe;
    }
}
