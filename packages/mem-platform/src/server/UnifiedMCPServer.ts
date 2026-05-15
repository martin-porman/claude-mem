import { CBMClient } from '../services/integrations/CBMClient.js';
import { CBMToolProxy } from '../services/integrations/CBMToolProxy.js';

export interface UnifiedMcpTool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  handler: (args: Record<string, unknown>) => Promise<{ content: Array<{ type: 'text'; text: string }> }>;
}

const CBM_ROUTING_HINTS: Record<string, string> = {
  search_graph: 'Search the code graph by label, name pattern, file pattern, or degree filters',
  trace_call_path: 'Trace call chains inbound and outbound from a function. Use for understanding dependencies and callers.',
  detect_changes: 'Map uncommitted git changes to affected symbols with blast radius and risk classification',
  query_graph: 'Execute Cypher-like graph queries. Use for complex relationship queries.',
  get_graph_schema: 'Get node/edge counts, relationship patterns, and property definitions. Run this FIRST when exploring a new project.',
  get_code_snippet: 'Read source code for a function by its qualified name. Use after search_graph to drill into specific code.',
  get_architecture: 'Get a codebase overview: languages, packages, routes, hotspots, clusters. Use when starting work on a project.',
  search_code: 'Grep-like text search across indexed project files. Use for finding specific strings or patterns.',
  semantic_query: 'Vector similarity search across the entire code graph. Use for finding related code.',
  manage_adr: 'Create, read, update, or delete Architecture Decision Records',
  index_repository: 'Index a repository into the code graph. Run this when starting work on a new project.',
  list_projects: 'List all indexed projects with node/edge counts',
  delete_project: 'Remove a project and all its graph data',
  index_status: 'Check indexing status of a project',
  ingest_traces: 'Ingest runtime traces to validate HTTP_CALLS edges',
};

export class UnifiedMCPServer {
  private cbmClient: CBMClient;
  private cbmProxy: CBMToolProxy;
  private memoryTools: UnifiedMcpTool[] = [];

  constructor() {
    this.cbmClient = new CBMClient();
    this.cbmProxy = new CBMToolProxy(this.cbmClient);
  }

  async start(): Promise<void> {
    await this.cbmClient.start();
    await this.cbmProxy.initialize();
  }

  async stop(): Promise<void> {
    await this.cbmClient.stop();
  }

  getAllTools(): UnifiedMcpTool[] {
    return [...this.memoryTools, ...this.getCBMTools()];
  }

  getCBMTools(): UnifiedMcpTool[] {
    if (!this.cbmClient.isAvailable()) {
      return [{
        name: 'cbm_index_repository',
        description: 'Index a repository into the code graph. Required before other cbm_* tools work. Install codebase-memory-mcp binary first.',
        inputSchema: {
          type: 'object' as const,
          properties: {
            repo_path: { type: 'string', description: 'Absolute path to the repository to index' },
          },
          required: ['repo_path'],
        },
        handler: async () => ({
          content: [{ type: 'text' as const, text: 'codebase-memory-mcp binary not found. Run: curl -fsSL https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/install.sh | bash' }],
        }),
      }];
    }

    const proxyTools = this.cbmProxy.getTools();
    return proxyTools.map((tool) => ({
      name: tool.name,
      description: CBM_ROUTING_HINTS[tool.name.replace('cbm_', '')] || tool.description,
      inputSchema: tool.inputSchema,
      handler: async (args: Record<string, unknown>) => {
        const result = await this.cbmProxy.handleCall(tool.name, args);
        const text = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        return { content: [{ type: 'text' as const, text }] };
      },
    }));
  }

  registerMemoryTools(tools: UnifiedMcpTool[]): void {
    this.memoryTools = tools;
  }
}