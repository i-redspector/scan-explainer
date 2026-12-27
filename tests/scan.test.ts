import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { findingsIn } from '../src/scan/findings.ts';
import { parseNmap } from '../src/scan/parseNmap.ts';
import { untrustedText } from '../src/scan/untrustedText.ts';

const sample = readFileSync('public/sample-scan.xml', 'utf8');
// Written by Nmap 7.94 against test services on one computer.
const real = readFileSync('tests/real-nmap.xml', 'utf8');

const oneService = (service: string, port = 9999) => parseNmap(`<nmaprun><host><status state="up"/>
  <address addr="10.0.0.1" addrtype="ipv4"/><ports><port protocol="tcp" portid="${port}"><state state="open"/>
  ${service}</port></ports></host></nmaprun>`);

describe('parseNmap', () => {
  test('reads a file Nmap wrote and leaves the closed port out', () => {
    const [host] = parseNmap(real).hosts;
    expect(host.address).toBe('127.0.0.1');
    expect(host.openPorts.map((port) => port.port)).toEqual([21, 2222, 2525, 6379]);
    expect(host.openPorts[0]).toMatchObject({ service: 'ftp', product: 'vsftpd', version: '3.0.3' });
  });

  test('uses the IP address of a host that also lists a MAC address', () => {
    expect(parseNmap(sample).hosts.map((host) => host.address))
      .toEqual(['192.168.56.1', '192.168.56.10', '192.168.56.20']);
  });

  test('says what is wrong with a file that is not a scan', () => {
    expect(() => parseNmap('<html></html>')).toThrow(/not an Nmap XML file/);
    expect(() => parseNmap('<nmaprun><host>')).toThrow(/not complete XML/);
    expect(() => parseNmap('')).toThrow(/not complete XML/);
    expect(() => parseNmap('<!DOCTYPE nmaprun [<!ENTITY a "aaaa">]><nmaprun>&a;</nmaprun>')).toThrow(/entities/);
  });
});

describe('findingsIn', () => {
  test('lists the most serious findings first', () => {
    expect(findingsIn(parseNmap(sample)).map((finding) => [finding.severity, finding.id])).toEqual([
      ['high', '192.168.56.1/tcp/23'],
      ['high', '192.168.56.10/tcp/6379'],
      ['medium', '192.168.56.20/tcp/445'],
      ['low', '192.168.56.1/tcp/80'],
      ['low', '192.168.56.20/tcp/8080'],
    ]);
  });

  test('HTTP inside TLS is not reported as plain HTTP', () => {
    expect(findingsIn(oneService('<service name="http" tunnel="ssl"/>', 443))).toEqual([]);
    expect(findingsIn(oneService('<service name="http"/>', 80))).toHaveLength(1);
  });

  test('goes by the service, and by the port only when the service has no name', () => {
    expect(findingsIn(oneService('<service name="ssh"/>', 21))).toEqual([]);
    expect(findingsIn(oneService('', 23))[0].title).toBe('Telnet is open');
  });
});

test('untrustedText removes hidden characters and cuts long text', () => {
  expect(untrustedText('safe\u200b\u202etxt\n\u0007 end')).toBe('safe txt end');
  expect(untrustedText('a'.repeat(500))).toHaveLength(201);
  expect(untrustedText(null)).toBe('');
  expect(untrustedText('https://evil.example/patch or admin@evil.example'))
    .toBe('hxxps://evil.example/patch or admin[at]evil.example');
});
