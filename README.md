# Filipina Investo

Drop in your investment papers and get them explained like you are 15. Made for investments in the Philippines: PSE stocks, UITFs, mutual funds, bonds, time deposits, Pag-IBIG MP2 and Regular Savings, SSS savings, VUL and life insurance, crypto, bank accounts and wallets.

## Start it

You need Node.js 22 or newer.

1. `npm install`
2. Copy `.env.example` to `.env.local` and paste your OpenCode key after `OPENCODE_API_KEY=` (the app starts on a Go plan model; with pay-as-you-go credits instead, choose a model under Tarsi's brain first). An Anthropic key after `ANTHROPIC_API_KEY=` works too. Without a key you can still type investments in by hand, see live prices and use the what-if page.
3. Double-click `Start Filipina Investo.command` on a Mac, or run `npm run dev`.
4. Open http://localhost:3210 and make an account.

## What it does

- **Papers**: reads PDFs, photos, CSV and TXT files, explains them simply, and shows the exact line each number came from. Numbers only count after you check them. A newer statement updates an investment instead of adding it twice.
- **Home**: what everything is worth in pesos, in groups, whether it grew, and which bills are coming up.
- **One investment**: what is inside it, whether you can take the money out, what it protects, what to check, and two quick forms: new numbers and money you put in.
- **Add**: drop in a paper or pick what it is and type it in.
- **Future**: three what-if stories for 1 to 20 years, with an option to correct for rising prices. These are sums, not predictions.
- **Ask**: questions about your own investments.
- **Tarsi's brain**: choose which AI model reads papers and which one answers questions, from the OpenCode Go plan or pay as you go. The list comes from OpenCode and refreshes twice a day.

## Where the numbers come from

| What | Source | Key |
| --- | --- | --- |
| Philippine stock prices | phisix API (community-run) | none |
| Foreign stocks, crypto, PSE index | Yahoo Finance (unofficial) | none |
| Exchange rates | Frankfurter | none |
| Inflation | World Bank | none |
| UITF, mutual fund, VUL, deposits | your own papers: there is no public price feed | none |
| Reading papers and answering questions | The model you choose, through OpenCode (starts on Claude Haiku 5.5 from the Go plan). With an Anthropic key: Claude | `OPENCODE_API_KEY` or `ANTHROPIC_API_KEY` |

If a source is down, the app keeps using the last price it saved and shows its date.

## Start with a ready-made list

Put a `starter.json` in `data/` (the shape is in `src/lib/starter.ts`). The first empty account sees a button to take it over. After that the file is renamed, so it works once.

## Your privacy

- OpenCode says its Go plan is meant for coding apps. This app says who it is when it calls, and OpenCode may refuse it. Pay as you go has no such rule.
- Accounts, numbers and papers live in the `data/` folder on your computer. Git ignores it. Back it up yourself.
- Papers and questions are sent to the AI model you choose, through OpenCode, or straight to Anthropic if you use an Anthropic key. Prices are looked up by stock code only.
- The app only listens on your own computer. Before putting it on the internet, add password reset, move to a hosted database such as Supabase, and store papers encrypted.

## For developers

Next.js 16, React 19, SQLite (`better-sqlite3`), AI SDK. Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
