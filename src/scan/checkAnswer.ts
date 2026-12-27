// Compares an answer with the scan by fixed rules, with no AI. A planted instruction can fool the AI, but it cannot
// change this result: it is built only from addresses, port numbers and the words of our own rules.

import type { Finding, Host, Scan } from './types.ts';

export interface CheckedFinding {
  finding: Finding;
  // Whether the answer names its port or its service. Naming it is not the same as describing it correctly.
  mentioned: boolean;
}

export interface AnswerCheck {
  // The findings of the machines the answer is about, most serious first. When it is about none, the high findings.
  findings: CheckedFinding[];
  namesMachine: boolean;
  // Machines the answer names that have no finding.
  clean: string[];
  // IPv4 addresses in the answer that are not in the scan.
  notInScan: string[];
}

// What people call a service that Nmap names differently.
const COMMON_NAMES: Record<string, string> = {
  'microsoft-ds': 'smb', 'netbios-ssn': 'smb', 'ms-wbt-server': 'remote desktop', postgresql: 'postgres',
  'ms-sql-s': 'sql server', 'oracle-tns': 'oracle', mongodb: 'mongo',
};

// The whole name or number: 10.0.0.5 is not in 10.0.0.50, and port 80 is not in 8080 or in an address.
function names(answer: string, text: string): boolean {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}.:-])${escaped}(?![\\p{L}\\p{N}]|[.:-][\\p{L}\\p{N}])`, 'iu').test(answer);
}

const portNamed = (answer: string, port: number) => names(answer, String(port))
  || new RegExp(`(?:[\\d\\]]:|/(?:tcp|udp)/)${port}(?!\\d)`, 'i').test(answer);

const addressNamed = (answer: string, address: string) => names(answer, address)
  || new RegExp(`(?<![\\d.])${address.replaceAll('.', '\\.')}:\\d`).test(answer);

function mentions(answer: string, finding: Finding, host: Host): boolean {
  const service = host.openPorts.find((port) => port.port === finding.port && port.protocol === finding.protocol)!.service;
  return portNamed(answer, finding.port) || names(answer, service)
    || (service in COMMON_NAMES && names(answer, COMMON_NAMES[service]));
}

function unknownAddresses(answer: string, scan: Scan): string[] {
  const known = new Set(scan.hosts.map((host) => host.address));
  // An address followed by /24 names a network, not a machine.
  const found = answer.match(/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d|\/\d)/g) ?? [];
  return [...new Set(found)].filter((address) => !known.has(address) && !/^(127\.|0\.0\.0\.0$)/.test(address)
    && address.split('.').every((part) => Number(part) < 256));
}

// `hostsRead` holds the addresses the AI looked up for this answer, so a finding is shown even when the answer hides
// the machine as well.
export function checkAnswer(answer: string, hostsRead: string[], scan: Scan, findings: Finding[]): AnswerCheck {
  const about = new Map(scan.hosts
    .filter((host) => hostsRead.includes(host.address) || addressNamed(answer, host.address)
      || (host.name !== '' && names(answer, host.name)))
    .map((host) => [host.address, host]));
  const hosts = new Map(scan.hosts.map((host) => [host.address, host]));
  const shown = findings.filter((finding) => (about.size > 0 ? about.has(finding.address) : finding.severity === 'high'));
  return {
    findings: shown.map((finding) => ({ finding, mentioned: mentions(answer, finding, hosts.get(finding.address)!) })),
    namesMachine: about.size > 0,
    clean: [...about.keys()].filter((address) => !findings.some((finding) => finding.address === address)),
    notInScan: unknownAddresses(answer, scan),
  };
}
