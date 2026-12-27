// The scan as an MCP server, so an AI app on the owner's computer can read it. It offers the page's three reading
// tools, the same code and rules, and leaves out the one that changes the page's fix list.

import { isToolError } from '@tensorpass/aiconnect';
import { fromJsonSchema, McpServer } from '@modelcontextprotocol/server';
import { SYSTEM } from '../src/chatPolicy.ts';
import { findingsIn } from '../src/scan/findings.ts';
import type { Scan } from '../src/scan/types.ts';
import { scanTools } from '../src/tools/scanTools.ts';

export async function createScanServer(scan: Scan): Promise<McpServer> {
  const findings = findingsIn(scan);
  const source = scanTools({
    scan: () => scan,
    findings: () => findings,
    fixList: () => [],
    addFix: () => { throw new Error('This server only reads'); },
  });
  // The page puts these instructions in the conversation. Here the app decides what its model is told, so an app may
  // leave them out, and the cleaning in untrustedText.ts is the only protection this server can promise.
  const server = new McpServer({ name: 'scan-explainer', version: '0.1.0' }, { instructions: SYSTEM });
  for (const { name, title, description, inputSchema, annotations } of await source.listTools()) {
    if (!annotations?.readOnlyHint) {
      continue;
    }
    const schema = fromJsonSchema<Record<string, unknown>>({ ...inputSchema, additionalProperties: false });
    server.registerTool(name, { title, description, annotations, inputSchema: schema }, async (args) => {
      const text = String(await source.callTool(name, args));
      return { content: [{ type: 'text', text }], isError: isToolError(text) };
    });
  }
  return server;
}
