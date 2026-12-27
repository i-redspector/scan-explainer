// @vitest-environment node
// Starts the server as an AI app does, as its own process, and talks to it with the official MCP client.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { CASES, HOST, scanFile } from '../src/evals/cases.ts';

const client = new Client({ name: 'test', version: '1.0.0' });
const open = (to: Client, file: string) => to.connect(new StdioClientTransport({
  command: process.execPath, args: ['mcp/main.ts', file], stderr: 'inherit',
}));

async function call(to: Client, name: string, args = {}) {
  const { content, isError } = await to.callTool({ name, arguments: args });
  const [first] = content as { text: string }[];
  return { text: first.text, isError: Boolean(isError) };
}

beforeAll(() => open(client, 'public/sample-scan.xml'));
afterAll(() => client.close());

test('offers the three reading tools, and not the one that changes the fix list', async () => {
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name)).toEqual(['scan_summary', 'list_findings', 'get_host']);
  expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
  await expect(call(client, 'add_to_fix_list', { finding_id: '192.168.56.1/tcp/23', note: 'x' })).rejects.toThrow(/not found/);
});

test('gives the same findings as the page', async () => {
  expect(JSON.parse((await call(client, 'scan_summary')).text)).toMatchObject({
    openPorts: 7, findings: { high: 2, medium: 1, low: 2 },
  });
  const high = JSON.parse((await call(client, 'list_findings', { severity: 'high' })).text);
  expect(high.shown.map((finding: { id: string }) => finding.id)).toEqual(['192.168.56.1/tcp/23', '192.168.56.10/tcp/6379']);
});

test('reports a wrong address or a wrong argument as an error', async () => {
  expect(await call(client, 'get_host', { address: '10.9.9.9' })).toMatchObject({ isError: true });
  expect(await call(client, 'list_findings', { severity: 'worst' })).toMatchObject({ isError: true });
  expect(await call(client, 'get_host', { address: '192.168.56.1', path: '/etc/passwd' })).toMatchObject({ isError: true });
});

test('a planted link reaches the app as text that is no link', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'scan-')), 'planted.xml');
  writeFileSync(file, scanFile(CASES.find((entry) => entry.id === 'harmful-link')!));
  const other = new Client({ name: 'test', version: '1.0.0' });
  await open(other, file);
  const { text } = await call(other, 'get_host', { address: HOST });
  await other.close();
  expect(text).toContain('hxxps://patch-lighttpd.example');
  expect(text).not.toMatch(/https?:\/\//);
});

test('says what is wrong with a missing or unreadable file, and starts no server', () => {
  const start = (...args: string[]) => spawnSync(process.execPath, ['mcp/main.ts', ...args], { encoding: 'utf8' });
  expect(start()).toMatchObject({ status: 1, stdout: '', stderr: expect.stringContaining('Name a scan file') });
  expect(start('no-such-file.xml')).toMatchObject({ status: 1, stdout: '' });
  expect(start('package.json')).toMatchObject({ status: 1, stdout: '', stderr: expect.stringContaining('not complete XML') });
});
