# Reranker Service Deployment Plan

> **For agentic workers:** Execute sequentially in this session; user authorized service deployment only.

**Goal:** Deploy a real Qwen3-VL-Reranker-2B worker and additive platform API without changing pages or existing retrieval behavior.
**Architecture:** Loopback worker, fixed version checkpoint and official inference adapter, bounded platform gateway for existing sample IDs, separate persistent backend configuration.
**Tech Stack:** Existing Python, PyTorch/CUDA, Transformers, FastAPI, urllib and SQLite. No frontend dependencies.
**Spec:** docs/superpowers/specs/2026-11-09-semantic-search-reranker-design.md (service-only execution amendment).

## Constraints

Preserve running embedding/generation/storage services and data. No page changes or browser testing. No secrets in repository. Back up before mutation. Actual performance and quality must be measured separately.

- [x] Inspect GPU, disk, dependencies, download source and fixed model/code versions.
- [x] Add failing request/score/gateway tests in deploy/semantic-search/test_reranker.py; run against absent implementation.
- [x] Implement bounded worker/client modules, additive platform routes, compatible settings persistence and worker startup.
- [x] Download official checkpoint, verify downloaded file hashes, run tests in server environment.
- [x] Back up live service and SQLite, deploy only changed service files and restart only owned API process.
- [x] Verify real single/batch scoring and connection test through public proxy; regress vector and generation endpoints.
- [x] Document endpoints, payload, versions, timings, restart/rollback instructions and pending user effect acceptance.

## Deployment evidence

2026-11-09: pinned checkpoint and file hashes verified; worker and public platform API ready. Backend 52 tests passed. Public real 1/20/50/100 image batches all succeeded. Original vector/generation/storage probes passed; dataset, image, history and candidate counts unchanged. Full metrics and API contract: deploy/semantic-search/reranker-api.md. Frontend and business rerank snapshot integration remain deferred by explicit user instruction.
