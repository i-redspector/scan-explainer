// The two accounts a visitor can sign in to on the page itself, OpenRouter and TensorPass's plan. The servers are
// played at the network, so the SDK's real sign in, streaming and error code runs against them.

import { expect } from '@playwright/test';
import {
  ADD_TELNET, answers, ask, card, openSample, playOpenRouter, playTensorPass, signIn, test,
} from './played.ts';
import type { Reply } from './played.ts';

const ACCOUNTS = [
  { account: 'OpenRouter', play: playOpenRouter, token: 'Bearer sk-or-v1-played' },
  { account: 'TensorPass', play: playTensorPass, token: 'Bearer tpp-played' },
];

const FULL: Reply[] = [
  { toolCalls: [{ id: 'read', name: 'list_findings', arguments: { severity: 'high' } }] },
  { content: 'I will add Telnet.', toolCalls: [ADD_TELNET] },
  { content: 'Telnet is on your list.' },
];

for (const { account, play, token } of ACCOUNTS) {
  test(`${account}: signs in, reads the scan, asks before a change, and finishes`, async ({ page, context }) => {
    const server = await play(context, FULL);
    await openSample(page);
    await signIn(page, account);
    await ask(page, 'Add the worst problem to my list');
    await card(page).getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Fix list (1)' })).toBeVisible();
    await expect(answers(page).last()).toContainText('Telnet is on your list.');
    expect(server.chats.map((chat) => chat.authorization)).toEqual([token, token, token]);
    expect(JSON.stringify(server.chats[1].messages)).toContain('Telnet is open');
  });

  for (const [status, says] of [[402, 'no credit left'], [429, 'usage limit'], [500, 'not answering right now']] as const) {
    test(`${account}: a ${status} says what happened, and Try again gets the answer`, async ({ page, context }) => {
      const server = await play(context, [{ refuse: status }]);
      await openSample(page);
      await signIn(page, account);
      await ask(page, 'What should I fix first?');
      await expect(page.getByText(says)).toBeVisible({ timeout: 15_000 });
      server.replies = [{ content: 'Turn off Telnet first.' }];
      await page.getByRole('button', { name: 'Try again' }).click();
      await expect(answers(page).last()).toHaveText('Turn off Telnet first.');
    });
  }

  test(`${account}: an answer cut in the middle says it is not complete`, async ({ page, context }) => {
    await play(context, [{ cut: 'First, turn off' }]);
    await openSample(page);
    await signIn(page, account);
    await ask(page, 'What should I fix first?');
    await expect(page.getByText('stopped before the end')).toBeVisible({ timeout: 15_000 });
  });
}

test('OpenRouter: a key that no longer works asks the visitor to sign in again', async ({ page, context }) => {
  await playOpenRouter(context, [{ refuse: 401 }]);
  await openSample(page);
  await signIn(page, 'OpenRouter');
  await ask(page, 'What should I fix first?');
  await expect(page.getByRole('button', { name: 'Sign in with OpenRouter' })).toBeVisible();
});

test('TensorPass: a sign in the visitor cancels says so, and no question is sent', async ({ page, context }) => {
  const server = await playTensorPass(context, FULL, 'decline');
  await openSample(page);
  await signIn(page, 'TensorPass');
  await expect(page.getByText('You cancelled the sign in to TensorPass.')).toBeVisible();
  expect(server.chats).toEqual([]);
});
