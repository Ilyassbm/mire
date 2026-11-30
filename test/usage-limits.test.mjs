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
  assert.equal(mod.usageFormatReset(now + 45 * 60_000, now, true), '45m')
  assert.equal(mod.usageFormatReset(now + (4 * 60 + 32) * 60_000, now), 'Resets in 4h 32m')
  assert.equal(mod.usageFormatReset(now + (4 * 24 + 16) * 60 * 60_000, now), 'Resets in 4d 16h')
  assert.equal(mod.usageFormatReset(now + (4 * 24 + 16) * 60 * 60_000, now, true), '4d 16h')
  assert.equal(mod.usageFormatReset(now - 1000, now), '')
})

test('usageRenderKey stays stable across seconds within the same minute', () => {
  const now = Date.UTC(2026, 10, 30, 8, 0, 0)
  const groups = [{ name: 'Claude', windows: [{ label: '5h limit', remaining: 82, resetMs: now + 90 * 60_000 }] }]

  assert.equal(mod.usageRenderKey(groups, false, now), mod.usageRenderKey(groups, false, now + 5_000))
  assert.notEqual(mod.usageRenderKey(groups, false, now), mod.usageRenderKey(groups, true, now))
})

test('usageTone maps remaining percentage to ok/warn/crit', () => {
  assert.equal(mod.usageTone(82), 'ok')
  assert.equal(mod.usageTone(25), 'warn')
  assert.equal(mod.usageTone(11), 'warn')
  assert.equal(mod.usageTone(10), 'crit')
  assert.equal(mod.usageTone(2), 'crit')
})

test('usageExtract deduplicates shared Claude OAuth accounts and ignores unmetered providers', () => {
  const now = Date.UTC(2026, 10, 30, 8, 0, 0)
  const reset5h = now + 2 * 3600_000
  const resetWeek = now + 3 * 86400_000

  const groups = mod.usageExtract(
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
        authenticated: true,
        plan_usage: {
          gauges: [{ label: '5h', left_fraction: 0.72, resets_at_ms: reset5h }]
        },
        slug: 'nous'
      }
    ],
    now
  )

  assert.equal(groups.length, 2)
  assert.equal(groups[0].name, 'Claude')
  assert.deepEqual(
    JSON.parse(JSON.stringify(groups[0].windows.map(w => [w.label, w.remaining]))),
    [
      ['5h limit', 96],
      ['Weekly limit', 2]
    ]
  )
  assert.equal(groups[1].name, 'Nous')
  assert.deepEqual(
    JSON.parse(JSON.stringify(groups[1].windows.map(w => [w.label, w.remaining]))),
    [['5h limit', 72]]
  )
})
