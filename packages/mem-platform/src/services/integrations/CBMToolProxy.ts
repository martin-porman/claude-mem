import { CBMClient, type CBMTool } from './CBMClient.js';

const CBM_TOOL_PREFIX = 'cbm_';

const ROUTING_HINTS: Record<string, string> = {
  search_graph: 'Search the code graph by label, name pattern, file pattern, degree filters',
  trace_call_path: 'Trace call chains — who calls a function and what it calls',
  detect_changes: 'Map git diff to affected symbols with blast radius and risk classification',
  query_graph: 'Execute Cypher-like graph queries (read-only)',
  get_graph_schema: 'Get node/edge counts, relationship patterns, property definitions per label',
  get_code_snippet: 'Read source code for a function by qualified name',
  get_architecture: 'Get codebase overview: languages, packages, routes, hotspots, clusters',
  search_code: 'Grep-like text search within indexed project files',
  semantic_query: 'Vector search across the entire code graph',
  manage_adr: 'CRUD for Architecture Decision Records',
  index_repository: 'Index a repository into the code graph',
  list_projects: 'List all indexed projects with node/edge counts',
  delete_project: 'Remove a project and all its graph data',
  index_status: 'Check indexing status of a project',
  ingest_traces: 'Ingest runtime traces to validate HTTP_CALLS edges',
};

export class CBMToolProxy {
  private client: CBMClient;
  private tools: CBMTool[] = [];

  constructor(client: CBMClient) {
    this.client = client;
  }

  async initialize(): Promise<void> {
    if (!this.client.isAvailable()) return;
    this.tools = await this.client.listTools();
  }

  getTools(): CBMTool[] {
    if (!this.client.isAvailable()) return [];

    return this.tools.map((tool) => ({
      name: `${CBM_TOOL_PREFIX}${tool.name}`,
      description: ROUTING_HINTS[tool.name] || tool.description,
      inputSchema: tool.inputSchema,
    }));
  }

  async handleCall(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!name.startsWith(CBM_TOOL_PREFIX)) {
      return { error: `Unknown tool: ${name}` };
    }

    const cbmToolName = name.slice(CBM_TOOL_PREFIX.length);
    return this.client.call(cbmToolName, args);
  }

  getToolNames(): string[] {
    return this.getTools().map((t) => t.name);
  }
}