import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = fs.readFileSync(path.join(root, 'src', 'modules', '44-topics.js'), 'utf8')

function loadTopicsHelpers() {
  const sandbox = {
    TEST: {},
    MODULES: [],
    sdk: {},
    window: {
      addEventListener() {},
      removeEventListener() {},
      setTimeout() { return 0 },
      clearTimeout() {},
      setInterval() { return 0 },
      clearInterval() {}
    },
    document: {
      getElementById() { return null },
      querySelector() { return null },
      body: {}
    }
  }
  vm.runInNewContext(src, sandbox, { filename: '44-topics.js' })
  return sandbox.TEST.topics
}

test('mgSortTopics filters disabled entries and sorts by order then name', () => {
  const mod = loadTopicsHelpers()
  const out = mod.mgSortTopics([
    { id: 'ops', name: 'Ops', order: 50, enabled: true },
    { id: 'disabled', name: 'Hidden', order: 1, enabled: false },
    { id: 'content', name: 'Content', order: 10, enabled: true },
    { id: 'dev', name: 'Dev', order: 30, enabled: true }
  ])
  assert.deepEqual(
    Array.from(out, t => t.id),
    ['content', 'dev', 'ops']
  )
})

test('mgActiveTopicForSession returns bound topic or fallback armed topic', () => {
  const mod = loadTopicsHelpers()
  const map = { sess_1: 'seo', sess_2: 'dev' }
  assert.equal(mod.mgActiveTopicForSession('sess_1', map, ''), 'seo')
  assert.equal(mod.mgActiveTopicForSession('', map, 'marketing'), 'marketing')
  assert.equal(mod.mgActiveTopicForSession('sess_unknown', map, ''), '')
})

test('mgTopicThemeFor returns theme metadata or null and mgTopicBadgeKind resolves priority', () => {
  const mod = loadTopicsHelpers()
  assert.equal(mod.mgTopicThemeFor(null), null)
  assert.deepEqual(
    { ...mod.mgTopicThemeFor({ id: 'seo', name: 'SEO', color: '#eab308', emoji: '🔍', avatar: '' }) },
    { id: 'seo', name: 'SEO', color: '#eab308', emoji: '🔍', avatar: '' }
  )
  assert.equal(mod.mgTopicBadgeKind(null), 'hash')
  assert.equal(mod.mgTopicBadgeKind({ id: 'seo', emoji: '🔍', avatar: 'data:image/png;base64,AA==' }), 'avatar')
  assert.equal(mod.mgTopicBadgeKind({ id: 'seo', emoji: '🔍', avatar: '' }), 'emoji')
  assert.equal(mod.mgTopicBadgeKind({ id: 'seo', emoji: '', avatar: '' }), 'bubble')
})

test('mgComputeMenuPosition clamps inside viewport and flips transformOrigin near edges', () => {
  const mod = loadTopicsHelpers()
  assert.deepEqual(
    { ...mod.mgComputeMenuPosition(120, 200, 220, 180, 1280, 800, 8) },
    { left: 120, top: 200, origin: 'left top' }
  )
  assert.deepEqual(
    { ...mod.mgComputeMenuPosition(1220, 760, 220, 180, 1280, 800, 8) },
    { left: 1000, top: 580, origin: 'right bottom' }
  )
  assert.deepEqual(
    { ...mod.mgComputeMenuPosition(2, 2, 220, 180, 1280, 800, 8) },
    { left: 8, top: 8, origin: 'left top' }
  )
})

test('mgTopicForTab matches by session map (stripping prefixes) or case-insensitive title', () => {
  const mod = loadTopicsHelpers()
  const topics = [
    { id: 'content', name: 'Content', enabled: true },
    { id: 'dev', name: 'Dev', enabled: true },
    { id: 'hidden', name: 'Hidden', enabled: false }
  ]
  const map = { sess_123: 'content', sess_dev: 'dev' }
  assert.equal(mod.mgTopicForTab('session:sess_123', 'New session', map, topics)?.id, 'content')
  assert.equal(mod.mgTopicForTab('tile:sess_dev', 'Anything', map, topics)?.id, 'dev')
  assert.equal(mod.mgTopicForTab('unknown_tab', 'dev', {}, topics)?.id, 'dev')
  assert.equal(mod.mgTopicForTab('unknown_tab', 'Hidden', {}, topics), null)
  assert.equal(mod.mgTopicForTab('unknown_tab', 'New session', map, topics), null)
})

test('mgIsWorkspaceTabId distinguishes workspace plugin tabs from chat tabs', () => {
  const mod = loadTopicsHelpers()
  assert.equal(mod.mgIsWorkspaceTabId('mire:topics'), true)
  assert.equal(mod.mgIsWorkspaceTabId('mire:routines'), true)
  assert.equal(mod.mgIsWorkspaceTabId('hermes-reflex:board'), true)
  assert.equal(mod.mgIsWorkspaceTabId('session:20261212_01'), false)
  assert.equal(mod.mgIsWorkspaceTabId(''), false)
})
