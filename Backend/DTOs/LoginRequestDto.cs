using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs
{
    public class LoginRequestDto
    {
        [Required]
        public string LoginId { get; set; } = string.Empty;

        [Required]
        public string Password { get; set; } = string.Empty;

        // REMEMBER ME
        public bool RememberMe { get; set; }

        // Optional college disambiguation when one email/mobile exists across multiple colleges
        public long? CollegeId { get; set; }
    }
}