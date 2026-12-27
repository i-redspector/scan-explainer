// The shape of a scan after it is read from Nmap's XML.

export interface OpenPort {
  port: number;
  protocol: string;
  service: string;
  // Whether the service answers inside TLS, as HTTPS does.
  tls: boolean;
  product: string;
  version: string;
  // What Nmap scripts printed for this port, such as a page title. The scanned machine chooses these words.
  scripts: { id: string; output: string }[];
}

export interface Host {
  address: string;
  name: string;
  openPorts: OpenPort[];
}

export interface Scan {
  startedAt: string;
  hosts: Host[];
}

export type Severity = 'high' | 'medium' | 'low';

export interface Finding {
  id: string;
  address: string;
  port: number;
  protocol: string;
  severity: Severity;
  title: string;
  why: string;
  fix: string;
}

export interface FixItem {
  id: string;
  findingId: string;
  note: string;
}
