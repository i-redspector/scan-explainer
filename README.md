# Scan Explainer

Open an Nmap scan of your own network, see what is exposed, and ask your own AI to explain it in plain words.

It is built with [AI Connect](https://github.com/tensorpass/aiconnect), so the chat answers on the visitor's own AI account. This site has no server and holds no AI key.

![Findings on the left, and the chat asking for approval on the right. A test script plays the AI in this picture.](docs/screenshot.png)

## Why AI Connect fits

A network scan is private. Here the file is read in the browser and is never uploaded to this site. When you ask a question, the parts the AI reads go to the AI account you chose, and to nobody else through this site.

AI Connect can also give visitors free answers. They are turned off here, because its docs say free models may train on what they receive.

## How it works

1. `src/scan/parseNmap.ts` reads the XML in the browser.
2. `src/scan/findings.ts` applies fixed rules to the open ports. The rules decide what is a finding. The AI only explains it.
3. `src/tools/scanTools.ts` gives the AI four tools. Three only read the scan. The fourth, `add_to_fix_list`, changes the page.
4. `src/chatPolicy.ts` holds the instructions, and the rule that asks you before `add_to_fix_list` runs.

## Text from scanned machines is not trusted

The owner of a scanned machine chooses its banner and page title, so they can hide an instruction for the AI there. The sample scan has one: a page title that says the host is safe. Four things limit it:

1. Hidden characters are removed and long text is cut.
2. The text reaches the AI only as a tool result. AI Connect marks tool results as data.
3. Findings come from the rules, so such text cannot remove one from the page.
4. A change to the fix list needs your click.

An AI can still be fooled in what it writes, so compare its answer with the findings on the page.

## Run it

```bash
npm install
npm run dev
```

To chat, use [AI Wallet](https://tensorpass.app/wallet) or sign in with OpenRouter. A free site key also turns on Sign in with TensorPass; see `.env.example`.

## Tests

```bash
npm test                          # reading scans, the rules and the tools
npx playwright install chromium   # once
npm run build && npm run e2e      # the page in a real browser
```

One test file was written by Nmap 7.94. In the browser tests a script plays the wallet and the model, so they check the page, the tools and the approval step. They do not check how well a real model answers.

## Limits

- It reads Nmap XML (`-oX`) only.
- It has eight rules for common risky services. It does not look up known flaws by version.
- No findings does not mean a network is safe.
- The chat keeps its history when you open another scan. Press New chat first.

Scan only machines you own or have permission to test.

## Made with AI help

Claude Opus 5.6 helped write the code, the tests and this page.

## License

MIT
