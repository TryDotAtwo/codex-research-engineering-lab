# Warp layout for exact frontiers

## Choose the physical coordinates

Work backward from the next consumer. What exact output does one lane own, what must it read, and which of those inputs are shared by other moves or lanes? Keep the current layer immutable throughout a pull. Load a word into a register, perform independent permutations of that input, combine the results, exclude visited bits and publish once. Keep the final result separate from the input. Feeding one move's output into the next can turn two edges into one.

For an injective binary rank, consider nested groups of bits for the word, lane, block, device and node. With 64 bits per lane and 32 lanes, a full warp handles 2048 positions. An XOR difference between two move masks confined to those 11 local bits means both require the same source tile. A placement that groups common differences may save more loads than placing individual moves locally. Estimate the number of distinct source tiles per destination tile, the traffic to the busiest peer and the cost of the new encoding. Keep the owner map fixed when isolating a change inside a warp.

For inverse affine actions, test whether varying the low 11 output bits can change the high source bits. If so, one source tile is insufficient. Similarly, a shuffle of whole words requires source word addresses independent of the low six output bits. Check the remaining within-word permutation separately. For partial, noninvertible or irregular actions prove complete predecessor coverage or use a different traversal.

## Example with XOR moves

Assume a cyclic owner map over P power-of-two partitions with equal power-of-two local domains. Global rank is local_rank * P + owner. Decompose each global XOR mask m once. The peer delta is m & (P-1). With d = m / P, the source tile delta is d >> 11, lane delta is (d >> 6) & 31 and bit delta is d & 63. Group moves by the pair (peer delta, tile delta). Keep descriptors immutable for the whole consuming launch. Retain the logical-to-physical owner map.

For complete aligned tiles, assign an entire warp to each destination tile. The following fragment assumes all 32 lanes, uniform loop bounds, readable current planes indexed by logical owner, distinct planes for next and visited, and exclusive output word ownership. The helper permute_bits(x,b) returns a word whose bit i is input bit i XOR b in the sense of indexing x[i ^ b].

```cuda
const unsigned lane = threadIdx.x & 31u;
const unsigned all = 0xffffffffu;
const uint64_t word = (tile << 5) + lane;  // tile is uint64_t
const uint64_t old = visited[word];
uint64_t hits = 0;
for (unsigned j = 0; j < group_count; ++j) {
    if (__all_sync(all, (hits | old) == UINT64_MAX)) break;
    const auto g = groups[j];
    const uint64_t base = (tile ^ g.tile_delta) << 5;
    const unsigned long long src = current[owner ^ g.peer_delta][base + lane];
    for (unsigned h = g.begin; h < g.end; ++h) {
        const unsigned k = offsets[h];  // in [0,2048)
        const unsigned x = k >> 6;
        const auto v = x ? __shfl_xor_sync(all, src, int(x)) : src;
        hits |= permute_bits(v, k & 63u);
    }
}
const uint64_t fresh = hits & ~old;
next[word] = fresh;
visited[word] = old | fresh;
```

A saturated lane can still supply another lane. Never exit it alone before a required shuffle. The shuffles exchange registers, providing no memory ordering for other locations. For singleton groups try a direct permuted source address. For a partial tile, use a tail path with valid sources and masked output bits. Keep block-wide reductions converged. The writer must also update counts, active indices, output and error state required by the consumer. With eight words per active tile, one ballot of nonempty words can elect one registrar per aligned group of eight. Preserve page registration and the capacity fallback. Avoid an atomic write to the output word merely to trigger registration when its sole writer will immediately store it.

## Push and communication

With competing writers combine bits only for the same full destination word at the same owner and layer. See [grouped updates](warp-grouped-updates.md). Publish only newly claimed bits for discovery. Keep every required label and parent for path enumeration. For CSR, broadcast row bounds for adjacent edges of one row. Skip empty rows in a prefix search. High-degree rows can span bounded tiles. Split mixed rows by the actual endpoint using a ballot. Process local claims directly and reserve exact ranges for remote endpoints. Validate tail lanes and preserve the ability to retry or return the last complete layer on overflow.

## Decide whether to retain the change

Compare equivalent traversals including exchange and layer completion. A shorter instruction chain can increase register pressure. Inspect the slowest warp roles when a block waits for an imbalanced tail. Price descriptor loads, 64-bit shuffles, early termination and active-index work. A lower number of source requests alone does not establish lower DRAM or link traffic. Reuse an existing matched run if it covers this layout and result contract.
