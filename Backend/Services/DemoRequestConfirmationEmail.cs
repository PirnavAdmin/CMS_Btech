using BTech.Models;
using System.Globalization;
using System.Net.Mail;
using System.Text.Encodings.Web;

namespace BTech.Services;

internal static class DemoRequestConfirmationEmail
{
    internal static string Build(DemoRequest request, IConfiguration configuration)
    {
        static string Encode(string value) => HtmlEncoder.Default.Encode(value);
        var website = HttpUrl(configuration["Branding:OfficialWebsite"]) ?? "https://pirnav.com/";
        var frontend = HttpUrl(configuration["Frontend:BaseUrl"]) ?? website;
        var logo = HttpUrl(configuration["Branding:LogoUrl"]) ?? $"{frontend.TrimEnd('/')}/pirnav.png";
        var supportEmail = new[] { configuration["PasswordSetup:SupportEmail"], configuration["SmtpSettings:FromEmail"] }
            .Select(value => value?.Trim())
            .FirstOrDefault(value => MailAddress.TryCreate(value, out var address) && address.Address == value);
        var supportLink = supportEmail is null
            ? ""
            : $"""<br>Need help? <a href="mailto:{Encode(supportEmail)}" style="color:#174c88;">{Encode(supportEmail)}</a>""";
        var requestId = request.DemoRequestId.ToString(CultureInfo.InvariantCulture);

        return $"""
            <!doctype html>
            <html lang="en">
            <body style="margin:0;padding:0;background:#eef2f6;color:#172b3a;font-family:Arial,sans-serif;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef2f6;">
                <tr><td align="center" style="padding:20px 12px;">
                  <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #d8e0e8;">
                    <tr><td style="padding:16px 24px;background:#102a4c;color:#fff;font-size:16px;font-weight:bold;">
                      <img src="{Encode(logo)}" alt="Pirnav logo" width="48" style="display:inline-block;width:48px;height:auto;vertical-align:middle;margin-right:10px;">
                      Pirnav Digital Campus
                    </td></tr>
                    <tr><td style="padding:24px;font-size:15px;line-height:1.5;">
                      <h1 style="margin:0 0 12px;color:#102a4c;font-size:24px;">Demo request received</h1>
                      <p style="margin:0 0 10px;">Dear {Encode(request.FullName)},</p>
                      <p style="margin:0 0 16px;">Thank you for requesting a demo. Our team will contact you to arrange a time.</p>
                      <table width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5fa;color:#172b3a;text-align:left;">
                        <tr><th scope="row" style="padding:10px 14px;">Request ID</th><td style="padding:10px 14px;">#{requestId}</td></tr>
                        <tr><th scope="row" style="padding:10px 14px;">Institution</th><td style="padding:10px 14px;">{Encode(request.InstitutionName)}</td></tr>
                        <tr><th scope="row" style="padding:10px 14px;">Status</th><td style="padding:10px 14px;"><strong style="color:#805000;">{Encode(request.Status)}</strong></td></tr>
                      </table>
                    </td></tr>
                    <tr><td style="padding:14px 24px;border-top:1px solid #d8e0e8;background:#f8fafc;color:#334155;font-size:13px;line-height:1.6;">
                      <strong>Pirnav Digital Campus</strong><br>
                      <a href="{Encode(website)}" style="color:#174c88;">Visit the Pirnav website</a>{supportLink}
                    </td></tr>
                  </table>
                </td></tr>
              </table>
            </body>
            </html>
            """;
    }

    private static string? HttpUrl(string? value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme is "https" or "http"
            ? uri.AbsoluteUri
            : null;
}
