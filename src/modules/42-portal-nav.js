// ── Direction B: Unified Single-Column Navigation for Hermes v1.0.0 Portal ──
// Replaces Portal's duplicate left global rail with:
//   1. A 3-segment mini-dock (Chats · Library · Routines) inside the Bloub sidebar
//   2. Compact Notifications & Settings buttons in the sidebar footer
//   3. A sleek top pill bar when viewing full-page Library / Routines / Settings
//      (so you can jump seamlessly between all 5 views or press Esc back to Chats)
// Every click delegates directly to Hermes' mounted [data-slot="global-nav"]
// triggers so routing, preloading, badges, and NotificationBell's Popover stay 100% native.

const B_ICON_BELL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>'
const B_ICON_GEAR =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'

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

function syncSidebarDock(area, alerts) {
  const sidebar = document.querySelector('[data-slot="sidebar"]') || document.querySelector('[data-zone-pane="sessions"]')

  if (!sidebar) {
    return
  }

  // Top 3-segment mini-dock: Chats · Library · Routines
  let dock = document.getElementById('mg-b-dock')
  const dockSig = `${area}:${alerts.routinesAlert ? 1 : 0}`

  if (!dock || !sidebar.contains(dock)) {
    dock?.remove()
    dock = document.createElement('div')
    dock.id = 'mg-b-dock'
    dock.setAttribute('role', 'navigation')
    dock.setAttribute('aria-label', 'Mire navigation')

    const header = sidebar.querySelector('[data-panel-header]') || sidebar.firstElementChild

    if (header && header.parentElement === sidebar) {
      header.insertAdjacentElement('afterend', dock)
    } else {
      sidebar.prepend(dock)
    }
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

  if (!foot || !sidebar.contains(foot)) {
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
    document.getElementById('mg-b-dock')?.remove()
    document.getElementById('mg-b-foot')?.remove()
    document.getElementById('mg-b-page-bar')?.remove()
    return
  }

  const area = portalCurrentArea()
  const alerts = portalAlerts()

  syncSidebarDock(area, alerts)
  syncPageBar(area, alerts)
}

function portalNavRelevant(records) {
  for (const record of records) {
    if (record.type === 'attributes') {
      const target = record.target

      if (target instanceof Element && (target === document.documentElement || target.closest('[data-slot="global-nav"]'))) {
        return true
      }

      continue
    }

    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) {
        continue
      }

      if (
        node.matches?.('[data-slot="global-nav"], [data-slot="sidebar"], [data-zone-pane="sessions"], [data-page-surface], [data-overlay-surface], [data-slot="rail-alert"], [data-slot="nav-unread-count"]') ||
        node.querySelector?.('[data-slot="global-nav"], [data-slot="sidebar"], [data-zone-pane="sessions"], [data-page-surface]')
      ) {
        return true
      }
    }

    for (const node of record.removedNodes) {
      if (node.nodeType === 1 && node.matches?.('[data-page-surface], [data-overlay-surface]')) {
        return true
      }
    }
  }

  return false
}

MODULES.push({
  id: 'portal-nav',
  start() {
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
      attributeFilter: ['data-shell', 'aria-current'],
      attributes: true,
      childList: true,
      subtree: true
    })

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

      if (active && (active.matches('input, textarea, select, [contenteditable="true"]') || active.closest('[role="dialog"], [role="menu"], [data-slot="notification-tray"]'))) {
        return
      }

      if (portalCurrentArea() !== 'chat' && !document.querySelector('[role="dialog"], [role="menu"]')) {
        event.preventDefault()
        portalOpenArea('chat')
      }
    }

    window.addEventListener('keydown', onKeyDown)
    syncPortalNav()

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
      document.getElementById('mg-b-dock')?.remove()
      document.getElementById('mg-b-foot')?.remove()
      document.getElementById('mg-b-page-bar')?.remove()
    }
  }
})
