import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { apply } from '../index.js'

function setup(t, reply) {
  const grant = { access: randomUUID(), accountId: randomUUID() }
  let handler
  apply({
    effect: callback => callback(),
    connection: { fetch: { register(route) {
      if (route.path.endsWith('/chatgpt')) handler = route.fetch
    } } },
    credentials: { async readRecord(key) {
      assert.equal(key, 'llm-pi-ai/openai-codex')
      return { kind: 'grant', payload: grant }
    } },
  })
  const upstream = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).origin, 'https://chatgpt.com')
    assert.equal(options.headers.authorization, 'Bearer ' + grant.access)
    assert.equal(options.headers['chatgpt-account-id'], grant.accountId)
    return reply(grant)
  })
  async function load() {
    const response = await handler(new Request('https://example.org/api/dsh-usage-header/chatgpt'))
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const text = await response.text()
    for (const value of Object.values(grant)) assert.ok(!text.includes(value))
    return JSON.parse(text)
  }
  return { load, upstream }
}

test('weekly-only subscription uses DSH and keeps account fields on the host', async t => {
  const { load, upstream } = setup(t, grant => Response.json({
    account_id: grant.accountId,
    rate_limit: {
      primary_window: { used_percent: 35, limit_window_seconds: 604800, reset_at: 1900000000 },
    },
  }))
  const [data, concurrent] = await Promise.all([load(), load()])
  assert.equal(data.source, 'dsh')
  assert.equal(data.primary.limitWindowSeconds, 604800)
  assert.equal(data.primary.resetAt, 1900000000000)
  assert.equal(data.secondary, null)
  assert.deepEqual(data, concurrent)
  assert.deepEqual(data, await load())
  assert.equal(upstream.mock.callCount(), 1)
})

test('preserves both limits and zero usage', async t => {
  const { load } = setup(t, () => Response.json({ rate_limit: {
    primary_window: { used_percent: 0, limit_window_seconds: 18000, reset_after_seconds: 500 },
    secondary_window: { used_percent: 85, limit_window_seconds: 604800 },
  } }))
  const data = await load()
  assert.equal(data.primary.usedPercent, 0)
  assert.equal(data.primary.resetAfterSeconds, 500)
  assert.equal(data.secondary.usedPercent, 85)
})

test('missing usage is distinct from zero', async t => {
  const { load } = setup(t, () => Response.json({ rate_limit: {
    primary_window: { used_percent: null },
  } }))
  assert.equal((await load()).primary, null)
})

test('expired login reports a sign-in requirement without returning upstream content', async t => {
  const { load } = setup(t, grant => Response.json(grant, { status: 401 }))
  assert.equal((await load()).code, 'login-required')
})
