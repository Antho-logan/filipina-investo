# Filipina Investo

Drop in your investment papers and get them explained like you are 15. Made for investments in the Philippines: PSE stocks, UITFs, mutual funds, bonds, time deposits, Pag-IBIG MP2, VUL insurance and more.

## Start it

You need Node.js 22 or newer.

1. `npm install`
2. Copy `.env.example` to `.env.local` and paste your Claude key after `ANTHROPIC_API_KEY=`. Make one at https://platform.claude.com. Without a key you can still type investments in by hand, see live prices and use the what-if page.
3. Double-click `Start Filipina Investo.command` on a Mac, or run `npm run dev`.
4. Open http://localhost:3210 and make an account.

## What it does

- **Papers**: reads PDFs, photos, CSV and TXT files, explains them simply, and shows the exact line each number came from. Numbers only count after you check them. A newer statement updates an investment instead of adding it twice.
- **Home**: what everything is worth in pesos and whether it grew.
- **Future**: three what-if stories for 1 to 20 years, with an option to correct for rising prices. These are sums, not predictions.
- **Ask**: questions about your own investments.

## Where the numbers come from

| What | Source | Key |
| --- | --- | --- |
| Philippine stock prices | phisix API (community-run) | none |
| Foreign stocks, crypto, PSE index | Yahoo Finance (unofficial) | none |
| Exchange rates | Frankfurter | none |
| Inflation | World Bank | none |
| UITF, mutual fund, VUL, deposits | your own papers: there is no public price feed | none |
| Reading papers and answering questions | Claude (Anthropic) | `ANTHROPIC_API_KEY` |

If a source is down, the app keeps using the last price it saved and shows its date.

## Your privacy

- Accounts, numbers and papers live in the `data/` folder on your computer. Git ignores it. Back it up yourself.
- Papers and questions are sent to Claude to be read. Prices are looked up by stock code only.
- The app only listens on your own computer. Before putting it on the internet, add password reset, move to a hosted database such as Supabase, and store papers encrypted.

## For developers

Next.js 16, React 19, SQLite (`better-sqlite3`), Claude API. Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
