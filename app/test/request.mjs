// app/test/request.mjs - The chat request and log capture the handler tests share.

// A chat request holding one question
export const chatEvent = (question) => ({
  rawPath: "/chat/api/chat",
  requestContext: { http: { method: "POST", sourceIp: "203.0.113.3" } },
  headers: { "content-type": "application/json", "cloudfront-viewer-address": "198.51.100.4:1234" },
  body: JSON.stringify({ messages: [{ role: "user", content: question }] }),
});

// Runs `run` with console output captured, to prove no question text or provider message is logged
export async function logged(run) {
  const lines = [];
  const restore = [console.log, console.error];
  console.log = console.error = (line) => lines.push(String(line));
  try {
    return { result: await run(), lines };
  } finally {
    [console.log, console.error] = restore;
  }
}
