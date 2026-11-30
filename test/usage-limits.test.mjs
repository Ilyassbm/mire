import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'src', 'modules', '35-usage-limits.js'), 'utf8')

function loadUsageModule() {
  const ctx = vm.createContext({
    Date,
    MODULES: [],
    Map,
    Math,
    Number,
    SHARED: {},
    Set,
    String,
    document: { getElementById: () => null },
    sdk: {},
    window: {}
  })

  vm.runInContext(source, ctx, { filename: 'src/modules/35-usage-limits.js' })

  return ctx
}

const mod = loadUsageModule()

test('usageProviderLabel normalizes known providers and strips boilerplate', () => {
  assert.equal(mod.usageProviderLabel({ slug: 'anthropic', name: 'Anthropic (OAuth)' }), 'Claude')
  assert.equal(
    mod.usageProviderLabel({
      slug: 'claude-subscription-directsdk-experimental',
      name: 'Claude Subscription (DirectSDK)'
    }),
    'Claude'
  )
  assert.equal(mod.usageProviderLabel({ slug: 'openai-codex' }), 'Codex')
  assert.equal(mod.usageProviderLabel({ slug: 'xai-oauth' }), 'Grok')
  assert.equal(mod.usageProviderLabel({ slug: 'mistral-vibe' }), 'Mistral')
  assert.equal(mod.usageProviderLabel({ slug: 'nous' }), 'Nous')
  assert.equal(mod.usageProviderLabel({ slug: 'custom', name: 'Acme Portal (Beta)' }), 'Acme')
})

test('usageWindowLabel and usageFormatReset format windows cleanly', () => {
  const now = Date.UTC(2026, 10, 30, 8, 0, 0)

  assert.equal(mod.usageWindowLabel('Current session'), '5h limit')
  assert.equal(mod.usageWindowLabel('This week'), 'Weekly limit')
  assert.equal(mod.usageWindowLabel('Opus 7d'), 'Opus weekly')
  assert.equal(mod.usageFormatReset(now + 45 * 60_000, now), 'Resets in 45m')
  assert.equal(mod.usageFormatReset(now + (4 * 60 + 32) * 60_000, now), 'Resets in 4h 32m')
  assert.equal(mod.usageFormatReset(now + (4 * 24 + 16) * 60 * 60_000, now), 'Resets in 4d 16h')
  assert.equal(mod.usageFormatReset(now - 1000, now), '')
})

test('usageTone maps remaining percentage to ok/warn/crit', () => {
  assert.equal(mod.usageTone(82), 'ok')
  assert.equal(mod.usageTone(25), 'warn')
  assert.equal(mod.usageTone(11), 'warn')
  assert.equal(mod.usageTone(10), 'crit')
  assert.equal(mod.usageTone(2), 'crit')
})

test('usageExtract deduplicates shared Claude OAuth accounts and separates unmetered providers', () => {
  const now = Date.UTC(2026, 10, 30, 8, 0, 0)
  const reset5h = now + 2 * 3600_000
  const resetWeek = now + 3 * 86400_000

  const extracted = mod.usageExtract(
    [
      {
        authenticated: true,
        slug: 'anthropic',
        usage: {
          windows: [
            { label: 'This week', resets_at: resetWeek, used_percent: 98 },
            { label: 'Current session', resets_at: reset5h, used_percent: 4 }
          ]
        }
      },
      {
        authenticated: true,
        slug: 'claude-subscription-directsdk-experimental',
        usage: {
          windows: [
            { label: 'Current session', resets_at: reset5h + 15_000, used_percent: 4 },
            { label: 'Current week', resets_at: resetWeek + 10_000, used_percent: 98 }
          ]
        }
      },
      {
        authenticated: true,
        slug: 'mistral-vibe'
      },
      {
        authenticated: true,
        slug: 'xai-oauth'
      },
      {
        authenticated: false,
        slug: 'openrouter'
      }
    ],
    now
  )

  assert.equal(extracted.metered.length, 1)
  assert.equal(extracted.metered[0].name, 'Claude')
  assert.deepEqual(
    JSON.parse(JSON.stringify(extracted.metered[0].windows.map(w => [w.label, w.remaining]))),
    [
      ['5h limit', 96],
      ['Weekly limit', 2]
    ]
  )
  assert.deepEqual(JSON.parse(JSON.stringify(extracted.unmetered)), ['Mistral', 'Grok'])
})

test('usageAggregateSessions and usageBuildActivity summarize 7d tokens, calls, and cost', () => {
  const now = Date.UTC(2026, 10, 30, 8, 0, 0)
  const recentSec = Math.floor((now - 2 * 3600_000) / 1000)
  const staleSec = Math.floor((now - 10 * 86400_000) / 1000)

  const stats = mod.usageAggregateSessions(
    [
      {
        api_call_count: 8,
        billing_provider: 'mistral-vibe',
        cache_read_tokens: 144_000,
        id: 's1',
        input_tokens: 21_500,
        last_active: recentSec,
        output_tokens: 2_500
      },
      {
        // Duplicate session id must not double count.
        api_call_count: 8,
        billing_provider: 'mistral-vibe',
        cache_read_tokens: 144_000,
        id: 's1',
        input_tokens: 21_500,
        last_active: recentSec,
        output_tokens: 2_500
      },
      {
        api_call_count: 5,
        billing_provider: 'xai-oauth',
        estimated_cost_usd: 1.42,
        id: 's2',
        input_tokens: 10_000,
        last_active: recentSec,
        output_tokens: 2_000
      },
      {
        // Older than 7 days: must be ignored.
        api_call_count: 20,
        billing_provider: 'nous',
        id: 's3',
        input_tokens: 500_000,
        last_active: staleSec,
        output_tokens: 50_000
      },
      {
        api_call_count: 12,
        billing_provider: 'claude-subscription-directsdk-experimental',
        estimated_cost_usd: 2.71,
        id: 's4',
        input_tokens: 80_000,
        last_active: recentSec,
        output_tokens: 10_000
      }
    ],
    now,
    7
  )

  const mistral = stats.get('mistral')

  assert.equal(mistral.sessions, 1)
  assert.equal(mistral.calls, 8)
  assert.equal(mistral.tokens, 168_000)
  assert.equal(stats.has('nous'), false)

  const extracted = {
    metered: [{ name: 'Claude', windows: [] }],
    unmetered: ['Nous', 'Mistral', 'Grok']
  }
  const activity = mod.usageBuildActivity(extracted, stats)

  // Metered Claude is excluded; active unmetered providers come before idle ones (cost desc, then tokens desc).
  assert.deepEqual(
    JSON.parse(JSON.stringify(activity.map(row => [row.name, mod.usageFormatActivityValue(row.stat)]))),
    [
      ['Grok', '$1.42 · 12k'],
      ['Mistral', '168k tok'],
      ['Nous', 'Idle']
    ]
  )
})
