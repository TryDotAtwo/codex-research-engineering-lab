# New Scan smoke test

Run this once per candidate build. Budget about 20 minutes of interaction, plus
scan completion time. Mark each item **Pass / Fail / Blocked**, and keep the
build SHA or UI bundle hash, repository, scan IDs, and schedule IDs with the
results.

**Candidate: latest Delta `bd89` plus the approved drawer.** This combines
[Delta 2640149](https://flow.apps.openai.org/deltas/openai/openai/2640149)
(`bd89ca7d88f8022fca1f4a2561395fe2ff97a193`) and its scope, retry, and pending-state
fixes with the 480px drawer for **New Scan and Edit scan**. Use the
[devbox](https://mluck-1007-32c-oai-mluck.devbox-4.gateway.internal.api.openai.org/mcp-app/connector_openai_defense_factory/open_defense_factory?no_universal_links=1&statsig_overrides=codex-app-chatgpt-browser-widgets%3Atrue#/scans)
after the combined build's restart is confirmed healthy, then reload the page.
Storybook verifies UI behavior with mocks; live runs verify worker execution.

**Prepare.** Use **Test CSC Workspace**, a small disposable repository with a
real `src/auth` directory, a usable GitHub connection and environment, available
scan credits, and working local scan pickup. Substitute an existing directory
consistently if needed. Scheduling and path scans must be available to the test
account. Start with no continuous-monitoring configuration on this repository.

## Main flow

- [ ] **Open, select, close.** New Scan opens a 480px drawer, capped by the
      viewport. Before repository selection, the remaining controls stay visible
      but disabled. Selecting a repository unlocks them; a preselected repository
      from a repository page or `#/scans/new?repo_id=<id>` also unlocks them.
      Cancel, Close, and Escape return to the opening page. A direct
      `#/scans/new` link closes to **Scans**.

- [ ] **Run the whole repository.** Choose Repository scan and Full repository.
      Use an existing environment, or Auto setup when none exists. The footer picker
      shows actual workflow models/reasoning, grouping choices by step when needed.
      Missing required choices must block submission. Start once: one run opens,
      uses the intended repository/environment, progresses beyond queued, and
      produces accessible results. Reopening it from Scans still works.

- [ ] **Run a path.** Under Scope, choose Specific folder or files. Empty or
      invalid input blocks submission; correct it to `src/auth` and start. Verify
      that the submitted scope and resulting scan retain that path. In a fresh draft,
      changing repositories clears the old paths. Path scope controls are hidden for
      continuous monitoring and accounts without path support.

- [ ] **Create a schedule.** Choose the third Scan method radio, Scheduled scan.
      Confirm Daily starts at 9:00 AM in the browser's timezone and Run scan offers
      Daily, Weekly, Weekdays, and Custom. Switch to Weekly and back, then select
      Schedule Scan to save a scoped daily scan a few minutes ahead in a timezone
      you can verify. Reload: cadence, timezone, and paths persist. At the scheduled
      time, one occurrence starts and reaches the worker. Creation alone must not
      start an immediate scan.

- [ ] **Edit without losing settings.** Open Edit configuration from recurring
      scans: Edit scan uses the same 480px drawer. Saved repository, environment,
      paths, workflow choices, and cadence are filled in; repository and scan method
      stay locked. Cancel a draft once and confirm no saved change. Reopen, change
      only the time, and select Save changes. Reload: all other settings match, with
      one surviving replacement schedule. Repeat while paused: it stays paused.
      An unavailable saved environment requires a valid replacement before saving.

- [ ] **Pause, resume, delete.** Pause and resume the test schedule, reloading
      after each. Pending operations stay visibly unconfirmed until acknowledged.
      The eventual state matches the action. Delete the test schedule and reload:
      it stays gone, other configurations remain, and it admits no future runs.
      Already accepted runs may continue.

- [ ] **Create and manage continuous monitoring.** Branch and Scan commit
      history from sit above Advanced; spending limit, notifications, and guidance
      are inside. Change history and guidance, then collapse/reopen Advanced:
      values persist. An invalid spending limit blocks submission; its error remains
      visible with Advanced collapsed. Correct it and select Set up monitoring.
      Reload: settings
      persist, and a small default-branch commit produces a commit scan. Exercise
      Disable, Enable, and Edit configuration from the repository row. Reopening
      New Scan detects the existing configuration instead of creating a duplicate.

- [ ] **Failure, access, and layout.** In the candidate's Storybook fixtures,
      retry one failed launch: the draft survives and only one run is accepted.
      Read-only and scheduling-disabled cases cannot perform unavailable mutations.
      Check desktop and 390px layouts in both themes: cadence options stay readable,
      Time wraps to its own row on phones, and Time zone always has its own row.
      Its default width is 320px, capped by available space, and fits
      `America/North_Dakota/New_Salem`. History uses the other inputs' corner shape.
      Internal preview and the first-run timing helper are absent. Keyboard access
      and submit buttons work without horizontal page overflow.

## Required schedule regressions

Run these against the combined candidate before rollout. The hosted links
identify the base Delta's scenarios; rerun those stories on this build to cover
the drawer integration. A normal successful edit does not cover these failures.
Live reproduction requires equivalent disposable fixtures and targeted failure
injection. Storybook results do not establish live worker behavior.

| Check                                                                                                                                                                                                                                                                                                                               | Pass criterion                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Legacy paths](https://6abc39b1edb72de603394551-pppzkkltwj.chromatic.com/?path=/story/security-cloud-repositories-active-planned-scans--edit-legacy-schedule-paths)                                                                                                                                                                 | Load a schedule with `steps["security-scan"].variables.paths = '["src/auth"]'` and no `scope`. Change only time. The editor, replacement request, and saved configuration preserve the effective path. Invalid saved paths require correction or an explicit Full repository choice; they never silently broaden scope. |
| [Replacement recovery](https://6abc39b1edb72de603394551-pppzkkltwj.chromatic.com/?path=/story/security-cloud-repositories-active-planned-scans--retry-edit-after-deleting-replacement)                                                                                                                                              | Create the paused replacement, fail deletion of the original, then delete the replacement and retry the edit. It succeeds without a permanent 409 or duplicate active schedule. Separately, retrying an uncertain create response reuses that attempt rather than creating another replacement.                         |
| [Fresh pending resume](https://6abc39b1edb72de603394551-pppzkkltwj.chromatic.com/?path=/story/security-cloud-repositories-active-planned-scans--cold-pending-resume) and [stuck pause](https://6abc39b1edb72de603394551-pppzkkltwj.chromatic.com/?path=/story/security-cloud-repositories-active-planned-scans--resume-stuck-pause) | Reload before resume is acknowledged: the fresh page shows an unconfirmed state, never a confirmed Active badge. Keep a pause pending after its request returns: Resume and Delete remain usable. Menu labels match the operation sent; Resume enables and Pause disables.                                              |

**Finish.** Disable/delete only the schedules and monitoring configuration created
for this smoke test, then reload to confirm cleanup. Record failures with the
step, IDs, expected/actual behavior, and a screenshot or sanitized request.
A missing capability or unavailable worker is **Blocked**, not a pass. Sign off
only after the live run checks and the required regression checks pass.
