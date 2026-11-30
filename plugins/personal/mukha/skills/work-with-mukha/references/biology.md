# Biological inference and model transfer

## Preserve the chain of evidence

For an enabled boundary retain: source/specimen/version and identity -> measured
quantity and units -> model equation/observation operator -> fitted versus fixed
parameters -> calibration split -> held-out condition and interventions. If a link
is missing, call the mapping a candidate and test the uncertainty. Do not silently
drop its cells or invent a parameter from a similarly named type.

Source contact count is not conductance. Neurotransmitter consensus is not a
postsynaptic receptor/reversal map. A zero electrical weight for a modulatory
cell does not implement dopamine. Prediction, curated group, biological assay,
and soma/effector side are different fields. For MaleCNS motor mapping inspect
`mancGroup` separately from predicted `mancBodyid`; preserve competing matches.

The accepted population is `Traced OR nonempty superclass`. Verify graph hashes,
original IDs, weak/parallel source rows and boundary accounting when changing
execution layouts. Never equate source table segments with known whole neurons.
Extracting a view for analysis is fine; a view must not replace the full runtime.

Check the publication status of each result used for parameter calibration or
validation, including assumptions inherited from a cited discussion. Nature
retracted Okray et al. (2023) after voltage imaging failed to reproduce.
Exclude those traces and the inferred cross-modal DPM bridge as validation
evidence. Preserve separately supported DPM anatomy and direct serotonin/cAMP
assays with their own experimental scope. See
https://doi.org/10.1038/s41586-026-10355-4 and
`docs/DPM_SOURCE_RETRACTION_AUDIT_20261121.md`.

## Plasticity: choose a falsifiable local mechanism

Huang/Luo reference reproduces an aggregate recurrent MB equation model. Saved
figure agreement does not make its effective weights a per-spike rule on
MaleCNS. Reuse it for its documented memory protocol, not as a direct controller.

Before implementing a local candidate, name the original synapses affected,
local state variables, teaching signal, allowed update times, time constants,
bounds and decay. Explain which source identifies each quantity and which is a
hypothesis. No global task gradient or rocket telemetry may silently become a
local biological signal in the accepted main path.

A useful discriminating protocol includes paired and unpaired stimuli, timing
reversal, stimulus specificity, persistence/decay and learning-disabled controls.
Freeze calibration/assessment separation before fitting. A previously inspected
test set is exploratory thereafter; obtain a new independent condition for a
confirmation claim. Post-learning sensory/motor biology must be rechecked.

The audit located Handler et al., Cell 2019, DOI 10.1016/j.cell.2019.05.040:
https://pubmed.ncbi.nlm.nih.gov/31230716/ . Its abstract/figure descriptions
support timing-dependent opposing KC–MBON plasticity. They are a lead for a
protocol, not enough to implement quantitative kinetics. Retrieve full methods
and suitable data before fitting. Huang 2024 DOI 10.1038/s41586-024-07819-w is
the source associated with the existing pinned author code.

Coordinates can establish anatomical localization. `primary_post` neuropil labels
may be coarser than the required MB compartment. KC→MBON coordinates alone do not
locate all relevant DAN release sites. Decide the necessary anatomical query
before rescanning a multi-GB source; receptor availability and a learning rule
still require physiological evidence. Avoid automatic spatial-nearest teaching
signals without a supported localization/range model.

For a PPL teaching pathway, distinguish spike history, extracellular dopamine
and clearance, the sensor observation and intracellular induction. In the
current linear teaching trace with zero initial trace and drive, multiplying
`gain` and dividing `eta` by the same factor leaves `m` and release
unchanged for identical spike inputs. Fix one scale by convention for
diagnostics or constrain it using independent measurements before assigning
physiological units to either parameter. Include a measured pre-stimulus
baseline and test timing/order across source-supported transfer uncertainty.
When shifting teacher pulses, fix the nominal event count and verify how
much of the modeled exposure arrives before the readout. Label any
finite-window amplitude matching as a sensitivity control. Check retention
against a common time since the last stimulus as well as a fixed protocol
readout. A shape-only sensor trace can constrain an observation model;
independent input, background and receptor evidence determine which
physical transfer parameters it can identify. For an optical source, freeze
the column units, frame-to-stimulus mapping, baseline formula and relationship
between records from the same animal before treating a channel as quantitative.
Presynaptic calcium and vesicle fluorescence constrain their own observables.
An OCT-only MBON pre/post pair needs its matched control odor and time-matched
sham to distinguish odor-specific depression from drift.

Test PN→KCγ input plasticity separately from KC→MBON output plasticity.
Inspect the saved plastic edge mask for the targeted bodies. For a somatic
EPSP, constrain recruitment by the stimulation, baseline EPSP and input
resistance before inferring a synaptic weight change. Check forward/reverse
order, both single stimuli and drift; keep the 15- and 50-minute readouts
separate and group validation by animal or a genuinely independent protocol.
Known directions from literature are mechanism constraints. Quantitative
validation requires records independent of parameter selection.

## Match the observation, not a convenient array

- Calcium/GCaMP != raw voltage or spike count. Include the observation dynamics,
  exposure integration, sampling, baseline and normalization used by the source.
- Frame-averaged joint angles do not recover instantaneous high-rate velocities.
  The rejected linear FeCO velocity pilot is not a native sensory encoder.
- RGB coefficients, absorbed photons, irradiance and calibrated in-vivo dose are
  different quantities. Preserve units and specimen/temperature assumptions.
- Preserve graded signaling and recurrent receptor input where represented by
  the source. Uniform spiking LIF is a tested numerical hypothesis, not universal
  biological coverage of every class.

For stochastic models distinguish same-stream reproducibility from equality in
distribution. Test means, variability, temporal correlation, tails and downstream
response on declared independent seeds. A finite sample cannot prove all-input
biological identity; report its scope and planned falsification.
