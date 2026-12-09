// ── Chrome Redesigns (2B Mini-Bloub Tab Bar & 6A Model Picker Logos/Favorites)

const MP_FAVS_KEY = 'monograph.model-favs-v1'
const TAB_PROFILE_STORAGE_KEY = 'monograph.tab-profiles-v1'

// ── 2B / T1: Mini-Bloub Tab Bar ─────────────────────────────────────────────
const tabProfileCache = new Map() // paneId -> profile name
const tabSessionProfileMap = new Map() // storedSessionId -> profile name
const tabTitleProfileMap = new Map() // normalized title prefix -> profile name
let tabSessionsLoadedAt = 0
let tabSessionsInflight = false

function loadTabProfileCache() {
  try {
    const raw = window.sessionStorage?.getItem(TAB_PROFILE_STORAGE_KEY)
    const obj = raw ? JSON.parse(raw) : null

    if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        if (k && typeof v === 'string' && v.trim()) {
          tabProfileCache.set(k, v.trim())
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function saveTabProfileCache() {
  try {
    const out = {}
    let n = 0

    for (const [k, v] of tabProfileCache) {
      out[k] = v

      if (++n >= 80) {
        break
      }
    }

    window.sessionStorage?.setItem(TAB_PROFILE_STORAGE_KEY, JSON.stringify(out))
  } catch {
    // ignore
  }
}

function extractSessionIdFromPane(paneId) {
  const raw = String(paneId || '').trim()

  if (!raw) {
    return ''
  }

  const m = raw.match(/^(?:session-tile|session|chat|thread):(.+)$/i)

  return m ? m[1].trim() : ''
}

function isNonBotTab(paneId) {
  return /^(?:plugin-workspace:mire:|plugin-workspace:hermes-bots:screen:|portal-overview|overview|preview-tile|home|terminal|files|review|diff|logs|browser|preview|artifacts|settings|capabilities|messaging|scheduled|agents|connectors|mcp|skills)(?:$|:)/i.test(
    String(paneId || '').trim()
  )
}

function bloubEyeColor(hex) {
  const c = String(hex || '').replace('#', '')

  if (c.length !== 6) {
    return '#111111'
  }

  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255

  return luma < 0.36 ? '#f5f5f5' : '#111111'
}

function profileColorForTab(profile) {
  const norm = String(profile || '').trim() || 'default'
  const look = window.__bloubBots?.getLook?.(norm)

  if (look?.color) {
    return look.color
  }

  const fromState = profilesSnapshot?.()?.items?.find(p => p.name === norm)

  if (fromState?.color) {
    return fromState.color
  }

  return '#f3f3f3'
}

async function refreshTabSessionMap() {
  if (tabSessionsInflight || Date.now() - tabSessionsLoadedAt < 20_000) {
    return
  }

  if (typeof sdk.host?.listPersistedSessions !== 'function') {
    return
  }

  tabSessionsInflight = true
  tabSessionsLoadedAt = Date.now()

  try {
    const items = profilesSnapshot?.()?.items || []
    const names = items.length ? items.map(p => p.name) : [String(sdk.host?.state?.profile?.get?.() || 'default')]

    for (const item of items.length ? items : [{ name: names[0], route: null }]) {
      try {
        const route = item.route?.mode === 'remote' ? item.route : null
        const res = await sdk.host.listPersistedSessions(route, { limit: 60, profile: item.name })

        for (const s of Array.isArray(res?.sessions) ? res.sessions : []) {
          const ids = [s?.id, s?._lineage_root_id, ...(Array.isArray(s?._lineage_ids) ? s._lineage_ids : [])]

          for (const id of ids) {
            if (id) {
              tabSessionProfileMap.set(String(id), item.name)
            }
          }

          const titleKey = String(s?.title || s?.preview || '')
            .trim()
            .toLowerCase()
            .slice(0, 28)

          if (titleKey && titleKey.length >= 4 && !tabTitleProfileMap.has(titleKey)) {
            tabTitleProfileMap.set(titleKey, item.name)
          }
        }
      } catch {
        // skip unreachable profile
      }
    }

    syncMiniBloubTabs()
  } finally {
    tabSessionsInflight = false
  }
}

function waitingCountsBySession() {
  const counts = new Map()

  for (const stack of document.querySelectorAll('[data-slot="tool-approval-stack"][data-session-id]')) {
    const sid = stack.getAttribute('data-session-id')
    const n = stack.querySelectorAll('[data-slot="tool-approval-card"]:not([aria-hidden="true"])').length

    if (sid && n > 0) {
      counts.set(sid, (counts.get(sid) || 0) + n)
    }
  }

  return counts
}

function syncMiniBloubTabs() {
  const strips = document.querySelectorAll('[data-zone-tabstrip]')

  if (!strips.length) {
    return
  }

  const activeProfile =
    String(sdk.host?.state?.focusedSessionProfile?.get?.() || sdk.host?.state?.profile?.get?.() || '').trim() || 'default'
  const activeStoredId = String(sdk.host?.state?.focusedStoredSessionId?.get?.() || '').trim()
  const busyMap = sdk.host?.state?.busyBySession?.get?.()
  const waitCounts = waitingCountsBySession()

  for (const strip of strips) {
    for (const tab of strip.querySelectorAll('[data-tree-tab]')) {
      const paneId = tab.getAttribute('data-tree-tab') || ''

      if (!paneId || isNonBotTab(paneId)) {
        tab.querySelector('.mg-tab-bloub')?.remove()
        tab.querySelector('.mg-tab-badge')?.remove()
        delete tab.dataset.mgTabBloub
        continue
      }

      const isActive = tab.getAttribute('data-active') === 'true' || tab.getAttribute('aria-selected') === 'true'
      const sid = extractSessionIdFromPane(paneId)

      if (isActive && activeProfile) {
        if (tabProfileCache.get(paneId) !== activeProfile) {
          tabProfileCache.set(paneId, activeProfile)
          saveTabProfileCache()
        }

        if (activeStoredId) {
          tabSessionProfileMap.set(activeStoredId, activeProfile)
        }
      }

      const tabTitle = String(tab.getAttribute('aria-label') || tab.textContent || '')
        .trim()
        .toLowerCase()
        .slice(0, 28)

      const ownerProfile =
        (sid && tabSessionProfileMap.get(sid)) ||
        tabProfileCache.get(paneId) ||
        (tabTitle.length >= 4 && tabTitleProfileMap.get(tabTitle)) ||
        activeProfile ||
        'default'

      const color = profileColorForTab(ownerProfile)
      const eye = bloubEyeColor(color)
      const content = tab.querySelector('.pane-tab-content')

      if (!content) {
        continue
      }

      // Hide Hermes' native SessionStatusDot wrapper cleanly so there's no double indicator or dead gap
      for (const child of content.children) {
        if (child.classList.contains('mg-tab-bloub') || child.classList.contains('mg-tab-badge')) {
          continue
        }

        if (child.tagName === 'SPAN' && child.querySelector('span.rounded-full') && child !== content.lastElementChild) {
          child.dataset.mgTabNativeDot = '1'
        }
      }

      const isBusy = Boolean(
        (sid && busyMap && (busyMap[sid] || busyMap.get?.(sid))) ||
        (isActive && sdk.host?.state?.busy?.get?.())
      )
      const waitCount =
        (sid && waitCounts.get(sid)) || (isActive && activeStoredId ? waitCounts.get(activeStoredId) : 0) || 0

      let bloub = content.querySelector(':scope > .mg-tab-bloub')

      if (!bloub) {
        bloub = document.createElement('span')
        bloub.className = 'mg-tab-bloub'
        bloub.setAttribute('aria-hidden', 'true')
        content.appendChild(bloub)
      }

      tab.dataset.mgTabBloub = '1'
      bloub.style.setProperty('--mg-tab-color', color)
      bloub.style.setProperty('--mg-tab-eye', eye)
      bloub.dataset.mgTabBusy = isBusy ? '1' : '0'
      bloub.title = ownerProfile

      let badge = content.querySelector(':scope > .mg-tab-badge')

      if (waitCount > 0) {
        if (!badge) {
          badge = document.createElement('span')
          badge.className = 'mg-tab-badge'
          content.appendChild(badge)
        }

        const txt = String(waitCount)

        if (badge.textContent !== txt) {
          badge.textContent = txt
        }
      } else if (badge) {
        badge.remove()
      }
    }
  }
}

// ── 6A: Model Picker — Provider Logo on Left + Pinned Favorites ─────────────
function loadModelFavs() {
  try {
    const raw = window.localStorage?.getItem(MP_FAVS_KEY)
    const arr = raw ? JSON.parse(raw) : []

    return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.includes(':')) : []
  } catch {
    return []
  }
}

function saveModelFavs(list) {
  try {
    window.localStorage?.setItem(MP_FAVS_KEY, JSON.stringify([...new Set(list)].slice(0, 10)))
  } catch {
    // ignore
  }
}

function parseProviderModel(value) {
  const raw = String(value || '').trim()
  const sep = raw.indexOf(':')

  if (sep < 0) {
    return { model: raw, provider: '' }
  }

  return {
    model: raw.slice(sep + 1).trim(),
    provider: raw.slice(0, sep).trim()
  }
}

function shortModelLabel(model) {
  const tail = String(model || '').split('/').pop() || model

  return tail.length > 22 ? `${tail.slice(0, 20)}…` : tail
}

function makeLogoNode(provider, model) {
  const logo = typeof logoFor === 'function' ? logoFor(provider, model) : null

  if (logo) {
    const span = document.createElement('span')
    span.className = 'mg-logo mg-mp-logo'
    span.dataset.logo = logo
    span.setAttribute('aria-hidden', 'true')
    return span
  }

  const fb = document.createElement('span')
  fb.className = 'mg-mp-logo-fallback'
  fb.setAttribute('aria-hidden', 'true')
  fb.textContent = (provider || model || '?').charAt(0).toUpperCase()
  return fb
}

function syncModelPickerDialog() {
  const dialogs = document.querySelectorAll('[data-slot="dialog-content"]')

  for (const dialog of dialogs) {
    const cmd = dialog.querySelector('[data-slot="command"]')

    if (!cmd) {
      continue
    }

    const items = [...cmd.querySelectorAll('[data-slot="command-item"][data-value*=":"]')]

    if (!items.length) {
      continue
    }

    const favs = new Set(loadModelFavs())

    for (const item of items) {
      const val = item.getAttribute('data-value') || ''
      const { model, provider } = parseProviderModel(val)

      // Mark current row cleanly when Hermes applies bg-primary
      const isCurrent = item.classList.contains('bg-primary')
      item.dataset.mgMpCurrent = isCurrent ? '1' : '0'

      // Ensure provider logo is on the LEFT of every model row (order: -1)
      if (!item.querySelector(':scope > .mg-mp-logo, :scope > .mg-mp-logo-fallback')) {
        item.appendChild(makeLogoNode(provider, model))
      }

      // Add pin/unpin star button on the right
      let star = item.querySelector(':scope > .mg-mp-star')

      if (!star) {
        star = document.createElement('button')
        star.type = 'button'
        star.className = 'mg-mp-star'
        star.title = 'Épingler dans les favoris'
        star.onclick = event => {
          event.preventDefault()
          event.stopPropagation()
          const cur = loadModelFavs()
          const idx = cur.indexOf(val)

          if (idx >= 0) {
            cur.splice(idx, 1)
          } else {
            cur.unshift(val)
          }

          saveModelFavs(cur)
          syncModelPickerDialog()
        }
        item.appendChild(star)
      }

      const isFav = favs.has(val)
      star.dataset.mgFav = isFav ? '1' : '0'
      star.textContent = isFav ? '★' : '☆'
    }

    // Build / update Pinned Favorites chip bar right under search input
    const inputWrap = cmd.querySelector('[data-slot="command-input-wrapper"]')
    let favBar = cmd.querySelector(':scope > .mg-mp-favs')
    const favList = [...favs].filter(v => items.some(it => it.getAttribute('data-value') === v))

    // Seed with up to 3 visible models if the user hasn't pinned any yet, so the strip is immediately useful
    const effectiveFavs = favList.length
      ? favList
      : items
          .filter(it => !it.hasAttribute('data-disabled'))
          .slice(0, 3)
          .map(it => it.getAttribute('data-value'))
          .filter(Boolean)

    if (!effectiveFavs.length || !inputWrap) {
      favBar?.remove()
      continue
    }

    const sig = effectiveFavs.join('|')

    if (!favBar) {
      favBar = document.createElement('div')
      favBar.className = 'mg-mp-favs'
      inputWrap.insertAdjacentElement('afterend', favBar)
    }

    if (favBar.dataset.mgFavSig !== sig) {
      favBar.dataset.mgFavSig = sig
      favBar.replaceChildren()

      const lbl = document.createElement('span')
      lbl.className = 'mg-mp-fav-label'
      lbl.textContent = favList.length ? '★ Favoris' : 'Accès rapide'
      favBar.appendChild(lbl)

      for (const val of effectiveFavs) {
        const { model, provider } = parseProviderModel(val)
        const chip = document.createElement('button')
        chip.type = 'button'
        chip.className = 'mg-mp-fav-chip'

        const logo = typeof logoFor === 'function' ? logoFor(provider, model) : null

        if (logo) {
          const ico = document.createElement('span')
          ico.className = 'mg-logo'
          ico.dataset.logo = logo
          ico.setAttribute('aria-hidden', 'true')
          chip.appendChild(ico)
        }

        const tx = document.createElement('span')
        tx.textContent = shortModelLabel(model)
        chip.appendChild(tx)

        chip.onclick = event => {
          event.preventDefault()
          event.stopPropagation()
          const target = cmd.querySelector(`[data-slot="command-item"][data-value="${CSS.escape(val)}"]`)
          target?.click()
        }

        favBar.appendChild(chip)
      }
    }
  }
}

// ── 6A (inline): Composer Model Menu Dropdown (model-catalog-menu.tsx) ──────
function syncInlineModelMenu() {
  for (const menu of document.querySelectorAll('[data-slot="dropdown-menu-content"]')) {
    if (!menu.querySelector('[data-slot="model-menu-row-icon"]')) {
      continue
    }

    menu.dataset.mgModelMenu = '1'

    const searchInput = menu.querySelector('input')

    if (searchInput?.parentElement) {
      searchInput.parentElement.dataset.mgMmSearch = '1'
    }

    const scroller = menu.querySelector('.overflow-y-auto')

    if (scroller) {
      scroller.dataset.mgMmList = '1'

      // First group with a plain label (Favorites) gets compact chip layout
      const firstGroup = scroller.querySelector(':scope > [data-slot="dropdown-menu-group"]')

      if (firstGroup) {
        const hasLabel = Boolean(firstGroup.querySelector(':scope > [data-slot="dropdown-menu-label"]'))
        const hasProviderToggle = Boolean(firstGroup.querySelector(':scope > [data-slot="dropdown-menu-item"]'))

        if (hasLabel && !hasProviderToggle) {
          firstGroup.dataset.mgMmFavs = '1'
        } else {
          delete firstGroup.dataset.mgMmFavs
        }
      }
    }

    // Tag active checked model row
    for (const row of menu.querySelectorAll('[data-slot="dropdown-menu-sub-trigger"]')) {
      const checked = Boolean(row.querySelector('.codicon-check'))
      row.dataset.mgMmCurrent = checked ? '1' : '0'
    }

    // Tag bottom footer actions container (Actualiser / Ajouter / Modifier)
    const lastChild = menu.lastElementChild

    if (lastChild && lastChild !== scroller && lastChild.querySelector('[data-slot="dropdown-menu-item"]')) {
      lastChild.dataset.mgMmFoot = '1'
    }
  }
}

const CHROME_REDESIGN_MATCH_SEL = '[data-tree-tab], [data-zone-tabstrip], [data-slot="dialog-content"], [data-slot="dropdown-menu-content"], [data-slot="command-item"], [data-slot="tool-approval-card"]'
const CHROME_REDESIGN_DEEP_SEL = '[data-tree-tab], [data-slot="model-menu-row-icon"], [data-slot="command-item"], [data-slot="tool-approval-card"]'

function chromeRedesignRelevant(records) {
  for (const record of records) {
    const target = record.target

    if (record.type === 'attributes') {
      if (target instanceof Element && (target.hasAttribute('data-tree-tab') || target.getAttribute('data-slot') === 'tool-approval-card')) {
        return true
      }

      continue
    }

    if (target instanceof Element && (target.id === 'mf-live' || target.tagName === 'svg' || target.tagName === 'SVG')) {
      continue
    }

    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) {
        continue
      }

      if (node.matches?.(CHROME_REDESIGN_MATCH_SEL)) {
        return true
      }

      if (node.childElementCount > 0 && node.querySelector?.(CHROME_REDESIGN_DEEP_SEL)) {
        return true
      }
    }
  }

  return false
}

MODULES.push({
  id: 'redesign-chrome',
  start() {
    loadTabProfileCache()

    let timer = 0
    const run = () => {
      syncMiniBloubTabs()
      syncModelPickerDialog()
      syncInlineModelMenu()
    }
    const schedule = () => {
      if (timer) {
        return
      }

      timer = window.setTimeout(() => {
        timer = 0
        run()
      }, 60)
    }

    const observer = new MutationObserver(records => {
      if (chromeRedesignRelevant(records)) {
        schedule()
      }
    })
    observer.observe(document.body, {
      attributeFilter: ['data-active', 'aria-selected', 'aria-hidden'],
      attributes: true,
      childList: true,
      subtree: true
    })

    const unsubs = [
      sdk.host?.state?.focusedSessionProfile?.listen?.(schedule),
      sdk.host?.state?.focusedStoredSessionId?.listen?.(schedule),
      sdk.host?.state?.profile?.listen?.(schedule),
      sdk.host?.state?.busy?.listen?.(schedule),
      sdk.host?.state?.busyBySession?.listen?.(schedule)
    ].filter(Boolean)

    const onLookChanged = () => schedule()
    window.addEventListener('bb:look-changed', onLookChanged)

    run()
    void refreshTabSessionMap()

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      window.removeEventListener('bb:look-changed', onLookChanged)
      unsubs.forEach(fn => {
        try {
          fn()
        } catch {
          // ignore
        }
      })
      document.querySelectorAll('.mg-tab-bloub, .mg-tab-badge, .mg-mp-logo, .mg-mp-logo-fallback, .mg-mp-star, .mg-mp-favs').forEach(node => node.remove())
      document.querySelectorAll('[data-mg-tab-bloub], [data-mg-tab-native-dot], [data-mg-mp-current], [data-mg-model-menu], [data-mg-mm-search], [data-mg-mm-list], [data-mg-mm-favs], [data-mg-mm-current], [data-mg-mm-foot]').forEach(node => {
        delete node.dataset.mgTabBloub
        delete node.dataset.mgTabNativeDot
        delete node.dataset.mgMpCurrent
        delete node.dataset.mgModelMenu
        delete node.dataset.mgMmSearch
        delete node.dataset.mgMmList
        delete node.dataset.mgMmFavs
        delete node.dataset.mgMmCurrent
        delete node.dataset.mgMmFoot
      })
    }
  }
})
