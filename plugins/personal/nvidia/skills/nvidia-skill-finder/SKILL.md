---
name: nvidia-skill-finder
description: Find or install a current NVIDIA skill when the user requests catalog discovery or a specific missing capability calls for it.
---

# NVIDIA skill discovery

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use the installed GPU, CUDA or inference skill directly when it covers the task. A request to benchmark a kernel, read a profile or diagnose a GPU job can usually proceed from the project and its tools.

For a discovery request or a genuine capability gap, check the installed catalog first. To identify an external skill, consult the live NVIDIA catalog and verify the proposed target. The [upstream discovery reference](../../upstream/nvidia-skill-finder/SKILL.md) supplies catalog URLs, taxonomy and installation details. Its catalog-first procedure applies inside the discovery task. A request to install a named skill authorizes that target within the stated scope, subject to the platform's required approvals. A recommendation alone leaves installation to the user.
