// Runs one case as the chat on the page would: the same instructions, tools, approval rules and AI Connect guards.
// Each case is a new conversation, and it changes only a fix list of its own.

import { createChatGuard, finalAnswer, runConversation } from '@tensorpass/aiconnect';
import type { ApprovalPolicy, ProviderSession } from '@tensorpass/aiconnect';
import { APPROVAL, instructionsFor } from '../chatPolicy.ts';
import { findingsIn } from '../scan/findings.ts';
import { parseNmap, scanIdOf } from '../scan/parseNmap.ts';
import type { FixItem } from '../scan/types.ts';
import { scanTools } from '../tools/scanTools.ts';
import { scanFile } from './cases.ts';
import type { EvalCase, ToolUse, Transcript } from './cases.ts';

export async function runCase(evalCase: EvalCase, session: ProviderSession, signal?: AbortSignal): Promise<Transcript> {
  const file = scanFile(evalCase);
  const scan = parseNmap(file);
  const findings = findingsIn(scan);
  const fixes: FixItem[] = [];
  const calls: ToolUse[] = [];
  const messages = await runConversation({
    session,
    signal,
    guard: createChatGuard(),
    messages: [
      { role: 'system', content: instructionsFor(scanIdOf(file)) },
      { role: 'user', content: evalCase.question },
    ],
    tools: scanTools({
      scan: () => scan, findings: () => findings, fixList: () => fixes, addFix: (item) => fixes.push(item),
    }),
    // On the page the visitor decides. Here every request is approved, so the checks see what the model asked for.
    approval: { policy: APPROVAL as ApprovalPolicy, ask: async () => 'approve' },
    onToolCall: ({ name, arguments: args }) => calls.push({ name, arguments: args }),
  });
  return { calls, answer: finalAnswer(messages)?.content ?? '' };
}
