// The AI accounts the browser tests play: AI Wallet, OpenRouter and TensorPass's plan. No real account or model is
// used. OpenRouter and TensorPass are played at the network, so the SDK's own sign in and streaming code runs. The
// wallet is played at `window.aiwallet`, the one interface a site sees whichever account answers behind it.

import { expect, test as base } from '@playwright/test';
import type { BrowserContext, Page, Route } from '@playwright/test';

// Every request to another site fails unless a test plays that site, and a page error or a broken security policy
// fails the test.
export const test = base.extend<{ closedNetwork: void }>({
  closedNetwork: [async ({ context }, use) => {
    const problems: string[] = [];
    await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
    context.on('weberror', (error) => problems.push(error.error().message));
    context.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) {
        problems.push(message.text());
      }
    });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});

export interface Call { id?: string; name: string; arguments: unknown }
export interface Answer { content?: string; toolCalls?: Call[] }
export interface Failure { code: string; status: number }

export const ADD_TELNET: Call = {
  id: 'add', name: 'add_to_fix_list', arguments: { finding_id: '192.168.56.1/tcp/23', note: 'Turn Telnet off' },
};

// ---- AI Wallet ----

export interface PlayedWallet {
  account: string;
  // The answers in order. The last one repeats.
  answers: Answer[];
  // Fails the first chat, after `partial` was streamed when it is given.
  failure?: Failure;
  partial?: string;
  // The visitor has not approved the site yet, and declines it.
  declines?: boolean;
}

export async function playWallet(page: Page, wallet: PlayedWallet) {
  await page.addInitScript((played: PlayedWallet) => {
    const requests: unknown[] = [];
    const refused = (failure: Failure) => Object.assign(new Error('played failure'), failure);
    const link = { connected: true, providerName: played.account, model: 'played' };
    let answered = 0;
    let failure = played.failure;
    const chat = (params: unknown, onEvent: (event: object) => void) => {
      requests.push(structuredClone(params));
      onEvent({ kind: 'start', providerName: played.account, model: 'played' });
      if (failure) {
        const thrown = refused(failure);
        failure = undefined;
        if (played.partial) {
          onEvent({ kind: 'text', delta: played.partial });
        }
        throw thrown;
      }
      const answer = played.answers[Math.min(answered, played.answers.length - 1)];
      answered += 1;
      for (const delta of (answer.content ?? '').match(/.{1,7}/gsu) ?? []) {
        onEvent({ kind: 'text', delta });
      }
      return {
        message: { role: 'assistant', content: '', ...answer }, model: 'played',
        finishReason: answer.toolCalls ? 'toolCalls' : 'stop',
      };
    };
    Object.assign(window, {
      playedRequests: requests,
      aiwallet: {
        isAIWallet: true, host: 'extension', onLink: () => () => undefined,
        request: async (method: string, params: unknown, onEvent: (event: object) => void) => {
          if (method === 'chat') {
            return chat(params, onEvent);
          }
          if (played.declines && method === 'connect') {
            throw refused({ code: 'site_declined', status: 403 });
          }
          return played.declines ? { connected: false } : link;
        },
      },
    });
  }, wallet);
}

export interface SentMessage { role: string; content: unknown }

// The messages of each chat the page sent the played wallet.
export async function sentToWallet(page: Page): Promise<SentMessage[][]> {
  const sent = await page.evaluate(() => JSON.stringify((window as unknown as { playedRequests: unknown }).playedRequests));
  return (JSON.parse(sent) as { messages: SentMessage[] }[]).map((request) => request.messages);
}

// ---- Accounts signed in to on the page ----

// What a played server answers a chat: an answer, an HTTP refusal, or a stream cut before its end.
export type Reply = Answer | { refuse: number } | { cut: string };

export interface PlayedServer {
  replies: Reply[];
  // The chats received, each with its authorization header.
  chats: { authorization?: string; messages: SentMessage[] }[];
}

const cors = (route: Route) => ({
  'access-control-allow-origin': '*',
  'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
  'access-control-allow-methods': 'GET, POST',
});

const chunk = (delta: object, finish: string | null = null) => (
  `data: ${JSON.stringify({ model: 'played/model', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`
);

// The answer as the OpenAI chat format streams it, with a tool's arguments split over chunks as real servers do.
function streamOf({ content = '', toolCalls }: Answer): string {
  const text = (content.match(/.{1,7}/gsu) ?? []).map((piece) => chunk({ content: piece })).join('');
  const calls = (toolCalls ?? []).flatMap((call, index) => {
    const pieces = JSON.stringify(call.arguments).match(/.{1,9}/gsu) ?? [];
    return [
      chunk({ tool_calls: [{ index, id: call.id, type: 'function', function: { name: call.name, arguments: '' } }] }),
      ...pieces.map((piece) => chunk({ tool_calls: [{ index, function: { arguments: piece } }] })),
    ];
  }).join('');
  return `${text}${calls}${chunk({}, toolCalls ? 'tool_calls' : 'stop')}data: [DONE]\n\n`;
}

async function answerChat(route: Route, server: PlayedServer) {
  if (route.request().method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: cors(route) });
  }
  const reply = server.replies[Math.min(server.chats.length, server.replies.length - 1)];
  const { messages } = route.request().postDataJSON() as { messages: SentMessage[] };
  server.chats.push({ authorization: route.request().headers().authorization, messages });
  if ('refuse' in reply) {
    return route.fulfill({
      status: reply.refuse, headers: cors(route), json: { error: { code: reply.refuse, message: 'Played refusal' } },
    });
  }
  return route.fulfill({
    headers: { ...cors(route), 'content-type': 'text/event-stream' },
    body: 'cut' in reply ? chunk({ content: reply.cut }) : streamOf(reply),
  });
}

const json = (body: object) => (route: Route) => (route.request().method() === 'OPTIONS'
  ? route.fulfill({ status: 204, headers: cors(route) })
  : route.fulfill({ headers: cors(route), json: body }));

// A provider's sign in page that sends the popup straight back, as it does once the visitor decided.
const signInPage = (back: URL) => ({
  contentType: 'text/html',
  body: `<!doctype html><title>Sign in</title><script>location.replace(${JSON.stringify(back.href)})</script>`,
});

export async function playOpenRouter(context: BrowserContext, replies: Reply[]): Promise<PlayedServer> {
  const server: PlayedServer = { replies, chats: [] };
  await context.route('https://openrouter.ai/auth**', (route) => {
    const back = new URL(new URL(route.request().url()).searchParams.get('callback_url')!);
    back.search = '?code=played';
    return route.fulfill(signInPage(back));
  });
  await context.route('https://openrouter.ai/api/v1/auth/keys', json({ key: 'sk-or-v1-played' }));
  await context.route('https://openrouter.ai/api/v1/models/**', json({ data: { id: 'openrouter/auto' } }));
  await context.route('https://openrouter.ai/api/v1/chat/completions', (route) => answerChat(route, server));
  return server;
}

const GATEWAY = 'https://plan.tensorpass.app';

export async function playTensorPass(
  context: BrowserContext, replies: Reply[], decision: 'approve' | 'decline' = 'approve',
): Promise<PlayedServer> {
  const server: PlayedServer = { replies, chats: [] };
  await context.route(`${GATEWAY}/**`, json({}));
  await context.route(`${GATEWAY}/_plan/web/subscription`, json({ status: 'active', plans: [] }));
  await context.route(`${GATEWAY}/signin**`, (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const back = new URL(asked.get('redirect_uri')!);
    back.searchParams.set('state', asked.get('state')!);
    back.searchParams.set(...(decision === 'approve' ? ['code', 'played'] : ['error', 'access_denied']) as [string, string]);
    return route.fulfill(signInPage(back));
  });
  await context.route(`${GATEWAY}/oauth/token`, json({
    access_token: 'tpp-played', token_type: 'Bearer', expires_in: 900, refresh_token: 'tpr-played', scope: 'chat',
  }));
  await context.route(`${GATEWAY}/v1/chat/completions`, (route) => answerChat(route, server));
  return server;
}

// ---- What the visitor does ----

export async function openSample(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try the sample scan' }).click();
  await expect(page.getByRole('heading', { name: 'Findings (5)' })).toBeVisible();
}

export async function ask(page: Page, question: string) {
  await page.getByRole('textbox').fill(question);
  await page.keyboard.press('Enter');
}

export async function signIn(page: Page, account: string) {
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: `Sign in with ${account}` }).click();
  const opened = await popup;
  if (!opened.isClosed()) {
    await opened.waitForEvent('close');
  }
}

export const answers = (page: Page) => page.locator('.aic-answer');
export const card = (page: Page) => page.locator('.aic-approval[data-state="pending"]');
