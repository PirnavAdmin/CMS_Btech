using BTech.Services.Fees;
using Microsoft.OpenApi.Any;
using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace BTech.Controllers.V1;

public sealed class FinanceFileSchemaFilter : ISchemaFilter
{
    public void Apply(OpenApiSchema schema, SchemaFilterContext context)
    {
        if (context.Type != typeof(FinanceFile)) return;

        schema.Properties["workflowId"].Description =
            "Replace the example ID with your own DRAFT workflow ID in the current college.";
        schema.Properties["filename"].Description =
            "Use 1–110 ASCII letters, digits, spaces, underscores or hyphens followed by .pdf.";
        schema.Properties["content"].Description =
            "Standard Base64 of the PDF bytes, without a data URL prefix. Decoded size must be 9 bytes to 2 MiB.";
        // Blank one-page PDF.
        schema.Example = new OpenApiObject
        {
            ["workflowId"] = new OpenApiLong(1),
            ["filename"] = new OpenApiString("proof.pdf"),
            ["content"] = new OpenApiString("JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PgplbmRvYmoKMyAwIG9iago8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCAxMDAgMTAwXS9SZXNvdXJjZXM8PD4+Pj4KZW5kb2JqCnhyZWYKMCA0CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU0IDAwMDAwIG4gCjAwMDAwMDAxMDUgMDAwMDAgbiAKdHJhaWxlcgo8PC9TaXplIDQvUm9vdCAxIDAgUj4+CnN0YXJ0eHJlZgoxODQKJSVFT0YK")
        };
    }
}
