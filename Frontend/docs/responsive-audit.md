# PIRNAV Responsive Audit

**Status:** In progress — shared shell and component foundations completed; module-by-module visual verification remains open.

## Scope inspected

- The route audit reports 46 registered modules, 225 inventory entries, and 222 distinct routes with no duplicate declarations.
- The existing navigation audit refreshed `docs/stage-1/page-files.json`, `screen-inventory.json`, and `screen-inventory.md`.
- The frontend contains 141 CSS files and 249 JSX files. Media queries occur in 119 CSS files, with 840 `@media` rules.
- Shared styling is organized around theme tokens, `styles/global.css`, `components/ScreenComponents.css`, and the authenticated and portal layouts.
- Shared data tables already use contained horizontal scrolling and preserve their columns. Forms have shared grid primitives, and searchable selects position their menu against the viewport.

## Findings and changes

- The authenticated layout used `100vw`, which can exceed the available layout width when a vertical scrollbar is present. It now uses a constrained `100%` width.
- The authenticated shell's drawer/desktop boundary is now 991/992px: tablet and smaller use the overlay drawer; desktop keeps the persistent, collapsible sidebar.
- The mobile drawer now hides closed navigation from pointer and keyboard interaction, locks background scrolling while open, traps keyboard focus, closes with Escape, and returns focus to its trigger.
- The navigation trigger now references the sidebar with `aria-controls` and retains its expanded state.
- Shared table wrappers now expose a slim horizontal scrollbar instead of having the scroll affordance hidden by the global scrollbar reset.
- Shared forms now use content-aware columns, switch to one column below 768px, and provide 44px form controls on mobile.
- Shared `.modal` and `.cm-modal-card` dialogs are constrained to the viewport and scroll internally on mobile. Page gutters and shared controls adapt below 768px, with a tighter gutter for 320–374px.

## Breakpoint coverage

- 320–374px: compact page gutter and heading sizing.
- 375–575px: mobile layout rules.
- 576–767px: large-mobile single-column forms and stacked page headings.
- 768–991px: tablet drawer layout.
- 992–1199px: persistent desktop sidebar with a wrapping header.
- 1200–1439px and 1440px+: desktop and large-desktop layouts continue to use fluid sizing and existing module rules.

These are shared-shell thresholds; the existing module styles still contain their own media queries and are not yet normalized file-by-file.

## Validation completed

- Frontend production build passed. Vite still reports the existing large-chunk warning.
- Four focused navigation/icon tests passed.
- Route audit found 46 modules, 222 distinct routes, zero duplicate declarations, and two dashboard routes (`/admin/dashboard`, `/superadmin/dashboard`) not classified by its inventory script.
- The login route was checked for document-level horizontal overflow at all requested viewport widths: 320, 360, 375, 390, 414, 576, 768, 820, 1024, 1280, 1366, 1440, and 1920px. No document-level overflow was observed.
- Targeted lint reported no errors. It reports existing React hook warnings in `Sidebar.jsx` and `DashboardLayout.jsx`. `git diff --check` reports pre-existing trailing whitespace in `Frontend/.env`.

## Remaining work

- The authenticated API returned 401 during browser verification, so the role-specific shell, mobile drawer interaction, and protected routes could not be visually tested against a functioning session.
- The 222-route matrix has not been visually exercised at all viewport sizes or in both themes. Module-specific layouts for students, faculty, subjects, syllabus, electives, attendance, timetable, exams, fees, reports, settings, and portals still require individual review and targeted fixes.
- Verify dropdown direction, action menus, charts, and modal interactions in their owning routes and roles; retain table horizontal scrolling where a card transformation would lose information or actions.
