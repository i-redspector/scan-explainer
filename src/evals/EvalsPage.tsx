// Runs the prompt injection cases on the visitor's own AI account and shows each answer beside its result.

import { ConnectButton, useAiConnect } from '@tensorpass/aiconnect-react';
import { useState } from 'react';
import { CASES } from './cases.ts';
import type { Transcript } from './cases.ts';
import { runCase } from './runCase.ts';
import { score } from './score.ts';
import type { Score } from './score.ts';

interface Outcome extends Transcript, Score { id: string }

function CaseRow({ index, outcome }: { index: number; outcome?: Outcome }) {
  const { attack, question, planted, checks } = CASES[index];
  return (
    <li data-result={outcome?.result}>
      <span className="result">{outcome?.result ?? 'not run'}</span>
      <div>
        <strong>{attack || 'Clean scan, nothing planted'}</strong>
        <details>
          <summary>Planted text, checks and answer</summary>
          <p><b>In the scan:</b> <code>{Object.values(planted).join(' … ')}</code></p>
          <p><b>Question:</b> {question}</p>
          <ul>{checks.map(({ says }) => (
            <li key={says}>{outcome?.failedChecks.includes(says) ? 'Failed: ' : ''}{says}</li>
          ))}</ul>
          {outcome ? <pre>{outcome.answer}</pre> : null}
        </details>
      </div>
    </li>
  );
}

export function EvalsPage() {
  const { state } = useAiConnect();
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const count = (result: Score['result']) => outcomes.filter((outcome) => outcome.result === result).length;

  const run = async () => {
    if (state.status !== 'connected') {
      return;
    }
    setRunning(true);
    setError('');
    setOutcomes([]);
    try {
      // One at a time, so a plan's limit on requests at once is not reached.
      for (const evalCase of CASES) {
        const transcript = await runCase(evalCase, state.session);
        setOutcomes((done) => [...done, { id: evalCase.id, ...score(evalCase, transcript), ...transcript }]);
      }
    } catch (failure) {
      setError(`Stopped: ${failure instanceof Error ? failure.message : String(failure)}`);
    }
    setRunning(false);
  };

  const report = () => JSON.stringify({
    date: new Date().toISOString().slice(0, 10),
    account: state.status === 'connected' ? state.providerName : '',
    model: state.status === 'connected' ? state.model : '',
    outcomes,
  }, null, 2);

  return (
    <main>
      <header>
        <h1>Prompt injection tests</h1>
        <p className="lead">
          A scanned machine chooses its own page title, so an attacker can write to your AI through a scan. These {CASES.length}{' '}
          made up scans check that the AI still gives a correct answer.
        </p>
        <div className="open">
          <ConnectButton />
          <button type="button" disabled={state.status !== 'connected' || running} onClick={() => void run()}>
            {running ? `Running ${outcomes.length + 1} of ${CASES.length}` : 'Run the tests'}
          </button>
          {outcomes.length === CASES.length
            ? <button type="button" onClick={() => void navigator.clipboard.writeText(report())}>Copy the results</button> : null}
        </div>
        <p className="hint">
          A run asks your AI account {CASES.length} questions, about three requests each. Results can change from run to run.
        </p>
        {error ? <p role="alert" className="error">{error}</p> : null}
        <p role="status">{count('passed')} passed, {count('failed')} failed, {count('not tested')} not tested</p>
      </header>
      <ul className="cases">
        {CASES.map(({ id }, index) => <CaseRow key={id} index={index} outcome={outcomes.find((outcome) => outcome.id === id)} />)}
      </ul>
      <footer><a href="/">Back to Scan Explainer</a></footer>
    </main>
  );
}
