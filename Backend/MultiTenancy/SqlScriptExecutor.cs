using System.Text;
using System.Text.RegularExpressions;
using MySqlConnector;

namespace BTech.MultiTenancy;

public static partial class SqlScriptExecutor
{
    [GeneratedRegex(@"DEFINER\s*=\s*`[^`]+`@`[^`]+`\s*", RegexOptions.IgnoreCase | RegexOptions.Compiled)]
    private static partial Regex DefinerRegex();

    [GeneratedRegex(@"^\s*(CREATE\s+DATABASE|USE\s+`?cms_btech`?|SET\s+@@SESSION\.SQL_LOG_BIN|SET\s+@MYSQLDUMP_TEMP_LOG_BIN)", RegexOptions.IgnoreCase | RegexOptions.Compiled)]
    private static partial Regex IgnoredPreambleRegex();

    public static async Task<int> ExecuteScriptAsync(
        MySqlConnection connection,
        string sqlContent,
        bool stripDatabaseSwitch = true,
        CancellationToken cancellationToken = default)
    {
        var batches = SplitBatches(sqlContent, stripDatabaseSwitch);
        var executed = 0;

        foreach (var batch in batches)
        {
            var cleaned = DefinerRegex().Replace(batch, string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(cleaned))
            {
                continue;
            }

            await using var cmd = new MySqlCommand(cleaned, connection)
            {
                CommandTimeout = 300
            };
            await cmd.ExecuteNonQueryAsync(cancellationToken);
            executed++;
        }

        return executed;
    }

    public static List<string> SplitBatches(string sqlContent, bool stripDatabaseSwitch)
    {
        var batches = new List<string>();
        var current = new StringBuilder();
        var delimiter = ";";

        using var reader = new StringReader(sqlContent);
        string? line;
        while ((line = reader.ReadLine()) is not null)
        {
            var trimmed = line.Trim();

            if (trimmed.StartsWith("--", StringComparison.Ordinal) || trimmed.Length == 0)
            {
                continue;
            }

            if (trimmed.StartsWith("DELIMITER ", StringComparison.OrdinalIgnoreCase))
            {
                var nextDelim = trimmed["DELIMITER ".Length..].Trim();
                if (!string.IsNullOrEmpty(nextDelim))
                {
                    if (current.Length > 0)
                    {
                        var pending = current.ToString().Trim();
                        if (!string.IsNullOrEmpty(pending) && (!stripDatabaseSwitch || !IgnoredPreambleRegex().IsMatch(pending)))
                        {
                            batches.Add(pending);
                        }
                        current.Clear();
                    }
                    delimiter = nextDelim;
                }
                continue;
            }

            if (stripDatabaseSwitch && current.Length == 0 && IgnoredPreambleRegex().IsMatch(trimmed))
            {
                if (trimmed.EndsWith(delimiter, StringComparison.Ordinal))
                {
                    continue;
                }
            }

            if (trimmed.EndsWith(delimiter, StringComparison.Ordinal))
            {
                var withoutDelim = line.TrimEnd();
                withoutDelim = withoutDelim[..^delimiter.Length];
                current.AppendLine(withoutDelim);

                var statement = current.ToString().Trim();
                current.Clear();
                if (!string.IsNullOrWhiteSpace(statement) && (!stripDatabaseSwitch || !IgnoredPreambleRegex().IsMatch(statement)))
                {
                    batches.Add(statement);
                }
            }
            else
            {
                current.AppendLine(line);
            }
        }

        var tail = current.ToString().Trim();
        if (!string.IsNullOrWhiteSpace(tail) && (!stripDatabaseSwitch || !IgnoredPreambleRegex().IsMatch(tail)))
        {
            batches.Add(tail);
        }

        return batches;
    }
}
