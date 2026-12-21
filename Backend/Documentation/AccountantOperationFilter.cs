using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.OpenApi.Any;
using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace BTech.Documentation;

// Examples are snapshots at different points in the disposable AccountantApi lifecycle.
public sealed class AccountantOperationFilter : IOperationFilter
{
    private sealed record Example(string Url, int Status, string Access, string Shape, JsonElement? Body);
    private static readonly Dictionary<string,Example> Examples=Load();

    private static Dictionary<string,Example> Load()
    {
        using var stream=typeof(AccountantOperationFilter).Assembly.GetManifestResourceStream("AccountantExamples.json")!;
        return JsonSerializer.Deserialize<Dictionary<string,Example>>(stream)!;
    }

    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        var api=context.ApiDescription;
        var key=$"{api.HttpMethod} /{api.RelativePath}";
        if(!Examples.TryGetValue(key,out var example)) return;
        var login=key=="POST /api/v1/auth/login";
        operation.Description += "\n\nAccountantApi fixture only. "+example.Access+
            " Use the current college's IDs and revisions from the corresponding list or detail. "+
            "Examples represent separate lifecycle steps. Omit X-Campus-Id.";
        if(login)
            operation.Security=new List<OpenApiSecurityRequirement>();
        else
        {
            operation.Description+=" Authenticate with a bearer JWT for an authorized NON_TEACHING Accountant.";
            operation.Parameters.Add(new OpenApiParameter {
                Name="X-College-Id", In=ParameterLocation.Header, Description="If supplied, must match the JWT college.",
                Example=new OpenApiLong(118), Schema=new OpenApiSchema {Type="integer",Format="int64"}
            });
        }

        var parts=example.Url.Split('?',2);
        var segments=parts[0].TrimStart('/').Split('/');
        var route=api.RelativePath!.Split('/');
        var query=QueryHelpers.ParseQuery(parts.Length==2 ? parts[1] : "");
        foreach(var parameter in operation.Parameters)
        {
            string? value=null;
            if(parameter.In==ParameterLocation.Path)
                value=segments[Array.IndexOf(route,"{"+parameter.Name+"}")];
            if(parameter.In==ParameterLocation.Query && query.TryGetValue(parameter.Name,out var values))
                value=values.ToString();
            if(value!=null)
                parameter.Example=parameter.Schema.Type switch {
                    "integer"=>new OpenApiLong(long.Parse(value,System.Globalization.CultureInfo.InvariantCulture)),
                    "boolean"=>new OpenApiBoolean(bool.Parse(value)),
                    _=>new OpenApiString(value)
                };
        }
        if(key=="GET /api/v1/faculty-payroll/payslips" && !operation.Parameters.Any(p=>p.Name=="management"))
            operation.Parameters.Add(new OpenApiParameter {
                Name="management",In=ParameterLocation.Query,Schema=new OpenApiSchema {Type="boolean"},
                Description="Set true for the management register with payroll permissions. Omit for personal slips."
            });
        if(example.Body is JsonElement body)
            foreach(var media in operation.RequestBody.Content.Values)
                media.Example=OpenApiAnyFactory.CreateFromJson(body.GetRawText());

        if(example.Status==201) operation.Responses.Remove("200");
        var success=example.Status.ToString(System.Globalization.CultureInfo.InvariantCulture);
        if(!operation.Responses.TryGetValue(success,out var response))
            operation.Responses[success]=response=new OpenApiResponse();
        response.Description=example.Shape=="XLSX" ? "Excel payroll workbook" :
            "Success. JSON success=true. Observed data shape or fields: "+example.Shape;
        if(example.Shape=="XLSX")
            response.Content["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]=new OpenApiMediaType {
                Schema=new OpenApiSchema { Type="string",Format="binary" }
            };
        else if(response.Content.Count==0)
        {
            var envelope=new OpenApiSchema {Type="object"};
            envelope.Properties["success"]=new OpenApiSchema {Type="boolean"};
            if(example.Shape=="Array")
                envelope.Properties["data"]=new OpenApiSchema {Type="array",Items=new OpenApiSchema {Type="object"}};
            else if(example.Shape!="None")
            {
                var data=new OpenApiSchema {Type="object"};
                foreach(var field in example.Shape.Split(','))
                    data.Properties[field]=new OpenApiSchema();
                envelope.Properties["data"]=data;
            }
            response.Content["application/json"]=new OpenApiMediaType {Schema=envelope};
        }
        void Error(string code,string message)=>operation.Responses.TryAdd(code,new OpenApiResponse {Description=message});
        Error("400","Invalid input or business validation failure.");
        Error("401",login ? "Invalid credentials." : "Missing or invalid token.");
        Error("403","Access denied or college mismatch.");
        if(api.RelativePath.Contains('{') || api.RelativePath.Contains("/reports/")) Error("404","Scoped record unavailable.");
        if(!login) Error("409","Conflicting state or revision, or a campus header while campus mode is disabled.");
        if(key=="POST /api/v1/fee-accounting/files")
            Error("413","Request exceeds the 3,000,000 byte limit.");
    }
}
