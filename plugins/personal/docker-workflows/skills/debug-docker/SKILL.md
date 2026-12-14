---
name: debug-docker
description: Use when debugging Docker failures.
---

# Debug Docker

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Start with facts before changing files.

## Inspect

- `docker version`, `docker info`
- `docker compose ps`, `docker compose logs --tail=200 <service>`
- `docker ps -a`, `docker images`, `docker volume ls`
- `docker inspect <container>` when env, mounts, entrypoint, or GPU device wiring is unclear
- `docker system df` before cleanup

## Isolate CI container failure stages

- Check access to Docker and available disk, then pull the selected image in a
  bounded step. Pin the verified image by digest when downstream checks rely
  on its toolchain. A cold-cache image notice can precede a successful pull.
- Start that image with `docker run --pull=never` and check the required tool
  versions and library locations. Run compilation and tests as separate phases
  with identifiable exit statuses. Distinguish missing image, startup failure,
  build failure and test failure using the status of the phase that failed.
- Keep tests that do not depend on the container runnable independently. In
  restricted projects, publish the permitted stage and result only and keep
  raw diagnostics at the authorized destination.

[Docker run pull policy](https://docs.docker.com/reference/cli/docker/container/run/#pull)

## Cleanup Rule

A debugging request alone does not authorize deletion. For requested cleanup, use the authorized targets and check ownership and recoverability. Get separate authorization for a broader prune, volumes or unique data outside that scope.

## Windows/WSL Notes

Check Docker Desktop status, WSL integration, path mounts, line endings, and whether commands are running in PowerShell vs WSL. For GPU containers on Windows, confirm WSL2 + NVIDIA driver support and test `nvidia-smi` inside a Linux container.

## Docker Desktop Restart Rule

Avoid full Docker Desktop restarts as a first response; inspect status and logs first. If a full reset is necessary on Windows, use this order:

1. Stop or quit Docker Desktop.
2. Run `wsl --shutdown`.
3. Start Docker Desktop again and wait until the daemon is ready.
4. Recheck `docker version`, `docker info`, and the affected Compose services.
