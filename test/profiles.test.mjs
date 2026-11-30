import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'src', 'modules', '28-profiles.js'), 'utf8')

function loadProfilesModule(connectionId = 'hermes') {
  const SHARED = { surfaces: [] }
  const MODULES = []
  const listeners = new Map()
  const ctx = vm.createContext({
    Array,
    CustomEvent: class CustomEvent {
      constructor(type) {
        this.type = type
      }
    },
    Date,
    MODULES,
    Map,
    SHARED,
    Set,
    String,
    document: {
      addEventListener: () => {},
      querySelectorAll: () => [],
      removeEventListener: () => {}
    },
    sdk: {
      host: {
        state: {
          connectionId: { get: () => connectionId }
        }
      }
    },
    window: {
      addEventListener: (k, fn) => listeners.set(k, fn),
      dispatchEvent: () => true,
      removeEventListener: k => listeners.delete(k)
    }
  })

  vm.runInContext(source, ctx, { filename: 'src/modules/28-profiles.js' })

  return { MODULES, SHARED, ctx }
}

test('parseRosterKey extracts connectionId and normalized profile name', () => {
  const { ctx } = loadProfilesModule()

  assert.deepEqual(JSON.parse(JSON.stringify(ctx.parseRosterKey('hermes::prism'))), {
    connectionId: 'hermes',
    profile: 'prism'
  })
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.parseRosterKey('default'))), {
    connectionId: '',
    profile: 'default'
  })
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.parseRosterKey(''))), {
    connectionId: '',
    profile: ''
  })
})

test('buildProfilesList filters hidden bots, keeps default first, and binds active connection routes', () => {
  const { ctx } = loadProfilesModule('remote-vps')

  const { items } = ctx.buildProfilesList(
    [
      { name: 'prism', display_name: 'Prism', ui_meta: { 'hermes-bots': { color: '#3ec7e0' } } },
      { name: 'hidden-bot', ui_meta: { 'hermes-bots': { hidden: true } } },
      { name: 'default', ui_meta: { 'hermes-bots': { title: 'Lead' } } }
    ],
    [
      { connectionId: 'local', mode: 'local', profile: 'prism', targetProfile: 'prism' },
      { connectionId: 'remote-vps', mode: 'remote', profile: 'prism', targetProfile: 'prism' }
    ]
  )

  assert.deepEqual(
    JSON.parse(JSON.stringify(items.map(i => [i.name, i.label, i.connectionId]))),
    [
      ['default', 'Lead', 'remote-vps'],
      ['prism', 'Prism', 'remote-vps']
    ]
  )
})

test('28-profiles registers and cleans up Bot panel surface with shortcut letter i', () => {
  const { MODULES, SHARED } = loadProfilesModule()
  const stop = MODULES[0].start({ onEvent: () => () => {} })
  const surface = SHARED.surfaces.find(s => s.key === 'bot-panel')

  assert.ok(surface, 'bot-panel surface is registered')
  assert.equal(surface.letter, 'i')
  assert.equal(surface.label, 'Bot panel')

  stop()
  assert.equal(SHARED.surfaces.find(s => s.key === 'bot-panel'), undefined)
})
