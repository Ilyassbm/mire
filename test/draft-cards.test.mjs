import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'src', 'modules', '38-draft-cards.js'), 'utf8')

function loadDraftHelpers() {
  const sandbox = {
    MODULES: [],
    document: { querySelector: () => null, querySelectorAll: () => [] },
    window: { localStorage: { getItem: () => '{}', setItem: () => {} } }
  }
  const script = `${source}\n;globalThis.__exports = { draftHash, parseDraftPayload, DRAFT_PLATFORM_META };`

  vm.runInNewContext(script, sandbox)
  return sandbox.__exports
}

const { draftHash, parseDraftPayload } = loadDraftHelpers()

test('parseDraftPayload parses an array of X post drafts with 280-char limit and defaults', () => {
  const cards = parseDraftPayload(
    JSON.stringify([
      { author: 'Ghost', body: 'Hello from Monograph!', handle: '@ilyassbm', platform: 'x' },
      { actionLabel: 'Send', body: 'Quick check-in', platform: 'email', subject: 'Update', to: 'team@example.com' }
    ])
  )

  assert.equal(cards.length, 2)
  assert.equal(cards[0].platform, 'x')
  assert.equal(cards[0].author, 'Ghost')
  assert.equal(cards[0].handle, '@ilyassbm')
  assert.equal(cards[0].actionLabel, 'Post')
  assert.equal(cards[0].maxChars, 280)

  assert.equal(cards[1].platform, 'email')
  assert.equal(cards[1].subject, 'Update')
  assert.equal(cards[1].handle, 'team@example.com')
  assert.equal(cards[1].actionLabel, 'Send')
  assert.equal(cards[1].maxChars, 0)
})

test('parseDraftPayload supports single object, { cards }, { drafts }, and invoice/action types', () => {
  const single = parseDraftPayload(JSON.stringify({ body: 'Invoice #42 — $1,200 due Friday', platform: 'invoice' }))

  assert.equal(single.length, 1)
  assert.equal(single[0].actionLabel, 'Approve')
  assert.equal(single[0].meta.label, 'Invoice')

  const wrapped = parseDraftPayload(JSON.stringify({ drafts: [{ body: 'Book table for 2 at 8pm', platform: 'action' }] }))

  assert.equal(wrapped.length, 1)
  assert.equal(wrapped[0].actionLabel, 'Approve')
})

test('parseDraftPayload rejects malformed JSON, non-draft payloads, and empty bodies', () => {
  assert.equal(parseDraftPayload('not json'), null)
  assert.equal(parseDraftPayload('{}'), null)
  assert.equal(parseDraftPayload('[{"body":"   "}]'), null)
  assert.equal(parseDraftPayload(''), null)
})

test('draftHash is deterministic and distinguishes different inputs', () => {
  assert.equal(draftHash('x|Ghost|hello'), draftHash('x|Ghost|hello'))
  assert.notEqual(draftHash('x|Ghost|hello'), draftHash('x|Ghost|hello!'))
})
