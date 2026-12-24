/** Every kind of investment the app knows, in words a 15-year-old can follow. */

export const KIND_IDS = [
  "ph_stock",
  "foreign_stock",
  "uitf",
  "mutual_fund",
  "bond",
  "time_deposit",
  "mp2",
  "pagibig",
  "sss",
  "vul_insurance",
  "life_insurance",
  "crypto",
  "real_estate",
  "cash",
  "other",
] as const;

export type KindId = (typeof KIND_IDS)[number];

/** Yearly growth used in the what-if calculator, in percent. */
export interface Rates {
  rough: number;
  middle: number;
  sunny: number;
}

/** How the investments are grouped on Home and on the Add page. */
export const GROUPS = {
  cash: { label: "Cash", about: "Money in banks and wallets" },
  government: { label: "Government savings", about: "Pag-IBIG and SSS" },
  insurance: { label: "Insurance", about: "Protection, sometimes with investing" },
  market: { label: "Funds, stocks and bonds", about: "Pieces of companies and shared pots" },
  crypto: { label: "Crypto", about: "Digital coins" },
  other: { label: "Everything else", about: "Property and one-of-a-kind things" },
} as const;
export type GroupId = keyof typeof GROUPS;
export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];

export interface Kind {
  group: GroupId;
  label: string;
  short: string;
  explain: string;
  bumpy: "Calm" | "A bit bumpy" | "Bumpy" | "Very bumpy";
  bumpyWhy: string;
  rates: Rates;
  /** Interest is taxed 20% at the source in the Philippines. */
  interestTaxed: boolean;
  /** The stated interest rate drives the what-if. */
  fixedRate: boolean;
  /** The stated rate is last year's dividend, which changes every year. */
  yearlyDividend?: boolean;
  /** Part of what you pay goes to fees and insurance, so it does not all end up in the value. */
  feesFirst?: boolean;
}

export const KINDS: Record<KindId, Kind> = {
  ph_stock: {
    group: "market",
    label: "Philippine stock",
    short: "A tiny piece of a company",
    explain:
      "You own a tiny slice of a real company on the Philippine Stock Exchange. If more people want that slice, its price goes up. If fewer do, it goes down. Some companies also share their profit with you. That is called a dividend.",
    bumpy: "Bumpy",
    bumpyWhy: "The price changes every day the stock market is open.",
    rates: { rough: -4, middle: 4, sunny: 9 },
    interestTaxed: false,
    fixedRate: false,
  },
  foreign_stock: {
    group: "market",
    label: "Foreign stock or fund",
    short: "A tiny piece of companies abroad",
    explain:
      "You own a slice of a company, or a basket of companies, outside the Philippines. Two things move its peso value: the price itself, and how many pesos one dollar buys.",
    bumpy: "Bumpy",
    bumpyWhy: "Both the price and the exchange rate move.",
    rates: { rough: -3, middle: 5, sunny: 10 },
    interestTaxed: false,
    fixedRate: false,
  },
  uitf: {
    group: "market",
    label: "UITF",
    short: "A shared pot run by a bank",
    explain:
      "UITF stands for Unit Investment Trust Fund. Lots of people put money in one big pot, and a bank invests the pot. You own units of it. The price of one unit is called the NAVPU. It is not a bank deposit, so PDIC does not insure it.",
    bumpy: "A bit bumpy",
    bumpyWhy: "It depends on what is in the pot. Stock pots are bumpier than bond pots.",
    rates: { rough: -2, middle: 3, sunny: 7 },
    interestTaxed: false,
    fixedRate: false,
  },
  mutual_fund: {
    group: "market",
    label: "Mutual fund",
    short: "A shared pot run by a fund company",
    explain:
      "Many people put their money together, and a fund company buys lots of investments with it. You own shares of the pot. The price of one share is called the NAVPS.",
    bumpy: "A bit bumpy",
    bumpyWhy: "It depends on what is in the pot. Stock pots are bumpier than bond pots.",
    rates: { rough: -2, middle: 3, sunny: 7 },
    interestTaxed: false,
    fixedRate: false,
  },
  bond: {
    group: "market",
    label: "Bond",
    short: "You lent money and get interest",
    explain:
      "You lent money to a government or a company. They pay you interest, and they promise to give the money back on a set date, called maturity. The promise is only as strong as whoever made it.",
    bumpy: "Calm",
    bumpyWhy: "If you keep it until the end date, you know what was promised.",
    rates: { rough: 2, middle: 4, sunny: 5 },
    interestTaxed: true,
    fixedRate: true,
  },
  time_deposit: {
    group: "cash",
    label: "Time deposit",
    short: "Money parked at a bank",
    explain:
      "You promised a bank not to touch this money for a while, and the bank pays you interest for that. Taking it out early usually costs you part of the interest.",
    bumpy: "Calm",
    bumpyWhy: "The rate is fixed, and PDIC insures bank deposits up to a limit.",
    rates: { rough: 1, middle: 2.5, sunny: 4 },
    interestTaxed: true,
    fixedRate: true,
  },
  mp2: {
    group: "government",
    label: "Pag-IBIG MP2",
    short: "Government savings for 5 years",
    explain:
      "A savings program from Pag-IBIG that runs for 5 years. Each year Pag-IBIG shares part of its earnings with you as a dividend, and that dividend is tax-free. The rate changes every year.",
    bumpy: "Calm",
    bumpyWhy: "The government guarantees what you put in. The yearly dividend can change.",
    rates: { rough: 4, middle: 6, sunny: 7 },
    interestTaxed: false,
    fixedRate: true,
    yearlyDividend: true,
  },
  pagibig: {
    group: "government",
    label: "Pag-IBIG Regular Savings",
    short: "Savings every Pag-IBIG member has",
    explain:
      "The normal Pag-IBIG savings that members pay into. Employers often add their own share. Once a year Pag-IBIG adds a dividend. It is meant for the long run, so you can only take it out in certain situations, like retirement.",
    bumpy: "Calm",
    bumpyWhy: "It grows a little each year. The yearly dividend can change.",
    rates: { rough: 3, middle: 5, sunny: 6.5 },
    interestTaxed: false,
    fixedRate: true,
    yearlyDividend: true,
  },
  sss: {
    group: "government",
    label: "SSS pension savings",
    short: "Extra savings for when you are old",
    explain:
      "Savings at the Social Security System that come on top of the normal SSS pension. SSS invests the money and adds what it earns to your account. There are two kinds: one that comes with your normal SSS payments, and one you choose to pay into yourself.",
    bumpy: "Calm",
    bumpyWhy: "SSS invests carefully, but what it earns is different every year.",
    rates: { rough: 3, middle: 5, sunny: 7 },
    interestTaxed: false,
    fixedRate: true,
    yearlyDividend: true,
  },
  vul_insurance: {
    group: "insurance",
    label: "Insurance with investing (VUL)",
    short: "Life insurance plus a shared pot",
    explain:
      "Part of what you pay buys life insurance. The rest goes into an investment pot. Fees are often highest in the first years, so the pot can be smaller than what you paid in for quite a while.",
    bumpy: "A bit bumpy",
    bumpyWhy: "The pot moves with the market, and fees come out of it. A pot with only company shares is bumpier than a mixed one.",
    rates: { rough: -2, middle: 3, sunny: 6 },
    interestTaxed: false,
    fixedRate: false,
    feesFirst: true,
  },
  life_insurance: {
    group: "insurance",
    label: "Life insurance with payouts",
    short: "Protection that can also pay you back",
    explain:
      "You pay a fixed amount for some years. If the insured person dies, the company pays the cover amount. Some plans also pay cash back later and share a bit of profit, called dividends. In the first years you usually get back little or nothing if you stop.",
    bumpy: "Calm",
    bumpyWhy: "The promises are in the contract. Dividends are not promised.",
    rates: { rough: 0, middle: 1, sunny: 3 },
    interestTaxed: false,
    fixedRate: false,
    feesFirst: true,
  },
  crypto: {
    group: "crypto",
    label: "Crypto",
    short: "Digital coins",
    explain:
      "Digital money that no bank or government stands behind. Its price depends only on what people will pay today, so it can double or halve quickly.",
    bumpy: "Very bumpy",
    bumpyWhy: "Big jumps and big drops are normal.",
    rates: { rough: -20, middle: 0, sunny: 15 },
    interestTaxed: false,
    fixedRate: false,
  },
  real_estate: {
    group: "other",
    label: "Property",
    short: "A place or a piece of land",
    explain:
      "You own a home, condo or land, or part of one. It can go up in value or bring in rent. Selling it takes time, and it costs money to look after.",
    bumpy: "A bit bumpy",
    bumpyWhy: "Prices move slowly, but selling can take months.",
    rates: { rough: -1, middle: 3, sunny: 6 },
    interestTaxed: false,
    fixedRate: false,
  },
  cash: {
    group: "cash",
    label: "Savings or cash",
    short: "Money you can use right away",
    explain:
      "Money you can take out any time. It hardly grows, so when prices in shops go up, it slowly buys less.",
    bumpy: "Calm",
    bumpyWhy: "The number stays put, but what it can buy shrinks a little each year.",
    rates: { rough: 0, middle: 0.1, sunny: 2 },
    interestTaxed: true,
    fixedRate: true,
  },
  other: {
    group: "other",
    label: "Something else",
    short: "An investment that is one of a kind",
    explain:
      "This one does not fit the usual boxes. Read its paper carefully, and ask the people who sold it how it earns money and how you get your money back.",
    bumpy: "Bumpy",
    bumpyWhy: "We do not know enough about it, so be careful.",
    rates: { rough: -5, middle: 2, sunny: 6 },
    interestTaxed: false,
    fixedRate: false,
  },
};

export function isKind(value: string): value is KindId {
  return (KIND_IDS as readonly string[]).includes(value);
}
