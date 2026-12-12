// ── Mire Topics Add-on (Telegram-Topics UX + Visual Topic Tinting & Floating Pill) ──
// Reads topics from plugin.hermes-topics.* when enabled, renders #mg-topics-rail
// cleanly above [data-slot="bots-roster"] / [data-slot="sidebar-group"], applies
// topic color tinting + top floating #mg-topic-pill in Topic sessions, and stays
// 100% toggleable via Appearance -> Topics sidebar.

function mgSortTopics(topics) {
  return (Array.isArray(topics) ? topics : [])
    .filter(t => t && t.enabled !== false)
    .slice()
    .sort((a, b) => (Number(a.order ?? 100) - Number(b.order ?? 100)) || String(a.name || '').localeCompare(String(b.name || '')))
}

function mgActiveTopicForSession(sessionId, sessionsMap, fallbackId = '') {
  const sid = String(sessionId || '').trim()
  if (sid && sessionsMap && typeof sessionsMap === 'object' && sessionsMap[sid]) {
    return String(sessionsMap[sid])
  }
  return String(fallbackId || '')
}

function mgTopicThemeFor(topic) {
  if (!topic || !topic.id) return null
  return {
    id: String(topic.id),
    name: String(topic.name || topic.id),
    color: String(topic.color || '#8a8a92')
  }
}

if (typeof TEST !== 'undefined') {
  TEST.topics = { mgSortTopics, mgActiveTopicForSession, mgTopicThemeFor }
}

const MG_TP_CACHE = {
  topics: [],
  activeByTopic: {},
  sessions: {},
  armedTopicId: '',
  available: false,
  loading: false,
  loadedAt: 0
}

let mgTpRetryT = 0
let mgTpPillMenuEl = null
let mgTpPillMenuCleanup = null

function mgCloseTopicPillMenu() {
  mgTpPillMenuCleanup?.()
  mgTpPillMenuCleanup = null
  mgTpPillMenuEl?.remove()
  mgTpPillMenuEl = null
  const pill = document.getElementById('mg-topic-pill')
  if (pill) {
    pill.dataset.mgOpen = '0'
    pill.setAttribute('aria-expanded', 'false')
  }
}

async function mgFetchTopics(force = false) {
  if (MG_TP_CACHE.loading) return MG_TP_CACHE
  if (!force && MG_TP_CACHE.loadedAt && Date.now() - MG_TP_CACHE.loadedAt < 15_000) {
    return MG_TP_CACHE
  }
  MG_TP_CACHE.loading = true
  try {
    const res = await sdk.host?.request?.('plugin.hermes-topics.list', { profile: 'default' }, 6000)
    if (res && Array.isArray(res.topics)) {
      MG_TP_CACHE.topics = mgSortTopics(res.topics)
      MG_TP_CACHE.activeByTopic = res.active_by_topic && typeof res.active_by_topic === 'object' ? res.active_by_topic : {}
      MG_TP_CACHE.sessions = res.sessions && typeof res.sessions === 'object' ? res.sessions : {}
      MG_TP_CACHE.armedTopicId = String(res.pending?.topic_id || '')
      MG_TP_CACHE.available = true
      MG_TP_CACHE.loadedAt = Date.now()
      if (mgTpRetryT) {
        window.clearTimeout(mgTpRetryT)
        mgTpRetryT = 0
      }
    }
  } catch {
    MG_TP_CACHE.available = false
    if (!mgTpRetryT && typeof window !== 'undefined') {
      mgTpRetryT = window.setTimeout(() => {
        mgTpRetryT = 0
        if (mgTopicsEnabled()) void mgFetchTopics(true).then(() => mgSyncTopicsRail())
      }, 3000)
    }
  } finally {
    MG_TP_CACHE.loading = false
  }
  return MG_TP_CACHE
}

function mgTopicsEnabled() {
  try {
    return getConfig().topicsBar !== 'off'
  } catch {
    return true
  }
}

function mgCurrentSessionFromState() {
  const direct = String(sdk.host?.state?.focusedStoredSessionId?.get?.() || '').trim()
  if (direct) return direct
  const raw = String(window.location.hash || window.location.pathname || '').split('?')[0].replace(/^#/, '')
  const trimmed = raw.replace(/^\/+/, '')
  if (!trimmed || /^(artifacts|settings|cron|inbox|capabilities|command-center|agents|messaging|connections|webhooks)/i.test(trimmed)) {
    return ''
  }
  return trimmed.split('/')[0]
}

async function mgRebindCurrentSession(topicId) {
  const sid = mgCurrentSessionFromState()
  const tid = String(topicId || '').trim()
  if (!sid) {
    await mgActivateTopic(tid, true)
    return
  }
  try {
    await sdk.host?.request?.('plugin.hermes-topics.bind', { profile: 'default', session_id: sid, topic_id: tid }, 6000)
    if (tid) {
      MG_TP_CACHE.sessions[sid] = tid
      MG_TP_CACHE.activeByTopic[tid] = sid
    } else {
      const prev = MG_TP_CACHE.sessions[sid]
      delete MG_TP_CACHE.sessions[sid]
      if (prev && MG_TP_CACHE.activeByTopic?.[prev] === sid) delete MG_TP_CACHE.activeByTopic[prev]
    }
    mgSyncTopicsRail()
  } catch {
    // ignore
  }
}

async function mgActivateTopic(topicId, forceNew = false) {
  const tid = String(topicId || '').trim()
  const activeSid = !forceNew && tid ? String(MG_TP_CACHE.activeByTopic?.[tid] || '') : ''

  if (activeSid && typeof sdk.host?.openSession === 'function') {
    try {
      await sdk.host.openSession(activeSid, { intent: 'tab', profile: 'default' })
      MG_TP_CACHE.armedTopicId = ''
      mgSyncTopicsRail()
      return
    } catch {
      if (MG_TP_CACHE.activeByTopic) delete MG_TP_CACHE.activeByTopic[tid]
    }
  }

  try {
    await sdk.host?.request?.('plugin.hermes-topics.arm_next', { profile: 'default', topic_id: tid }, 6000)
    MG_TP_CACHE.armedTopicId = tid

    const created = await sdk.host?.request?.('session.create', { profile: 'default' }, 8000)
    const runtimeId = String(created?.session_id || '').trim()
    const storedId = String(created?.stored_session_id || runtimeId).trim()

    if (storedId) {
      if (tid) {
        const topic = MG_TP_CACHE.topics.find(t => t.id === tid)
        await sdk.host?.request?.('plugin.hermes-topics.bind', { profile: 'default', session_id: storedId, topic_id: tid }, 6000).catch(() => null)
        if (runtimeId && runtimeId !== storedId) {
          await sdk.host?.request?.('plugin.hermes-topics.bind', { profile: 'default', session_id: runtimeId, topic_id: tid }, 6000).catch(() => null)
        }
        MG_TP_CACHE.activeByTopic[tid] = storedId
        MG_TP_CACHE.sessions[storedId] = tid
        if (runtimeId) MG_TP_CACHE.sessions[runtimeId] = tid
        if (topic?.name && runtimeId) {
          await sdk.host?.request?.('session.title', { profile: 'default', session_id: runtimeId, title: `${topic.name}` }, 6000).catch(() => null)
        }
      } else if (runtimeId) {
        await sdk.host?.request?.('session.title', { profile: 'default', session_id: runtimeId, title: 'Général' }, 6000).catch(() => null)
      }

      MG_TP_CACHE.armedTopicId = ''
      if (typeof sdk.host?.openSession === 'function') {
        await sdk.host.openSession(storedId, { intent: 'tab', profile: 'default' })
      } else {
        sdk.host?.navigate?.(`/${encodeURIComponent(storedId)}`)
      }
      mgSyncTopicsRail()
      return
    }
  } catch {
    // Fallback below
  }

  sdk.host?.navigate?.('/')
  mgSyncTopicsRail()
}

function mgFindTopicsAnchor() {
  for (const roster of document.querySelectorAll('[data-slot="bots-roster"]')) {
    if (!roster.isConnected || roster.closest('[inert], [aria-hidden="true"]')) continue
    if (roster.parentElement) {
      return { parent: roster.parentElement, before: roster }
    }
  }
  for (const sc of document.querySelectorAll('[data-slot="sidebar-content"]')) {
    if (!sc.isConnected || sc.closest('[inert], [aria-hidden="true"]')) continue
    const firstList = sc.querySelector('[data-slot="sidebar-group"]')
    if (firstList && firstList.parentElement) {
      return { parent: firstList.parentElement, before: firstList }
    }
    return { parent: sc, before: sc.firstElementChild }
  }
  return null
}

function mgFindThreadPillHost() {
  const bbPill = document.getElementById('bb-pill')
  if (bbPill && bbPill.isConnected && bbPill.parentElement && !bbPill.closest('[inert], [aria-hidden="true"]')) {
    return bbPill.parentElement
  }
  for (const thread of document.querySelectorAll('[data-slot="thread"]')) {
    if (!thread.isConnected || thread.closest('[inert], [aria-hidden="true"]')) continue
    thread.setAttribute('data-mg-topic-host', '')
    return thread
  }
  return null
}

function mgOpenTopicPillMenu(pill, currentId) {
  if (mgTpPillMenuEl && mgTpPillMenuEl.isConnected) {
    mgCloseTopicPillMenu()
    return
  }

  const menu = document.createElement('div')
  menu.id = 'mg-topic-pill-menu'
  menu.setAttribute('role', 'menu')

  const head = document.createElement('div')
  head.className = 'mg-tpm-head'
  head.textContent = 'Switch topic for this chat'
  menu.appendChild(head)

  const addOpt = (id, name, color) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'mg-tpm-opt'
    b.dataset.mgCur = currentId === id ? '1' : '0'
    const dot = document.createElement('span')
    dot.className = 'mg-tp-dot'
    dot.style.background = color || '#8a8a92'
    const tx = document.createElement('span')
    tx.style.flex = '1'
    tx.textContent = name
    b.append(dot, tx)
    b.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      mgCloseTopicPillMenu()
      void mgRebindCurrentSession(id)
    }
    menu.appendChild(b)
  }

  addOpt('', 'Général (default)', '#e4e4e7')
  for (const t of MG_TP_CACHE.topics) {
    addOpt(t.id, t.name, t.color)
  }

  const sep = document.createElement('div')
  sep.className = 'mg-tpm-sep'
  menu.appendChild(sep)

  const mgr = document.createElement('button')
  mgr.type = 'button'
  mgr.className = 'mg-tpm-opt'
  mgr.textContent = 'Manage Topics…'
  mgr.onclick = e => {
    e.preventDefault()
    e.stopPropagation()
    mgCloseTopicPillMenu()
    window.dispatchEvent(new CustomEvent('hermes-topics:open'))
  }
  menu.appendChild(mgr)

  document.body.appendChild(menu)
  mgTpPillMenuEl = menu
  pill.dataset.mgOpen = '1'
  pill.setAttribute('aria-expanded', 'true')

  const pr = pill.getBoundingClientRect()
  const mw = menu.offsetWidth || 200
  const left = Math.max(10, Math.min(window.innerWidth - mw - 10, pr.left + pr.width / 2 - mw / 2))
  menu.style.left = `${Math.round(left)}px`
  menu.style.top = `${Math.round(pr.bottom + 6)}px`

  const onOutside = e => {
    if (!(e.target instanceof Element)) return
    if (menu.contains(e.target) || pill.contains(e.target)) return
    mgCloseTopicPillMenu()
  }
  const onEsc = e => {
    if (e.key === 'Escape') mgCloseTopicPillMenu()
  }
  const tid = window.setTimeout(() => {
    document.addEventListener('pointerdown', onOutside, true)
    document.addEventListener('keydown', onEsc, true)
  }, 0)

  mgTpPillMenuCleanup = () => {
    window.clearTimeout(tid)
    document.removeEventListener('pointerdown', onOutside, true)
    document.removeEventListener('keydown', onEsc, true)
  }
}

function mgSyncTopicVisuals(activeTid) {
  const root = document.documentElement
  const topicObj = activeTid ? MG_TP_CACHE.topics.find(t => t.id === activeTid) : null
  const theme = mgTopicsEnabled() ? mgTopicThemeFor(topicObj) : null

  if (!theme) {
    delete root.dataset.mgActiveTopic
    root.style.removeProperty('--mg-topic-color')
    mgCloseTopicPillMenu()
    document.getElementById('mg-topic-pill')?.remove()
    return
  }

  if (root.dataset.mgActiveTopic !== theme.id) {
    root.dataset.mgActiveTopic = theme.id
  }
  root.style.setProperty('--mg-topic-color', theme.color)

  const hostEl = mgFindThreadPillHost()
  if (!hostEl) return

  let pill = document.getElementById('mg-topic-pill')
  if (!pill || pill.parentElement !== hostEl) {
    pill?.remove()
    pill = document.createElement('button')
    pill.id = 'mg-topic-pill'
    pill.type = 'button'
    pill.setAttribute('aria-haspopup', 'menu')
    pill.setAttribute('aria-expanded', 'false')
    pill.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      const cur = document.documentElement.dataset.mgActiveTopic || ''
      mgOpenTopicPillMenu(pill, cur)
    }
    hostEl.appendChild(pill)
    pill.dataset.mgSig = ''
  }

  const sig = `${theme.id}:${theme.name}:${theme.color}`
  if (pill.dataset.mgSig !== sig) {
    pill.dataset.mgSig = sig
    const dot = document.createElement('span')
    dot.className = 'mg-tp-pill-dot'
    const name = document.createElement('span')
    name.className = 'mg-tp-pill-name'
    name.textContent = theme.name
    const chev = document.createElement('span')
    chev.className = 'mg-tp-pill-chev'
    chev.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="12" height="12"><path d="m6 9 6 6 6-6"/></svg>'
    pill.replaceChildren(dot, name, chev)
  }
}

function mgSyncTopicsRail() {
  if (!mgTopicsEnabled() || !MG_TP_CACHE.available || !MG_TP_CACHE.topics.length) {
    document.getElementById('mg-topics-rail')?.remove()
    mgSyncTopicVisuals('')
    return
  }

  const curSid = mgCurrentSessionFromState()
  const activeTid = mgActiveTopicForSession(curSid, MG_TP_CACHE.sessions, curSid ? '' : MG_TP_CACHE.armedTopicId)
  mgSyncTopicVisuals(activeTid)

  const anchor = mgFindTopicsAnchor()
  if (!anchor || !anchor.parent) return

  let rail = document.getElementById('mg-topics-rail')
  const wrongPos = !rail || rail.parentElement !== anchor.parent || (anchor.before && rail.nextElementSibling !== anchor.before)
  if (wrongPos) {
    rail?.remove()
    rail = document.createElement('section')
    rail.id = 'mg-topics-rail'
    rail.setAttribute('aria-label', 'Topics')
    if (anchor.before && anchor.before.parentElement === anchor.parent) {
      anchor.parent.insertBefore(rail, anchor.before)
    } else {
      anchor.parent.prepend(rail)
    }
    rail.dataset.mgSig = ''
  }

  const sig = `${activeTid}|${MG_TP_CACHE.topics.map(t => `${t.id}:${t.name}:${t.color}`).join(',')}`
  if (rail.dataset.mgSig === sig) return
  rail.dataset.mgSig = sig

  const head = document.createElement('div')
  head.className = 'mg-tp-head'
  const title = document.createElement('span')
  title.textContent = 'Topics'
  const edit = document.createElement('button')
  edit.type = 'button'
  edit.className = 'mg-tp-edit'
  edit.textContent = 'Manage'
  edit.onclick = e => {
    e.preventDefault()
    e.stopPropagation()
    window.dispatchEvent(new CustomEvent('hermes-topics:open'))
  }
  head.append(title, edit)

  const list = document.createElement('div')
  list.className = 'mg-tp-list'

  const addRow = (id, name, color) => {
    const row = document.createElement('div')
    row.className = 'mg-tp-row'
    row.dataset.mgOn = activeTid === id ? '1' : '0'

    const main = document.createElement('button')
    main.type = 'button'
    main.className = 'mg-tp-main'
    const dot = document.createElement('span')
    dot.className = 'mg-tp-dot'
    dot.style.background = color || '#8a8a92'
    const lbl = document.createElement('span')
    lbl.className = 'mg-tp-name'
    lbl.textContent = name
    main.append(dot, lbl)
    main.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      void mgActivateTopic(id, false)
    }

    const plus = document.createElement('button')
    plus.type = 'button'
    plus.className = 'mg-tp-new'
    plus.title = `New chat in ${name}`
    plus.setAttribute('aria-label', `New chat in ${name}`)
    plus.textContent = '+'
    plus.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      void mgActivateTopic(id, true)
    }

    row.append(main, plus)
    list.appendChild(row)
  }

  addRow('', 'Général', '#e4e4e7')
  for (const t of MG_TP_CACHE.topics) {
    addRow(t.id, t.name, t.color)
  }

  rail.replaceChildren(head, list)
}

MODULES.push({
  id: 'topics',
  start() {
    const cleanups = []
    let timer = 0
    const schedule = () => {
      if (timer) return
      timer = window.setTimeout(() => {
        timer = 0
        mgSyncTopicsRail()
      }, 60)
    }

    const refreshAndSync = (force = false) => {
      if (!mgTopicsEnabled()) {
        mgSyncTopicsRail()
        return
      }
      void mgFetchTopics(force).then(() => mgSyncTopicsRail())
    }

    const onUpdated = () => refreshAndSync(true)
    const onRoute = () => schedule()
    window.addEventListener('hermes-topics:updated', onUpdated)
    window.addEventListener('hashchange', onRoute)
    window.addEventListener('popstate', onRoute)
    cleanups.push(() => {
      window.removeEventListener('hermes-topics:updated', onUpdated)
      window.removeEventListener('hashchange', onRoute)
      window.removeEventListener('popstate', onRoute)
    })

    const unsubSid = sdk.host?.state?.focusedStoredSessionId?.listen?.(() => refreshAndSync(false))
    if (typeof unsubSid === 'function') cleanups.push(unsubSid)

    if (typeof subscribe === 'function') {
      const unsubCfg = subscribe(() => refreshAndSync(false))
      if (typeof unsubCfg === 'function') cleanups.push(unsubCfg)
    }

    const mo = new MutationObserver(recs => {
      for (const r of recs) {
        const t = r.target
        if (t instanceof Element && (t.id === 'mf-live' || t.tagName === 'svg' || t.tagName === 'SVG' || t.closest?.('[data-slot="thread"]'))) {
          continue
        }
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1 || n.id === 'mg-topics-rail' || n.id === 'mg-topic-pill' || n.id === 'mg-topic-pill-menu') continue
          if (n.id === 'bb-pill' || n.matches?.('[data-slot="sidebar"], [data-slot="sidebar-content"], [data-bb-left-zone], [data-slot="bots-roster"], [data-slot="thread"]')) {
            schedule()
            return
          }
          if (n.childElementCount > 0 && n.querySelector?.('[data-slot="sidebar-content"], [data-slot="bots-roster"], #bb-pill')) {
            schedule()
            return
          }
        }
      }
    })
    mo.observe(document.body, { childList: true, subtree: true })
    cleanups.push(() => mo.disconnect())

    const poll = window.setInterval(() => {
      if (!document.hidden && mgTopicsEnabled()) void mgFetchTopics(true).then(() => mgSyncTopicsRail())
    }, 60_000)
    cleanups.push(() => window.clearInterval(poll))

    refreshAndSync(true)

    return () => {
      window.clearTimeout(timer)
      if (mgTpRetryT) {
        window.clearTimeout(mgTpRetryT)
        mgTpRetryT = 0
      }
      for (const fn of cleanups) { try { fn() } catch {} }
      mgCloseTopicPillMenu()
      delete document.documentElement.dataset.mgActiveTopic
      document.documentElement.style.removeProperty('--mg-topic-color')
      document.getElementById('mg-topics-rail')?.remove()
      document.getElementById('mg-topic-pill')?.remove()
    }
  }
})
