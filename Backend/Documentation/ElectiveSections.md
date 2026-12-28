# Section capacity and elective allocation

Apply `Database/Migrations/20261228_ElectiveSections.sql` after `20261228_ElectiveProposals.sql` and before deploying this backend. The migration requires the student academics view, sections and active student section assignments. It adds a quota table and a roster view. No existing proposal needs backfilling.

## Capacity

POST /api/v1/elective-proposals and PUT /api/v1/elective-proposals/{id} accept an optional sections array on each option.

```json
{
  "subjectId": 6,
  "facultyId": 101,
  "capacity": 40,
  "sections": [
    {"sectionId": 8, "capacity": 25},
    {"sectionId": 9, "capacity": 15}
  ]
}
```

Use the same distinct active sections for every subject. Section capacities must be positive and sum to the option capacity. Omit sections from all options to pool seats. Students in a section-limited proposal must have a current assignment to a listed section. Proposal details include section capacities.

GET /api/v1/elective-proposals/{id}/monitor returns section totals and paginated student rows. Use sectionId to filter counts, demand, seats and students. For pooled options the filtered section has no reserved capacity. Use waitlistOnly=true for waiting students.

## HOD actions

Both PATCH actions require Electives Edit and the current revision. Reload after HTTP 409.

PATCH /api/v1/elective-proposals/{id}/reschedule

```json
{"revision":3,"opensAt":"2027-01-10T09:00:00+05:30","closesAt":"2027-01-15T17:00:00+05:30","note":"Extend the preference window"}
```

Draft, Pending, Returned, Approved and expired Open proposals go to Pending. College Admin must approve again before the HOD publishes. An active Open window cannot be interrupted. Prior preferences survive and prevent subject changes. Timestamps are stored in UTC.

PATCH /api/v1/elective-proposals/{id}/recalculate

```json
{"revision":7,"note":"Refresh after enrollment changes"}
```

In Preview this rebuilds seats using currently eligible ballots. Review the new preview before finalizing. First preferences take priority, then subsequent ranks. Earlier last submission and student ID break ties. In Final the action preserves published seats and processes vacancies.

## Automatic promotion

While the API host is running, the worker checks active migrated tenants once a minute for a published allocation marked CANCELLED. It preserves ALLOCATED and CONFIRMED seats and promotes eligible waiting students within their seat pool in submission order, using their highest available choice. It records an automated event with actor ID 0, increments the revision and updates the existing selection and allocation tables in the same transaction. It does not initiate cancellations. Resolve conflicting published allocations or inactive subject mappings before retrying.
