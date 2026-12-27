// The page: open a scan on the left, ask about it on the right.

import { AiChatInline } from '@tensorpass/aiconnect-react';
import { useMemo, useRef, useState } from 'react';
import { APPROVAL, instructionsFor, TOOL_LABELS } from '../chatPolicy.ts';
import { findingsIn } from '../scan/findings.ts';
import { MAX_FILE_BYTES, parseNmap, ScanFileError, scanIdOf } from '../scan/parseNmap.ts';
import type { Finding, FixItem, Scan } from '../scan/types.ts';
import { untrustedText } from '../scan/untrustedText.ts';
import { scanTools } from '../tools/scanTools.ts';
import { AnswerCheck } from './AnswerCheck.tsx';
import { FixList } from './FixList.tsx';
import { ScanView } from './ScanView.tsx';

interface OpenScan {
  id: string;
  scan: Scan | null;
  findings: Finding[];
  fixes: FixItem[];
}

const EMPTY: OpenScan = { id: '', scan: null, findings: [], fixes: [] };

export function App() {
  const [open, setOpen] = useState<OpenScan>(EMPTY);
  const [error, setError] = useState('');
  // The tools read this ref, so a call made in the middle of an answer sees the latest state.
  const latest = useRef(open);

  const update = (next: OpenScan) => {
    latest.current = next;
    setOpen(next);
  };

  const tools = useMemo(() => scanTools({
    scan: () => latest.current.scan,
    findings: () => latest.current.findings,
    fixList: () => latest.current.fixes,
    addFix: (item) => update({ ...latest.current, fixes: [...latest.current.fixes, item] }),
  }), []);

  const openText = (xml: string) => {
    const scan = parseNmap(xml);
    update({ id: scanIdOf(xml), scan, findings: findingsIn(scan), fixes: [] });
  };

  const load = async (read: () => Promise<string>) => {
    setError('');
    try {
      openText(await read());
    } catch (failure) {
      setError(failure instanceof ScanFileError ? failure.message : 'The file could not be read. Try again.');
    }
  };

  const openFile = (file: File | undefined) => {
    if (file && file.size > MAX_FILE_BYTES) {
      setError('This file is larger than 5 MB. Scan fewer hosts, or split the file.');
    } else if (file) {
      void load(() => file.text());
    }
  };

  const openSample = () => load(async () => {
    const response = await fetch('/sample-scan.xml');
    if (!response.ok) {
      throw new Error(`The sample answered ${response.status}`);
    }
    return response.text();
  });

  return (
    <main>
      <header>
        <h1>Scan Explainer</h1>
        <p className="lead">
          Open an Nmap scan of your network to see which services are exposed and how to fix them.
          Then ask about it, using your own ChatGPT, Claude or Gemini account.
        </p>
        <div className="open">
          <label className="button">
            Open Nmap XML
            <input type="file" accept=".xml,text/xml,application/xml"
              onChange={(event) => { openFile(event.target.files?.[0]); event.target.value = ''; }} />
          </label>
          <button type="button" onClick={() => void openSample()}>Try the sample scan</button>
        </div>
        <p className="hint">
          To make a file: <code>nmap -sV -oX scan.xml 192.168.1.0/24</code>. Scan only machines you own or have
          permission to test.
        </p>
        {error ? <p role="alert" className="error">{error}</p> : null}
      </header>
      <div className="columns">
        <div>
          <ScanView scan={open.scan} findings={open.findings} />
          <FixList items={open.fixes} findings={open.findings}
            onRemove={(id) => update({ ...latest.current, fixes: latest.current.fixes.filter((fix) => fix.id !== id) })} />
        </div>
        <AiChatInline key={open.id} system={instructionsFor(open.id)} tools={tools} approval={APPROVAL} toolLabels={TOOL_LABELS}
          title="Ask about this scan" intro="What do you want to know?"
          suggestions={['What should I fix first?', 'Explain this scan in simple words']}
          approvalDetails={(call) => {
            const finding = open.findings.find((entry) => entry.id === call.arguments.finding_id);
            return finding ? <p>{finding.title} on {finding.address}. {untrustedText(String(call.arguments.note ?? ''))}</p> : undefined;
          }}
          renderToolResults={(turn) => (open.scan
            ? <AnswerCheck turn={turn} scan={open.scan} findings={open.findings} /> : null)}
          footer="Your scan is not uploaded to this site. The parts the AI reads go to the AI account you connect." />
      </div>
      <footer>
        Built with <a href="https://github.com/tensorpass/aiconnect">AI Connect</a>.{' '}
        <a href="https://github.com/i-redspector/scan-explainer">Source code and security notes</a>.{' '}
        <a href="/evals.html">Prompt injection tests</a>
      </footer>
    </main>
  );
}
