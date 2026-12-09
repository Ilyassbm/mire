import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'src', 'modules', '43-mire-views.js'), 'utf8')

function loadViewsModule() {
  const ctx = vm.createContext({
    Array,
    Boolean,
    Date,
    ID: 'mire',
    MODULES: [],
    Map,
    Math,
    Number,
    Object,
    Promise,
    Set,
    String,
    document: { getElementById: () => null, querySelector: () => null },
    jsx: () => null,
    jsxs: () => null,
    sdk: {},
    useEffect: () => {},
    useState: v => [typeof v === 'function' ? v() : v, () => {}],
    window: {}
  })

  vm.runInContext(source, ctx, { filename: 'src/modules/43-mire-views.js' })
  return ctx
}

const mod = loadViewsModule()

test('mvHumanCron formats common cron expressions cleanly', () => {
  assert.equal(mod.mvHumanCron('0 8 * * *'), 'Daily · 08:00')
  assert.equal(mod.mvHumanCron('30 9 * * 1-5'), 'Weekdays · 09:30')
  assert.equal(mod.mvHumanCron('0 10 * * 0'), 'Sun · 10:00')
  assert.equal(mod.mvHumanCron('*/15 * * * *'), 'Every 15m')
  assert.equal(mod.mvHumanCron('0 */4 * * *'), 'Every 4h')
  assert.equal(mod.mvHumanCron('0 9 1 * *'), '0 9 1 * *')
})

test('mvRelTime formats unix seconds, ms, and ISO timestamps', () => {
  const now = 1_700_000_000_000
  assert.equal(mod.mvRelTime(now / 1000 - 20, now), 'now')
  assert.equal(mod.mvRelTime(now - 12 * 60_000, now), '12m ago')
  assert.equal(mod.mvRelTime(now - 3 * 3600_000, now), '3h ago')
  assert.equal(mod.mvRelTime(now - 2 * 86400_000, now), '2d ago')
  assert.equal(mod.mvRelTime('', now), '')
})

test('mvNormKind detects html, markdown, svg, image, and code', () => {
  assert.equal(mod.mvNormKind({ title: 'paid-page.html' }), 'html')
  assert.equal(mod.mvNormKind({ title: 'notes.md' }), 'markdown')
  assert.equal(mod.mvNormKind({ kind: 'svg', title: 'logo' }), 'svg')
  assert.equal(mod.mvNormKind({ title: 'shot.png' }), 'image')
  assert.equal(mod.mvNormKind({ title: 'script.ts' }), 'code')
})

test('mvFilterRoutines filters by profile, status, query and sorts active first', () => {
  const items = [
    { name: 'Zeta paused', enabled: false, profile: 'dex', profileTitle: 'Dex', schedule: '0 8 * * *', prompt: 'check' },
    { name: 'Beta active', enabled: true, profile: 'default', profileTitle: 'Branco', schedule: '0 7 * * *', prompt: 'audit' },
    { name: 'Alpha active', enabled: true, profile: 'dex', profileTitle: 'Dex', schedule: '0 9 * * *', prompt: 'deploy' }
  ]

  const all = mod.mvFilterRoutines(items)
  assert.deepEqual(
    all.map(i => i.name),
    ['Alpha active', 'Beta active', 'Zeta paused']
  )
  assert.equal(mod.mvFilterRoutines(items, { profile: 'dex', status: 'active' }).length, 1)
  assert.equal(mod.mvFilterRoutines(items, { query: 'audit' })[0].name, 'Beta active')
})

test('mvFilterLibrary deduplicates, filters by kind/profile/query, and sorts newest first', () => {
  const items = [
    { id: '1', title: 'offer.html', kind: 'html', profile: 'default', timestamp: 100, snippet: 'landing' },
    { id: '1', title: 'offer.html', kind: 'html', profile: 'default', timestamp: 100, snippet: 'landing' },
    { id: '2', title: 'spec.md', kind: 'markdown', profile: 'dex', timestamp: 300, snippet: 'architecture' },
    { id: '3', title: 'chart.svg', kind: 'svg', profile: 'default', timestamp: 200, snippet: 'diagram' }
  ]

  const all = mod.mvFilterLibrary(items)
  assert.deepEqual(
    Array.from(all.map(i => i.id)),
    ['2', '3', '1']
  )
  assert.deepEqual(
    Array.from(mod.mvFilterLibrary(items, { kind: 'html' }).map(i => i.id)),
    ['1']
  )
  assert.deepEqual(
    Array.from(mod.mvFilterLibrary(items, { profile: 'dex', query: 'arch' }).map(i => i.id)),
    ['2']
  )
})

test('mvSummarizeInbox counts unread items and sorts newest first', () => {
  const summary = mod.mvSummarizeInbox([
    { session_id: 'a', job_name: 'Old', delivered_at: 100, unread: false },
    { session_id: 'b', job_name: 'New', delivered_at: 300, unread: true },
    { session_id: 'c', job_name: 'Mid', delivered_at: 200, unread: true }
  ])
  assert.equal(summary.total, 3)
  assert.equal(summary.unread, 2)
  assert.deepEqual(
    Array.from(summary.items.map(i => i.session_id)),
    ['b', 'c', 'a']
  )
})

test('mvRoutePageLabel identifies full-page routes and ignores chat routes', () => {
  assert.equal(mod.mvRoutePageLabel('/artifacts'), 'Library')
  assert.equal(mod.mvRoutePageLabel('/artifacts/123'), 'Library')
  assert.equal(mod.mvRoutePageLabel('/settings'), 'Settings')
  assert.equal(mod.mvRoutePageLabel('/settings/plugins'), 'Settings')
  assert.equal(mod.mvRoutePageLabel('/command-center'), 'Command Center')
  assert.equal(mod.mvRoutePageLabel('/agents'), 'Agents')
  assert.equal(mod.mvRoutePageLabel('/cron'), 'Routines')
  assert.equal(mod.mvRoutePageLabel('/inbox'), 'Notifications')
  assert.equal(mod.mvRoutePageLabel('/'), '')
  assert.equal(mod.mvRoutePageLabel('/session-abc-123'), '')
})

test('mvUserIdentity reads Mire name and valid data URI avatar cleanly', () => {
  assert.deepEqual({ ...mod.mvUserIdentity({ name: 'Ghost', avatar: '' }) }, { name: 'Ghost', avatar: '', initial: 'G' })
  assert.deepEqual({ ...mod.mvUserIdentity({ name: '', avatar: 'https://evil.example/x.png' }) }, { name: 'You', avatar: '', initial: 'Y' })
  assert.equal(mod.mvUserIdentity({ name: 'Alex', avatar: 'data:image/png;base64,AAAA' }).avatar, 'data:image/png;base64,AAAA')
})

test('mvCurrentRoute reads hash routes and strips query strings and trailing slashes', () => {
  mod.window.location = { hash: '#/artifacts/?tab=html', pathname: '/' }
  assert.equal(mod.mvCurrentRoute(), '/artifacts')
  mod.window.location = { hash: '#/settings/plugins/', pathname: '/' }
  assert.equal(mod.mvCurrentRoute(), '/settings/plugins')
  mod.window.location = { hash: '#/', pathname: '/' }
  assert.equal(mod.mvCurrentRoute(), '/')
})

test('mvResolveReturnRoute restores the previous session instead of opening a blank chat', () => {
  assert.equal(mod.mvResolveReturnRoute('/sess-123', 'sess-old', 'sess-live'), '/sess-123')
  assert.equal(mod.mvResolveReturnRoute('/', 'sess-old', 'sess-live'), '/sess-live')
  assert.equal(mod.mvResolveReturnRoute('/artifacts', 'sess-old', ''), '/sess-old')
  assert.equal(mod.mvResolveReturnRoute('/', '', ''), '/')
})

test('mvMergeNotifications deduplicates across sources, applies read set, and prioritizes approvals & unread', () => {
  const merged = mod.mvMergeNotifications(
    [
      { dedupeKey: 's1', kind: 'routine', title: 'Cron A', delivered_at: 1000, unread: true },
      { dedupeKey: 's1', kind: 'inbox', title: 'Cron A dup', delivered_at: 1000, unread: true },
      { dedupeKey: 's2', kind: 'inbox', title: 'Read item', delivered_at: 2000, unread: true },
      { dedupeKey: 's3', kind: 'approval', title: 'Approve tool', delivered_at: 500, unread: true },
      { dedupeKey: 's4', kind: 'inbox', title: 'Newest unread', delivered_at: 3000, unread: true }
    ],
    new Set(['s2'])
  )

  assert.equal(merged.total, 4)
  assert.equal(merged.unread, 3)
  assert.deepEqual(
    Array.from(merged.items.map(i => i.dedupeKey)),
    ['s3', 's4', 's1', 's2']
  )
})
