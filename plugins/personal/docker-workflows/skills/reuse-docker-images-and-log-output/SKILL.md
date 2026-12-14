---
name: reuse-docker-images-and-log-output
description: Use when reusing Docker images or logs.
---

# Reuse Docker Images And Log Output

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use this skill to keep Docker workspaces clean and observable. Load
`references/reuse-and-logs.md` when a detailed checklist is needed.

## Image Reuse Policy

- Inspect existing images/tags, project scripts, Compose files, and Dockerfiles.
- Reuse existing repo image names unless there is a concrete reason to add one.
- Keep dependency/toolchain layers stable and source copies late for cache reuse.
- A build does not authorize cleanup. When cleanup is requested, apply its existing scope to identified regenerable images or containers. Preserve unique volumes, checkpoints and unowned data.

## Container Log Rule

Long-running containers must write useful progress to stdout/stderr so `docker logs` and Compose logs work.

- Prefer foreground processes.
- Stream key progress and failure lines to stdout/stderr.
- Use unbuffered Python or explicit flushing for live logs.
- Use `exec "$@"` in shell entrypoints.

Use the build output to answer a cache-reuse question. Inspect container logs when progress visibility is the question.
