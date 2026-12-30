import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "investo-reader-"));
process.env.DATA_DIR = dir;
const { createUser } = await import("@/lib/auth");
const { db } = await import("@/lib/db");
const { getChoices, listModels, saveChoices } = await import("@/lib/models");
const { answerQuestion, readPaper } = await import("@/lib/reader");

const user = (await createUser("Test", "reader@example.com", "a long password"))!;
const CHAT = "chat-1";
const PDF = Buffer.from("%PDF-test");
const IMAGES = ["image/jpeg", "image/png"];

function listed(id: string, format: string, base: string, extra: Record<string, unknown> = {}) {
  return {
    id, name: id.toUpperCase(), type: "chat", description: "", recommended_api: format,
    modalities: { input: ["text", ...IMAGES, "application/pdf"] },
    capabilities: { structured_output: true, reasoning: { effort: ["low", "medium", "high"] } },
    limit: { output: 32000 },
    cost: { text: { input: { price: 1 }, output: { price: 2 } } },
    api: { [format]: { base_url: `https://opencode.ai/inference/${base}` } },
    ...extra,
  };
}

const go = { training: false, zdr: true };
const LISTS = {
  "https://opencode.ai/inference/go/v1/models": [
    listed("claude-haiku-5-5", "messages", "go/anthropic/v1", { go }),
    listed("gpt-6-luna", "responses", "go/openai/v1", { go }),
    listed("gemini-4-argon", "generate-content", "go/google/v1beta", { go }),
    listed("glm-5.4", "chat-completions", "go/openai/v1", { go }),
    listed("kimi-k3", "chat-completions", "go/openai/v1", { go, modalities: { input: ["text", ...IMAGES] } }),
    listed("evil", "messages", "", { api: { messages: { base_url: "https://example.com/v1" } } }),
    { id: "embed", type: "embedding" },
  ],
  "https://opencode.ai/inference/v1/models": [
    listed("claude-haiku-5-5", "messages", "anthropic/v1"),
    listed("free-one", "chat-completions", "openai/v1", { cost: { text: { input: { price: 0 }, output: { price: 0 } } } }),
  ],
};

const paper = {
  isInvestmentPaper: true, title: "Test fund", institution: null, statementDate: null, headline: "It grew.",
  story: ["A story."], goodNews: [], watchOuts: [], words: [], questions: [], unsure: [], investments: [],
};

let calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];

const sse = (events: object[], named = false) =>
  new Response(events.map((e) => `${named ? `event: ${(e as { type: string }).type}\n` : ""}data: ${JSON.stringify(e)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });

/** The same answer in each of the four formats. */
function reply(url: string, text: string, stop: "stop" | "length" = "stop") {
  if (url.endsWith("/messages"))
    return sse(
      [
        { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
        { type: "content_block_stop", index: 0 },
        { type: "message_delta", delta: { stop_reason: stop === "stop" ? "end_turn" : "max_tokens", stop_sequence: null }, usage: { output_tokens: 1 } },
        { type: "message_stop" },
      ],
      true,
    );
  if (url.endsWith("/responses"))
    return sse([
      { type: "response.created", response: { id: "r", created_at: 1, model: "x" } },
      { type: "response.output_item.added", output_index: 0, item: { type: "message", id: "i" } },
      { type: "response.output_text.delta", item_id: "i", delta: text },
      { type: "response.output_item.done", output_index: 0, item: { type: "message", id: "i" } },
      { type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } },
    ]);
  if (url.includes("GenerateContent")) return sse([{ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] }]);
  return sse([
    { id: "c", created: 1, model: "x", choices: [{ index: 0, delta: { role: "assistant", content: text }, finish_reason: null }] },
    { id: "c", created: 1, model: "x", choices: [{ index: 0, delta: {}, finish_reason: stop }] },
  ]);
}

function serve(make: (url: string) => Response) {
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url in LISTS) return Response.json({ data: LISTS[url as keyof typeof LISTS] });
    calls.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return make(url);
  });
}

const failure = (status: number, message: string) =>
  Response.json({ type: "error", error: { type: "error", message } }, { status });

const ask = () => answerQuestion(user, CHAT, "facts", [{ role: "user", text: "Hi" }]);

beforeEach(() => {
  calls = [];
  db().exec("DELETE FROM cache");
  vi.stubEnv("OPENCODE_API_KEY", "test-opencode");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic");
  vi.stubEnv("CLAUDE_MODEL", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  saveChoices(user, { papers: "payg:claude-haiku-5-5", ask: "payg:claude-haiku-5-5" });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

test("the list keeps usable models and never an address outside OpenCode", async () => {
  serve(() => failure(500, "unused"));
  const models = await listModels();
  expect(models.map((m) => m.key).sort()).toEqual([
    "go:claude-haiku-5-5", "go:gemini-4-argon", "go:glm-5.4", "go:gpt-6-luna", "go:kimi-k3", "payg:claude-haiku-5-5",
  ]);
  expect(models.filter((m) => !m.readsPapers).map((m) => m.key)).toEqual(["go:kimi-k3"]);
});

test.each([
  ["go:claude-haiku-5-5", "https://opencode.ai/inference/go/anthropic/v1/messages"],
  ["go:gpt-6-luna", "https://opencode.ai/inference/go/openai/v1/responses"],
  ["go:gemini-4-argon", "https://opencode.ai/inference/go/google/v1beta/models/gemini-4-argon:streamGenerateContent?alt=sse"],
  ["go:glm-5.4", "https://opencode.ai/inference/go/openai/v1/chat/completions"],
  ["payg:claude-haiku-5-5", "https://opencode.ai/inference/anthropic/v1/messages"],
])("%s reads a PDF through its own address", async (key, address) => {
  saveChoices(user, { papers: key, ask: key });
  serve((url) => reply(url, JSON.stringify(paper)));
  expect(await readPaper(user, "paper-1", PDF, "application/pdf")).toEqual(paper);
  const [call] = calls;
  expect(call.url).toBe(address);
  expect(call.headers.get("authorization")).toBe("Bearer test-opencode");
  expect([...call.headers.values()].join(" ")).not.toContain("test-anthropic");
  expect(call.headers.get("x-opencode-session")).toBe("paper-1");
  expect(call.headers.get("user-agent")).toMatch(/^filipina-investo\/1\.0/);
  const sent = JSON.stringify(call.body);
  expect(sent).toContain(PDF.toString("base64"));
  expect(sent).toContain("application/pdf");
  expect(sent).toContain("isInvestmentPaper");
  if (!address.includes("google")) expect(call.body.model).toBe(key.split(":")[1]);
  if (address.endsWith("/responses")) expect(call.body.store).toBe(false);
});

test("a question uses its own model and keeps one session", async () => {
  saveChoices(user, { papers: "go:claude-haiku-5-5", ask: "go:kimi-k3" });
  expect(getChoices(user).ask).toBe("go:kimi-k3");
  serve((url) => reply(url, "Hello"));
  expect(await ask()).toBe("Hello");
  expect(calls[0].body.model).toBe("kimi-k3");
  expect(calls[0].headers.get("x-opencode-session")).toBe(CHAT);
});

test("an Anthropic key alone goes straight to Anthropic", async () => {
  vi.stubEnv("OPENCODE_API_KEY", "");
  serve((url) => reply(url, "Hello"));
  expect(await ask()).toBe("Hello");
  expect(calls[0].url).toBe("https://api.anthropic.com/v1/messages");
  expect(calls[0].body.model).toBe("claude-haiku-5-5");
});

test("problems are explained", async () => {
  serve(() => failure(401, "Invalid credential"));
  await expect(ask()).rejects.toThrow("The key was not accepted");
  serve(() => failure(401, "Insufficient balance"));
  await expect(ask()).rejects.toThrow("out of credits");
  serve(() => failure(403, "Not allowed"));
  await expect(ask()).rejects.toThrow("cannot use this model");
  serve((url) => reply(url, "Half an ans", "length"));
  await expect(ask()).rejects.toThrow("too long");
  serve((url) => reply(url, "not the form"));
  await expect(readPaper(user, "p", PDF, "application/pdf")).rejects.toThrow("jumbled");
  await expect(readPaper(user, "p", PDF, "image/webp")).rejects.toThrow("cannot open this kind of photo");
  saveChoices(user, { papers: "go:gone", ask: "go:gone" });
  await expect(ask()).rejects.toThrow("not available right now");
  vi.stubEnv("OPENCODE_API_KEY", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  await expect(ask()).rejects.toThrow("needs a key");
});

test("someone who never chose starts on Claude Haiku from the Go plan", () => {
  expect(getChoices("someone-new")).toEqual({ papers: "go:claude-haiku-5-5", ask: "go:claude-haiku-5-5" });
});
