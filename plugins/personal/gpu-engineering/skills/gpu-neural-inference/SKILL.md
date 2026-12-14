---
name: gpu-neural-inference
description: Use when optimizing, benchmarking, quantizing, exporting, or validating MLP or Transformer inference on NVIDIA GPUs, including fixed-shape scorer models and Blackwell low-precision paths.
---

# GpuNeuralInference

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Router for model execution. Use HighloadGpu for generic CUDA/profiling and GpuBeamSearch for frontier/search pipeline semantics.

## Route

- Model microbatch, execution slots, CUDA streams, and isolated throughput: `benchmark-gpu-inference`
- QKV/attention/FFN/residual/LayerNorm fusion and persistent scheduling: `optimize-transformer-hot-paths`
- FP32/FP16/NVFP4/MXFP4 artifacts and SM120 kernels: `build-blockscaled-inference`
- Numerical diagnostics and task-level quality: `validate-inference-quality`

For kernel design, use the register and warp analysis in `write-cuda-hot-paths`. Map the actual MMA result fragment into the vector epilogue and the next input. Check what must be exchanged across lanes and what can stay packed. Preserve the trained connectivity, rounding points and output identities. A change to shared weights or fan-in is a model change.

## Invariants

- Preserve model architecture, source activation, head semantics, preprocessing, and output ordering.
- Quantized weights are offline encoded; do not quantize immutable weights in the hot path.
- A fast isolated GEMM is evidence, not end-to-end inference proof.
- Promote only target-hardware paths that pass both numerical and task-level quality gates.
