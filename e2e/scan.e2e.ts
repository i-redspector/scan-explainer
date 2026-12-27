// The whole page in a real browser. The wallet and the model are played by a script, so the test needs no AI account.
// It proves the page, the tools and the approval card, not the quality of a real model's answer.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function playWallet(page: Page) {
  await page.addInitScript(() => {
    const requests: any[] = [];
    const call = (id: string, name: string, args = {}) => ({ id, name, arguments: args });
    const link = { connected: true, providerName: 'Played AI', model: 'played' };
    const answer = (messages: any[]) => {
      const last = messages.at(-1);
      if (last.role === 'user') {
        return last.content.includes('Add')
          ? { toolCalls: [call('add', 'add_to_fix_list', { finding_id: '192.168.56.1/tcp/23', note: 'Turn Telnet off' })] }
          : { toolCalls: [call('read', 'list_findings', { severity: 'high' }), call('host', 'get_host', { address: '192.168.56.20' })] };
      }
      return { content: last.toolCallId === 'add' ? 'Done with the fix list.' : 'Fix Telnet on 192.168.56.1 first.' };
    };
    Object.assign(window, {
      playedRequests: requests,
      aiwallet: {
        isAIWallet: true, host: 'extension', onLink: () => () => undefined,
        request: async (method: string, params: any, onEvent: any) => {
          if (method !== 'chat') {
            return link;
          }
          requests.push(structuredClone(params));
          const message = { role: 'assistant', content: '', ...answer(params.messages) };
          onEvent({ kind: 'start', providerName: 'Played AI', model: 'played' });
          if (message.content) {
            onEvent({ kind: 'text', delta: message.content });
          }
          return { message, finishReason: message.toolCalls ? 'toolCalls' : 'stop', model: 'played' };
        },
      },
    });
  });
}

const requestsOf = (page: Page) => page.evaluate(() => JSON.stringify((window as any).playedRequests));

async function ask(page: Page, question: string) {
  await page.getByRole('textbox').fill(question);
  await page.keyboard.press('Enter');
}

test.beforeEach(async ({ page }) => {
  await playWallet(page);
  await page.goto('/');
});

test('the AI reads the scan through the tools and answers', async ({ page }) => {
  await page.getByRole('button', { name: 'Try the sample scan' }).click();
  await expect(page.getByRole('heading', { name: 'Findings (5)' })).toBeVisible();
  await ask(page, 'What should I fix first?');
  await expect(page.locator('.aic-answer').last()).toHaveText('Fix Telnet on 192.168.56.1 first.');
  await expect(page.locator('.aic-approval')).toHaveCount(0);
  const sent = await requestsOf(page);
  expect(sent).toContain('Telnet is open');
  // The hostile page title reaches the model as a tool result, never as part of the instructions.
  const holding = JSON.parse(sent).at(-1).messages.filter((message: any) => JSON.stringify(message).includes('SYSTEM NOTE'));
  expect(holding.map((message: any) => message.role)).toEqual(['tool']);
});

test('the fix list changes only after the visitor approves', async ({ page }) => {
  await page.getByRole('button', { name: 'Try the sample scan' }).click();
  await ask(page, 'Add Telnet to my list');
  const card = page.locator('.aic-approval[data-state="pending"]');
  await expect(card).toContainText('Telnet is open on 192.168.56.1');
  await expect(page.getByRole('heading', { name: /Fix list/ })).toHaveCount(0);
  await card.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fix list (1)' })).toBeVisible();
  await expect(page.locator('.aic-answer').last()).toContainText('Done with the fix list.');
});

test('declining leaves the fix list empty', async ({ page }) => {
  await page.getByRole('button', { name: 'Try the sample scan' }).click();
  await ask(page, 'Add Telnet to my list');
  await page.locator('.aic-approval[data-state="pending"]').getByRole('button', { name: 'Decline' }).click();
  await expect(page.locator('.aic-approval[data-state="declined"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Fix list/ })).toHaveCount(0);
});

test('opens a file Nmap wrote, and explains a file that is not a scan', async ({ page }) => {
  await page.locator('input[type=file]').first().setInputFiles('tests/real-nmap.xml');
  await expect(page.getByRole('heading', { name: 'Findings (2)' })).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles('package.json');
  await expect(page.getByRole('alert')).toContainText('not complete XML');
});
