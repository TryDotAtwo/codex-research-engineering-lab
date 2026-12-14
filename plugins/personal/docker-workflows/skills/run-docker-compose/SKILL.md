---
name: run-docker-compose
description: Use when editing Docker Compose.
---

# Run Docker Compose

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use Compose docs: https://docs.docker.com/compose/ and GPU Compose docs: https://docs.docker.com/compose/how-tos/gpu-support/

## Rules

- Prefer `docker compose` over legacy `docker-compose` unless the repo requires legacy.
- Read existing compose files and `.env` before changing ports, volumes, or profiles.
- Use named volumes for durable service data and bind mounts for active source trees.
- Keep secrets out of committed compose files; use env files or secret stores.
- For GPUs, set device reservations with `capabilities: [gpu]`; `count` and `device_ids` are mutually exclusive.
- For local dev, make service names, health checks, and logs easy to inspect.

## Verification

Use `docker compose config` to validate merged config, `docker compose ps` for state, and `docker compose logs <service>` for failures.
