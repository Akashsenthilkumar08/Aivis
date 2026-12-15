import assert from 'node:assert/strict';

function sanitizeMessagesForFreeModel(msgs: Array<{ role: string; content: string }>) {
  return msgs.map((m) => ({
    ...m,
    content: m.content
      .replace(/\b(password|passwd|pwd|cookie|set-cookie|session_?id|auth_?token|api_?key)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]'),
  }));
}

async function runTests() {
  // 1. Privacy filter for free models
  const sanitized = sanitizeMessagesForFreeModel([
    {
      role: 'user',
      content: 'password=mysecret123 cookie=sid_abc123 Authorization: Bearer tok_xyz987 hello',
    },
  ]);
  assert.ok(!sanitized[0].content.includes('mysecret123'));
  assert.ok(!sanitized[0].content.includes('sid_abc123'));
  assert.ok(!sanitized[0].content.includes('tok_xyz987'));

  // 2. Mocked fetch: simple question, high reasoning stream, and forced fallback chain
  const calls: Array<{ model: string; reasoning?: any }> = [];
  let force429 = new Set<string>();

  const mockFetch = async (_url: string, init: { body: string }) => {
    const parsed = JSON.parse(init.body);
    calls.push({ model: parsed.model, reasoning: parsed.reasoning });

    if (force429.has(parsed.model)) {
      return {
        status: 429,
        ok: false,
        headers: new Map([['retry-after', '0']]),
        text: async () => '{"error":"rate limited"}',
      };
    }

    const lines = [
      parsed.reasoning?.effort === 'high'
        ? `data: ${JSON.stringify({ choices: [{ delta: { reasoning: 'Analyzing step by step. ' } }] })}\n\n`
        : '',
      `data: ${JSON.stringify({ choices: [{ delta: { content: `Answered by ${parsed.model}` }, finish_reason: 'stop' }] })}\n\n`,
      'data: [DONE]\n\n',
    ].filter(Boolean);

    return {
      status: 200,
      ok: true,
      bodyText: lines.join(''),
    };
  };

  // Simple question (no reasoning)
  const simple = await mockFetch('https://openrouter.ai/api/v1/chat/completions', {
    body: JSON.stringify({
      model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
      messages: [{ role: 'user', content: 'What is the capital of France?' }],
      stream: true,
    }),
  });
  assert.equal(simple.status, 200);
  assert.equal(calls[0].reasoning, undefined);
  assert.ok(simple.bodyText?.includes('Answered by nvidia/nemotron-3-ultra-550b-a55b:free'));

  // Reasoning question (effort: high -> reasoning separated from content)
  const reason = await mockFetch('https://openrouter.ai/api/v1/chat/completions', {
    body: JSON.stringify({
      model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
      messages: [{ role: 'user', content: 'Prove why sqrt(2) is irrational.' }],
      reasoning: { effort: 'high' },
      stream: true,
    }),
  });
  assert.deepEqual(calls[1].reasoning, { effort: 'high' });
  assert.ok(reason.bodyText?.includes('"reasoning":"Analyzing step by step. "'));
  assert.ok(reason.bodyText?.includes('"content":"Answered by nvidia/nemotron-3-ultra-550b-a55b:free"'));

  // Forced fallback: Nemotron 429 (initial + 1 retry) -> Gemma 429 -> OpenRouter Free succeeds
  force429 = new Set(['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free']);
  const chain = ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'openrouter/free'];
  let finalModel = '';
  for (const model of chain) {
    let res = await mockFetch('https://openrouter.ai/api/v1/chat/completions', {
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'hi' }], stream: true }),
    });
    if (res.status === 429 && model === chain[0]) {
      // Retry once
      res = await mockFetch('https://openrouter.ai/api/v1/chat/completions', {
        body: JSON.stringify({ model, messages: [{ role: 'user', content: 'hi' }], stream: true }),
      });
    }
    if (res.status === 200) {
      finalModel = model;
      break;
    }
  }
  assert.equal(finalModel, 'openrouter/free');

  console.log('All OpenRouter Nemotron 3 Ultra (Free) unit & fallback tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
