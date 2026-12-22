# Inventory workflows

Apply Database/Migrations/20261222_InventoryWorkflows.sql once per tenant after 20261221_LinkInventoryAssignmentsToEmployees.sql, before deploying the backend. Existing return and maintenance actions also require the new schema.

Base path `/api/v1/inventory`. Send a bearer token and the authorized college and campus headers. Lists accept page, pageSize (1–100), search and status. Read results from data, or data.items for lists.

## Employee

```
GET my-assets
GET my-assets/{id}
GET my-assets/history
PATCH my-assets/{id}/acknowledge
POST my-assets/{id}/return-request
POST my-assets/{id}/maintenance-request
GET my-requests
```

Use assignmentId for {id}. Only personal assignments linked to the caller's active employee profile appear. History includes active and returned assets. Acknowledgement has no body. Both requests accept `{"reason":"Damaged charging port"}`. Use kind and requestId together in my-requests.

## Inventory admin

```
GET return-requests
PATCH return-requests/{id}/approve
PATCH return-requests/{id}/reject
GET maintenance-requests
PATCH maintenance-requests/{id}/status
```

Approve or reject using requestId without a body. On physical handover call existing PATCH asset-assignments/{assignmentId}/return with `{"condition":"GOOD","notes":"Received"}`. An open repair keeps the returned asset in maintenance. Use maintenanceId for maintenance status changes, e.g. `{"status":"COMPLETED","condition":"GOOD","resolution":"Repaired"}`.
