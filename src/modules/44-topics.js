// ── Mire Topics Add-on (Telegram-Topics UX for single-agent domain presets) ──
// Reads topics from plugin.hermes-topics.* when enabled, renders #mg-topics-rail
// cleanly inside the Classic sidebar, and stays 100% toggleable via Appearance -> Topics sidebar.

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

if (typeof TEST !== 'undefined') {
  TEST.topics = { mgSortTopics, mgActiveTopicForSession }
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
    // hermes-topics backend may still be connecting on startup; retry once quickly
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
      // Stale session id — fall through to create a fresh session for this topic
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
  // Never insert inside React's [data-slot="bots-roster"] (reconciliation pushes unknown nodes to the end).
  // Mount right BEFORE [data-slot="bots-roster"] as a stable sibling in the parent flex/scroll column.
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

function mgSyncTopicsRail() {
  if (!mgTopicsEnabled() || !MG_TP_CACHE.available || !MG_TP_CACHE.topics.length) {
    document.getElementById('mg-topics-rail')?.remove()
    return
  }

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

  const curSid = mgCurrentSessionFromState()
  const activeTid = mgActiveTopicForSession(curSid, MG_TP_CACHE.sessions, curSid ? '' : MG_TP_CACHE.armedTopicId)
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
          if (n.nodeType !== 1 || n.id === 'mg-topics-rail') continue
          if (n.matches?.('[data-slot="sidebar"], [data-slot="sidebar-content"], [data-bb-left-zone], [data-slot="bots-roster"]')) {
            schedule()
            return
          }
          if (n.childElementCount > 0 && n.querySelector?.('[data-slot="sidebar-content"], [data-slot="bots-roster"]')) {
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
      document.getElementById('mg-topics-rail')?.remove()
    }
  }
})
