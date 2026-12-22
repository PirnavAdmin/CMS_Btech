using System.Globalization;
using System.Text;

namespace BTech.Services;

public static class FacultyPayslipPdf
{
    public static byte[] Create(dynamic row)
    {
        var cmds = new List<string>();
        void Rect(double x, double y, double w, double h, string rgb) =>
            cmds.Add($"{rgb} rg {x.ToString(CultureInfo.InvariantCulture)} {y.ToString(CultureInfo.InvariantCulture)} {w.ToString(CultureInfo.InvariantCulture)} {h.ToString(CultureInfo.InvariantCulture)} re f");
        void StrokeRect(double x, double y, double w, double h, string rgb, double lw = 0.7) =>
            cmds.Add($"{rgb} RG {lw.ToString(CultureInfo.InvariantCulture)} w {x.ToString(CultureInfo.InvariantCulture)} {y.ToString(CultureInfo.InvariantCulture)} {w.ToString(CultureInfo.InvariantCulture)} {h.ToString(CultureInfo.InvariantCulture)} re S");
        void Line(double x1, double y1, double x2, double y2, string rgb = "0.84 0.88 0.92") =>
            cmds.Add($"{rgb} RG 0.6 w {x1.ToString(CultureInfo.InvariantCulture)} {y1.ToString(CultureInfo.InvariantCulture)} m {x2.ToString(CultureInfo.InvariantCulture)} {y2.ToString(CultureInfo.InvariantCulture)} l S");
        void Text(double x, double y, int size, string text, bool bold = false, string rgb = "0.10 0.14 0.22") =>
            cmds.Add($"BT /{(bold ? "F2" : "F1")} {size} Tf {rgb} rg {x.ToString(CultureInfo.InvariantCulture)} {y.ToString(CultureInfo.InvariantCulture)} Td ({Escape(text)}) Tj ET");

        var collegeName = Value(row, "collegeName") == "-" ? "COLLEGE / INSTITUTION" : Value(row, "collegeName").ToUpperInvariant();
        var collegeAddr = Value(row, "collegeAddress");
        var monthStr = Value(row, "payrollMonth");
        var statusStr = Value(row, "status").ToUpperInvariant();

        // Header banner
        Rect(0, 732, 595, 110, "0.06 0.23 0.21");
        Text(42, 808, 9, "SALARY PAYSLIP", true, "0.68 0.89 0.84");
        Text(42, 782, 16, collegeName.Length > 36 ? collegeName[..36] : collegeName, true, "1 1 1");
        if (collegeAddr != "-") Text(42, 760, 9, collegeAddr.Length > 58 ? collegeAddr[..58] : collegeAddr, false, "0.85 0.93 0.91");
        Text(410, 808, 8, "PAY PERIOD", true, "0.68 0.89 0.84");
        Text(410, 786, 13, monthStr, true, "1 1 1");
        Text(410, 764, 9, $"Payslip #{Value(row, "payrollId")} | {statusStr}", false, "0.90 0.96 0.95");

        // Employee details box
        Rect(42, 608, 511, 106, "0.97 0.98 0.99");
        StrokeRect(42, 608, 511, 106, "0.82 0.87 0.91");
        Text(54, 695, 10, "EMPLOYEE INFORMATION", true, "0.06 0.23 0.21");

        var empFields = new (string Label, string Val)[]
        {
            ("Employee Name", Value(row, "fullName")),
            ("Employee ID", Value(row, "employeeId")),
            ("Department", Value(row, "department")),
            ("Designation", Value(row, "designation")),
            ("Bank / Account", Value(row, "bankName") != "-" ? $"{Value(row, "bankName")} ({Value(row, "bankAccountNo")})" : "-"),
            ("PAN / UAN", Value(row, "panNumber") != "-" ? $"{Value(row, "panNumber")} / {Value(row, "uanNumber")}" : "-"),
        };
        for (int i = 0; i < empFields.Length; i++)
        {
            double x = (i % 2 == 0) ? 54 : 310;
            double y = 674 - (i / 2) * 24;
            Text(x, y, 7, empFields[i].Label.ToUpperInvariant(), false, "0.40 0.47 0.55");
            var val = empFields[i].Val;
            Text(x, y - 10, 9, val.Length > 34 ? val[..34] : val, true);
        }

        // Side-by-side Earnings & Deductions tables
        var gross = DecimalVal(row, "grossSalary");
        var basic = DecimalVal(row, "basicSalary");
        var hra = DecimalVal(row, "hra");
        var da = DecimalVal(row, "da");
        var conv = DecimalVal(row, "conveyanceAllowance");
        var med = DecimalVal(row, "medicalAllowance");
        var otherAllow = DecimalVal(row, "otherAllowances");
        if (basic == 0m && hra == 0m && da == 0m && conv == 0m && med == 0m && otherAllow == 0m && gross > 0m)
            basic = gross;
        else
            otherAllow += Math.Max(0m, gross - (basic + hra + da + conv + med + otherAllow));

        var totalDed = DecimalVal(row, "deductions");
        var pf = DecimalVal(row, "pf");
        var pt = DecimalVal(row, "professionalTax");
        var tds = DecimalVal(row, "tds");
        var esi = DecimalVal(row, "esi");
        var otherDed = DecimalVal(row, "otherDeductions");
        otherDed += Math.Max(0m, totalDed - (pf + pt + tds + esi + otherDed));

        var earnings = new (string Label, decimal Val)[]
        {
            ("Basic Pay", basic),
            ("House Rent Allowance (HRA)", hra),
            ("Dearness Allowance (DA)", da),
            ("Conveyance Allowance", conv),
            ("Medical Allowance", med),
            ("Other Allowances", otherAllow),
        };
        var deductions = new (string Label, decimal Val)[]
        {
            ("Provident Fund (PF)", pf),
            ("Professional Tax (PT)", pt),
            ("TDS (Income Tax)", tds),
            ("ESI", esi),
            ("Other Deductions", otherDed),
        };

        void DrawTable(double x, string title, (string Label, decimal Val)[] items, string totalLabel, decimal totalVal)
        {
            const double w = 247;
            const double top = 588;
            const double h = 232;
            Rect(x, top - 24, w, 24, "0.93 0.96 0.96");
            StrokeRect(x, top - h, w, h, "0.80 0.85 0.89");
            Text(x + 10, top - 16, 9, title, true, "0.06 0.23 0.21");

            double y = top - 44;
            for (int i = 0; i < items.Length; i++)
            {
                if (i > 0) Line(x + 8, y + 14, x + w - 8, y + 14, "0.92 0.94 0.96");
                Text(x + 10, y, 8, items[i].Label, false, "0.28 0.35 0.44");
                var amt = $"INR {items[i].Val.ToString("N2", CultureInfo.InvariantCulture)}";
                Text(x + w - 10 - amt.Length * 4.4, y, 8, amt, true);
                y -= 26;
            }

            Rect(x + 1, top - h + 1, w - 2, 28, "0.95 0.97 0.98");
            Line(x, top - h + 29, x + w, top - h + 29, "0.75 0.82 0.86");
            Text(x + 10, top - h + 11, 9, totalLabel, true, "0.06 0.23 0.21");
            var totAmt = $"INR {totalVal.ToString("N2", CultureInfo.InvariantCulture)}";
            Text(x + w - 10 - totAmt.Length * 4.8, top - h + 11, 9, totAmt, true, "0.06 0.23 0.21");
        }

        DrawTable(42, "EARNINGS", earnings, "Total Gross Earnings", DecimalVal(row, "grossSalary"));
        DrawTable(306, "DEDUCTIONS", deductions, "Total Deductions", DecimalVal(row, "deductions"));

        // Net Pay highlight box
        Rect(42, 276, 511, 56, "0.91 0.97 0.94");
        StrokeRect(42, 276, 511, 56, "0.65 0.86 0.78");
        Text(56, 311, 9, "NET TAKE-HOME SALARY", true, "0.04 0.40 0.28");
        var words = NetAmountInWords(row);
        Text(56, 291, 8, $"In words: {(words.Length > 62 ? words[..62] : words)}", false, "0.24 0.35 0.32");
        var netStr = $"INR {Money(row, "netSalary")}";
        Text(535 - netStr.Length * 8.2, 297, 15, netStr, true, "0.02 0.45 0.31");

        // Payment Information
        Text(42, 246, 9, "PAYMENT INFORMATION", true, "0.06 0.23 0.21");
        Line(42, 238, 553, 238);
        Text(42, 220, 8, $"Pay Date: {Value(row, "payDate")}", false, "0.25 0.32 0.40");
        Text(215, 220, 8, $"Status: {Value(row, "status")}", true, "0.06 0.23 0.21");
        Text(360, 220, 8, $"Payment Ref: {Value(row, "paymentReference")}", false, "0.25 0.32 0.40");

        Line(42, 198, 553, 198);
        Text(42, 180, 8, "This is a computer-generated payslip and does not require a physical signature.", false, "0.45 0.52 0.60");

        var stream = string.Join('\n', cmds);
        var streamBytes = Encoding.ASCII.GetByteCount(stream);
        var pdf = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int> { 0 };
        void Obj(string val) { offsets.Add(Encoding.ASCII.GetByteCount(pdf.ToString())); pdf.Append(val); }
        Obj("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n");
        Obj("2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n");
        Obj("3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>endobj\n");
        Obj("4 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n");
        Obj("5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>endobj\n");
        offsets.Add(Encoding.ASCII.GetByteCount(pdf.ToString()));
        pdf.Append("6 0 obj<< /Length ").Append(streamBytes).Append(" >>\nstream\n").Append(stream).Append("\nendstream\nendobj\n");
        var xref = Encoding.ASCII.GetByteCount(pdf.ToString());
        pdf.Append("xref\n0 7\n0000000000 65535 f \n");
        for (var i = 1; i < offsets.Count; i++) pdf.Append(offsets[i].ToString("D10", CultureInfo.InvariantCulture)).Append(" 00000 n \n");
        pdf.Append("trailer<< /Size 7 /Root 1 0 R >>\nstartxref\n").Append(xref).Append("\n%%EOF");
        return Encoding.ASCII.GetBytes(pdf.ToString());
    }

    private static decimal DecimalVal(object row, string name) =>
        decimal.TryParse(Value(row, name), NumberStyles.Number, CultureInfo.InvariantCulture, out var v) ? v : 0m;

    private static string Value(object row, string name)
    {
        if (row is IDictionary<string, object> values && values.TryGetValue(name, out var value))
            return Convert.ToString(value, CultureInfo.InvariantCulture) ?? "-";
        var property = row.GetType().GetProperty(name, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.IgnoreCase);
        return Convert.ToString(property?.GetValue(row), CultureInfo.InvariantCulture) ?? "-";
    }

    private static string Money(dynamic row, string name) => decimal.TryParse(Value(row, name), NumberStyles.Number, CultureInfo.InvariantCulture, out decimal value) ? value.ToString("N2", CultureInfo.InvariantCulture) : "0.00";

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
