import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { spawn, type ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import { logger } from '../../upstream/claude-mem/src/utils/logger.js';

export interface CBMTool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export class CBMClient {
  private process: ChildProcess | null = null;
  private client: Client | null = null;
  private transport: StdioClientTransport | null = null;
  private binaryPath: string;
  private connected = false;
  private restartCount = 0;
  private maxRestarts = 3;

  constructor(binaryPath?: string) {
    this.binaryPath = binaryPath || this.findBinary();
  }

  private findBinary(): string {
    const candidates = [
      join(import.meta.dir, '..', '..', 'cbm-bin', 'codebase-memory-mcp'),
      join(process.env.HOME || '/root', '.local', 'bin', 'codebase-memory-mcp'),
      '/usr/local/bin/codebase-memory-mcp',
    ];

    for (const path of candidates) {
      if (existsSync(path)) return path;
    }

    logger.warn('CBMClient: binary not found, CBM tools will be unavailable');
    return '';
  }

  async start(): Promise<boolean> {
    if (!this.binaryPath || !existsSync(this.binaryPath)) {
      logger.warn('CBMClient: no binary available, skipping CBM integration');
      return false;
    }

    try {
      logger.info(`CBMClient: starting subprocess: ${this.binaryPath}`);

      this.process = spawn(this.binaryPath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env },
      });

      this.process.on('error', (err) => {
        logger.error(`CBMClient: subprocess error: ${err.message}`);
        this.connected = false;
      });

      this.process.on('exit', (code) => {
        logger.warn(`CBMClient: subprocess exited with code ${code}`);
        this.connected = false;
        if (this.restartCount < this.maxRestarts) {
          this.restartCount++;
          logger.info(`CBMClient: restarting (attempt ${this.restartCount}/${this.maxRestarts})`);
          setTimeout(() => this.start(), 2000);
        }
      });

      this.transport = new StdioClientTransport({
        reader: this.process.stdout!,
        writer: this.process.stdin!,
      });

      this.client = new Client(
        { name: 'mem-platform-cbm-client', version: '0.1.0' },
        { capabilities: {} },
      );

      await this.client.connect(this.transport);
      this.connected = true;
      this.restartCount = 0;
      logger.info('CBMClient: connected to codebase-memory-mcp');
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`CBMClient: failed to start: ${message}`);
      this.connected = false;
      return false;
    }
  }

  async listTools(): Promise<CBMTool[]> {
    if (!this.client || !this.connected) return [];
    try {
      const result = await this.client.listTools();
      return result.tools as CBMTool[];
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`CBMClient: listTools failed: ${message}`);
      return [];
    }
  }

  async call(tool: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.client || !this.connected) {
      return { error: 'CBM not available — index a project first with cbm_index_repository' };
    }

    try {
      const result = await this.client.callTool({ name: tool, arguments: args });
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`CBMClient: call ${tool} failed: ${message}`);
      return { error: `CBM tool ${tool} failed: ${message}` };
    }
  }

  isAvailable(): boolean {
    return this.connected && !!this.client;
  }

  async stop(): Promise<void> {
    this.connected = false;
    this.client = null;
    this.transport = null;

    if (this.process) {
      this.process.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(() => {
          this.process?.kill('SIGKILL');
          resolve();
        }, 5000);
        this.process?.on('exit', () => {
          clearTimeout(timeout);
          resolve();
        });
      });
      this.process = null;
    }
  }
}