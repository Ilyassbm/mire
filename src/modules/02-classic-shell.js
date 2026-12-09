// ── Hermes v1.0.0 Classic Shell Guard ──
// Hermes v1.0.0 defaults new installs to the Portal shell (`data-shell="portal"`),
// which replaces the classic Grok-like Bots sidebar, 2-row composer, tab strip,
// and bot-panel layout that Mire is crafted around. While Mire is active, keep
// Hermes on its built-in Classic shell (`hermes.desktop.agentShell.v1 = "false"`)
// unless the user explicitly opts out via `localStorage['mire.allow-portal'] = '1'`.

const HERMES_SHELL_KEY = 'hermes.desktop.agentShell.v1'
const MIRE_ALLOW_PORTAL_KEY = 'mire.allow-portal'

function ensureClassicShell() {
  try {
    if (window.localStorage?.getItem(MIRE_ALLOW_PORTAL_KEY) === '1') {
      return
    }

    if (document.documentElement.getAttribute('data-shell') !== 'portal') {
      return
    }

    const prev = window.localStorage?.getItem(HERMES_SHELL_KEY)

    if (prev !== 'false') {
      window.localStorage?.setItem(HERMES_SHELL_KEY, 'false')
    }

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: HERMES_SHELL_KEY,
        newValue: 'false',
        oldValue: prev,
        storageArea: window.localStorage
      })
    )
  } catch {
    // ignore restricted storage contexts
  }
}

MODULES.push({
  id: 'classic-shell',
  start() {
    ensureClassicShell()
    const observer = new MutationObserver(() => {
      if (document.documentElement.getAttribute('data-shell') === 'portal') {
        ensureClassicShell()
      }
    })
    observer.observe(document.documentElement, {
      attributeFilter: ['data-shell'],
      attributes: true
    })

    return () => {
      observer.disconnect()
    }
  }
})
