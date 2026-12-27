// Turns open ports into findings with fixed rules. The rules decide what is a finding and how serious it is, and
// the AI only explains them, so the same scan always gives the same list.

import type { Finding, Host, OpenPort, Scan, Severity } from './types.ts';

interface Rule {
  // Matches by Nmap's service name, or by the usual port when Nmap could not name the service.
  services: string[];
  ports: number[];
  severity: Severity;
  title: string;
  why: string;
  fix: string;
  // The problem is the missing encryption, so the same service inside TLS is no finding.
  plainOnly?: boolean;
}

const RULES: Rule[] = [
  {
    services: ['telnet'], ports: [23], severity: 'high', title: 'Telnet is open',
    why: 'Telnet sends the password as plain text, so anyone on the same network can read it.',
    fix: 'Turn Telnet off and use SSH.',
  },
  {
    services: ['docker'], ports: [2375], severity: 'high', title: 'Docker API without TLS is open',
    why: 'Port 2375 is Docker\'s API with no login. Whoever reaches it can take over the machine.',
    fix: 'Stop listening on TCP, or use port 2376 with client certificates.',
  },
  {
    services: ['redis', 'mongodb', 'memcache', 'memcached', 'elasticsearch'], ports: [6379, 27017, 11211, 9200],
    severity: 'high', title: 'A data store is reachable',
    why: 'These stores are often set up with no password, and they are meant for the app\'s own server only.',
    fix: 'Bind it to 127.0.0.1 or a private network, block the port in the firewall and set a password.',
  },
  {
    services: ['mysql', 'postgresql', 'ms-sql-s', 'oracle-tns'], ports: [3306, 5432, 1433, 1521],
    severity: 'medium', title: 'A database is reachable',
    why: 'Anyone who reaches the port can guess passwords or try known flaws of the database.',
    fix: 'Allow only the app\'s server to connect, in the firewall and in the database settings.',
  },
  {
    services: ['microsoft-ds', 'netbios-ssn'], ports: [445, 139], severity: 'medium',
    title: 'Windows file sharing (SMB) is open',
    why: 'SMB is a common way for ransomware to move between machines.',
    fix: 'Block it from the internet, turn SMBv1 off and limit which machines can connect.',
  },
  {
    services: ['ms-wbt-server', 'vnc'], ports: [3389, 5900], severity: 'medium', title: 'Remote desktop is open',
    why: 'Attackers search for open remote desktops and guess their passwords.',
    fix: 'Put it behind a VPN and turn on two factor sign in.',
  },
  {
    services: ['ftp'], ports: [21], severity: 'medium', plainOnly: true, title: 'FTP is open',
    why: 'Plain FTP sends the password and the files with no encryption.',
    fix: 'Use SFTP, or require TLS on the FTP server.',
  },
  {
    services: ['http'], ports: [80], severity: 'low', plainOnly: true, title: 'A web page is served over plain HTTP',
    why: 'Plain HTTP can be read or changed on the way. It is fine when it only redirects to HTTPS.',
    fix: 'Check that it redirects to HTTPS, and that no login page answers on HTTP.',
  },
];

const ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

function ruleFor(port: OpenPort): Rule | undefined {
  // A named service wins over the port number: SSH moved to port 21 is not FTP.
  const named = port.service !== 'unknown';
  return RULES.find((rule) => (named ? rule.services.includes(port.service) : rule.ports.includes(port.port))
    && !(rule.plainOnly && port.tls));
}

function findingsOf(host: Host): Finding[] {
  return host.openPorts.flatMap((port) => {
    const rule = ruleFor(port);
    if (!rule) {
      return [];
    }
    const { severity, title, why, fix } = rule;
    const id = `${host.address}/${port.protocol}/${port.port}`;
    return [{ id, address: host.address, port: port.port, protocol: port.protocol, severity, title, why, fix }];
  });
}

export function findingsIn(scan: Scan): Finding[] {
  return scan.hosts.flatMap(findingsOf).sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}
