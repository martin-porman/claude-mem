# Memory Platform

Unified memory + code intelligence for AI coding agents. One plugin that combines:
- **claude-mem** — persistent session memory, observations, knowledge agents
- **codebase-memory-mcp** — code graph, call tracing, architecture overview

## Quick Start

### Install (Claude Code)
```bash
npx mem-platform install
```

### Install (OpenCode)
```bash
npx mem-platform install --ide opencode
```

### Install (Codex CLI)
```bash
npx mem-platform install --ide codex
```

Restart your coding agent. Memory persistence and code graph tools are now available.

## Tools

### Memory Tools (from claude-mem)
- `search` / `timeline` / `get_observations` — 3-layer memory search
- `memory_add` / `memory_search` / `memory_context` / `memory_forget` — team memory
- `build_corpus` / `prime_corpus` / `query_corpus` — knowledge agents
- `smart_search` / `smart_outline` / `smart_unfold` — AST code exploration

### Code Graph Tools (from codebase-memory-mcp, prefixed with `cbm_`)
- `cbm_search_graph` — search the code graph by name, label, file pattern
- `cbm_trace_call_path` — trace inbound/outbound call chains
- `cbm_get_architecture` — codebase overview (languages, packages, routes, hotspots)
- `cbm_detect_changes` — map git diff to affected symbols
- `cbm_get_code_snippet` — read source by qualified name
- `cbm_semantic_query` — vector similarity search across code
- `cbm_query_graph` — Cypher-like graph queries
- `cbm_manage_adr` — Architecture Decision Records
- `cbm_index_repository` — index a new project
- `cbm_list_projects` / `cbm_delete_project` / `cbm_index_status` — project management

## Architecture

```
AI Agent (Claude Code / OpenCode / Codex)
  │
  ▼  MCP stdio
  │
mem-platform MCP server
  ├── Memory tools (native claude-mem)
  ├── Smart-explore (local tree-sitter + CBM fallback)
  ├── CBM tools (proxied via stdio child process)
  │     │
  │     ▼
  │   codebase-memory-mcp binary
  │     └── SQLite graph, 155 language parsers, embeddings
  │
  └── Unified context injection (SessionStart hook)
```

When CBM binary is not available, `cbm_*` tools return a helpful install message and all other tools work normally.