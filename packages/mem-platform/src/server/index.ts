#!/usr/bin/env node

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { UnifiedMCPServer } from './UnifiedMCPServer.js';

const server = new Server(
  { name: 'mem-platform', version: '0.1.0' },
  { capabilities: { tools: {} } },
);

const unified = new UnifiedMCPServer();

server.setRequestHandler('tools/list', async () => {
  const tools = unified.getAllTools();
  return {
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  };
});

server.setRequestHandler('tools/call', async (request) => {
  const { name, arguments: args } = request.params;
  const tools = unified.getAllTools();
  const tool = tools.find((t) => t.name === name);

  if (!tool) {
    return {
      content: [{ type: 'text', text: `Unknown tool: ${name}` }],
      isError: true,
    };
  }

  try {
    return await tool.handler(args || {});
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: 'text', text: `Error: ${message}` }],
      isError: true,
    };
  }
});

async function main() {
  await unified.start();
  const transport = new StdioServerTransport();
  await server.connect(transport);

  const tools = unified.getAllTools();
  const cbmAvailable = unified.getCBMTools().length > 1;
  process.stderr.write(`mem-platform: started with ${tools.length} tools (CBM: ${cbmAvailable ? 'connected' : 'not available'})\n`);
}

main().catch((err) => {
  process.stderr.write(`mem-platform: fatal error: ${err}\n`);
  process.exit(1);
});