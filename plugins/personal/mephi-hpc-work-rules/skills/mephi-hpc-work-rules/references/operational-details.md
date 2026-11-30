# MEPhI HPC Operational Details

Load this file only when exact templates, edge cases, or source links are
needed. The short `SKILL.md` contains the mandatory rules.

## Safe Hello World Template

Create a job directory:

```bash
job=hello-codex-$(date +%Y%m%d-%H%M%S)
dir=/mnt/pool/6/vokirova/$job
mkdir -p "$dir"
cd "$dir"
```

Create `start.sh`:

```bash
cat > start.sh <<'EOF'
#!/bin/bash
#SBATCH --nodes=1
#SBATCH --ntasks-per-node=1
#SBATCH --time=00:01:00

cd "$SLURM_SUBMIT_DIR"
echo Hello
EOF
chmod 700 start.sh
```

Submit:

```bash
jid=$(sbatch -p kaf12 start.sh | awk '{print $4}')
echo JOB_ID=$jid
```

Check:

```bash
scontrol show job "$jid"
cat "slurm-$jid.out"
```

## Job Checking Commands

```bash
scontrol show job <id>
cat slurm-<id>.out
sstat -a -j <id>
scancel <id>
```

Default stdout/stderr normally appears as `slurm-<id>.out` in the directory
where `sbatch` was executed. For beginners, avoid custom stdout/stderr
redirection unless there is a clear reason.

## Storage Details

- `/home`: small configuration, key, and infrastructure files only.
- `/mnt/pool/3/vokirova`: user software and environments.
- `/mnt/pool/4/vokirova`: user software and environments.
- `/mnt/pool/6/vokirova/<jobname>`: calculation input/output data.
- `/tmp`: temporary per-job scratch only when staged inside a SLURM job.

Do not run multiple independent jobs from the same directory if temporary or
output file names can collide.

## Software Details

Do not use:

```bash
sudo
su
apt install
```

Python packages:

```bash
python3 -m venv /mnt/pool/3/vokirova/venvs/<name>
source /mnt/pool/3/vokirova/venvs/<name>/bin/activate
pip install <package>
```

Compute nodes may not have internet access. Do not depend on `pip install`
from public indexes inside SLURM compute jobs. Prepare the environment before
submitting compute jobs, then activate it in the job script:

```bash
source /mnt/pool/4/vokirova/venvs/<name>/bin/activate
python3 workload.py
```

If dependencies must be installed without network access, stage wheels in the
job directory and install from that wheelhouse:

```bash
python3 -m venv /mnt/pool/4/vokirova/venvs/<name>
source /mnt/pool/4/vokirova/venvs/<name>/bin/activate
pip install --no-index --find-links /mnt/pool/6/vokirova/<jobname>/wheelhouse <package>
```

Set required environment variables inside the job script, not only in the
interactive shell.

If a system package is missing, ask MEPhI HPC administrators instead of trying a
privileged install.

## Partition Details

Ordinary CPU:

- recommended: `unicluster:cpu`, `basov:cpu`;
- allowed: `cherenkov:cpu`, `tensor:cpu`;
- forbidden for ordinary CPU: `cherenkov:avx2`, `cherenkov:gpu`,
  `tensor:avx512`, `tensor:gpu`, `basis:gpu`.

Vectorized applications:

- AVX2 applications: prefer `cherenkov:avx2`;
- AVX512 applications: prefer `tensor:avx512`;
- CPU partitions remain allowed when appropriate.

GPU applications:

- GPU partitions are allowed only when the application really supports and uses
  GPU acceleration.
- Do not place CPU-only workloads on GPU partitions.

## Resource Selection Details

Choose resources from measurements:

- test `1, 2, 4` cores;
- when relevant, test `1, 2, 4` sockets;
- when relevant, test `1, 2, 4` nodes.

Stop increasing resource width before runtime multiplied by used threads exceeds
twice the single-thread baseline. If walltime is still too long, split the task
instead of making one oversized job.

## File Transfer

Prefer OpenSSH and scoped `scp` or `rsync` workflows:

```bash
scp -r <local-path> mephi:/mnt/pool/6/vokirova/<jobname>
scp -r mephi:/mnt/pool/6/vokirova/<jobname>/slurm-<id>.out <local-path>
```

If syncing large trees to `/mnt/pool/6`, avoid expensive delta scans when
possible. When `rsync` is necessary, prefer:

```bash
rsync --whole-file --inplace
```

## Sources

- MEPhI HPC FAQ: `https://it.mephi.ru/hpc/faq`
- OpenSSH Unix: `https://it.mephi.ru/hpc/openssh`
- OpenSSH WSL: `https://it.mephi.ru/hpc/openssh-wsl`
- PuTTY note: `https://it.mephi.ru/hpc/putty`
- Account request/renewal: `https://it.mephi.ru/hpc/join`
- HPC usage rules: `https://it.mephi.ru/hpc/usage`
- HPC resources: `https://it.mephi.ru/hpc/perfomance`
- User guide PDF: `https://ut.mephi.ru/pdf/projects/hpc/unicluster/userguide.pdf`
- Mailing list: `https://lists.mephi.ru/listinfo/hpc`

Local reference snapshot:

- `mephi_hpc_work_rules_sources.md`
- `docs/deployment/mephi_hpc_operating_rules.md`
- `docs/contracts/SUMMARY.md`
