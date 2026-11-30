# MEPhI HPC Work Rules Plugin

Local Codex plugin for enforcing the recorded MEPhI HPC operational rules.

## Purpose

Use this plugin when Codex helps with `ssh mephi`, the `vokirova` account,
the `basis` cluster, the `kaf12` partition, SLURM scripts, file transfers,
or software setup for MEPhI HPC.

The plugin is intentionally a rules-and-safety plugin. It does not contain
private key material, passphrases, or credentials.

## Core Contract

- Connect with `ssh mephi`; the account login is `vokirova`.
- Treat the private key and passphrase as non-shareable secrets.
- Use `ssh basis` for the current priority cluster.
- Submit computations only through SLURM, normally `sbatch -p kaf12 start.sh`.
- Use the built-in Codex terminal as the only MEPhI HPC command gateway.
- Do not open, target, paste into, or depend on external `cmd.exe` or Windows
  Terminal windows for routine cluster work.
- Write terminal commands to the user in chat as explicit command blocks; do not
  put cluster commands into the clipboard.
- Keep job files under `/mnt/pool/6/vokirova/<jobname>`.
- Install user software under `/mnt/pool/3/vokirova` or `/mnt/pool/4/vokirova`.
- Do not use `sudo`, `root`, or direct compute execution on login/head nodes.

## Sources

- https://it.mephi.ru/hpc/faq
- https://it.mephi.ru/hpc/openssh
- https://it.mephi.ru/hpc/openssh-wsl
- https://it.mephi.ru/hpc/putty
- https://it.mephi.ru/hpc/join
- https://lists.mephi.ru/listinfo/hpc
- https://it.mephi.ru/hpc/usage
- https://it.mephi.ru/hpc/perfomance
- https://ut.mephi.ru/pdf/projects/hpc/unicluster/userguide.pdf

## Verified Local Rule Snapshot

Known-good test:

- `job_id=31060`
- `partition=kaf12`
- `state=COMPLETED`
- `exit=0:0`
- `output=Hello`
