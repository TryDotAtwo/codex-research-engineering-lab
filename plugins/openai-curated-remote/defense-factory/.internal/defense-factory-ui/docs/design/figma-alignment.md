# Codex Security Cloud visual direction

## Design thesis

Codex Security Cloud should read as a compact Codex workbench: quiet surfaces, clear
finding titles, and restrained security-status color. Use shared `@oai/ds`
controls and semantic tokens, with plugin-owned styling and layouts for findings and
reports. Match the Figma hierarchy without suggesting data or actions the
plugin cannot provide.

## Reference frames

[First hill designs](https://www.figma.com/design/AmdtyAkWNu0rKaKbbSz0iV/-2026.08--Defense-Factory---First-hill?node-id=1111-222044):
overview 1521:21414, findings 1231:92738, report 1432:127222.
The older overview 1231:91788 is in Design Kitchen; report 1437:136460 is an
alternate, not the current unboxed-sidebar reference.
New scan references: 1995:240388 and 1962:8305.

Commit scan pauses and restarts follow [Carl's billing designs](https://www.figma.com/design/AmdtyAkWNu0rKaKbbSz0iV/-2026.08--Defense-Factory---First-hill?node-id=1737-203023).
Aggregate progress, new purchasing flows, and usage dashboards are separate work.

## New scan credit notice

The [credit banner](https://www.figma.com/design/AmdtyAkWNu0rKaKbbSz0iV/-2026.08--Defense-Factory---First-hill?node-id=1778-29347)
appears above repository-scan settings when `/usage/` reports zero remaining free
allowance and exhausted credits. It names the current workspace and reuses the
host's Add credits / Request credits flow. Unknown or failed usage checks do not
show the notice. Usage refreshes while the dialog is open so new funds clear it.
Start scan is disabled while the notice is shown and becomes available again when
funding returns. Unknown or failed checks leave launch available. The launch API
still applies billing rollout, funding hold, and admission checks; usage availability
does not guarantee admission. Commit monitoring is unchanged.

## Commit scan pauses and restarts

Repository lists and details display the configuration's pause reason and time.
Last-scanned commit details are outside this billing-status change.
Settings and findings remain accessible. Disabled monitoring reads "Disabled".
Polling replaces "Paused" with "Active" only when the configuration reports active again; it provides no
manual resume action, email promise, or claim that missed commits were scanned.
Active means monitoring is enabled, not that a scan is currently running.
The API does not expose a resume event or timestamp, so the design's dated
resume banner is omitted. The paused notice appears above repository controls.
When any paused repository reports insufficient credits, it names the current
workspace using the host's cached account inventory, falling back to "This
workspace" on older hosts or when the name is unavailable. Other pause reasons
remain visible on their repository rows.

For insufficient credits, the host's billing policy selects "Add credits" or
"Request credits". Purchase opens the existing checkout for the selected
workspace; requests use the existing owner notification and shared duplicate
request protection. Successful requests read "Credits requested"; failed
requests remain retryable. Older hosts retain the notice without a credit CTA.
[Repositories section](https://www.figma.com/design/AmdtyAkWNu0rKaKbbSz0iV/-2026.08--Defense-Factory---First-hill?node-id=1750-203024):
collection 1750:204007, repository overview 1838:213690, findings 1838:213223,
scans 1838:214751, monitoring settings 1838:216735.

[New Scan](https://www.figma.com/design/AmdtyAkWNu0rKaKbbSz0iV/-2026.08--Defense-Factory---First-hill?node-id=1995-239458):
right-side panel 1995:240388. This follows the
[design discussion](https://openai.enterprise.slack.com/archives/C0BD3DXRMDM/p1790285593173199):
keep the shared environment editor as a modal over the scan panel, rather than
building a second environment editor inside the form.

[Scan views](https://www.figma.com/design/AmdtyAkWNu0rKaKbbSz0iV/-2026.08--Defense-Factory---First-hill?node-id=1534-88870):
history 1534:88883, history controls 1534:88945, scan row 1534:92923,
scan findings 1763:206498, scan outputs 1763:206897.

## Visual system

- Colors: shared light/dark surfaces and text tokens; severity/status colors
  convey meaning. No decorative gradients or invented accent palette.
  Critical uses danger/red, High warning/orange, and Medium caution/yellow
  across badges and severity charts. The combined Medium or lower summary stays
  neutral; it is not a single severity. Keep text labels alongside color.
- Typography: bundled OpenAI Sans; 14px regular navigation, search, and controls;
  12px semibold table headers; 13px semibold badges; 14px finding titles;
  12px secondary metadata and footer captions; 16px report title; and tabular
  dashboard numbers. Pagination controls, which are not in the reference frame,
  use the same 14px control scale.
- Layout: 24px desktop / 16px mobile insets for navigation, controls, and tables.
  Collection tables use a light outer border and 12px rounded corners, matching
  tables within detail panels. Report and metadata columns stack on narrow screens.
- Depth: light borders and modest corner radii; existing control shadows only.
  Dropdowns use the shared opaque elevated surface so page content stays hidden.
- Motion: reuse shared control behavior; no additional animation.

The plugin uses `@oai/ds/styles` for its semantic palette and type scale.
The bridge applies the host's theme and maps its foreground, primary surface,
and focus colors to the shared roles. Workbench controls, navigation, and table
metadata use the shared 14px and 12px text roles for their compact density.
The build bundles OpenAI Sans from the shared font assets as a fallback.

## Reuse and custom work

- Shared plugin controls (`workbench/controls.tsx`) apply the same 34px height,
  8px corners, and 14px text to toolbar buttons and single-line inputs. All
  collection searches use a plugin-owned search wrapper, including its search
  icon, accessible label, and clear action. Keep search first in each toolbar.
  Reuse these wrappers instead of selecting separate component defaults per page.
- Findings, Repositories, and Scans share 8px toolbar gaps, 16px section gaps,
  flat collection tables with 60px desktop rows (68px for scans), 12px headers/footer captions,
  and 14px primary row text. Mobile rows grow to fit their content. Settings
  fields and popover controls use the same type scale without changing their
  form semantics or replacing searchable pickers with separate inputs.
- Shared library imports: buttons, badges, inputs, tooltips, icons, and the DS
  styling foundations. Local wrappers preserve the current appearance without
  importing internal Codex source files.
- Plugin-owned presentation: compact palette and typography, toolbar styling,
  search/clear layout, and pill navigation composed from real route links.
  Keep focus handling, menu behavior, and virtualization in their existing libraries.
- Existing platform controls remain where appropriate: popovers, menus,
  checkboxes, avatars, and date input.
- New Scan uses one searchable repository picker. Remote loading must not
  interrupt typing. The drawer stacks labels above their controls and separates
  repository and environment selection from the scan method. The environment
  picker and automatic setup follow the active repository configuration rollout.
- Repositories uses compact GitHub/name/URL rows with a per-repository Scan
  action and URL-backed monitoring filters. Detail pages share an inset header,
  pill tabs, and bounded tables; the overview pairs a summary and downloadable
  threat model with a metadata sidebar. The Findings diagram precedes its toolbar.
- Monitoring settings and New Scan use shared DS dialogs with scrollable bodies,
  fixed action footers, keyboard dismissal, and in-flight close protection.
  New Scan is a full-height, 480px right-side panel that fills the viewport on
  narrow screens. Opening it from Overview, Findings, Repositories, or Scans
  retains the originating page behind the panel. Cancel returns to that page
  and restores focus to its scan control. A direct link to `/scans/new` opens
  over Scans and returns there when closed.
  The footer shows the current model and reasoning effort. Its picker exposes
  the workflow options available for the selected scan method.
  Repository scope is retained when exactly one repository is selected.
  Environment creation and editing use the existing host dialog; scan settings
  and dismissal remain disabled until it returns.
  Keep notification rules, environment management, read-only restrictions,
  monitoring deletion confirmation, and restoration available.
- Scans uses timestamp-first history rows without page-local summary cards above
  the filters and table. Counts of the loaded page are not promoted as scan
  metrics. Repository, branch when available, environment, and scan identity are
  grouped under Source. Initiator and duration are neutral; status retains its
  semantic color. Search, filters, sort, and the current
  page survive opening a scan and returning to history. New Scan also opens over
  scan history and detail without losing the originating route.
- Scan detail starts with Findings, alongside a 280px metadata sidebar. Outputs
  loads on first selection and uses a bounded artifact browser with a 236px file
  list, compact filename/download strip, and 14px report text. Reports use normal
  page scrolling rather than truncation; wide code blocks scroll independently.
  On narrow screens the metadata and file list stack. Inline previews retain the
  existing 1 MiB limit; larger or unsupported artifacts remain downloadable.
- Finding detail follows frame 1432:127222: a 1100px report layout, a 280px
  unboxed metadata sidebar, stacked uppercase labels, and compact pill actions.
  The focused detail toolbar replaces collection tabs. Long prose wraps and
  code blocks scroll without widening the page. Commit findings expose editable
  severity and status badges and an owner editor directly in the metadata.
  Status is a simple selector without a reason field. Clicking severity opens one
  popover for the new severity and its optional reason, with Save/Cancel;
  selecting a severity does not save until confirmed. Status changes save directly
  without collecting a reason.
  Each edit saves through the existing versioned update endpoint, and clearing
  the owner explicitly unassigns it. On narrow screens,
  metadata appears before the report so triage does not require scrolling through
  long evidence.
  Severity/status badges and owner text are clickable without arrows or pencil
  adornments. No separate Add reason controls are shown. Copy link uses a quiet
  icon button with a tooltip;
  successful copying briefly replaces the link icon with a checkmark. There is
  no Copy finding or Refresh action: edits refetch automatically, and pending
  fixes poll for updates. The secondary Fix button follows Codex review actions
  and opens Suggested fix with progress and retryable failures;
  creating a draft pull request remains a separate explicit action after review.
  There is no Chat action. Saved repository findings remain read-only until
  their API supports these mutations.
- Overview follows frame 1521:21414: a four-cell summary strip, compact pipeline,
  Needs attention table, then paired chart cards. Unlike the collection pages,
  its cards remain inset and bordered. The table previews eight open findings,
  server-sorted by severity and discovery date, and links to the full scoped list.
  Summary counts use configured (or selected) repositories, current open and fixed
  findings, and repositories with continuous scanning enabled. No fixes-verified
  count is invented. Open findings shows Critical and High when critical findings
  exist, High and Medium when only high findings remain above medium, and a single
  Medium or lower count (medium, low, informational) when neither critical nor
  high findings remain. Unknown stays separate when present. These are actual
  severities, not the design's P0/P1/P2+ priorities.
  The summary columns accommodate the full severity labels on one line without
  reducing the type scale. On mobile, Open findings occupies a full-width row
  with counts above their badges instead of wrapping groups inside a half-cell.
  Current severity bars and daily discoveries use existing
  aggregates; the discovery chart retains date/severity controls and exact daily
  values for screen readers.
- Charts use small plugin-owned HTML/CSS renderers with shared theme colors.
  The host chart screen depends on the web widget runtime, so it is not imported.
- The Overview pipeline follows the compact flow-band treatment in node
  1402:116471, with native finding statuses and current totals across the selected
  repositories. Band thickness reflects status counts, not transition history.
  Smooth curves connect the counts at each column center; equal counts stay flat
  and zero counts narrow to zero, without adding decorative volume.
  The legacy Overview sums one V2 findings summary across severities for all
  seven status counts. The header's period picker reuses the UI kit calendar
  with All time, 7/30-day presets, and a
  custom UTC date range. It filters discovery dates while grouping by current
  status; it does not reconstruct historical transitions. Its URL-backed period
  is independent of activity dates and all-time summary counts. Drill-through
  links preserve the date/repository scope, including pagination and export.
- Findings places an experimental severity-to-status Sankey above the table.
  Its proportional bands summarize only the visible page, with an explicit
  page/total caption and an exact-count table for screen readers. It follows the table's
  filters and pagination without fetching every finding or inventing aggregates.
  Both diagrams are isolated feature components that can be removed independently.
- Plugin-owned: page composition, table columns, filters, report/metadata
  layout, overview summaries, routing, and MCP data binding.
- The standalone bundle has no dependency on Codex application internals.
  The plugin bridge still owns host interactions. Any future extraction of
  shared host controls should be a separate package change, not a raw-source
  build export.

## Data and interaction boundaries

Show actual severity, finding status, repository, revision, timestamps, and
available detail assignment. Do not substitute finding status for an external
issue's status. Priority, due dates, issue-tracker status,
and a global Configure workflow are omitted because the API does not support
them. The Sankey and pipeline are explicitly native-finding adaptations of
Figma nodes 1402:113878 and 1402:116471, not linked-issue charts.
The project/priority bar chart is represented by explicitly labeled
severity counts. The trend plots discoveries only: `new_currently_fixed` is a
current-status total for a discovery cohort, not a daily fix series. Do not
invent a Fixed trend line or issue-pipeline counts from those fields. Existing
per-repository monitoring settings remain available.

The repository collection API has no per-row finding counts or last-scan times,
so its columns show actual monitoring state and owner instead. The overview's
Recent scans is the loaded accessible history count, with a plus sign when
another page exists; it is not an all-time total. Scans does not show summary
cards derived from the current filtered page. Do not invent a next scheduled
scan, token usage, repository-wide scan totals, branch selection, or model options to fill
the reference. Model and reasoning choices still come from the workflow definition.
They remain separate selectors so every workflow step's supported choices stay
explicit; no model, reasoning, or branch selection is invented from sample text.
Repository context and advanced fields inside the shared environment editor are
host-owned follow-ups, not a duplicate form in this plugin.
Scan-history rows omit per-scan finding counts because the history response does
not include them. Detail findings keep exact scan scope; no cross-scan counts,
Create PR actions, or start-fix actions are inferred from the design.

Preserve keyboard row activation, visible focus, labels, URL-backed filters,
pagination, authorized mutations, and read-only repository results. Status
meaning must not depend on color alone.
