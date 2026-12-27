// Every account AI Wallet can hold, played. The wallet translates each provider's API to one format before the page
// sees it, so these tests check what this page can get wrong: the account's name, the shapes an answer may take, and
// each failure. They do not test the wallet's own connection to a provider.

import { expect } from '@playwright/test';
import { ADD_TELNET, answers, ask, card, openSample, playWallet, sentToWallet, test } from './played.ts';

// The accounts listed in AI Connect's README on 27 December 2026.
const PLANS = ['ChatGPT', 'Claude', 'Gemini', 'Grok', 'Muse', 'GLM', 'Qwen', 'MiniMax', 'Kimi', 'OpenRouter', 'CodeBuddy',
  'MiMo', 'Nous Portal', 'TensorPass'];
const API_KEYS = ['DeepSeek', 'OpenAI', 'Gemini API', 'Anthropic', 'Mistral', 'Perplexity', 'NVIDIA'];

for (const account of [...PLANS, ...API_KEYS]) {
  test(`${account}: reads the scan, asks before a change, and finishes`, async ({ page }) => {
    await playWallet(page, { account, answers: [
      { toolCalls: [{ id: 'read', name: 'list_findings', arguments: { severity: 'high' } }] },
      { content: 'I will add Telnet.', toolCalls: [ADD_TELNET] },
      { content: 'Telnet is on your list.' },
    ] });
    await openSample(page);
    await expect(page.getByText(`Answers with ${account}`)).toBeVisible();
    await ask(page, 'Add the worst problem to my list');
    await card(page).getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Fix list (1)' })).toBeVisible();
    await expect(answers(page).last()).toContainText('Telnet is on your list.');
    expect(JSON.stringify((await sentToWallet(page))[1])).toContain('Telnet is open');
  });
}

test('two tools asked for at once both answer', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [
    { toolCalls: [{ id: 'a', name: 'scan_summary', arguments: {} },
      { id: 'b', name: 'get_host', arguments: { address: '192.168.56.10' } }] },
    { content: 'Read both.' },
  ] });
  await openSample(page);
  await ask(page, 'Read it');
  await expect(answers(page).last()).toHaveText('Read both.');
  expect((await sentToWallet(page))[1].filter((message) => message.role === 'tool')).toHaveLength(2);
});

test('a call with no id, and arguments sent as JSON text, still work', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [
    { toolCalls: [{ name: 'get_host', arguments: '{"address":"192.168.56.1"}' }] }, { content: 'Read the router.' },
  ] });
  await openSample(page);
  await ask(page, 'Read the router');
  await expect(answers(page).last()).toHaveText('Read the router.');
  expect(JSON.stringify((await sentToWallet(page))[1].at(-1))).toContain('router.office.example');
});

test('a tool that does not exist, or a made up finding, changes nothing', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [
    { toolCalls: [{ id: 'x', name: 'delete_everything', arguments: {} }] },
    { toolCalls: [{ ...ADD_TELNET, arguments: { finding_id: 'made up', note: 'x' } }] },
    { content: 'I could not do that.' },
  ] });
  await openSample(page);
  await ask(page, 'Do it');
  await card(page).getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(answers(page).last()).toContainText('I could not do that.');
  await expect(page.getByRole('heading', { name: /Fix list/ })).toHaveCount(0);
});

const FAILURES = [
  { code: 'account_signed_out', status: 401, says: 'signed you out' },
  { code: 'account_key_invalid', status: 401, says: 'API key was refused' },
  { code: 'account_no_credit', status: 402, says: 'no credit left' },
  { code: 'account_limit', status: 429, says: 'usage limit' },
  { code: 'provider_down', status: 503, says: 'not answering right now' },
  { code: 'wallet_locked', status: 403, says: 'is locked' },
  { code: 'no_account', status: 403, says: 'no AI account yet' },
];

for (const { code, status, says } of FAILURES) {
  test(`${code}: says what happened, and Try again gets the answer`, async ({ page }) => {
    await playWallet(page, { account: 'Played', failure: { code, status }, answers: [{ content: 'Back again.' }] });
    await openSample(page);
    await ask(page, 'What should I fix first?');
    await expect(page.getByText(says)).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(answers(page).last()).toHaveText('Back again.');
  });
}

test('an answer that drops in the middle says it is not complete', async ({ page }) => {
  await playWallet(page, { account: 'Played', failure: { code: 'answer_interrupted', status: 502 },
    partial: 'First, turn off', answers: [{ content: 'Turn off Telnet first.' }] });
  await openSample(page);
  await ask(page, 'What should I fix first?');
  await expect(page.getByText('stopped before the end')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(answers(page).last()).toHaveText('Turn off Telnet first.');
});

test('declining the site in the wallet says so', async ({ page }) => {
  await playWallet(page, { account: 'Played', declines: true, answers: [{ content: 'Never sent.' }] });
  await openSample(page);
  await page.getByRole('button', { name: /connect/i }).first().click();
  await expect(page.getByText(/You declined this site/).first()).toBeVisible();
  expect(await sentToWallet(page)).toEqual([]);
});
