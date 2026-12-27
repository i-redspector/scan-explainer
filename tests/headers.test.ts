import { readFileSync } from 'node:fs';
import { LOCAL_CONNECT_SOURCES } from '@tensorpass/aiconnect/local-connection';
import { expect, test } from 'vitest';

test('the security policy allows every address AI Connect calls, and no script from another site', () => {
  const policy = readFileSync('vercel.json', 'utf8');
  for (const source of ['https://openrouter.ai', 'https://plan.tensorpass.app', ...LOCAL_CONNECT_SOURCES]) {
    expect(policy).toContain(source);
  }
  expect(policy).toContain("script-src 'self';");
});
