---
name: write-dockerfiles
description: Use when writing Dockerfiles.
---

# Write Dockerfiles

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use official Dockerfile reference: https://docs.docker.com/reference/dockerfile/

## Rules

- Start with `# syntax=docker/dockerfile:1` unless the repo already standardizes otherwise.
- Use `.dockerignore`; do not send huge build contexts accidentally.
- Prefer multi-stage builds for compiled artifacts.
- Put stable dependency layers before frequently changing source layers.
- Use BuildKit cache mounts for package managers and compiler caches when appropriate.
- Pin base image families enough for reproducibility, especially CUDA/toolkit images.
- Keep runtime images smaller than build images when practical.
- Do not bake secrets, tokens, Kaggle keys, SSH keys, or notebook auth URLs into images.

## Highload GPU Notes

For C++/CUDA projects, separate dependency/toolchain image layers from source. Keep `build/`, `target/`, CUDA caches, and profiler outputs out of final runtime layers unless explicitly needed.
