import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

const code = stripTypeScriptTypes(
  readFileSync(new URL('../src/app/api/clear-roots-contact/route.ts', import.meta.url), 'utf8'),
).replace(/^import .*;$/m, 'const {authRateLimit,checkRateLimit}=require();')
 .replace(/export (const|async function|function)/g, '$1') + '\nObject.assign(exports,{OPTIONS,POST});';
const origin = 'https://www.clearrootsbookkeeping.com';
const id = '9d9bf21d-bd2a-4cc2-8c1c-1a451abc6e99';
const valid = { id, name: 'Test', email: 'test@example.com', message: 'Test inquiry' };
function handler(responses) {
  const calls = [];
  const exports = {};
  vm.runInNewContext(code, {
    exports, require: () => ({ checkRateLimit: () => null, authRateLimit: {} }),
    Response, AbortSignal, TextDecoder, console: { error() {} },
    process: { env: { SUPABASE_URL: 'https://db.example.com', SUPABASE_SERVICE_ROLE_KEY: 'fixture', RESEND_API_KEY: 'fixture' } },
    fetch: async (url, options) => {
      calls.push({ url, method: options.method, data: JSON.parse(options.body) });
      return responses.shift();
    },
  });
  return { ...exports, calls };
}
function request(data = valid, suppliedOrigin = origin) {
  return new Request('https://theclearcfo.com/api/clear-roots-contact', {
    method: 'POST', headers: { origin: suppliedOrigin }, body: JSON.stringify(data),
  });
}
test('stores before notifying Spacemail and records Resend acceptance', async () => {
  const route = handler([Response.json([{ id }]), Response.json({ id: 'mail-id' }), new Response(null, { status: 204 })]);
  const result = await route.POST(request());
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(route.calls.map(call => call.method), ['POST', 'POST', 'PATCH']);
  assert.equal(route.calls[1].data.to[0], 'david.cox@theclearcfo.com');
  assert.equal(route.calls[1].data.reply_to, valid.email);
  assert.equal(route.calls[2].data.notification_status, 'accepted');
});
test('never sends without storage and records notification failures', async () => {
  const down = handler([new Response(null, { status: 500 })]);
  assert.equal((await down.POST(request())).status, 503);
  assert.equal(down.calls.length, 1);
  const mailDown = handler([Response.json([{ id }]), new Response(null, { status: 500 }), new Response(null, { status: 204 })]);
  assert.equal((await mailDown.POST(request())).status, 200);
  assert.equal(mailDown.calls[2].data.notification_status, 'failed');
});
test('disallowed origin and bad input do not write, retries do not resend', async () => {
  const route = handler([Response.json([])]);
  assert.equal((await route.POST(request(valid, 'https://unknown.example'))).status, 403);
  assert.equal((await route.POST(request({ ...valid, message: '' }))).status, 400);
  assert.equal(route.calls.length, 0);
  assert.equal((await route.POST(request())).status, 200);
  assert.equal(route.calls.length, 1);
});
