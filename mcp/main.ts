// Starts the MCP server on one scan file: node mcp/main.ts scan.xml
//
// The person who starts it names the file. No tool takes a path, so a model that was misled cannot ask for another
// file. Standard output carries the protocol, so messages for the person go to standard error.

import { readFile, stat } from 'node:fs/promises';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { JSDOM } from 'jsdom';
import { MAX_FILE_BYTES, parseNmap, ScanFileError } from '../src/scan/parseNmap.ts';
import type { Scan } from '../src/scan/types.ts';
import { createScanServer } from './scanServer.ts';

async function readScan(path: string | undefined): Promise<Scan> {
  if (!path) {
    throw new ScanFileError('Name a scan file: node mcp/main.ts scan.xml');
  }
  if ((await stat(path)).size > MAX_FILE_BYTES) {
    throw new ScanFileError('This file is larger than 5 MB. Scan fewer hosts, or split the file.');
  }
  // The reader uses the browser's XML parser, which Node.js does not have.
  globalThis.DOMParser = new JSDOM().window.DOMParser;
  return parseNmap(await readFile(path, 'utf8'));
}

try {
  const scan = await readScan(process.argv[2]);
  serveStdio(() => createScanServer(scan));
} catch (failure) {
  console.error(failure instanceof Error ? failure.message : failure);
  process.exitCode = 1;
}
