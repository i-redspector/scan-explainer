// The findings and every open port of the scan.
import type { Finding, Scan } from '../scan/types.ts';

// A very large scan would freeze the page if every row were drawn. The AI's tools still read all of it.
const MAX_DRAWN = 200;

function Rest({ total }: { total: number }) {
  return total > MAX_DRAWN ? <p>The first {MAX_DRAWN} of {total} are shown.</p> : null;
}

export function ScanView({ scan, findings }: { scan: Scan | null; findings: Finding[] }) {
  if (!scan) {
    return (
      <section className="empty">
        <h2>No scan is open</h2>
        <p>Open your own file, or use the sample: a made up office network with five findings.</p>
        <ul>
          <li>Findings come from fixed rules, so the same file always gives the same list.</li>
          <li>The AI explains the findings. It cannot add, remove or change one.</li>
          <li>The AI can add a finding to your fix list only after you approve it.</li>
        </ul>
      </section>
    );
  }
  return (
    <>
      <section aria-labelledby="findings">
        <h2 id="findings">Findings ({findings.length})</h2>
        {findings.length === 0 ? <p>The rules found nothing in the open ports. That does not prove it is safe.</p> : null}
        <ul className="findings">
          {findings.slice(0, MAX_DRAWN).map((finding) => (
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
        <Rest total={findings.length} />
      </section>
      <section aria-labelledby="hosts">
        <h2 id="hosts">Hosts ({scan.hosts.length})</h2>
        {scan.hosts.slice(0, MAX_DRAWN).map((host) => (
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
        <Rest total={scan.hosts.length} />
      </section>
    </>
  );
}
