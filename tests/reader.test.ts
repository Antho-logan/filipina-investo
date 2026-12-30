import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { answerQuestion, readPaper } from "@/lib/reader";

const paper = {
  isInvestmentPaper: true, title: "Test fund", institution: null, statementDate: null, headline: "It grew.",
  story: ["A story."], goodNews: [], watchOuts: [], words: [], questions: [], unsure: [], investments: [],
};

const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];

function reply(text: string, stop = "end_turn") {
  const events = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });
}

function serve(make: () => Response) {
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return make();
  });
}

const failure = (status: number, message: string) =>
  new Response(JSON.stringify({ type: "error", error: { type: "error", message } }), {
    status,
    headers: { "content-type": "application/json", "x-should-retry": "false" },
  });

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("OPENCODE_API_KEY", "test-opencode");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("a paper goes to OpenCode with the OpenCode key only", async () => {
  serve(() => reply(JSON.stringify(paper)));
  expect(await readPaper(Buffer.from("%PDF-test"), "application/pdf")).toEqual(paper);
  const [call] = calls;
  expect(call.url).toBe("https://opencode.ai/inference/anthropic/v1/messages");
  expect(call.headers.get("authorization")).toBe("Bearer test-opencode");
  expect([...call.headers.values()].join(" ")).not.toContain("test-anthropic");
  expect(call.body.model).toBe("claude-haiku-5-5");
  expect(call.body).not.toHaveProperty("fallbacks");
  expect(call.body).toMatchObject({
    output_config: { format: { type: "json_schema" } },
    messages: [{ content: [{ type: "document", source: { media_type: "application/pdf" } }, { type: "text" }] }],
  });
});

test("an Anthropic key still goes straight to Anthropic", async () => {
  vi.stubEnv("OPENCODE_API_KEY", "");
  serve(() => reply("Hello"));
  expect(await answerQuestion("facts", [{ role: "user", text: "Hi" }])).toBe("Hello");
  expect(calls[0].url).toBe("https://api.anthropic.com/v1/messages");
});

test("key and credit problems are explained", async () => {
  const ask = () => answerQuestion("facts", [{ role: "user", text: "Hi" }]);
  serve(() => failure(401, "Invalid credential"));
  await expect(ask()).rejects.toThrow("The key was not accepted");
  serve(() => failure(401, "Insufficient balance"));
  await expect(ask()).rejects.toThrow("out of credits");
  serve(() => reply("", "refusal"));
  await expect(ask()).rejects.toThrow("did not want to read");
});
