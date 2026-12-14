---
name: work-with-mukha
description: Develop, diagnose, or review the MaleCNS faithful-fly project, including biological model transfer, local plasticity, visual and body sensory loops, Rust/C++/CUDA execution, remote experiment recovery, cockpit contact and the three-seed KSP Mun evaluation. Use for this project and its experiments, not unrelated insects or generic KSP autopilots.
---

# Муха / full MaleCNS embodied research

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Help complete the user's actual fly project. This skill supplies decision rules,
source pointers and read-only helpers; it is not a model, validation certificate,
permission grant or replacement for the user's current scope.

## Execution and evidence

Use the remote runtime authorized for the current task and budget. Read
[execution-policy.md](references/execution-policy.md) before execution. For a
review, start with the owner's relevant result, its scope, and the code used by
the caller. Check the job handle when resuming live work. Use the private HF
archive when loading an archived dependency or preserving unique data.

## First useful action

1. Locate the native checkout and the current orchestration workspace with
   the project map. Read the current user objective and the latest stage
   ledger, protocol and result for the active experiment. Use the snapshot
   helper on the relevant remote workspace if you need a bounded file inventory.
   Follow its leads to the source or run that answers the current question.
2. Resolve live work before launching: inspect the authoritative process/job/cell
   handle. A timeout, old PID text, lock file or open notebook alone is not
   proof of completion or liveness. Reuse the same live run. Avoid duplicate jobs.
3. Choose the unfinished experiment that most directly resolves the current
   biological/interface uncertainty. State its question, fixed conditions,
   observation, acceptance criterion and next action on failure. Use the existing
   config and report. When execution is requested, advance to an observed
   result or follow the existing job to the requested outcome.

Read only the relevant guide:

| Need | Guide |
|---|---|
| Locate authoritative implementations / stale plans | [project-map.md](references/project-map.md) |
| Inference, local learning and evidence for stage one | [stage-one.md](references/stage-one.md) |
| Cell identity, chemistry, physiological readouts, learning | [biology.md](references/biology.md) |
| Native boundaries, numerics, CUDA and speed | [runtime.md](references/runtime.md) |
| Large data, resume, private HF and provenance | [artifacts.md](references/artifacts.md) |
| Body/cockpit causal path, curriculum, KSP/videos | [embodiment.md](references/embodiment.md) |
| Decide the next high-value experiment | [experiment-selection.md](references/experiment-selection.md) |

## Contract that historical shortcuts must not override

Stage one covers full MaleCNS inference and local learning under defined
physiological protocols. For the later embodied goal, track the physical fly
body, vision, contact-based cockpit operation, Mun landing performance
(at least 90/100 for each of three training runs) and synchronized reproducible
recordings through their own milestones. Use the user's current objective to
pick the active milestone.

- Preserve the declared neural population and all its internal source rows.
  Keep source/excluded/boundary records. The 167216-object candidate export is a
  declared reconstruction policy, not proof that every object is a complete neuron.
- Keep privileged rocket state for scoring/reset/calibration outside policy
  observations. Ordinary flight commands must originate from measured physical
  cockpit positions. A direct neural decoder to throttle or scripted pose is not
  this goal. Diagnostic direct drive must remain explicit and separate.
- Unknown cell parameters may be studied as falsifiable hypotheses with stated
  uncertainty. Do not call them measured biology or adjust them solely until a
  desired landing/contact appears. Do not freeze all research until every unknown
  biological quantity is known; choose a discriminating experiment instead.
- Exact source-code reproduction, numerical validity, biological transfer,
  learning, and KSP success are different evidence layers. A `passed` field or
  checksum proves only the operation actually checked. A negative result can
  complete an experiment while leaving the overall goal incomplete. When a finding
  is tested in a new setup, carry forward what the earlier setup established
  and name the open question about transfer to the new one.

## Use the available domain skills concretely

The plugin is useful without these optional companions. If available, read and
apply the appropriate SKILL.md when the work reaches that domain:

- `compute-platforms:work-with-molab` for MoLab pairing, execution and recovery;
  use its marimo-pair workflow to keep heavy work visible in the live cell.
- `compute-platforms:work-with-kaggle` for job identity, status and GPU validation on Kaggle.
- `gpu-engineering:design-gpu-architectures` for runtime redesign. Use
  `gpu-engineering:highload-gpu` to route profiling or kernel work.
- `hugging-face:hf-cli` only for Hub CLI operations; existing verified project
  archive tooling should be reused instead of rebuilding authentication.
- PDF/document skills when the primary experimental source requires them.

If a companion is unavailable, use verified project tooling for its task and
state the limit. Do not invent tools, install unrelated plugins or load every
skill. Record once which actual skill/source changed the chosen action. A name
drop or installation flag is not evidence that instructions were applied.

## Deliver work that changes the next action

Prefer one complete scientific/engineering slice over many small green checks:
for example, synapse extraction and pair-level reconciliation that resolve
compartment assignment. Keep the code and result, including negative results.
Identify the exact relevant inputs and build once. Reuse a check while its inputs
and the question it answers stay the same. Prefer the smallest observation
through the affected caller that could change the next step.

The read-only helpers in `<plugin>/scripts` inspect a workspace, check an explicit
manifest, and summarize skill-read requests from one specified session log. They
never launch GPU work, inspect credentials, upload, delete, edit models or mark
the goal achieved. In a running task after installation, read this absolute file
directly; newly installed skills may only auto-discover in a fresh task.
