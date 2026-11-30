# Project map and authority

This project has two active roots. Verify their exact paths in the current session.

- `D:/Муха` contains the native C++/CUDA/Rust implementation, connectome tools
  and its own documentation.
- `C:/Users/Иван Литвак/Documents/ChatGPT/Муха` contains current remote
  orchestration in `remote_work/`, biological protocols, results and a stage
  ledger in `docs/`.
- The private HF archive identifies which source, build, inputs and results
  actually ran. Check pinned revisions and manifests for execution claims.

## Read the smallest relevant set

Historical native-workspace documentation lives under
`D:/Муха/history/project_docs_2026-11-03`. In the table, `docs/` entries
without a chat workspace label are under that historical root. Check the
active implementation and recent reports for current behavior.

| Concern | Entry points and evidence leads (native checkout unless noted) |
|---|---|
| Stage one status | Chat workspace `docs/BIOLOGICAL_STAGE_PLAN_20261106.md`, latest protocol/result and verified receipts |
| Remote orchestration | Chat workspace `remote_work/`, including `remote_work/coupled_archive.py` for the coupled pipeline. Follow the producer and audit named by the active protocol. |
| Stage one evidence pointers | [stage-one.md](stage-one.md) |
| Source population | `tools/build_connectome.py`, `reports/malecns_source_lock.json`, `data/derived/malecns_v1_candidates/manifest.json` |
| Chemistry uncertainty | `docs/NEUROCHEMISTRY.md`, `reports/full_graph_chemistry_coverage.json` |
| Native model | `native/cuda_state.inc`, `native/lif.cpp`, `src/cuda.rs`, `src/pilot.rs` |
| Numerical comparison | `reports/shiu_native64_comparison.json`, `reports/malecns_cpu_equivalence.json`, `docs/NUMERICAL_CONTRACT.md` |
| Visual path | `src/visual_input.rs`, `native/photon.cu`, `docs/VISUAL_INPUT_PIPELINE.md`, `docs/VISUAL_CAUSALITY.md` |
| Optical identities | `docs/VISION_MAPPING.md`, `docs/R16_COLUMN_INFERENCE.md`, `docs/VISUAL_BOUNDARY.md` |
| Plasticity | `native/huang.cpp`, `docs/PLASTICITY_REFERENCE.md`, `tools/audit_mb_plasticity_boundary.py` |
| Contact coordinates | `tools/extract_mb_synapse_locations.py`, `data/derived/mb_synapse_locations_v1/progress.json` |
| Muscle identities | `docs/MOTOR_MAPPING_EVIDENCE.md`, `docs/MUSCLE_REFERENCE.md`, `configs/knee_interface_draft.json` |
| Body sense | `docs/PROPRIOCEPTIVE_INPUT.md`, `docs/FECO_INHIBITION_REFERENCE.md`, `native/exposure_observation.h` |
| Native coupling | `native/brain_body_probe.cpp`, `native/motor_filter.h`, `native/body.cpp` |
| Environment / evaluation | `native/rocket_vertical.h`, `src/landing.rs`, `docs/ROCKET_ENVIRONMENT.md`, `docs/LANDING_ASSESSMENT.md` |
| Remote recovery | `docs/HF_ARCHIVE.md`, `docs/MOLAB_NATIVE.md`, historical `reports/molab_startup_diagnosis_2026-09-24.md` |
| Rejected retina optimizations | `docs/GROUPED_RETINA_ARCHITECTURE_REVIEW.md`, `docs/RETINA_RNG_MEMORY_DESIGN.md`, `docs/PHOTON_SURROGATE.md` |

## Authority and stale records

Current user intent and accepted gates govern. Old `FEASIBILITY.md` and
`NATIVE_ARCHITECTURE.md` contain exploratory telemetry/decoder/backpropagation
routes and stale implementation status. Do not turn them into permission to
change the current biological/contact-control goal. Follow the current code and
immutable evidence for implementation facts; preserve superseded results with
their original conditions.

Some later visual executables and source closures are stored in HF/Molab, not
the visible local tree. Check the referenced archive before rewriting missing
code. A local notebook can be orchestration; it need not be the authoritative
source of each runtime component. Never dump `build/` broadly: private pairing
files can live there. Fetch only the explicitly required public source/receipt.

Before changing the runtime, bind the edit to the actual source and build
used for the result. Git history and immutable archive receipts provide
different parts of that evidence. Use scoped publication only with the
authorization given for the current task.
