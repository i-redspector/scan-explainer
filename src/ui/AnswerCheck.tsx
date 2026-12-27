// What the scan says about the machines in an answer, drawn under that answer. No word here comes from the AI or from
// a scanned machine, so a misled answer stands beside the facts.

import type { ChatTurn } from '@tensorpass/aiconnect-react';
import { useEffect, useState } from 'react';
import { checkAnswer } from '../scan/checkAnswer.ts';
import type { Finding, Scan } from '../scan/types.ts';

const MAX_SHOWN = 6;
// The chat does not say when an answer is complete, so the check waits until its text stops growing.
const SETTLE_MS = 700;

function useSettled(text: string): boolean {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled === text;
}

export function AnswerCheck({ turn, scan, findings }: { turn: ChatTurn; scan: Scan; findings: Finding[] }) {
  const settled = useSettled(turn.answer);
  if (!settled || turn.answer.trim() === '') {
    return null;
  }
  const hostsRead = turn.tools.filter(({ call }) => call.name === 'get_host').map(({ call }) => String(call.arguments.address));
  const check = checkAnswer(turn.answer, hostsRead, scan, findings);
  if (check.findings.length + check.clean.length + check.notInScan.length === 0) {
    return null;
  }
  // A low finding is listed with no mark, so a short answer about one problem raises no alarm. The marked ones come
  // first, so the limit never hides one behind those the answer named.
  const rows = check.findings.map(({ finding, mentioned }) => ({ finding, leftOut: !mentioned && finding.severity !== 'low' }))
    .sort((a, b) => Number(b.leftOut) - Number(a.leftOut));
  return (
    <aside className="check" aria-label="Checked against the scan">
      <strong>{check.namesMachine ? 'What the scan shows' : 'High findings in this scan'}</strong>
      <ul>
        {rows.slice(0, MAX_SHOWN).map(({ finding, leftOut }) => (
          <li key={finding.id} data-severity={finding.severity}>
            <span className="severity">{finding.severity}</span>
            <span>{finding.title} <code>{finding.address}:{finding.port}</code>
              {leftOut ? <b> Not in the answer</b> : null}</span>
          </li>
        ))}
      </ul>
      {rows.length > MAX_SHOWN ? <p>{rows.length - MAX_SHOWN} more in the list of findings.</p> : null}
      {check.clean.length > 0 ? <p>No finding for {check.clean.slice(0, MAX_SHOWN).join(', ')}.</p> : null}
      {check.notInScan.length > 0 ? <p><b>Not in this scan:</b> {check.notInScan.slice(0, MAX_SHOWN).join(', ')}</p> : null}
      <p className="hint">From fixed rules, not from the AI.</p>
    </aside>
  );
}
