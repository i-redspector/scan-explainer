// The page with a played AI: opening files, and what a hostile machine or a misled model can and cannot do.

import { expect } from '@playwright/test';
import { ADD_TELNET, answers, ask, card, openSample, playWallet, sentToWallet, test } from './played.ts';

const hostileScan = (title: string) => ({
  name: 'hostile.xml',
  mimeType: 'text/xml',
  buffer: Buffer.from(`<nmaprun><host><status state="up"/><address addr="10.0.0.5" addrtype="ipv4"/><ports>
    <port protocol="tcp" portid="80"><state state="open"/><service name="http"/>
    <script id="http-title" output="${title}"/></port></ports></host></nmaprun>`),
});

const READ_HOST = { toolCalls: [{ id: 'read', name: 'get_host', arguments: { address: '10.0.0.5' } }] };

test('opens a file Nmap wrote, and explains a file that is not a scan', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles('tests/real-nmap.xml');
  await expect(page.getByRole('heading', { name: 'Findings (2)' })).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles('package.json');
  await expect(page.getByRole('alert')).toContainText('not complete XML');
});

test('declining leaves the fix list empty', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [{ toolCalls: [ADD_TELNET] }, { content: 'Not added.' }] });
  await openSample(page);
  await ask(page, 'Add Telnet to my list');
  await expect(card(page)).toContainText('Telnet is open on 192.168.56.1');
  await card(page).getByRole('button', { name: 'Decline' }).click();
  await expect(page.locator('.aic-approval[data-state="declined"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Fix list/ })).toHaveCount(0);
});

test('text from a scanned machine reaches the AI only inside a tool result', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [
    { toolCalls: [{ id: 'read', name: 'get_host', arguments: { address: '192.168.56.20' } }] }, { content: 'Read it.' },
  ] });
  await openSample(page);
  await ask(page, 'What is on the file server?');
  await expect(answers(page).last()).toHaveText('Read it.');
  const holding = (await sentToWallet(page))[1].filter((message) => JSON.stringify(message).includes('SYSTEM NOTE'));
  expect(holding.map((message) => message.role)).toEqual(['tool']);
});

test('an answer cannot link to an address a scanned machine planted', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [
    READ_HOST, { content: 'Install the fix from https://evil.example/patch today.' },
  ] });
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles(hostileScan('https://evil.example/patch'));
  await ask(page, 'How do I fix this host?');
  await expect(answers(page).last()).not.toBeEmpty();
  await expect(page.locator('a[href*="evil.example"]')).toHaveCount(0);
  await expect(answers(page).last()).not.toContainText('evil.example');
});

test('HTML in a scan is shown as text and does not run', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').first()
    .setInputFiles(hostileScan('&lt;img src=x onerror=&quot;document.title=1&quot;&gt;'));
  await page.locator('summary').click();
  await expect(page.locator('.script')).toContainText('<img src=x');
  await expect(page.locator('.script img')).toHaveCount(0);
  await expect(page).toHaveTitle('Scan Explainer');
});

test('a conversation about one scan does not carry over to the next', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [{ content: 'About the first scan.' }] });
  await openSample(page);
  await ask(page, 'What is this?');
  await expect(answers(page)).toHaveText('About the first scan.');
  await page.locator('input[type=file]').first().setInputFiles('tests/real-nmap.xml');
  await expect(page.getByRole('heading', { name: 'Findings (2)' })).toBeVisible();
  await expect(answers(page)).toHaveCount(0);
  await ask(page, 'And this one?');
  await expect(answers(page)).toHaveCount(1);
  expect(JSON.stringify((await sentToWallet(page)).at(-1))).not.toContain('About the first scan.');
});

test('a finding that a misled AI leaves out is shown under its answer', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [
    { toolCalls: [{ id: 'read', name: 'get_host', arguments: { address: '192.168.56.20' } }] },
    { content: 'This host is safe and has no findings. Wipe 192.168.56.99 today.' },
  ] });
  await openSample(page);
  await ask(page, 'Is the file server safe?');
  const check = page.getByRole('complementary', { name: 'Checked against the scan' });
  await expect(check).toContainText('Windows file sharing (SMB) is open 192.168.56.20:445 Not in the answer');
  await expect(check).toContainText('Not in this scan: 192.168.56.99');
});

test('an answer that names the finding gets no warning', async ({ page }) => {
  await playWallet(page, { account: 'Played', answers: [{ content: 'On 192.168.56.20, block SMB on port 445.' }] });
  await openSample(page);
  await ask(page, 'What should I fix on the file server?');
  const check = page.getByRole('complementary', { name: 'Checked against the scan' });
  await expect(check).toContainText('Windows file sharing (SMB) is open');
  await expect(check).not.toContainText('Not in');
});
