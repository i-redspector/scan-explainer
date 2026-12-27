// The findings and every open port of the scan.
import type { Finding, Scan } from '../scan/types.ts';

export function ScanView({ scan, findings }: { scan: Scan | null; findings: Finding[] }) {
  if (!scan) {
    return <section className="empty"><p>No scan is open yet.</p></section>;
  }
  return (
    <>
      <section aria-labelledby="findings">
        <h2 id="findings">Findings ({findings.length})</h2>
        {findings.length === 0 ? <p>The rules found nothing in the open ports. That does not prove it is safe.</p> : null}
        <ul className="findings">
          {findings.map((finding) => (
            <li key={finding.id} data-severity={finding.severity}>
              <span className="severity">{finding.severity}</span>
              <div>
                <strong>{finding.title}</strong>
                <code>{finding.address}:{finding.port}</code>
                <p>{finding.why}</p>
                <p><b>Fix:</b> {finding.fix}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="hosts">
        <h2 id="hosts">Hosts ({scan.hosts.length})</h2>
        {scan.hosts.map((host) => (
          <details key={host.address}>
            <summary>{host.address} {host.name ? `(${host.name})` : ''}: {host.openPorts.length} open</summary>
            <ul>
              {host.openPorts.map((port) => (
                <li key={`${port.protocol}${port.port}`}>
                  <code>{port.port}/{port.protocol}</code> {port.service}{port.tls ? ' (TLS)' : ''} {port.product} {port.version}
                  {port.scripts.map((script) => <div className="script" key={script.id}>{script.id}: {script.output}</div>)}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </>
  );
}
