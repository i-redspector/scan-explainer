import { readFileSync } from 'node:fs';
import { isToolError } from '@tensorpass/aiconnect';
import { beforeEach, expect, test } from 'vitest';
import { findingsIn } from '../src/scan/findings.ts';
import { parseNmap } from '../src/scan/parseNmap.ts';
import type { FixItem, Scan } from '../src/scan/types.ts';
import { scanTools } from '../src/tools/scanTools.ts';

let scan: Scan | null;
let fixes: FixItem[];
const tools = scanTools({
  scan: () => scan,
  findings: () => (scan ? findingsIn(scan) : []),
  fixList: () => fixes,
  addFix: (item) => fixes.push(item),
});
const call = async (name: string, args = {}) => String(await tools.callTool(name, args));

beforeEach(() => {
  scan = parseNmap(readFileSync('public/sample-scan.xml', 'utf8'));
  fixes = [];
});

test('only the tool that changes the page has no read only hint', async () => {
  const writing = (await tools.listTools()).filter((tool) => !tool.annotations?.readOnlyHint);
  expect(writing.map((tool) => tool.name)).toEqual(['add_to_fix_list']);
});

test('the summary counts hosts, ports and findings', async () => {
  expect(JSON.parse(await call('scan_summary'))).toMatchObject({
    openPorts: 7, findings: { high: 2, medium: 1, low: 2 }, hosts: { total: 3 },
  });
});

test('findings can be read by severity', async () => {
  expect(JSON.parse(await call('list_findings', { severity: 'medium' })).total).toBe(1);
});

test('a finding goes on the fix list once, and an unknown one never does', async () => {
  const args = { finding_id: '192.168.56.1/tcp/23', note: 'Turn it off' };
  expect(await call('add_to_fix_list', args)).toContain('Added "Telnet is open"');
  expect(await call('add_to_fix_list', args)).toContain('already');
  expect(isToolError(await call('add_to_fix_list', { finding_id: 'made up', note: '' }))).toBe(true);
  expect(fixes).toHaveLength(1);
});

test('with no scan open, every tool says so', async () => {
  scan = null;
  expect(await call('scan_summary')).toMatch(/No scan is open/);
});
