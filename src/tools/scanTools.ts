// The tools the visitor's AI may call. They run in the page and read the opened scan, with no server behind them.
// Three of them only read. `add_to_fix_list` changes the page, so it carries no read only hint and the chat asks the
// visitor before it runs.

import type { ToolDefinition, ToolSource } from '@tensorpass/aiconnect';
import { toolError } from '@tensorpass/aiconnect';
import type { Finding, FixItem, Scan } from '../scan/types.ts';
import { untrustedText } from '../scan/untrustedText.ts';

const MAX_ROWS = 50;
const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

const TOOLS: ToolDefinition[] = [
  {
    name: 'scan_summary', title: 'Read the scan summary', annotations: READ_ONLY,
    description: 'Counts of hosts, open ports and findings in the opened scan. Call it first.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_findings', title: 'Read the findings', annotations: READ_ONLY,
    description: 'The findings, most serious first, each with its id, why it matters and how to fix it.',
    inputSchema: {
      type: 'object',
      properties: { severity: { type: 'string', enum: ['high', 'medium', 'low'] } },
    },
  },
  {
    name: 'get_host', title: 'Read one host', annotations: READ_ONLY,
    description: 'The open ports of one host, with the product and version it reports.',
    inputSchema: { type: 'object', properties: { address: { type: 'string' } }, required: ['address'] },
  },
  {
    name: 'add_to_fix_list', title: 'Add to the fix list',
    description: 'Adds one finding to the visitor\'s fix list. Use an id from list_findings.',
    inputSchema: {
      type: 'object',
      properties: { finding_id: { type: 'string' }, note: { type: 'string', description: 'One short next step.' } },
      required: ['finding_id', 'note'],
    },
  },
];

// What the tools read and change. The page passes functions, so a call always sees the scan that is open now.
export interface ScanState {
  scan: () => Scan | null;
  findings: () => Finding[];
  fixList: () => FixItem[];
  addFix: (item: FixItem) => void;
}

function limited<T>(rows: T[]) {
  return { total: rows.length, shown: rows.slice(0, MAX_ROWS) };
}

function summary(scan: Scan, findings: Finding[]): string {
  const count = (severity: string) => findings.filter((finding) => finding.severity === severity).length;
  return JSON.stringify({
    scannedAt: scan.startedAt,
    openPorts: scan.hosts.reduce((sum, host) => sum + host.openPorts.length, 0),
    findings: { high: count('high'), medium: count('medium'), low: count('low') },
    hosts: limited(scan.hosts.map((host) => ({ address: host.address, name: host.name, open: host.openPorts.length }))),
  });
}

function addToFixList(state: ScanState, args: Record<string, unknown>): string {
  const finding = state.findings().find((entry) => entry.id === args.finding_id);
  if (!finding) {
    return toolError('No finding has this id. Read the ids with list_findings.');
  }
  if (state.fixList().some((item) => item.findingId === finding.id)) {
    return 'This finding is already on the fix list.';
  }
  state.addFix({ id: crypto.randomUUID(), findingId: finding.id, note: untrustedText(String(args.note ?? '')) });
  return `Added "${finding.title}" on ${finding.address} to the fix list.`;
}

export function scanTools(state: ScanState): ToolSource {
  return {
    listTools: async () => TOOLS,
    callTool: async (name, args) => {
      const scan = state.scan();
      if (!scan) {
        return toolError('No scan is open. Ask the visitor to open an Nmap XML file or the sample.');
      }
      switch (name) {
        case 'scan_summary':
          return summary(scan, state.findings());
        case 'list_findings':
          return JSON.stringify(limited(state.findings()
            .filter((finding) => !args.severity || finding.severity === args.severity)));
        case 'get_host': {
          const host = scan.hosts.find((entry) => entry.address === args.address);
          return host ? JSON.stringify({ ...host, openPorts: limited(host.openPorts) })
            : toolError('This address is not in the scan.');
        }
        case 'add_to_fix_list':
          return addToFixList(state, args);
        default:
          return toolError('Unknown tool.');
      }
    },
  };
}
