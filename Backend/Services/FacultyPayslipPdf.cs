using System.Globalization;
using System.Text;

namespace BTech.Services;

public static class FacultyPayslipPdf
{
    public static byte[] Create(dynamic row)
    {
        var lines = new List<string>
        {
            Value(row, "collegeName") == "-" ? "COLLEGE / INSTITUTION" : Value(row, "collegeName").ToUpperInvariant(),
            Value(row, "collegeAddress"),
            "FACULTY & STAFF PAYSLIP",
            $"Payslip No: {Value(row, "payrollId")}",
            $"Payroll Month: {Value(row, "payrollMonth")}",
            "------------------------------------------------------------",
            "EMPLOYEE DETAILS",
            $"Employee Name: {Value(row, "fullName")}",
            $"Employee ID: {Value(row, "employeeId")}",
            $"Department: {Value(row, "department")}   |   Designation: {Value(row, "designation")}",
            $"Pay Date: {Value(row, "payDate")}",
        };

        var bank = Value(row, "bankName");
        var acct = Value(row, "bankAccountNo");
        var pan = Value(row, "panNumber");
        if (bank != "-" || acct != "-" || pan != "-")
        {
            lines.Add($"Bank: {bank} ({acct})   |   PAN: {pan}");
        }

        lines.Add("------------------------------------------------------------");
        lines.Add("EARNINGS");
        AddOptionalLine(lines, "Basic Salary", row, "basicSalary");
        AddOptionalLine(lines, "House Rent Allowance (HRA)", row, "hra");
        AddOptionalLine(lines, "Dearness Allowance (DA)", row, "da");
        AddOptionalLine(lines, "Conveyance Allowance", row, "conveyanceAllowance");
        AddOptionalLine(lines, "Medical Allowance", row, "medicalAllowance");
        AddOptionalLine(lines, "Other Allowances", row, "otherAllowances");
        lines.Add($"Gross Salary                                      {Money(row, "grossSalary")}");
        lines.Add("------------------------------------------------------------");
        lines.Add("DEDUCTIONS");
        AddOptionalLine(lines, "Provident Fund (PF)", row, "pf");
        AddOptionalLine(lines, "Professional Tax", row, "professionalTax");
        AddOptionalLine(lines, "TDS", row, "tds");
        AddOptionalLine(lines, "ESI", row, "esi");
        AddOptionalLine(lines, "Other Deductions", row, "otherDeductions");
        lines.Add($"Total Deductions                                  {Money(row, "deductions")}");
        lines.Add("------------------------------------------------------------");
        lines.Add($"NET PAY                                           {Money(row, "netSalary")}");
        lines.Add($"Amount in words: {NetAmountInWords(row)}");
        lines.Add("");
        lines.Add($"Payment Status: {Value(row, "status")}   |   Ref: {Value(row, "paymentReference")}");
        lines.Add("This is a computer-generated payslip and does not require a signature.");

        var content = new StringBuilder("BT\n/F1 10 Tf\n45 795 Td\n");
        for (var i = 0; i < lines.Count; i++)
        {
            if (i > 0) content.Append("0 -17 Td\n");
            content.Append('(').Append(Escape(lines[i])).Append(") Tj\n");
        }
        content.Append("ET\n");
        var stream = Encoding.ASCII.GetBytes(content.ToString());
        var pdf = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int> { 0 };
        void Object(string value) { offsets.Add(Encoding.ASCII.GetByteCount(pdf.ToString())); pdf.Append(value); }
        Object("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n");
        Object("2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n");
        Object("3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>endobj\n");
        Object("4 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n");
        offsets.Add(Encoding.ASCII.GetByteCount(pdf.ToString()));
        pdf.Append("5 0 obj<< /Length ").Append(stream.Length).Append(">>stream\n").Append(Encoding.ASCII.GetString(stream)).Append("endstream\nendobj\n");
        var xref = Encoding.ASCII.GetByteCount(pdf.ToString());
        pdf.Append("xref\n0 6\n0000000000 65535 f \n");
        for (var i = 1; i < offsets.Count; i++) pdf.Append(offsets[i].ToString("D10", CultureInfo.InvariantCulture)).Append(" 00000 n \n");
        pdf.Append("trailer<< /Size 6 /Root 1 0 R >>\nstartxref\n").Append(xref).Append("\n%%EOF");
        return Encoding.ASCII.GetBytes(pdf.ToString());
    }

    private static void AddOptionalLine(List<string> lines, string label, object row, string key)
    {
        var raw = Value(row, key);
        if (decimal.TryParse(raw, NumberStyles.Number, CultureInfo.InvariantCulture, out var amount) && amount > 0)
        {
            lines.Add($"{label.PadRight(48)} {amount.ToString("N2", CultureInfo.InvariantCulture)}");
        }
    }

    private static string Value(object row, string name)
    {
        if (row is IDictionary<string, object> values && values.TryGetValue(name, out var value))
            return Convert.ToString(value, CultureInfo.InvariantCulture) ?? "-";
        var property = row.GetType().GetProperty(name, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.IgnoreCase);
        return Convert.ToString(property?.GetValue(row), CultureInfo.InvariantCulture) ?? "-";
    }

    private static string Money(dynamic row, string name) => decimal.TryParse(Value(row, name), NumberStyles.Number, CultureInfo.InvariantCulture, out decimal value) ? value.ToString("N2", CultureInfo.InvariantCulture) : "-";

    private static string NetAmountInWords(object row)
    {
        var raw = Value(row, "netSalary");
        return decimal.TryParse(raw, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal net)
            ? NumberToWords(net)
            : "Not available";
    }

    private static string Escape(string value) => value.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)").Replace("\r", " ").Replace("\n", " ");

    private static string NumberToWords(decimal amount)
    {
        var value = (long)Math.Round(amount, 0, MidpointRounding.AwayFromZero);
        if (value == 0) return "Zero Rupees Only";
        var words = new[] { "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty" };
        string Under1000(long n) => n >= 100 ? words[n / 100] + " Hundred " + (n % 100 == 0 ? "" : Under1000(n % 100)) : n <= 20 ? words[n] : new[] { "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety" }[n / 10] + (n % 10 == 0 ? "" : " " + words[n % 10]);
        var result = value >= 10000000 ? Under1000(value / 10000000) + " Crore " + (value % 10000000 == 0 ? "" : Under1000(value % 10000000)) : value >= 100000 ? Under1000(value / 100000) + " Lakh " + (value % 100000 == 0 ? "" : Under1000(value % 100000)) : value >= 1000 ? Under1000(value / 1000) + " Thousand " + (value % 1000 == 0 ? "" : Under1000(value % 1000)) : Under1000(value);
        return string.Join(' ', result.Split(' ', StringSplitOptions.RemoveEmptyEntries)) + " Rupees Only";
    }
}
