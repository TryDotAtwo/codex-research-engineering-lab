# Multi-GPU Patterns

## Design Pattern

- Use one owner and one writer per mutable buffer.
- Use double buffers or rings for producer/consumer overlap. Publish async state only after events or fences make writes visible.
- Avoid global barriers unless correctness requires a global count, threshold, rebalance, checkpoint, or collective.
- Prefer NCCL for collectives and GPU-to-GPU exchange. Verify collective ordering is identical on all ranks.
- Confirm topology: same node vs multi-node, PCIe/NVLink, peer access, NUMA, NIC binding, and container visibility.
- Overlap compute and communication only after the non-overlapped version is correct and measurable.

## Failure Smells

- Single-GPU passes but multi-GPU fails: suspect ownership, capacity per rank, stale state, or collective ordering.
- Silent stall: inspect rank logs and NCCL/stream progress before adding backpressure.
- Good single-GPU kernels but poor scaling: inspect exchange volume, load imbalance, host launch serialization, topology, and synchronization.
- Backpressure that hides overflow may mask the bug that larger GPU counts need to expose.
