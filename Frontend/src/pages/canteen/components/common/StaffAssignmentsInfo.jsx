import React from 'react';
import { NavLink } from 'react-router-dom';
/** BTech Canteen staff assignments depend on the existing user-role workflow.
 * Do not invent an assignment API (none exists in the uploaded BTech controllers).
 */
export default function StaffAssignmentsInfo() {
  return <section style={{ padding: 20, background: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border-color)' }}>
    <h2>Canteen staff assignment</h2>
    <p>Assign Canteen Manager, Cashier, and Canteen Staff roles using your BTech user and roles management screens.</p>
    <p>Outlet-specific assignment requires a backend endpoint and permission check. It has not been enabled here.</p>
    <NavLink to="../outlets">View Canteen outlets</NavLink>
  </section>;
}
