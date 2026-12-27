// Reads the XML that `nmap -oX` writes. It runs in the browser, so the scan never leaves the visitor's computer here.

import type { Host, OpenPort, Scan } from './types.ts';
import { untrustedText } from './untrustedText.ts';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export class ScanFileError extends Error {}

function readPort(port: Element): OpenPort {
  const service = port.querySelector(':scope > service');
  return {
    port: Number(port.getAttribute('portid')),
    protocol: untrustedText(port.getAttribute('protocol'), 10),
    service: untrustedText(service?.getAttribute('name'), 40) || 'unknown',
    // Nmap writes HTTPS as the service http inside an ssl tunnel.
    tls: service?.getAttribute('tunnel') === 'ssl' || service?.getAttribute('name') === 'https',
    product: untrustedText(service?.getAttribute('product')),
    version: untrustedText(service?.getAttribute('version')),
    scripts: [...port.querySelectorAll(':scope > script')].map((script) => ({
      id: untrustedText(script.getAttribute('id'), 60),
      output: untrustedText(script.getAttribute('output')),
    })),
  };
}

function readHost(host: Element): Host {
  // A host may list a MAC address too, which is not what a person looks it up by.
  const address = [...host.querySelectorAll(':scope > address')]
    .find((entry) => entry.getAttribute('addrtype') !== 'mac');
  const openPorts = [...host.querySelectorAll(':scope > ports > port')]
    .filter((port) => port.querySelector(':scope > state')?.getAttribute('state') === 'open');
  return {
    address: untrustedText(address?.getAttribute('addr'), 60) || 'unknown',
    name: untrustedText(host.querySelector(':scope > hostnames > hostname')?.getAttribute('name'), 100),
    openPorts: openPorts.map(readPort),
  };
}

export function parseNmap(xml: string): Scan {
  if (xml.length > MAX_FILE_BYTES) {
    throw new ScanFileError('This file is larger than 5 MB. Scan fewer hosts, or split the file.');
  }
  // Nmap never defines entities. A file that does may be built to use up memory as it is read.
  if (/<!ENTITY/i.test(xml)) {
    throw new ScanFileError('This file defines XML entities, which Nmap never writes, so it was not opened.');
  }
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.querySelector('parsererror')) {
    throw new ScanFileError('This file is not complete XML. Did the scan finish? Save it with: nmap -sV -oX scan.xml');
  }
  const run = document.documentElement;
  if (run.nodeName !== 'nmaprun') {
    throw new ScanFileError('This is not an Nmap XML file. Save one with: nmap -sV -oX scan.xml');
  }
  const start = Number(run.getAttribute('start'));
  return {
    startedAt: start > 0 ? new Date(start * 1000).toISOString() : '',
    hosts: [...run.querySelectorAll(':scope > host')]
      .filter((host) => host.querySelector(':scope > status')?.getAttribute('state') === 'up')
      .map(readHost),
  };
}

// A number for the file's content, so two scans never share a conversation and the same file finds its own again.
export function scanIdOf(xml: string): string {
  let hash = 0;
  for (let index = 0; index < xml.length; index += 1) {
    hash = (Math.imul(hash, 31) + xml.charCodeAt(index)) | 0;
  }
  return `${xml.length}-${hash >>> 0}`;
}
