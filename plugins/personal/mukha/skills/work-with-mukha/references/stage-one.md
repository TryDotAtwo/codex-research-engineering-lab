# Stage one: MaleCNS inference and local learning

Use the current objective and stage ledger, `docs/BIOLOGICAL_STAGE_PLAN_20261106.md`,
and the current acceptance matrix, `docs/BIOLOGICAL_STAGE_ACCEPTANCE_MATRIX_20261120.md`,
from the orchestration workspace. The dated reports below are evidence
pointers. Check for newer results and the run's archived revisions.

## Runtime and lineage

- For raw checkpoint formats, cover the continuation-relevant header and
  payload. Test an altered clock/header, exact continuation in a fresh
  process with different step chunks, and compatibility with the intended
  reader. Use a trusted input digest for any migration. Use the original
  build for byte-exact historical replay. For a migrated format, compare
  the declared state and event outputs. To exercise a pending delivery on restart,
  use the saved cursor, delay and update phase to identify an event still due
  after the snapshot. Compare its delivery with the uninterrupted run. A history
  ring can remain occupied after delivery.
- The CPU and CUDA fixtures in `docs/NATIVE_CHECKPOINT_GATE_RESULT_20261120.md`
  and `docs/CUDA_CHECKPOINT_GATE_RESULT_20261120.md` cover bounded setups.
  Each T4 ran its own fixture matrix. Full-graph continuation and inter-rank
  behavior require evidence from their actual workload.
- `docs/COUPLED_REPLAY_GATE_RESULT_20261120.md` reports synthetic positive and
  negative archive cases. Identify the graph, build, inputs and state used by
  a full-graph run once. Record actual software versions. Check the affected
  numerical behavior across environments when the combination is supported.

- A receipt for one graph pass records that pass only. Keep distinct claims
  for graph reconstruction, static contact routing, timed CPU/GPU integration,
  and same-workload continuation. In
  `docs/PUBLIC_ARCHIVE_RESTORE_RESULT_20261120.md`, a fresh worker restored one
  specified workload. Two independent single-card replays establish per-device
  reproducibility for that workload.
- Track coverage of the ordinary command separately from a Python harness.
  APL enabled or disabled is independent of induction enabled or disabled.
  Inference with induction off can retain passive decay of existing plastic
  state. Exercise a nonzero state when testing that transition.

## Biological acceptance

- Fix stimulus identity, nominal concentration, response and baseline windows,
  units and cell crosswalk from primary data before fitting or comparing.
  For DL5, pin odor-to-ORN evidence and report missing channels or mixture
  effects explicitly. Match the single and mixture protocols before
  interpreting physiology. The current pointers are
  `docs/DL5_MIXTURE_SOURCE_AUDIT_20261120.md` and
  `docs/DL5_INPUT_ATTRIBUTION_RESULT_20261120.md` and
  `docs/DL5_OLSEN_RECEPTOR_PN_RESULT_20261121.md`.
  Verify a derived table against its primary supplement using the exact odor,
  dilution, receptor and window keys. Audit dose and time tables separately.
  Keep the known direction of a published outcome explicit when defining
  which measurements remain independent of tuning.
- Treat input attribution and model ablations as causal evidence within the
  declared simulation. Record arrived versus accepted input, including
  refractory effects, and use only calibrated units for comparisons to
  recordings. A group cut can justify a narrower test on the archived model.
  When a stimulus and a pathway cut start together, early divergence can
  reflect lost baseline drive. For stimulus-specific latency, compare the
  intact–cut difference under stimulation with the same difference under
  baseline input at matched times. Reuse suitable saved traces.
- For Kenyon-cell inference, define the observation operator from a model
  state to measured soma voltage. Evaluate timing, counts, response and
  baseline together on unseen cells or protocols. See
  `docs/KC_VOLTAGE_TRANSFER_RESULT_20261120.md` and
  `docs/KC_SHAPE_CELL_CV_RESULT_20261120.md`.
- Use an independent solver and charge balance to check contact-to-tree
  coupling for APL. Record alternate equally near branches and the sensitivity
  of readout. `docs/APL_CONTACT_BRIDGE_RESULT_20261120.md` covers passive
  numerical tests with imposed parameters. For KC→APL→KC, compare matched
  somatic voltage and APL/GABA intervention while keeping direct APL activation
  a separate control. Treat a spike-independent response as a constraint on
  the candidate mechanism. Use held-out physiological measurements for a
  quantitative verdict. See `docs/APL_SELF_FEEDBACK_ACCEPTANCE_BOUNDARY_20261122.md`
  and `docs/APL_KC_GRADED_SOURCE_BOUNDARY_20261122.md`.
- For local learning, exercise paired, unpaired or reversed timing, teaching
  off, induction off and delayed retention where the source protocol allows.
  Track drift without pairing and assess stimulus specificity independently
  of fit. Distinguish PPL activity, local dopamine, reporter output and the
  downstream KC→MBON response. Imposed replay tests the learning rule.
  Endogenous acquisition requires independent observations of the teaching
  pathway and the learned response. See `docs/LEARNING_OBSERVATION_BRIDGE_20261122.md`
  and `docs/LEARNING_UNPAIRED_DRIFT_RESULT_20261120.md`.

## Deciding what to run next

- For APL, replace each incident CSR edge exactly once, including directed
  cross-APL and self contacts. Check the count-preserving contact routing
  before integrating it. In a timed reference, pin the legacy tick contract,
  drive spikes and local release separately, and test arrival at the declared
  delay against an independent history-list and dense-solver oracle. Check a
  restart with pending events and old-path parity before device integration.
  Use a representative half-step sensitivity check before interpreting a
  trajectory. The full-graph CPU example separates immutable graph identity
  from per-tick state and restores queues in a fresh process using an earlier
  worker's snapshot. See `docs/APL_IMMUTABLE_FULL_GRAPH_RESULT_20261121.md` and
  `docs/APL_FRESH_PROCESS_RESTORE_RESULT_20261121.md`. For the CUDA transfer,
  `docs/APL_CUDA_RESIDENT_INTEGRATION_DESIGN_20261121.md` specifies separate
  component, device-to-device, and timed-loop gates. For physiology,
  compare KC voltage under matched stimulus and APL intervention through a
  defined observation operator, as in
  `docs/APL_SELF_FEEDBACK_PHYSIOLOGY_TARGET_20261121.md`.
- For a routing change, reuse a short active case with partial pairs and
  nonzero arrivals. Use an independent expected contribution of the unchanged
  contacts plus the local release of the selected contacts. A zero window
  cannot distinguish missing or duplicated contributions. See
  `docs/APL_COMBINED_FULL_CPU_ACTIVE_RELEASE_RESULT_20261122.md`.
- For the checked CUDA diagnostic, bound working memory and report the first
  mismatch. Verify graph, configuration and checkpoint at load. For each
  in-process window use its mode, start tick, shape and dtype directly.
  If continuation changes, compare the normal caller after a fresh restart
  with pending point and applicable APL and local-release queues. Include local
  plasticity and teaching state when the run uses them. Reuse a scoped result
  for unchanged checks, and test cross-device bitwise repeat when making that
  claim. The archived bitwise experiments retain their original protocols.
  See `docs/APL_OWNED_WINDOW_ACTIVE_PILOT_20261122.md`.
- A KC somatic current-step constant and a synaptic EPSP constrain different
  responses. Before changing membrane constants across the graph, check how
  the change shifts the EPSP peak and time course at fixed synaptic input.
  Keep source-supported peak and area controls explicit. Use the same
  predefined window for accepted recordings and leave an ambiguous ADC
  unmapped until the source resolves it. See
  `docs/KC_WINDOW_V2_RESULT_20261120.md` and
  `docs/KC_SYNAPTIC_IMPULSE_RESULT_20261120.md`.
- Check whether a learning model can generate the observed direction of an
  effect under the declared stimulus before sweeping parameters. For the
  BAY+KC schedule with zero DA drive in
  `docs/GAMMA_COOPERATIVE_RESOURCE_DECOMPOSITION_RESULT_20261121.md`, replay
  separated release into `U` and pre-spike resources. Resource depletion
  reduced the late effect but never reversed it within the tested family.
  Fit windows and outcomes already used to choose the rule remain descriptive.
  Seek an independent perturbation and joint EPSC/PPR or reporter observations
  before extending that family.
- Separate teacher timing from background and readout from induction. Replay
  fixed KC history with recorded paired and control teacher trains, and with
  a prespecified count-preserving timing control. Measure local state at
  acquisition, plus release and MBON response under a common test stimulus.
  Check uniqueness of the selected KC events by their canonical hashes;
  different conditions can supply one identical input history. If the teaching
  contrast stays within the prespecified timing controls, test the upstream
  teaching drive before another plasticity fit. A fixed-history replay can
  nominate a source of drive. Test the nominated intervention separately with
  network feedback and check odor responses as well as teacher background.
  See `docs/LOCAL_GROUP_TEACHER_COUNTERFACTUAL_RESULT_20261121.md` and
  `docs/LOCAL_GROUP_PPL_SOURCE_REPLAY_RESULT_20261121.md`. The one-parent
  induction-off mask of KCαβ→PPL is a diagnostic. Population-total agreement
  can hide redistribution across cells or time. Before treating the mask as
  sensory-preserving, compare matched cell IDs, temporal responses and the
  tested odors across conditions. Use independent dopamine or receptor
  measurements to constrain the teaching signal. See
  `docs/LOCAL_GROUP_PPL_CLOSED_LOOP_RESULT_20261121.md` and
  `docs/PPL101_DOPAMINE_TRANSFER_SOURCE_AUDIT_20261121.md`. Selected cell/tick
  events did match in one sham comparison; the intervention is still a diagnostic.
  Equal time-integrated pulse areas at infinity and equal spike counts can give
  unequal exposure before a finite probe. Report the effective trace area in
  the measurement window, the remaining tail, and time since the last pulse
  alongside timing contrasts. Keep model `m`, release and measured responses
  separate. See `docs/LOCAL_GROUP_PPL_CELL_TEMPORAL_RESULT_20261121.md` and
  `docs/LOCAL_GROUP_DA_SHAPE_SENSITIVITY_RESULT_20261121.md`.

- For Mi1 receptive-field targets and comparable source-code transfers, pin
  the data/code revisions and reconcile shape, axes, gating, weights and
  subject grouping on schemas, synthetic inputs or calibration controls.
  A shape-preserving transpose or a runnable plotting function cannot by
  itself establish the scientific observation operator. Keep intervention
  values held out until the prediction, preprocessing and per-animal scoring
  rules are fixed. On Control, quantify signal lost during spatial alignment
  and keep fit-width units and thresholds on the same Gaussian scale. Pin the
  C2 M1 release-to-Mi1 calcium mapping and the intervention range independently.
  Treat author groups as groups until their correspondence to independent
  animals is verified. Already published effect summaries are prior evidence.
  See `docs/C2_MI1_CONTROL_OBSERVER_RESULT_20261121.md` and
  `docs/C2_MI1_COMPARTMENT_OBSERVER_SOURCE_AUDIT_20261121.md`. Fit shape
  with a scale-invariant estimator and report fit failures by source group.
  Compare independent flash or contrast controls with their own stimulus,
  recording layer and temporal sampling; normalization can discard amplitude
  and pooled layer responses do not measure a connection-specific intervention.
  See `docs/C2_MI1_CONTROL_OPERATOR_SENSITIVITY_RESULT_20261121.md` and
  `docs/C2_MI1_MATULIS_LAYER_SOURCE_INVENTORY_20261121.md`.
