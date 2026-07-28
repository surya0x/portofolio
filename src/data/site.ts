/**
 * Single source of truth for every piece of copy on the page.
 * Components map over this — no content lives in markup.
 */

export const profile = {
  /** Display name. Not the handle — the handle is only an account address. */
  name: "surya",
  githubHandle: "surya0x",
  title: "surya — web3 × agentic AI",
  role: "Web3 & AI Agent Engineer",
  email: "gustavexbt@gmail.com",
  github: "https://github.com/surya0x",
  location: "South Tangerang, ID",
  since: 2021,
  description:
    "surya — web3 builder since 2021, working at the intersection of blockchains and agentic AI. Smart contracts on EVM and Move, onchain marketplaces, and AI agents that transact.",
  ogDescription:
    "Web3 native since 2021. Smart contracts on EVM & Move, onchain marketplaces, and AI agents that reason, decide, and transact.",
  knowsAbout: [
    "Web3",
    "Smart Contracts",
    "Solidity",
    "Move",
    "AI Agents",
    "Agentic AI",
    "DeFi",
    "TypeScript",
  ],
} as const;

/* -------------------------------------------------------------- masthead */

/** Set one word per element so the kinetic reveal can stagger them. */
export const statement = [
  ["I", "build"],
  ["AI", "agents", "for"],
  ["the", "onchain", "world."],
];

export const standfirst =
  "Web3 native since 2021. I ship smart contracts on EVM and Move, marketplaces that settle in stablecoins, and autonomous agents that reason, decide, and transact.";

/**
 * Rendered as a spec block in the masthead margin. This is where the old
 * "5+ / 18+ / 2" stat tiles went — same facts, but as document metadata
 * instead of three metric cards, which is a SaaS shape.
 */
export const spec = [
  { k: "status", v: "building" },
  { k: "since", v: "2021 · five years onchain" },
  { k: "shipped", v: "18+ public builds" },
  { k: "vms", v: "evm · move" },
  { k: "focus", v: "agentic ai × web3" },
  { k: "based", v: "south tangerang, id" },
] as const;

export const tickerItems = [
  "solidity", "move", "foundry", "viem", "base", "aptos", "eip-712",
  "typescript", "astro", "llm orchestration", "mcp", "rag", "agent evals",
  "postgres", "drizzle", "playwright",
];

/* ----------------------------------------------------------------- index */

export interface IndexEntry {
  num: string;
  href: string;
  label: string;
  meta: string;
}

export const indexEntries: IndexEntry[] = [
  { num: "01", href: "#work", label: "Work", meta: "four selected" },
  { num: "02", href: "#practice", label: "Practice", meta: "what I actually do" },
  { num: "03", href: "#timeline", label: "Timeline", meta: "2021 — 2026" },
  { num: "04", href: "#colophon", label: "Colophon", meta: "get in touch" },
];

/* -------------------------------------------------------------- terminal */

/** Semantic, not chromatic — how each tone renders is the stylesheet's call. */
export type Tone = "ok" | "accent" | "alt" | "muted";
export type TermSeg = { t: string; tone?: Tone };
/** `null` renders a blank spacer line. */
export type TermLine = TermSeg[] | null;

export interface Terminal {
  title: string;
  lines: TermLine[];
  caret?: boolean;
}

const clipfunTerminal: Terminal = {
  title: "clipfun — deploy",
  lines: [
    [{ t: "$", tone: "ok" }, { t: " forge script Deploy --rpc-url base-sepolia" }],
    [{ t: "✓", tone: "ok" }, { t: " CampaignEscrow.sol " }, { t: "compiled · deployed", tone: "muted" }],
    [{ t: "✓", tone: "ok" }, { t: " EIP-712 payout authorizer " }, { t: "live", tone: "muted" }],
    [{ t: "✓", tone: "ok" }, { t: " brands " }, { t: "⇄", tone: "accent" }, { t: " creators " }, { t: "⇄", tone: "accent" }, { t: " usdc" }],
    [{ t: "→", tone: "alt" }, { t: " marketplace: " }, { t: "online", tone: "ok" }],
    [{ t: "$", tone: "ok" }, { t: " vitest run && playwright test" }],
    [{ t: "✓", tone: "ok" }, { t: " all suites passing" }],
  ],
};

/* -------------------------------------------------------------- practice */

export interface PracticeGroup {
  title: string;
  /** Running prose. This is deliberately not a bulleted feature card. */
  body: string;
  terms: string[];
}

export const practiceGroups: PracticeGroup[] = [
  {
    title: "Onchain",
    body: "Contracts, escrow flows and payout rails on EVM and Move — from a first testnet deploy through to something people move real money across. Most of what I have shipped settles in stablecoins, which means the boring parts (authorisation, replay, refunds) get the attention.",
    terms: ["Solidity", "Foundry", "Viem", "Base", "Aptos / Move", "EIP-712", "USDC rails"],
  },
  {
    title: "Agentic AI",
    body: "Agents that plan, call tools and act — wired into wallets, APIs and real workflows rather than a chat box. The interesting problem is not generation, it is giving a model the authority to spend and the constraints not to.",
    terms: ["LLM orchestration", "Tool use", "MCP", "Multi-agent", "RAG", "Claude API", "Evals"],
  },
  {
    title: "Product engineering",
    body: "Full-stack shipping — schema to deploy, with tests that actually run in CI. The parts nobody demos: migrations, error states, the second deploy.",
    terms: ["TypeScript", "Astro", "Next.js", "Node", "PostgreSQL / Drizzle", "Playwright", "Vercel"],
  },
];

/* ------------------------------------------------------------------ work */

export interface ProjectLink {
  label: string;
  href: string;
  muted?: boolean;
}

export interface Project {
  num: string;
  name: string;
  year: string;
  role: string;
  chain: string;
  /** One-line summary for the collapsed row. */
  summary: string;
  body: string[];
  terms: string[];
  links: ProjectLink[];
  terminal?: Terminal;
}

export const projects: Project[] = [
  {
    num: "01",
    name: "clipfun",
    year: "2026",
    role: "team · hackathon",
    chain: "base",
    summary: "Onchain campaign marketplace for short-form video creators.",
    body: [
      "Brands fund campaigns in USDC, creators submit clips, and a smart-contract escrow on Base settles rewards through EIP-712-authorized payouts.",
      "Built end to end with my hackathon squad — contracts, marketplace, moderation console and payout rails.",
    ],
    terms: ["Solidity", "Foundry", "EIP-712", "Next.js 15", "Privy", "Drizzle", "Viem"],
    links: [
      { label: "live", href: "https://clipfun-delta.vercel.app" },
      { label: "source", href: "https://github.com/PERTAMAX16K/clipfun", muted: true },
    ],
    terminal: clipfunTerminal,
  },
  {
    num: "02",
    name: "GENI",
    year: "2026",
    role: "solo",
    chain: "aptos",
    summary: "Pay-to-unlock asset vault, peer-to-peer, no backend.",
    body: [
      "Upload a file, price it in APT, share a link — buyers pay peer-to-peer through Move contracts and the file unlocks instantly. Decentralized Shelby storage, no server in the middle.",
    ],
    terms: ["Aptos", "Move", "Shelby", "TypeScript"],
    links: [
      { label: "live", href: "https://geni-puce.vercel.app" },
      { label: "source", href: "https://github.com/surya0x/geni", muted: true },
    ],
  },
  {
    num: "03",
    name: "Tuku Ramen",
    year: "2025",
    role: "client",
    chain: "production",
    summary: "Production site for a halal ramen chain, two branches, daily traffic.",
    body: [
      "Menus, WhatsApp reservations and two branches served every day in South Tangerang. Real client, real customers, real uptime — the least glamorous and most instructive kind of work.",
    ],
    terms: ["TypeScript", "Vercel", "SEO"],
    links: [
      { label: "live", href: "https://tukuramen.vercel.app" },
      { label: "source", href: "https://github.com/surya0x/tukuramen", muted: true },
    ],
  },
  {
    num: "04",
    name: "Fifteen more",
    year: "2022—",
    role: "open source",
    chain: "misc",
    summary: "Bots, dashboards, campaign tooling, and whatever I'm taking apart this week.",
    body: [
      "Weather dashboards, Discord bots, web3 campaign tooling, coursework, and reverse-engineering experiments. All of it public, most of it unfinished on purpose.",
    ],
    terms: ["JavaScript", "Java", "Shell", "Cloud"],
    links: [{ label: "github.com/surya0x", href: "https://github.com/surya0x?tab=repositories" }],
  },
];

/* -------------------------------------------------------------- timeline */

export interface Milestone {
  year: string;
  title: string;
  body: string;
}

export const milestones: Milestone[] = [
  {
    year: "2021",
    title: "First wallet",
    body: "Aped in during the bull, stayed for the tech. Wallets, gas, bridges, DeFi — learned the hard way, onchain.",
  },
  {
    year: "2022",
    title: "Testnets and rabbit holes",
    body: "NFTs, airdrop campaigns, node experiments. Opened a GitHub account and started leaving a trail of commits.",
  },
  {
    year: "2023",
    title: "Builder mode",
    body: "JavaScript, then TypeScript. Bots, small tools, and the discipline of finishing what I start.",
  },
  {
    year: "2024",
    title: "Full-stack onchain",
    body: "Web apps with real deployments, web3 campaign tooling, and a deeper dive into EVM internals.",
  },
  {
    year: "2025",
    title: "Production grade",
    body: "Client work running in production, cloud engineering, and sites people actually use every day.",
  },
  {
    year: "2026",
    title: "Web3 × agentic AI",
    body: "clipfun on Base with my hackathon team, GENI on Aptos solo — and one conviction: agents will be the heaviest users of blockchains. I'm building for that.",
  },
];

/* -------------------------------------------------------------- colophon */

export const colophonNote =
  "Open to hackathon squads, collaborations and ambitious ideas at the intersection of agents and chains.";

export const colophonMeta = [
  { k: "type", v: "Instrument Serif · Geist Mono" },
  { k: "built", v: "Astro · TypeScript · GSAP" },
  { k: "hosted", v: "static, no trackers" },
] as const;
