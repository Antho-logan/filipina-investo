import "server-only";
import { randomUUID } from "node:crypto";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { z } from "zod";
import { db } from "./db";
import { cached } from "./market";

const HOST = "https://opencode.ai/inference/";
export const AGENT = "filipina-investo/1.0";
const DEFAULT_KEY = "payg:claude-haiku-5-5";
const PLANS = { go: `${HOST}go/v1/models`, payg: `${HOST}v1/models` } as const;

export type Plan = keyof typeof PLANS;
export type Use = "papers" | "ask";
const FORMATS = ["messages", "responses", "generate-content", "chat-completions"] as const;

export interface Model {
  /** plan:id, the way a choice is saved */
  key: string;
  plan: Plan;
  id: string;
  name: string;
  about: string;
  format: (typeof FORMATS)[number];
  baseUrl: string;
  files: string[];
  schema: boolean;
  efforts: string[];
  maxOutput: number;
  priceIn: number;
  priceOut: number;
  /** The maker may learn from what is sent */
  learns: boolean;
  /** Nothing is kept after the answer. Null when the list does not say. */
  forgets: boolean | null;
  readsPapers: boolean;
}

const Price = z.object({ price: z.number() });
const Listed = z.object({
  id: z.string().regex(/^[\w.-]+$/),
  name: z.string(),
  type: z.literal("chat"),
  description: z.string().default(""),
  modalities: z.object({ input: z.array(z.string()) }),
  capabilities: z.object({
    structured_output: z.boolean().nullish(),
    reasoning: z.object({ effort: z.array(z.string()).nullish() }).nullish(),
  }),
  limit: z.object({ output: z.number().nullish() }),
  cost: z.object({ text: z.object({ input: Price, output: Price }) }),
  // The key is sent to this address, so it has to be OpenCode's own.
  api: z.record(z.string(), z.object({ base_url: z.string().startsWith(HOST) })),
  recommended_api: z.string(),
  go: z.object({ training: z.boolean(), zdr: z.boolean() }).nullish(),
});

export function readList(plan: Plan, json: unknown): Model[] {
  const { data } = z.object({ data: z.array(z.unknown()) }).parse(json);
  return data.flatMap((entry) => {
    const parsed = Listed.safeParse(entry);
    if (!parsed.success) return [];
    const m = parsed.data;
    const format = [m.recommended_api, ...FORMATS].find((f): f is Model["format"] => f in m.api && FORMATS.some((known) => known === f));
    const [priceIn, priceOut] = [m.cost.text.input.price, m.cost.text.output.price];
    // OpenCode only lets its own app use the free models outside Go.
    if (!format || (plan === "payg" && priceIn === 0 && priceOut === 0)) return [];
    const schema = m.capabilities.structured_output ?? (m.id.startsWith("claude-") && format === "messages");
    const files = m.modalities.input;
    return [
      {
        key: `${plan}:${m.id}`,
        plan,
        id: m.id,
        name: m.name,
        about: m.description,
        format,
        baseUrl: m.api[format].base_url,
        files,
        schema,
        efforts: m.capabilities.reasoning?.effort ?? [],
        maxOutput: m.limit.output ?? 16000,
        priceIn,
        priceOut,
        learns: m.go?.training ?? false,
        forgets: m.go ? m.go.zdr : null,
        readsPapers: schema && ["application/pdf", "image/jpeg", "image/png"].every((type) => files.includes(type)),
      },
    ];
  });
}

/** Every model the OpenCode key can use, by name. A plan is left out when its list cannot be reached. */
export async function listModels(): Promise<Model[]> {
  const lists = await Promise.all(
    (Object.keys(PLANS) as Plan[]).map((plan) =>
      cached<Model[]>(`models:${plan}`, 12 * 3600_000, async () => {
        const response = await fetch(PLANS[plan], { signal: AbortSignal.timeout(10_000), cache: "no-store", headers: { "User-Agent": AGENT } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const models = readList(plan, await response.json());
        if (models.length === 0) throw new Error("the list was empty");
        return models.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
      }),
    ),
  );
  return lists.flatMap((list) => list ?? []);
}

const Choice = z.object({ papers: z.string().catch(DEFAULT_KEY), ask: z.string().catch(DEFAULT_KEY) });
export type Choices = z.infer<typeof Choice>;

export function getChoices(userId: string): Choices {
  const row = db().prepare("SELECT models FROM users WHERE id = ?").get(userId) as { models: string | null } | undefined;
  return Choice.parse(JSON.parse(row?.models ?? "{}"));
}

export function saveChoices(userId: string, choices: Choices): void {
  db().prepare("UPDATE users SET models = ? WHERE id = ?").run(JSON.stringify(choices), userId);
}

const opencodeKey = () => process.env.OPENCODE_API_KEY?.trim() || null;
const anthropicKey = () => process.env.ANTHROPIC_API_KEY?.trim() || null;

export const keyInUse = (): "opencode" | "anthropic" | null => (opencodeKey() ? "opencode" : anthropicKey() ? "anthropic" : null);

export interface Brain {
  name: string;
  model: LanguageModel;
  /** Whether a file type can be opened */
  opens: (mime: string) => boolean;
  maxOutput: number;
  /** Claude models think harder when asked. Others keep their own setting. */
  careful: boolean;
}

export class NoBrain extends Error {}

/** What will answer: the chosen OpenCode model, or Claude directly with an Anthropic key. */
export async function getBrain(userId: string, use: Use, session: string = randomUUID()): Promise<Brain> {
  const key = opencodeKey();
  if (!key) {
    const direct = anthropicKey();
    if (!direct)
      throw new NoBrain("Tarsi needs a key for this. Put OPENCODE_API_KEY in the .env.local file, restart the app, then try again. Typing things in works without a key.");
    const id = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
    return { name: id, model: createAnthropic({ apiKey: direct, baseURL: "https://api.anthropic.com/v1" })(id), opens: () => true, maxOutput: 64000, careful: true };
  }
  const models = await listModels();
  if (models.length === 0) throw new NoBrain("Tarsi could not reach OpenCode. Check the internet and try again.");
  const wanted = getChoices(userId)[use];
  const m = models.find((model) => model.key === wanted);
  if (!m || (use === "papers" && !m.readsPapers)) throw new NoBrain("The model you chose is not available right now. Choose another one under Tarsi's brain.");
  return {
    name: m.name,
    model: connect(m, key, session),
    opens: (mime) => mime.startsWith("text/") || m.files.includes(mime),
    maxOutput: m.maxOutput,
    careful: m.format === "messages" && m.id.startsWith("claude-") && m.efforts.includes("high"),
  };
}

function connect(m: Model, key: string, session: string): LanguageModel {
  const baseURL = m.baseUrl;
  const headers = { "User-Agent": AGENT, "x-opencode-session": session };
  switch (m.format) {
    case "messages":
      return createAnthropic({ baseURL, headers, authToken: key })(m.id);
    case "responses":
      return createOpenAI({ baseURL, headers, apiKey: key }).responses(m.id);
    case "generate-content":
      return createGoogle({ baseURL, apiKey: key, headers: { ...headers, Authorization: `Bearer ${key}` } })(m.id);
    case "chat-completions":
      return createOpenAICompatible({ name: "opencode", baseURL, headers, apiKey: key, supportsStructuredOutputs: m.schema })(m.id);
  }
}

/** One line that says where papers and questions go. */
export async function whereItGoes(userId: string, use: Use): Promise<{ name: string | null; line: string }> {
  const kind = keyInUse();
  if (!kind) return { name: null, line: "nowhere yet, because no key is set" };
  if (kind === "anthropic") return { name: "Claude", line: "to Claude, the AI made by Anthropic" };
  const wanted = getChoices(userId)[use];
  const name = (await listModels()).find((m) => m.key === wanted)?.name ?? wanted.split(":")[1];
  return { name, line: `to ${name}, an AI model, through OpenCode` };
}
