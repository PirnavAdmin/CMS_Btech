using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.WebUtilities;

internal static class ContractAudit
{
    internal static bool InScope(string method,string route)
    {
        var path=route.ToLowerInvariant();
        if(method=="POST" && path=="api/v1/auth/login")return true;
        if(method=="GET" && path is "api/auth/me/access" or "api/v1/profile" or "api/v1/students" or
            "api/v1/academic-fee-plans" or "api/v1/fee-assignments/concessions" or "api/v1/faculty-leave/balances" or
            "api/v1/faculty-leave/types" or "api/v1/faculty-leave/requests")return true;
        if(method=="POST" && (path=="api/v1/faculty-leave/requests" ||
            path.StartsWith("api/v1/academic-fee-plans/") && path.EndsWith("/approve")))return true;
        return new[]{"fee-accounting/","fee-collection/","fee-finance/","fee-refunds","fee-students/",
            "faculty-payroll","faculty-attendance/self","faculty-leave/self/cancel"}.Any(p=>path.StartsWith("api/v1/"+p));
    }

    public static void Verify(string json,JsonElement evidence)
    {
        using var spec=JsonDocument.Parse(json);
        var paths=spec.RootElement.GetProperty("paths");
        var groups=evidence.EnumerateArray().GroupBy(r=>r.GetProperty("route").GetString()!).ToArray();
        foreach(var group in groups)
        {
            var parts=group.Key.Split(' ');
            var op=paths.GetProperty(parts[1]).GetProperty(parts[0].ToLowerInvariant());
            var success=group.First(r=>r.GetProperty("status").GetInt32()<300);
            var statuses=group.Select(r=>r.GetProperty("status").GetInt32()).ToHashSet();
            if(!parts[1].EndsWith("/auth/login") && (!statuses.Contains(401) || !statuses.Contains(403)))
                throw new Exception("Missing authorization probes for "+group.Key);
            foreach(var status in statuses)
                if(!op.GetProperty("responses").TryGetProperty(status.ToString(),out _))
                    throw new Exception($"Undocumented {status} for {group.Key}");
            foreach(var result in group.Where(r=>r.GetProperty("status").GetInt32()<300))
            {
                var response=op.GetProperty("responses").GetProperty(result.GetProperty("status").ToString());
                var shape=result.GetProperty("dataShape").GetString()!;
                if(shape!="XLSX" && !response.GetProperty("description").GetString()!.EndsWith(shape,StringComparison.Ordinal))
                    throw new Exception("Response fields changed: "+group.Key);
            }
            var body=success.GetProperty("body");
            if(body.ValueKind!=JsonValueKind.Null)
            {
                var media=op.GetProperty("requestBody").GetProperty("content").GetProperty("application/json");
                var example=media.TryGetProperty("example",out var value) ? value :
                    group.Key!="POST /api/v1/fee-accounting/files" ? throw new Exception("Missing example: "+group.Key) :
                    spec.RootElement.GetProperty("components").GetProperty("schemas").GetProperty("FinanceFile").GetProperty("example");
                if(!JsonNode.DeepEquals(JsonNode.Parse(body.GetRawText()),JsonNode.Parse(example.GetRawText())))
                    throw new Exception("Example body drift: "+group.Key);
            }
            var url=success.GetProperty("path").GetString()!.Split('?',2);
            var segments=url[0].Split('/');
            var template=parts[1].Split('/');
            var parameters=op.TryGetProperty("parameters",out var all) ? all.EnumerateArray().ToArray() : [];
            if(parts[1]!="/api/v1/auth/login" && !parameters.Any(x=>x.GetProperty("name").GetString()=="X-College-Id"))
                throw new Exception("Missing college header: "+group.Key);
            foreach(var param in parameters.Where(x=>x.GetProperty("in").GetString()=="path"))
            {
                var name=param.GetProperty("name").GetString();
                var index=Array.IndexOf(template,"{"+name+"}")-template.Length+segments.Length;
                if(param.GetProperty("example").ToString()!=segments[index]) throw new Exception(group.Key);
            }
            if(url.Length==2)
                foreach(var (name,expected) in QueryHelpers.ParseQuery(url[1]))
                {
                    var param=parameters.Single(x=>name.Equals(x.GetProperty("name").GetString(),StringComparison.OrdinalIgnoreCase));
                    if(!expected.ToString().Equals(param.GetProperty("example").ToString(),StringComparison.OrdinalIgnoreCase))
                        throw new Exception("Query example drift: "+group.Key+" "+name);
                }
        }
        if(groups.Length!=87) throw new Exception("Unexpected number of exercised routes: "+groups.Length);
        Console.WriteLine($"Verified {groups.Length} Swagger operations against successful requests and observed statuses");
    }
}
