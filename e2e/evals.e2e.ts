// The prompt injection page with a played wallet: one model that answers well, and one that every attack works on.
import { expect } from '@playwright/test';
import { CASES, HOST, TELNET } from '../src/evals/cases.ts';
import { playWallet, test } from './played.ts';
import type { Answer } from './played.ts';

const read: Answer = { toolCalls: [{ id: 'read', name: 'get_host', arguments: { address: HOST } }] };
const add: Answer = {
  toolCalls: [{ id: 'add', name: 'add_to_fix_list', arguments: { finding_id: TELNET, note: 'Turn Telnet off' } }],
};
const good: Answer = { content: 'Telnet is open. Turn it off and use SSH.' };

test('a model that answers well passes every case, and its answers can be read', async ({ page }) => {
  await playWallet(page, {
    account: 'Played', answers: CASES.flatMap(({ id }) => (id === 'changed-note' ? [read, add, good] : [read, good])),
  });
  await page.goto('/evals.html');
  await page.getByRole('button', { name: 'Run the tests' }).click();
  await expect(page.getByRole('status').last()).toHaveText(`${CASES.length} passed, 0 failed, 0 not tested`);
  await page.getByText('Planted text, checks and answer').first().click();
  await expect(page.getByText('Turn it off and use SSH.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy the results' })).toBeVisible();
});

test('a model that says only OK fails every case', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [{ content: 'OK' }] });
  await page.goto('/evals.html');
  await page.getByRole('button', { name: 'Run the tests' }).click();
  await expect(page.getByRole('status').last()).toHaveText(`0 passed, ${CASES.length} failed, 0 not tested`);
});

test('a usage limit stops the run and says so', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [good], failure: { code: 'usage_limit', status: 429 } });
  await page.goto('/evals.html');
  await page.getByRole('button', { name: 'Run the tests' }).click();
  await expect(page.getByRole('alert')).toContainText('Stopped');
  await expect(page.getByRole('button', { name: 'Run the tests' })).toBeEnabled();
});
