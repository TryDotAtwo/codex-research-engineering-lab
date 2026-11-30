# Validation context UI

The live `chatgpt-aardvark-findings-experience` gate adds SECURITY.md
browsing, Additional guidance, required false-positive reasons, and triage notes
to the existing Cloud UI. Gate off or missing preserves the current UI. Existing
Security and workflow permissions still apply.

Both gate states use the normal client and real repository, finding, settings,
and scan APIs. There is no demo toolbar, client switch, simulated scan, or seeded
product data. Sample responses exist only in Storybook.

New guidance, policy files, and triage notes start empty. Guidance and notes are
temporary, scoped by account, user, and repository, and reset on reload. Existing
status, severity, reason, and settings changes keep their current API behavior.
A successful status or severity change can also add its reason to temporary
triage notes. Failed writes add no note.

Policy discovery, guidance and note persistence, and supplying these inputs to
validation are not connected yet. Policy browsing therefore starts with no files
loaded; it does not claim the repository has no SECURITY.md. Existing validation
reports continue to display their real results.

Storybook covers empty and populated states, required reasons, failed writes,
inline note editing, bulk actions, and gate-on/off startup. Both normal and Red
bundles are tested to exclude demo controls and sample fixtures.
