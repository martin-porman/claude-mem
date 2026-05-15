# Memory Platform — Development Journal

## 2026-05-15: Project Kickoff

### Goal
Create a unified MCP server + plugin that combines **claude-mem** (session memory) with **codebase-memory-mcp** (code graph intelligence) into a single installable package for Claude Code, OpenCode, and Codex.

### Key Insight: Overlap Analysis

Three claude-mem skills directly overlap with CBM capabilities and should be upgraded to route through CBM when available:

| claude-mem Skill | Current Behavior | CBM Upgrade Path |
|---|---|---|
| **`/learn-codebase`** | Brute-reads every source file (token-expensive, no persistence) | Route to `cbm_get_architecture` + `cbm_index_repository` for structural overview, then `cbm_search_graph` for targeted deep-dives |
| **`/knowledge-agent`** | Builds corpus from observations only | Enrich corpus with `cbm_get_architecture` data — function signatures, call chains, dependency graphs alongside session memory |
| **`/smart-explore`** | Local tree-sitter parsing (10 languages, no cross-file analysis) | Route to `cbm_search_graph` / `cbm_trace_call_path` / `cbm_get_code_snippet` when project is indexed (155 languages, persistent graph) |

### Architecture Decision: Approach C (Hybrid Proxy)

```
AI Agent (Claude Code / OpenCode / Codex)
  │
  ▼  Single MCP server: "mem-platform"
  │
  claude-mem worker (port 37700)
    ├── Memory tools (native): search, timeline, get_observations, memory_*, corpus tools
    ├── Smart-explore: smart_search, smart_outline, smart_unfold
    ├── Code graph tools (proxied): cbm_search_graph, cbm_trace_call_path, cbm_get_architecture, etc.
    │       │
    │       ▼  MCP stdio (child process)
    │   codebase-memory-mcp binary
    │       └── SQLite graph, 155 language parsers, embeddings, watcher
    │
    └── Unified SessionStart context injection (memory + routing directives)
```

### Repository Location

```
/home/martin/memory-platform/
```

Git remote will be set when pushing to GitHub. Currently local-only.

### Files Created

```
memory-platform/
├── .gitignore
├── package.json                          # npm workspaces root
├── docs/
│   └── superpowers/
│       └── specs/
│           └── 2026-05-15-memory-platform-design.md   # Full design spec
├── packages/
│   ├── upstream/
│   │   ├── claude-mem/                  # Git subtree (full source)
│   │   └── cbm/                         # Git subtree (full source)
│   ├── mem-platform/                     # New unified package
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   └── server/
│   │   │       ├── index.ts              # MCP stdio entry point
│   │   │       └── UnifiedMCPServer.ts  # Merges memory + CBM proxy tools
│   │   └── plugin/
│   │       ├── .claude-plugin/
│   │       │   └── plugin.json
│   │       ├── .mcp.json                 # MCP server registration
│   │       ├── CLAUDE.md                 # Routing directives
│   │       └── package.json
│   └── cbm-bin/                          # Downloaded CBM binary goes here
├── scripts/
│   └── fetch-cbm.js                     # Downloads CBM binary from GitHub releases
└── tests/
    ├── integration/
    └── e2e/
```

### Key Code: CBMClient.ts (MCP Subprocess Client)

```typescript
// Spawns codebase-memory-mcp as child process, speaks MCP JSON-RPC over stdio
// Auto-restarts on crash (max 3 attempts)
// Graceful degradation: returns helpful message when binary not found

export class CBMClient {
  private process: ChildProcess | null = null;
  private client: Client | null = null;
  
  async start(): Promise<boolean> {
    // Spawns CBM binary, connects MCP client
    // Returns false if binary not available (tools return install message)
  }
  
  async call(tool: string, args: Record<string, unknown>): Promise<unknown> {
    // Proxies tool calls to CBM subprocess
  }
  
  async stop(): Promise<void> {
    // SIGTERM → 5s timeout → SIGKILL
  }
}
```

### Key Code: CBMToolProxy.ts (Tool Proxy with cbm_ Prefix)

```typescript
// Wraps all 14 CBM tools as cbm_* in the unified MCP server
// Adds routing hints for LLM context (what each tool is for)
// Returns single fallback tool when CBM not available

const CBM_ROUTING_HINTS: Record<string, string> = {
  search_graph: 'Search the code graph by label, name pattern, file pattern, or degree filters',
  trace_call_path: 'Trace call chains — who calls a function and what it calls',
  get_architecture: 'Get codebase overview: languages, packages, routes, hotspots, clusters',
  // ... 14 tools total
};
```

### Key Code: UnifiedMCPServer.ts (Single Entry Point)

```typescript
// Merges claude-mem's memory/search/corpus tools with CBM's 14 proxied tools
// When CBM is not available, returns single cbm_index_repository tool with install message
// All tools available through one MCP connection

export class UnifiedMCPServer {
  getAllTools(): UnifiedMcpTool[] {
    return [...this.memoryTools, ...this.getCBMTools()];
  }
}
```

### Git Subtrees (for upstream updates)

```bash
# Pull upstream claude-mem changes:
git subtree pull --prefix=packages/upstream/claude-mem claude-mem main

# Pull upstream CBM changes:
git subtree pull --prefix=packages/upstream/cbm cbm main
```

### Remaining Work (Priority Order)

1. **Build system** — Wire TypeScript compilation, copy claude-mem source into `mem-core`
2. **CBMIndexManager** — Auto-detect project root, call `cbm_index_repository` on first connection
3. **Smart-explore routing** — Route to `cbm_search_graph` when CBM has project indexed, fall back to local tree-sitter
4. **Learn-codebase upgrade** — Use `cbm_get_architecture` instead of brute-reading every file
5. **Knowledge-agent enrichment** — Inject `cbm_get_architecture` data into corpora
6. **Unified hook system** — Merge claude-mem's hooks with CBM's PreToolUse reminder
7. **Install script** — `npx mem-platform install` for Claude Code / OpenCode / Codex
8. **E2E tests** — Verify unified tools list, CBM proxy calls, graceful degradation

### Current .env Configuration (claude-mem)

```bash
# ~/.claude-mem/.env
ANTHROPIC_AUTH_TOKEN=<Z.ai token>
ANTHROPIC_BASE_URL=https://api.z.ai/api/anthropic
ANTHROPIC_DEFAULT_OPUS_MODEL=glm-4.7
ANTHROPIC_DEFAULT_SONNET_MODEL=glm-4.7
ANTHROPIC_DEFAULT_HAIKU_MODEL=glm-4.5-air
```

```json
// ~/.claude-mem/settings.json (relevant keys)
{
  "CLAUDE_MEM_PROVIDER": "claude",
  "CLAUDE_MEM_CLAUDE_AUTH_METHOD": "cli",
  "CLAUDE_MEM_CHROMA_ENABLED": "true",
  "CLAUDE_MEM_SEMANTIC_INJECT": "true",
  "CLAUDE_MEM_TIER_ROUTING_ENABLED": "true"
}
```

**Knowledge Agent Issue:** The Z.ai proxy with `glm-4.7` may not support Claude Agent SDK's session resume protocol, which `prime_corpus` / `query_corpus` relies on. This needs verification — if resume doesn't work, knowledge agents will need to be re-primed for every query (expensive) or routed through a compatible provider.

### Comparison Document

Updated at: `/home/martin/CLAUDE-Skills-pplugins-MCP/memory-2 repo comparsion.md`
- Sections 1-6: Original comparison (preserved)
- Section 7: Approach C decision, architecture diagram, repo structure, implementation phases, risk table