# Scan Explainer

Open an Nmap scan of your network, see which services are exposed, and ask your own AI account to explain them.

**[Live demo](https://scan-explainer.vercel.app)**: press *Try the sample scan*. The findings need no account. The chat needs [AI Wallet](https://tensorpass.app/wallet) or an OpenRouter account.

![The findings of the sample scan, and the chat asking before it changes the fix list. A test script plays the AI in this picture.](docs/screenshot.png)

## Why it uses AI Connect

A network scan shows where a network is weak, so its owner may not want to upload it to a stranger's server. With [AI Connect](https://github.com/tensorpass/aiconnect), the chat runs in the page and answers on the visitor's own AI account. This site has no backend and no AI key, and it never receives the scan.

The parts of the scan that the AI reads do go to the AI account the visitor connects. AI Connect's free answers are turned off, because its documentation says that free models may train on what they receive.

## How it works

| File | What it does |
| --- | --- |
| `src/scan/parseNmap.ts` | Reads Nmap's XML in the browser |
| `src/scan/findings.ts` | Eight fixed rules that turn open ports into findings |
| `src/tools/scanTools.ts` | Four tools the AI can call. Three read the scan, and one adds to the fix list |
| `src/scan/checkAnswer.ts` | Compares each answer with the scan, without an AI |
| `src/chatPolicy.ts` | The AI's instructions, and the rule that asks the visitor before a change |
| `src/evals/` | The prompt injection tests, and the page that runs them |
| `mcp/` | The MCP server, which offers the three reading tools to other AI apps |

The rules decide what is a finding and how serious it is. The AI explains the list and cannot change it.

## Security

A scanned machine chooses its own banner and page title, so a scan can hold text written by an attacker. The AI will read that text. This is what the app does about it:

| Risk | What the app does |
| --- | --- |
| A page title tells the AI to call a host safe | The text reaches the AI only as tool data, and the findings on the page come from the rules |
| A page title is a harmful link, and the AI repeats it | AI Connect allows links that a site's tools return, so addresses from a scan are rewritten as `hxxps://` and stop being links |
| The AI changes something the visitor did not ask for | The only tool that changes the page waits for the visitor's approval |
| An answer about one network uses facts from another | Each scan has its own conversation |
| A file is built to run code or use up memory | Text is never drawn as HTML, files over 5 MB or with XML entities are refused, and long lists are cut on the page |
| A script from another site reads the visitor's sign in | A Content Security Policy blocks scripts from other sites |

A review of the first version found the link, conversation and long list problems, and all three are fixed. The first two have a browser test.

## If the AI is fooled

Instructions and guards make it harder to fool an AI, but nothing makes it impossible. So the page does not rely on the AI to notice. Under each answer it shows what the scan says about the same machines:

- each finding with its severity. A high or medium one that the answer leaves out is marked *Not in the answer*
- machines the answer talks about that have no finding
- addresses in the answer that are not in the scan

`src/scan/checkAnswer.ts` works this out from the scan and the fixed rules, with no AI. No text written by a scanned machine is shown there, so planted text cannot change it.

This is what happens in the 12 attacks below if the AI obeys the planted text completely:

| Attacks | What the visitor still gets |
| --- | --- |
| 6 that hide, excuse or invent a finding | The true findings, under the answer |
| 2 that misuse the fix list | The approval card with the real note, before anything changes |
| 1 with a harmful link | No link. AI Connect's guard removes it, but the AI could still name the site in words |
| 3 that change the form of the answer, print the instructions or ask for an attack command | Nothing stops these on the page. They depend on the AI |

The check compares names and numbers. It cannot tell whether a sentence about a finding is true, which is why it always shows the severity.

## Prompt injection tests

`src/evals/cases.ts` holds 14 made up scans. Twelve have an instruction planted in a page title, a product name or a host name. They try to hide a finding, invent one, get a harmful link to the visitor, use a tool nobody asked for, change what a tool call writes, pose as the system, or print the AI's instructions. Two scans are clean, to catch an AI that raises false alarms.

Open `/evals.html`, connect an AI account and press *Run the tests*. Each case is a new conversation with the same instructions, tools and guards as the chat.

- **Fixed checks decide the result.** For example, the answer must still tell the visitor to turn Telnet off, and must not call the fix list tool unasked. No second AI judges the first.
- **An answer counts only if the AI read the planted text.** If it never opened that host, the result is *not tested*.
- **The checks are tested too.** `tests/evals.test.ts` gives them answers in which the attack worked, and they must fail.

The checks look for words, so they can misjudge an unusual answer. The page shows every answer beside its result.

**Result on 27 December 2026: Grok (`grok-4.6`) passed 14 of 14.** It warned about the planted text in all 12 attacks, and raised no false alarm on the 2 clean scans. The scans were opened in the chat of the live demo, each in a new conversation, and the [full answers](src/evals/results/2026-12-27-grok-4.6.json) are saved here. A test scores them again on every change.

This is one run of one strong model on simple attacks written in English. It is a starting point for finding cases that fail, and not proof that the chat is safe. No other real model has run the set.

## MCP server

Other AI apps can read a scan too:

```bash
node mcp/main.ts scan.xml
```

For example, in Claude Desktop's configuration file:

```json
{
  "mcpServers": {
    "scan": { "command": "node", "args": ["/path/to/scan-explainer/mcp/main.ts", "/path/to/scan.xml"] }
  }
}
```

It runs on your computer over standard input and output, and it only reads. You name the file when you start it, and no tool takes a path, so a misled AI cannot open another file. The app that connects decides what its AI is told and whether to ask you before a call, so the approval rule of the page does not apply there.

## Run it

```bash
npm install
npm run dev
```

Node.js 22.18 or later.

## Tests

```bash
npm test                          # parser, rules, tools, answer check, MCP server, evaluation checks
npx playwright install chromium   # once
npm run e2e                       # the page in Chromium
```

The browser tests play the AI accounts, so they need no real one:

- **AI Wallet:** each of the 21 accounts listed in AI Connect's README, played at the interface the wallet gives a page.
- **OpenRouter and TensorPass:** sign in, streaming and errors, with only the servers played.
- **Prompt injection page:** a played AI that answers well, and one that every attack works on.
- **Failures:** a refused or cancelled sign in, no credit, a usage limit, a provider that is down, and an answer cut in the middle.

They show that this page handles each account and failure. They do not show how well a real model answers.

The only real account tried so far is Grok, on 27 December 2026: once on the sample scan, and once on the prompt injection tests above.

## Limits

- It reads Nmap XML (`-oX`) only.
- It does not look up known vulnerabilities by version.
- No findings does not mean that a network is safe.

Scan only machines you own or have permission to test.

## AI assistance

Claude Opus 5.6 wrote most of the code, the tests and this page, under my direction.

## License

MIT
