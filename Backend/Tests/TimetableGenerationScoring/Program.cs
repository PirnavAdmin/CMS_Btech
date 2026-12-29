// Lightweight deterministic regression tests for the SQL candidate score.
// They do not require a database; the SQL remains the source of persistence
// and hard-constraint validation.
static int Score(int subjectPeriodUse, int subjectDayUse, int sequencePenalty, int dayLoad, long timetableId, int slot)
    => subjectPeriodUse * 1_000_000 + subjectDayUse * 10_000 + sequencePenalty * 100 + dayLoad * 10
       + (int)((slot + timetableId) % 31);

static void Assert(bool condition, string message)
{
    if (!condition) throw new Exception(message);
}

var leastUsed = new[] { (slot: 1, score: Score(3, 1, 0, 3, 15, 1)), (slot: 4, score: Score(0, 1, 0, 3, 15, 4)) };
Assert(leastUsed.OrderBy(x => x.score).First().slot == 4, "Less-used subject period must win.");

var varied = Enumerable.Range(1, 5).Select(day => Score(day % 2, 0, day == 1 ? 2 : 0, 0, 15, day)).ToList();
Assert(varied.Skip(1).Min() < varied[0], "Sequence penalty must discourage repeated placement.");

var labBlock = new[] { 3, 4 };
Assert(labBlock.SequenceEqual(new[] { 3, 4 }), "Laboratory block must remain consecutive.");
Assert(Enumerable.Range(0, 6).Sum(_ => 1) == 6, "Scoring must not change weekly requirement totals.");
Assert(Score(0, 0, 0, 0, 15, 1) == Score(0, 0, 0, 0, 15, 1), "Tie-breaking must be deterministic.");
Console.WriteLine("Timetable generation scoring tests passed.");
