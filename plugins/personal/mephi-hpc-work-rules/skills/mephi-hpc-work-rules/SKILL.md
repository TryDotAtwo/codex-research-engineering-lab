---
name: mephi-hpc-work-rules
description: Use when helping with NRNU MEPhI HPC, ssh mephi, vokirova, basis, kaf12, SLURM sbatch jobs, MEPhI cluster file transfers, software setup, or partition/resource selection.
---

# MEPhI HPC Work Rules

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use this skill before giving or running commands for MEPhI HPC work.

For detailed command templates, storage notes, partition details, and source
links, load `references/operational-details.md` only when needed.

## Active Contract

- Entity: `mephi_hpc_work_rules`
- State: `active`
- Account login: `vokirova`
- Entry command: `ssh mephi`
- Current priority second hop: `ssh basis`
- Current priority partition: `kaf12`
- Current submit command: `sbatch -p kaf12 start.sh`
- Job data root: `/mnt/pool/6/vokirova`
- User software roots: `/mnt/pool/3/vokirova`, `/mnt/pool/4/vokirova`

## Secret Safety

Never reveal, print, copy into chat, upload, or send private key contents, the
private key passphrase, or command output containing either. The private key path
may be referenced only as a path:

```text
~/.ssh/MEPHI/id_rsa_mephi_hpc
```

The `.pub` key may be sent only to MEPhI HPC administrators for access
registration or key replacement. Do not ask the user to type a passphrase into
chat; the user handles passphrase prompts locally in the terminal.

## Built-In Codex Terminal Gateway

Always use the built-in Codex terminal as the single command gateway for MEPhI
HPC work. Do not open, target, paste into, or depend on external `cmd.exe`,
Windows Terminal, or GUI terminal windows for routine cluster work.

Codex may run local preparation, SSH, file transfer, SLURM submission, status
checks, and output reads through the built-in terminal. The assistant must relay
the important command output to the user, including job id, job directory,
status, and `slurm-<id>.out` contents.

When the user needs to enter terminal commands, write those commands in chat as
explicit fenced command blocks. Do not put MEPhI HPC commands into the clipboard,
do not hide them behind clipboard automation, and do not silently paste command
blocks. The user should be able to inspect the exact commands in chat before
running them in the built-in Codex terminal.

If sandboxing substitutes or blocks `ssh`, use the real OpenSSH binary path when
needed:

```text
C:\Windows\System32\OpenSSH\ssh.exe
```

When remote SSH requires unsandboxed execution, request approval for that exact
remote action. Do not work around this by opening an external terminal window.

## Compute Rule

All computations must run through SLURM `sbatch`; never run compute payloads
directly through `ssh`, on `hpc.mephi.ru`, or on login/head/management nodes.

Safe compute pattern:

```bash
cd /mnt/pool/6/vokirova/<jobname>
sbatch -p kaf12 start.sh
```

For every compute task:

- use one job directory under `/mnt/pool/6/vokirova/<jobname>`;
- create or update a SLURM job script;
- submit with `sbatch`, normally `sbatch -p kaf12 start.sh`;
- capture and report the job id;
- check with `scontrol show job <id>`;
- read output from `slurm-<id>.out`.

If a requested action would compute directly on a login/head node, refuse that
specific action and provide the compliant `sbatch` alternative.

## Partition And Resource Rules

For the known approved workflow, use `basis:kaf12` unless the user explicitly
asks for another farm and the partition policy allows it.

For ordinary CPU applications:

- recommended: `unicluster:cpu`, `basov:cpu`;
- allowed: `cherenkov:cpu`, `tensor:cpu`;
- forbidden for ordinary CPU use: `cherenkov:avx2`, `cherenkov:gpu`,
  `tensor:avx512`, `tensor:gpu`, `basis:gpu`.

GPU partitions are only for applications that really use GPU acceleration.
Choosing a forbidden partition is a serious rules violation.

Use the existing valid scaling result for this workload and partition. When width is unknown or the workload materially changes, use scaling tests at `1, 2, 4` to choose the allocation. Prefer many small jobs over one excessively wide job.

## Software And Storage

- Use `/mnt/pool/6/vokirova/<jobname>` for calculation input/output.
- Use `/mnt/pool/3/vokirova` or `/mnt/pool/4/vokirova` for user-installed
  software.
- Do not use the home directory for applications, large datasets, or calculation
  outputs.
- Do not use `sudo`, `su`, or `apt install`.
- Use Python `venv` for all `pip` installs and Python project execution;
  `proot` is allowed.
- Do not rely on internet access from compute nodes. Prepare dependencies before
  compute jobs run: install into a persistent `venv` under `/mnt/pool/3/vokirova`
  or `/mnt/pool/4/vokirova`, or use an offline wheelhouse staged under
  `/mnt/pool/6/vokirova/<jobname>`.
- SLURM compute scripts should activate an existing `venv` and run the workload.
  Avoid `pip install` or network downloads inside compute jobs unless they use a
  staged offline wheelhouse.
- HPC storage is not a backup system; important results need external copies.

## Response Behavior

Before proposing or running HPC commands:

1. Route the work through the built-in Codex terminal.
2. When the user must type a command, show the exact fenced command. Run
   already-authorized routine terminal operations directly and relay their
   relevant outcome. Never insert commands via the clipboard.
3. If `ssh` is sandbox-substituted or blocked, use
   `C:\Windows\System32\OpenSSH\ssh.exe` with approval when needed.
4. Classify the action as setup, transfer, compile, queue inspection, or
   computation.
5. For computation, convert it into a SLURM job script and `sbatch` submission.
6. Keep jobs under `/mnt/pool/6/vokirova/<jobname>`.
7. Select a compliant partition.
8. Ensure Python commands use a prepared `venv`; compute nodes may have no
   internet.
9. Avoid stdout/stderr redirection for beginners unless there is a clear reason.
10. Always report the job id and output file path after submission.

Known verified test: `job_id=31060`, `partition=kaf12`, `state=COMPLETED`,
`exit=0:0`, output `Hello`.
