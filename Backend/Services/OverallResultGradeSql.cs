namespace BTech.Services;

// The caller supplies result_rows with collegeId, academicYearId and percentage.
internal static class OverallResultGradeSql
{
    internal const string SelectGrade = """
        CASE
            WHEN policy.record_id IS NOT NULL THEN NULLIF(policy_band.grade_code, 'TEST_PASS')
            ELSE (
                SELECT g.grade_code
                FROM grades g
                WHERE g.college_id = result_rows.collegeId AND g.status = 1 AND g.deleted_at IS NULL
                  AND g.grade_code <> 'TEST_PASS'
                  AND result_rows.percentage BETWEEN g.min_percentage AND g.max_percentage
                ORDER BY g.min_percentage DESC, g.grade_id
                LIMIT 1
            )
        END
        """;

    internal const string JoinPolicy = """
        LEFT JOIN cms_supplemental_api_records policy ON policy.record_id = (
            SELECT saved.record_id
            FROM cms_supplemental_api_records saved
            WHERE saved.college_id = result_rows.collegeId AND saved.resource = 'grade-policies'
              AND saved.deleted_at IS NULL
              AND JSON_UNQUOTE(JSON_EXTRACT(saved.payload, '$.academicYearId')) =
                  CAST(result_rows.academicYearId AS CHAR)
              AND JSON_EXTRACT(saved.payload, '$.applyToPublishing') = CAST('true' AS JSON)
            ORDER BY saved.record_id DESC
            LIMIT 1
        )
        LEFT JOIN JSON_TABLE(
            COALESCE(policy.payload, JSON_OBJECT()), '$.bands[*]' COLUMNS (
                grade_code VARCHAR(20) PATH '$.grade' NULL ON EMPTY NULL ON ERROR,
                minimum DECIMAL(5,2) PATH '$.min' NULL ON EMPTY NULL ON ERROR,
                maximum DECIMAL(5,2) PATH '$.max' NULL ON EMPTY NULL ON ERROR
            )
        ) AS policy_band
          ON result_rows.percentage >= policy_band.minimum
         AND (result_rows.percentage < policy_band.maximum
              OR (policy_band.maximum = 100 AND result_rows.percentage = 100))
        """;
}
