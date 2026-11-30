# Grouped exact updates on CUDA

## Establish the update contract

Compare a simple per-item atomic, warp aggregation, and a bounded tile
sort/reduce on the same exact keys. Capture duplicate multiplicity, distinct
words per warp/tile, global atomics, DRAM traffic, register count and spills,
occupancy, requested and reserved VRAM, and useful throughput. Include sparse
and concentrated outputs, and charge scratch, routing and result compaction.

## Warp aggregation

- Establish a valid-lane mask with a ballot at a known converged scope. On
  SM70+, match lanes on the full bitmap word address using
  __match_any_sync. All named lanes must execute the same intrinsic with
  the same mask. Grouping on a shortened key can silently merge distinct
  addresses.
- On SM80+ __reduce_or_sync operates on 32-bit unsigned values. For a 64-bit
  word either reduce both 32-bit halves or benchmark a compatible 32-bit
  bitmap layout. Match semantics and use the appropriate atomic for the
  actual stored word. Compare against the shuffle implementation on older
  targets. Verify lowering, registers, spills and timing.
- Have one elected lane issue atomicOr per word and distribute the prior
  bits to participating lanes. Choose one lane per newly claimed bit before
  publishing outputs. A popcount of a ballot masked with PTX %lanemask_lt
  computes the local rank for compaction; it does not replace allocation
  of a unique output range.
- Warp collectives do not provide memory ordering. A normal read/modify/write
  needs exclusive ownership of that word across concurrent blocks, kernels
  and peers. Publish ordered output using the protocol's events or barriers.
  Check replay and version tagging when a tile can be retried.

## Bounded batches and libraries

CUB BlockRadixSort plus group reduction and BlockScan is a tile-sized
baseline using shared storage. Resolve duplicates crossing tiles in the
authoritative bitmap/set or by exclusive ownership. A device-wide CUB radix
sort is a separate experiment with explicit input, output and temp storage.
Check which bits are sorted, preserve sentinel semantics, and query the
versioned API's item-count and offset bounds. Reuse scratch and measure the
full pass before increasing the tile count.

cuCollections is a baseline for GPU batch and cooperative exact hash sets
whose key width, sentinel policy, allocation and lifecycle fit its API.
A hash digest alone is not an exact identity unless injective on the supported
domain. For BFS with a rotating history, compare the same lookup/insert/retire
behavior and report tombstones or rebuilds, not only insert bandwidth.

- [CUDA Programming Guide 12.9.1, warp intrinsics](https://docs.nvidia.com/cuda/archive/12.9.1/cuda-c-programming-guide/index.html#warp-reduce-functions)
- [PTX ISA, lane mask special registers](https://docs.nvidia.com/cuda/parallel-thread-execution/index.html#special-registers-lanemask-lt)
- [CUB BlockRadixSort](https://github.com/NVIDIA/cccl/blob/main/cub/cub/block/block_radix_sort.cuh)
- [NVIDIA cuCollections](https://github.com/NVIDIA/cuCollections)
