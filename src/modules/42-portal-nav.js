// ── Direction B: Unified Navigation, Grok-like Sidebar, Instance Filter & Preview Close ──
// Adapts Hermes v1.0.0's Portal shell into Mire's clean monochrome single-column workspace:
//   1. Top 3-segment mini-dock (Chats · Library · Routines) + compact Notifications/Settings footer
//   2. Floating top page bar on Library / Routines / Settings (Esc returns to Chats)
//   3. Grok-like Bot Roster mode by default (pinned Lead Bot + Group Chats hero strip, clean bot
//      list without nested session clutter, plus 1-click Recents toggle if you want nested chats)
//   4. Instance/Gateway filter pills (#mg-b-instances) so you can filter bots by machine/server
//   5. Clear 1-click Close button on right-panel file/artifact previews (#mg-preview-close)

const B_ICON_BELL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>'
const B_ICON_GEAR =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
const B_ICON_RECENTS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
const B_ICON_CLOSE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'

const PORTAL_INSTANCE_KEY = 'mire.portal.instance-v1'
const PORTAL_MODE_KEY = 'mire.portal.sidebar-mode-v1'

let selectedInstance = 'all'
let sidebarMode = 'grok' // 'grok' | 'recents'
let heroAvs = []
let lastHeroSig = ''

function loadPortalPrefs() {
  try {
    const inst = window.localStorage?.getItem(PORTAL_INSTANCE_KEY)
    if (inst) selectedInstance = inst
    const mode = window.localStorage?.getItem(PORTAL_MODE_KEY)
    if (mode === 'grok' || mode === 'recents') sidebarMode = mode
  } catch {
    // ignore storage errors
  }
}

function savePortalPref(key, value) {
  try {
    window.localStorage?.setItem(key, value)
  } catch {
    // ignore
  }
}

function portalActiveShell() {
  return document.documentElement.getAttribute('data-shell') === 'portal' && Boolean(document.querySelector('[data-slot="global-nav"]'))
}

function portalNavButton(spot) {
  const nav = document.querySelector('[data-slot="global-nav"]')

  if (!nav) {
    return null
  }

  if (spot === 'settings') {
    return nav.querySelector('[data-slot="global-nav-settings"]')
  }

  return nav.querySelector(`[data-nav-spot="${spot}"]`)
}

function portalCurrentArea() {
  const nav = document.querySelector('[data-slot="global-nav"]')

  if (!nav) {
    return 'chat'
  }

  if (nav.querySelector('[data-slot="global-nav-settings"][aria-current="page"]')) {
    return 'settings'
  }

  const cur = nav.querySelector('[data-nav-spot][aria-current="page"]')

  return cur?.getAttribute('data-nav-spot') || 'chat'
}

function portalOpenArea(spot) {
  const current = portalCurrentArea()

  // On Chats already: never toggle/collapse the sidebar on repeat click.
  if (spot === 'chat' && current === 'chat' && !document.querySelector('[data-page-surface]')) {
    return
  }

  const btn = portalNavButton(spot)

  if (btn) {
    btn.click()
  }
}

function portalAlerts() {
  const cronBtn = portalNavButton('cron')
  const notifBtn = portalNavButton('notifications')
  const routinesAlert = Boolean(cronBtn?.querySelector('[data-slot="rail-alert"]'))
  const unreadRaw = notifBtn?.querySelector('[data-slot="nav-unread-count"]')?.textContent?.trim() || ''
  const notifDot = Boolean(notifBtn?.querySelector('[data-slot="rail-alert"]'))

  return { notifDot, routinesAlert, unreadRaw }
}

function makeNavTab(label, spot, isActive, hasDot) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'mg-b-tab'
  btn.dataset.mgSpot = spot
  btn.dataset.mgOn = isActive ? '1' : '0'
  btn.textContent = label

  if (hasDot) {
    const dot = document.createElement('span')
    dot.className = 'mg-b-dot'
    btn.appendChild(dot)
  }

  btn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    portalOpenArea(spot)
  }

  return btn
}

function makeFootIconButton(label, spot, svgMarkup, isActive, badgeText, hasDot) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'mg-b-foot-btn'
  btn.title = label
  btn.setAttribute('aria-label', label)
  btn.dataset.mgSpot = spot
  btn.dataset.mgOn = isActive ? '1' : '0'
  btn.innerHTML = svgMarkup

  const tx = document.createElement('span')
  tx.textContent = label
  btn.appendChild(tx)

  if (badgeText) {
    const cnt = document.createElement('span')
    cnt.className = 'mg-b-cnt'
    cnt.textContent = badgeText
    btn.appendChild(cnt)
  } else if (hasDot) {
    const dot = document.createElement('span')
    dot.className = 'mg-b-dot'
    btn.appendChild(dot)
  }

  btn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    portalOpenArea(spot)
  }

  return btn
}

function destroyHeroAvs() {
  for (const av of heroAvs) {
    try {
      av?.destroy?.()
    } catch {
      // ignore
    }
  }
  heroAvs = []
}

function gatewayGroupLabel(group) {
  const row = group.querySelector('.portal-machine-row')
  if (!row) return 'Local'
  // Walk text nodes / spans, ignoring status words and numeric badges
  const raw = (row.textContent || '')
    .replace(/\b(?:Connected|Connecting|Disconnected|Offline|Online|Reconnecting)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return raw || 'Local'
}

function gatewayGroupOnline(group) {
  const text = (group.querySelector('.portal-machine-row')?.textContent || '').toLowerCase()
  return text.includes('connected') || text.includes('online')
}

function syncSidebarModeToggle(sidebar) {
  document.documentElement.dataset.mgSidebarMode = sidebarMode

  const actions = sidebar.querySelector('[data-slot="portal-sidebar-head-actions"]')
  if (!actions) return

  let btn = document.getElementById('mg-b-recents-btn')
  if (!btn || btn.parentElement !== actions) {
    btn?.remove()
    btn = document.createElement('button')
    btn.id = 'mg-b-recents-btn'
    btn.type = 'button'
    btn.className = 'mg-b-head-btn'
    btn.innerHTML = B_ICON_RECENTS
    btn.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      sidebarMode = sidebarMode === 'grok' ? 'recents' : 'grok'
      savePortalPref(PORTAL_MODE_KEY, sidebarMode)
      document.documentElement.dataset.mgSidebarMode = sidebarMode
      syncPortalNav()
    }
    actions.prepend(btn)
  }

  const isRecents = sidebarMode === 'recents'
  btn.dataset.mgOn = isRecents ? '1' : '0'
  btn.title = isRecents ? 'Masquer les discussions récentes (vue Bots)' : 'Afficher les discussions récentes sous les bots'
  btn.setAttribute('aria-label', btn.title)
  btn.setAttribute('aria-pressed', String(isRecents))
}

function syncInstanceFilter(sidebar) {
  const content = sidebar.querySelector('.portal-sidebar-content')
  if (!content) return

  const groups = [...sidebar.querySelectorAll('[data-slot="gateway-group"]')]
  const entries = groups.map((el, idx) => {
    const label = gatewayGroupLabel(el)
    const id = label.toLowerCase() || `inst-${idx}`
    el.dataset.mgInstance = id
    return { el, id, label, online: gatewayGroupOnline(el) }
  })

  // Reset if persisted selection no longer exists
  if (selectedInstance !== 'all' && entries.length && !entries.some(e => e.id === selectedInstance)) {
    selectedInstance = 'all'
  }

  // Apply filter visibility on gateway groups
  for (const entry of entries) {
    const hidden = selectedInstance !== 'all' && entry.id !== selectedInstance
    if (hidden) {
      entry.el.dataset.mgInstHidden = '1'
    } else {
      delete entry.el.dataset.mgInstHidden
    }
  }

  let bar = document.getElementById('mg-b-instances')
  if (!entries.length) {
    bar?.remove()
    return
  }

  const sig = `${selectedInstance}|${entries.map(e => `${e.id}:${e.online ? 1 : 0}`).join(',')}`
  if (!bar || bar.parentElement !== content) {
    bar?.remove()
    bar = document.createElement('div')
    bar.id = 'mg-b-instances'
    bar.setAttribute('role', 'tablist')
    bar.setAttribute('aria-label', 'Filtrer par instance')
    const head = content.querySelector('.portal-sidebar-head')
    if (head && head.parentElement === content) {
      head.insertAdjacentElement('afterend', bar)
    } else {
      content.prepend(bar)
    }
  }

  if (bar.dataset.mgSig === sig) {
    return
  }
  bar.dataset.mgSig = sig

  const pills = []
  const makePill = (id, label, dotState) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'mg-inst-pill'
    b.dataset.mgOn = selectedInstance === id ? '1' : '0'
    b.title = label
    if (dotState !== null) {
      const d = document.createElement('span')
      d.className = 'mg-inst-dot'
      d.dataset.mgOnline = dotState ? '1' : '0'
      b.appendChild(d)
    }
    const tx = document.createElement('span')
    tx.className = 'mg-inst-lbl'
    tx.textContent = label
    b.appendChild(tx)
    b.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      selectedInstance = id
      savePortalPref(PORTAL_INSTANCE_KEY, selectedInstance)
      lastHeroSig = ''
      syncPortalNav()
    }
    return b
  }

  if (entries.length > 1) {
    pills.push(makePill('all', 'All', null))
  }
  for (const e of entries) {
    // Shorten long hostnames so instance pills stay compact
    const shortLabel = e.label.length > 18 ? `${e.label.slice(0, 17)}…` : e.label
    pills.push(makePill(e.id, shortLabel, e.online))
  }

  bar.replaceChildren(...pills)
}

function resolveProfileKeyForHero(label) {
  const needle = String(label || '').trim().toLowerCase()
  if (!needle) return 'default'
  const bb = window.__bloubBots
  if (bb?.getLook) {
    const defLook = bb.getLook('default')
    if (defLook?.title && defLook.title.trim().toLowerCase() === needle) return 'default'
  }
  return needle
}

function syncHeroStrip(sidebar) {
  const content = sidebar.querySelector('.portal-sidebar-content')
  const sections = sidebar.querySelector('.portal-sidebar-sections')
  if (!content || !sections) return

  const searching = Boolean(sidebar.querySelector('.portal-sidebar-search-row input')?.value?.trim())
  const showHero = sidebarMode === 'grok' && !searching

  // Clear old mirrored flags first
  sidebar.querySelectorAll('[data-mg-hero-src]').forEach(el => delete el.dataset.mgHeroSrc)

  let hero = document.getElementById('mg-b-hero')
  if (!showHero) {
    if (hero) {
      destroyHeroAvs()
      hero.remove()
      lastHeroSig = ''
    }
    return
  }

  // Pick visible Lead Bot (prefer default/Branco, else first visible agent in active instance)
  const visibleAgents = [...sidebar.querySelectorAll('[data-slot="gateway-group"]:not([data-mg-inst-hidden="1"]) [data-slot="agent-group"]')]
  const leadGroup =
    visibleAgents.find(g => {
      const orb = g.querySelector('[data-slot="agent-orb"]')
      return orb?.getAttribute('data-bb-orb-adopted') === 'default'
    }) || visibleAgents[0] || null

  // Pick visible Group Chats (e.g. HQ)
  const groupSection = sidebar.querySelector('[data-slot="group-chats-section"]')
  const groupItems = groupSection ? [...groupSection.querySelectorAll('.portal-session-item')] : []

  if (!leadGroup && !groupItems.length) {
    if (hero) {
      destroyHeroAvs()
      hero.remove()
      lastHeroSig = ''
    }
    return
  }

  const tiles = []
  if (leadGroup) {
    const rowBtn = leadGroup.querySelector('.portal-agent-chat')
    const name = leadGroup.querySelector('.portal-agent-name')?.textContent?.trim() || 'Hermes'
    const adoptedProf = leadGroup.querySelector('[data-slot="agent-orb"]')?.getAttribute('data-bb-orb-adopted')
    const profile = adoptedProf || resolveProfileKeyForHero(name)
    const active = rowBtn?.getAttribute('aria-current') === 'page' || leadGroup.getAttribute('aria-current') === 'true'
    if (rowBtn) {
      leadGroup.dataset.mgHeroSrc = '1'
      tiles.push({ kind: 'bot', profile, name, active, target: rowBtn })
    }
  }

  for (const item of groupItems.slice(0, 3)) {
    const btn = item.querySelector('button, [role="button"]')
    const labelEl = item.querySelector('.truncate, span')
    const name = labelEl?.textContent?.trim() || 'Group'
    const active = btn?.getAttribute('aria-current') === 'page' || Boolean(btn?.className?.includes?.('row-active'))
    if (btn) {
      item.dataset.mgHeroSrc = '1'
      tiles.push({ kind: 'group', name, active, target: btn })
    }
  }

  // Mark group section as mirrored if all its rooms are in the hero
  if (groupSection && groupItems.length && groupItems.length <= 3) {
    groupSection.dataset.mgHeroSrc = '1'
  }

  if (!tiles.length) {
    if (hero) {
      destroyHeroAvs()
      hero.remove()
      lastHeroSig = ''
    }
    return
  }

  const bb = window.__bloubBots
  const sig = tiles
    .map(t => {
      if (t.kind === 'bot') {
        const lk = bb?.getLook?.(t.profile) || {}
        return `b:${t.profile}:${t.name}:${t.active ? 1 : 0}:${lk.shape || ''}:${lk.color || ''}:${lk.image ? 1 : 0}`
      }
      const gp = bb?.getGroupPref?.(t.name) || {}
      return `g:${t.name}:${t.active ? 1 : 0}:${gp.title || ''}:${gp.image ? 1 : 0}`
    })
    .join('|')

  if (!hero || hero.parentElement !== content) {
    hero?.remove()
    hero = document.createElement('div')
    hero.id = 'mg-b-hero'
    const instBar = document.getElementById('mg-b-instances')
    if (instBar && instBar.parentElement === content) {
      instBar.insertAdjacentElement('afterend', hero)
    } else {
      sections.insertAdjacentElement('beforebegin', hero)
    }
    lastHeroSig = ''
  }

  if (lastHeroSig === sig) {
    // Still re-bind target click refs without rebuilding Bloub SVGs
    const btns = hero.querySelectorAll('.mg-hero-tile')
    tiles.forEach((t, i) => {
      const el = btns[i]
      if (!el) return
      el.dataset.mgActive = t.active ? '1' : '0'
      el._mgTarget = t.target
    })
    return
  }

  lastHeroSig = sig
  destroyHeroAvs()
  hero.replaceChildren()

  for (const t of tiles) {
    const tile = document.createElement('button')
    tile.type = 'button'
    tile.className = 'mg-hero-tile'
    tile.dataset.mgActive = t.active ? '1' : '0'
    tile.title = t.name
    tile._mgTarget = t.target

    const face = document.createElement('span')
    face.className = 'mg-hero-face'

    if (t.kind === 'bot') {
      const lk = bb?.getLook?.(t.profile) || { shape: 'circle', color: '#f3f3f3', image: null }
      if (lk.image) {
        const img = document.createElement('img')
        img.className = 'mg-hero-img'
        img.src = lk.image
        img.alt = ''
        face.appendChild(img)
      } else if (bb?.mount) {
        const av = bb.mount(face, {
          size: 58,
          shape: lk.shape || 'circle',
          color: lk.color || '#f3f3f3',
          paper: bb.paper || '#141416',
          mode: bb.resolveMode?.('', `hero::${t.profile}`) || 'idle'
        })
        if (av) heroAvs.push(av)
      } else {
        face.style.background = lk.color || '#f3f3f3'
      }
    } else {
      const gp = bb?.getGroupPref?.(t.name) || {}
      if (gp.image) {
        const img = document.createElement('img')
        img.className = 'mg-hero-img'
        img.src = gp.image
        img.alt = ''
        face.appendChild(img)
      } else if (bb?.paintGroupAvatar) {
        const holder = { sig: '', avs: [] }
        bb.paintGroupAvatar(face, holder, { name: t.name, members: [], size: 58, pref: gp })
        if (Array.isArray(holder.avs)) heroAvs.push(...holder.avs)
      } else {
        const badge = document.createElement('span')
        badge.className = 'mg-hero-group-fallback'
        badge.textContent = (gp.title || t.name).slice(0, 2).toUpperCase()
        face.appendChild(badge)
      }
    }

    const label = document.createElement('span')
    label.className = 'mg-hero-name'
    label.textContent = t.kind === 'group' ? (bb?.getGroupPref?.(t.name)?.title || t.name) : t.name

    tile.append(face, label)
    tile.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      tile._mgTarget?.click?.()
    }
    tile.oncontextmenu = event => {
      if (!tile._mgTarget) return
      event.preventDefault()
      event.stopPropagation()
      tile._mgTarget.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: event.clientX,
          clientY: event.clientY,
          button: 2
        })
      )
    }

    hero.appendChild(tile)
  }
}

function syncPreviewCloseButton() {
  const overviewTab = document.querySelector('[data-tree-tab="portal-overview"]')
  const strip = overviewTab?.closest('[data-zone-tabstrip]')
  const header = strip?.closest('[data-panel-header]')

  if (!strip || !header) {
    document.getElementById('mg-preview-close')?.remove()
    return
  }

  strip.dataset.mgSidePanelStrip = '1'

  const activeTab = strip.querySelector('[data-tree-tab][data-active="true"], [data-tree-tab][aria-selected="true"]')
  const activeId = activeTab?.getAttribute('data-tree-tab') || ''
  const isFileOrPreview = Boolean(activeTab && activeId && activeId !== 'portal-overview')

  let btn = document.getElementById('mg-preview-close')
  if (!isFileOrPreview) {
    btn?.remove()
    return
  }

  if (!btn || btn.parentElement !== header) {
    btn?.remove()
    btn = document.createElement('button')
    btn.id = 'mg-preview-close'
    btn.type = 'button'
    btn.title = 'Fermer cet onglet et revenir au panneau bot'
    btn.setAttribute('aria-label', 'Fermer l’aperçu')
    btn.innerHTML = `${B_ICON_CLOSE}<span>Fermer</span>`
    header.appendChild(btn)
  }

  btn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    const closeBtn = activeTab.querySelector('[data-slot="pane-tab-close"] button')
    if (closeBtn) {
      closeBtn.click()
    } else {
      overviewTab.click()
    }
  }
}

function syncSidebarDock(area, alerts) {
  const sidebar = document.querySelector('[data-slot="sidebar"]') || document.querySelector('[data-zone-pane="sessions"]')

  if (!sidebar) {
    return
  }

  // Top 3-segment mini-dock: Chats · Library · Routines — pinned at the very top of sidebar
  let dock = document.getElementById('mg-b-dock')
  const dockSig = `${area}:${alerts.routinesAlert ? 1 : 0}`

  if (!dock || dock.parentElement !== sidebar || sidebar.firstElementChild !== dock) {
    dock?.remove()
    dock = document.createElement('div')
    dock.id = 'mg-b-dock'
    dock.setAttribute('role', 'navigation')
    dock.setAttribute('aria-label', 'Mire navigation')
    sidebar.prepend(dock)
  }

  if (dock.dataset.mgSig !== dockSig) {
    dock.dataset.mgSig = dockSig
    dock.replaceChildren(
      makeNavTab('Chats', 'chat', area === 'chat', false),
      makeNavTab('Library', 'artifacts', area === 'artifacts', false),
      makeNavTab('Routines', 'cron', area === 'cron', alerts.routinesAlert)
    )
  }

  // Footer compact buttons: Notifications + Settings
  let foot = document.getElementById('mg-b-foot')
  const footSig = `${area}:${alerts.unreadRaw}:${alerts.notifDot ? 1 : 0}`

  if (!foot || foot.parentElement !== sidebar) {
    foot?.remove()
    foot = document.createElement('div')
    foot.id = 'mg-b-foot'
    sidebar.appendChild(foot)
  }

  if (foot.dataset.mgSig !== footSig) {
    foot.dataset.mgSig = footSig
    const left = document.createElement('div')
    left.className = 'mg-b-foot-group'
    left.appendChild(
      makeFootIconButton('Notifications', 'notifications', B_ICON_BELL, false, alerts.unreadRaw, alerts.notifDot)
    )

    const right = document.createElement('div')
    right.className = 'mg-b-foot-group'
    right.appendChild(makeFootIconButton('Settings', 'settings', B_ICON_GEAR, area === 'settings', '', false))

    foot.replaceChildren(left, right)
  }

  syncSidebarModeToggle(sidebar)
  syncInstanceFilter(sidebar)
  syncHeroStrip(sidebar)
}

function syncPageBar(area, alerts) {
  const onPage = area !== 'chat' || Boolean(document.querySelector('[data-overlay-surface][data-page-surface]'))
  let bar = document.getElementById('mg-b-page-bar')

  if (!onPage) {
    if (bar) {
      bar.hidden = true
    }

    return
  }

  if (!bar) {
    bar = document.createElement('nav')
    bar.id = 'mg-b-page-bar'
    bar.setAttribute('aria-label', 'Mire page navigation')
    document.body.appendChild(bar)
  }

  bar.hidden = false
  const sig = `${area}:${alerts.routinesAlert ? 1 : 0}:${alerts.unreadRaw}:${alerts.notifDot ? 1 : 0}`

  if (bar.dataset.mgSig !== sig) {
    bar.dataset.mgSig = sig

    const sep = document.createElement('span')
    sep.className = 'mg-b-sep'

    bar.replaceChildren(
      makeNavTab('← Chats', 'chat', area === 'chat', false),
      makeNavTab('Library', 'artifacts', area === 'artifacts', false),
      makeNavTab('Routines', 'cron', area === 'cron', alerts.routinesAlert),
      sep,
      makeFootIconButton('Notifications', 'notifications', B_ICON_BELL, false, alerts.unreadRaw, alerts.notifDot),
      makeFootIconButton('Settings', 'settings', B_ICON_GEAR, area === 'settings', '', false)
    )
  }
}

function syncPortalNav() {
  if (!portalActiveShell()) {
    destroyHeroAvs()
    lastHeroSig = ''
    delete document.documentElement.dataset.mgSidebarMode
    document.getElementById('mg-b-dock')?.remove()
    document.getElementById('mg-b-foot')?.remove()
    document.getElementById('mg-b-page-bar')?.remove()
    document.getElementById('mg-b-instances')?.remove()
    document.getElementById('mg-b-hero')?.remove()
    document.getElementById('mg-b-recents-btn')?.remove()
    document.getElementById('mg-preview-close')?.remove()
    return
  }

  const area = portalCurrentArea()
  const alerts = portalAlerts()

  syncSidebarDock(area, alerts)
  syncPageBar(area, alerts)
  syncPreviewCloseButton()
}

function portalNavRelevant(records) {
  for (const record of records) {
    if (record.type === 'attributes') {
      const target = record.target

      if (
        target instanceof Element &&
        (target === document.documentElement ||
          target.closest('[data-slot="global-nav"], [data-zone-tabstrip], [data-slot="sidebar"]'))
      ) {
        return true
      }

      continue
    }

    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) {
        continue
      }

      if (
        node.id?.startsWith?.('mg-') ||
        node.classList?.contains?.('mg-hero-tile') ||
        node.hasAttribute?.('data-bloub-wrap')
      ) {
        continue
      }

      if (
        node.matches?.(
          '[data-slot="global-nav"], [data-slot="sidebar"], [data-zone-pane="sessions"], [data-slot="gateway-group"], [data-slot="agent-group"], [data-slot="group-chats-section"], [data-tree-tab], [data-page-surface], [data-overlay-surface], [data-slot="rail-alert"], [data-slot="nav-unread-count"], .portal-sidebar-search-row'
        ) ||
        node.querySelector?.(
          '[data-slot="global-nav"], [data-slot="sidebar"], [data-slot="gateway-group"], [data-slot="agent-group"], [data-tree-tab="portal-overview"], [data-page-surface]'
        )
      ) {
        return true
      }
    }

    for (const node of record.removedNodes) {
      if (
        node.nodeType === 1 &&
        node.matches?.('[data-page-surface], [data-overlay-surface], [data-tree-tab], [data-slot="gateway-group"], [data-slot="agent-group"], .portal-sidebar-search-row')
      ) {
        return true
      }
    }
  }

  return false
}

MODULES.push({
  id: 'portal-nav',
  start() {
    loadPortalPrefs()
    let timer = 0
    const schedule = () => {
      if (timer) {
        return
      }

      timer = window.setTimeout(() => {
        timer = 0
        syncPortalNav()
      }, 60)
    }

    const observer = new MutationObserver(records => {
      if (portalNavRelevant(records)) {
        schedule()
      }
    })
    observer.observe(document.documentElement, {
      attributeFilter: ['data-shell', 'aria-current', 'data-active', 'aria-selected'],
      attributes: true,
      childList: true,
      subtree: true
    })

    const onLookChanged = () => {
      lastHeroSig = ''
      schedule()
    }
    const onInput = event => {
      if (event.target?.closest?.('.portal-sidebar-search-row')) {
        schedule()
      }
    }
    const onKeyDown = event => {
      if (
        event.key !== 'Escape' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !portalActiveShell()
      ) {
        return
      }

      const active = document.activeElement

      if (
        active &&
        (active.matches('input, textarea, select, [contenteditable="true"]') ||
          active.closest('[role="dialog"], [role="menu"], [data-slot="notification-tray"]'))
      ) {
        return
      }

      if (portalCurrentArea() !== 'chat' && !document.querySelector('[role="dialog"], [role="menu"]')) {
        event.preventDefault()
        portalOpenArea('chat')
      }
    }

    window.addEventListener('bb:look-changed', onLookChanged)
    document.addEventListener('input', onInput, true)
    window.addEventListener('keydown', onKeyDown)
    syncPortalNav()

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      window.removeEventListener('bb:look-changed', onLookChanged)
      document.removeEventListener('input', onInput, true)
      window.removeEventListener('keydown', onKeyDown)
      destroyHeroAvs()
      lastHeroSig = ''
      delete document.documentElement.dataset.mgSidebarMode
      document.getElementById('mg-b-dock')?.remove()
      document.getElementById('mg-b-foot')?.remove()
      document.getElementById('mg-b-page-bar')?.remove()
      document.getElementById('mg-b-instances')?.remove()
      document.getElementById('mg-b-hero')?.remove()
      document.getElementById('mg-b-recents-btn')?.remove()
      document.getElementById('mg-preview-close')?.remove()
    }
  }
})
