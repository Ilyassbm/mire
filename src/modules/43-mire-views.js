// ── Mire Native Views: Library, Routines, Notifications & Option 2 Sidebar Mini-Icons ──
// Opens dedicated 100% monochrome Mire workspace tabs via `host.openWorkspace(...)`
// while keeping Classic shell's Grok-like Bots sidebar, composer, tab bar, and bot-panel intact.

const MV_ICON_LIBRARY =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/></svg>'
const MV_ICON_ROUTINES =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
const MV_ICON_BELL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>'
const MV_ICON_GEAR =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'

const MV_CRON_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const mvPad2 = n => String(n).padStart(2, '0')

function mvHumanCron(raw) {
  const expr = String(raw || '').trim()
  if (!expr) return ''
  const parts = expr.split(/\s+/)
  if (parts.length !== 5) return expr
  const [min, hour, dom, mon, dow] = parts
  if (dom === '*' && mon === '*') {
    const everyMin = /^\*\/(\d+)$/.exec(min)
    if (everyMin && hour === '*' && dow === '*') return `Every ${everyMin[1]}m`
    const everyHr = /^\*\/(\d+)$/.exec(hour)
    if (everyHr && /^\d+$/.test(min) && dow === '*') return `Every ${everyHr[1]}h`
    if (/^\d+$/.test(min) && /^\d+$/.test(hour)) {
      const hm = `${mvPad2(hour)}:${mvPad2(min)}`
      if (dow === '*') return `Daily · ${hm}`
      if (dow === '1-5') return `Weekdays · ${hm}`
      if (dow === '0,6' || dow === '6,0') return `Weekends · ${hm}`
      if (/^[0-7]$/.test(dow)) return `${MV_CRON_DAYS[Number(dow)]} · ${hm}`
    }
  }
  return expr
}

function mvRelTime(raw, nowMs = Date.now()) {
  if (!raw) return ''
  const ms = typeof raw === 'number' ? (raw > 1e12 ? raw : raw * 1000) : Date.parse(String(raw))
  if (!Number.isFinite(ms)) return ''
  const diff = Math.max(0, Math.floor((nowMs - ms) / 1000))
  if (diff < 60) return 'now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)}d ago`
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

function mvNormKind(item) {
  const rawKind = String(item?.kind || '').toLowerCase()
  const title = String(item?.title || item?.filename || item?.path || '').toLowerCase()
  if (rawKind === 'html' || /\.html?$/.test(title)) return 'html'
  if (rawKind === 'svg' || /\.svg$/.test(title)) return 'svg'
  if (rawKind === 'markdown' || /\.(md|mdx)$/.test(title)) return 'markdown'
  if (rawKind === 'image' || /\.(png|jpe?g|webp|gif)$/.test(title)) return 'image'
  return 'code'
}

function mvFilterRoutines(items, { query = '', profile = 'all', status = 'all' } = {}) {
  const q = String(query || '').trim().toLowerCase()
  return (items || [])
    .filter(item => {
      if (profile !== 'all' && item.profile !== profile) return false
      if (status === 'active' && !item.enabled) return false
      if (status === 'paused' && item.enabled) return false
      if (!q) return true
      const hay = `${item.name || ''} ${item.prompt || ''} ${item.schedule || ''} ${item.profileTitle || ''}`.toLowerCase()
      return hay.includes(q)
    })
    .sort((a, b) => {
      if (Boolean(a.enabled) !== Boolean(b.enabled)) return a.enabled ? -1 : 1
      return String(a.name || '').localeCompare(String(b.name || ''))
    })
}

function mvFilterLibrary(items, { query = '', kind = 'all', profile = 'all' } = {}) {
  const q = String(query || '').trim().toLowerCase()
  const seen = new Set()
  const out = []
  for (const item of items || []) {
    const key = item.id || `${item.sessionId || ''}:${item.title || ''}`
    if (seen.has(key)) continue
    seen.add(key)
    const k = mvNormKind(item)
    if (kind !== 'all' && k !== kind) continue
    if (profile !== 'all' && item.profile !== profile) continue
    if (q) {
      const hay = `${item.title || ''} ${item.snippet || ''} ${item.profileTitle || ''} ${k}`.toLowerCase()
      if (!hay.includes(q)) continue
    }
    out.push({ ...item, normKind: k })
  }
  return out.sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0))
}

function mvSummarizeInbox(items) {
  const list = Array.isArray(items) ? [...items] : []
  list.sort((a, b) => (Number(b.delivered_at) || 0) - (Number(a.delivered_at) || 0))
  const unread = list.filter(item => Boolean(item.unread)).length
  return { total: list.length, unread, items: list }
}

const MV_NOTIF_READ_KEY = 'mire.notif.read.v1'

function mvLoadReadIds() {
  try {
    const raw = window.localStorage?.getItem(MV_NOTIF_READ_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr.slice(-200).map(String) : [])
  } catch {
    return new Set()
  }
}

function mvSaveReadIds(set) {
  try {
    window.localStorage?.setItem(MV_NOTIF_READ_KEY, JSON.stringify([...set].slice(-200)))
  } catch {
    // ignore storage errors
  }
}

function mvToEpochMs(raw) {
  if (!raw) return 0
  if (typeof raw === 'number') return raw > 1e12 ? raw : raw * 1000
  const parsed = Date.parse(String(raw))
  return Number.isFinite(parsed) ? parsed : 0
}

function mvMergeNotifications(items, readIds = new Set()) {
  const seen = new Set()
  const out = []
  for (const raw of items || []) {
    if (!raw) continue
    const key = String(raw.dedupeKey || raw.session_id || raw.id || '')
    if (!key || seen.has(key)) continue
    seen.add(key)
    const ts = mvToEpochMs(raw.delivered_at)
    const isReadLocally = readIds.has(key) || (raw.id && readIds.has(String(raw.id)))
    const unread = raw.kind === 'approval' ? true : Boolean(raw.unread) && !isReadLocally
    out.push({ ...raw, id: String(raw.id || key), dedupeKey: key, delivered_at: ts, unread })
  }
  out.sort((a, b) => {
    const pa = a.kind === 'approval' ? 2 : a.unread ? 1 : 0
    const pb = b.kind === 'approval' ? 2 : b.unread ? 1 : 0
    if (pa !== pb) return pb - pa
    return (b.delivered_at || 0) - (a.delivered_at || 0)
  })
  return {
    items: out,
    total: out.length,
    unread: out.filter(i => i.unread).length
  }
}

// ── Shared live state for sidebar badges (unread notifications + failed routines) ──
const mvBadgeState = { unread: 0, routineAlert: false }
const mvBadgeListeners = new Set()

function mvEmitBadge() {
  for (const fn of mvBadgeListeners) {
    try {
      fn()
    } catch {
      // ignore
    }
  }
}

function mvProfileLook(name) {
  const p = String(name || 'default').trim() || 'default'
  const lk = window.__bloubBots?.getLook?.(p)
  return {
    color: lk?.color || '#d4d4d4',
    title: lk?.title || (p === 'default' ? 'Hermes' : p.charAt(0).toUpperCase() + p.slice(1))
  }
}

function mvReq(method, params = {}, ms = 18000) {
  return sdk.host?.request?.(method, params, ms)
}

function mvSay(message, kind = 'success') {
  try {
    sdk.host?.notify?.({ kind, message })
  } catch {
    // ignore
  }
}

async function mvFetchAllProfiles() {
  try {
    const res = await mvReq('profiles.list', { include_sessions: false }, 12000)
    const list = Array.isArray(res?.profiles) ? res.profiles : []
    if (list.length) {
      return list.map(p => ({
        name: String(p.name || 'default'),
        title: p?.ui_meta?.['hermes-bots']?.title || p.display_name || mvProfileLook(p.name).title,
        color: mvProfileLook(p.name).color
      }))
    }
  } catch {
    // fallback below
  }
  const active = String(sdk.host?.state?.profile?.get?.() || 'default')
  return [{ name: active, ...mvProfileLook(active) }]
}

const mvNotifCache = {
  items: [],
  loadedAt: 0,
  loading: false,
  error: ''
}

function mvCollectLiveApprovals() {
  const out = []
  if (typeof document === 'undefined' || !document.querySelectorAll) return out
  let idx = 0
  for (const card of document.querySelectorAll('[data-slot="tool-approval"], [data-slot="tool-approval-card"]')) {
    if (card.closest('form, [data-slot="room-composer-surface"]')) continue
    if (!card.querySelector('button:not(:disabled)')) continue
    const title = card.querySelector('h1, h2, h3, [data-slot="title"], strong')?.textContent?.trim() || 'Approval needed'
    const thread = card.closest('[data-slot="thread"]')
    const targetAttr = thread?.closest?.('[data-composer-target]')?.getAttribute('data-composer-target') || ''
    const sid = targetAttr.startsWith('tile:') ? targetAttr.slice(5) : ''
    out.push({
      id: `approval:${sid || idx}`,
      dedupeKey: `approval:${sid || idx}`,
      source: 'approval',
      kind: 'approval',
      title,
      preview: 'Waiting on your approval to continue',
      profile: 'default',
      profileTitle: 'Action needed',
      profileColor: '#f5b942',
      delivered_at: Date.now(),
      session_id: sid,
      unread: true,
      running: false,
      focusCard: card
    })
    idx += 1
  }
  return out
}

async function mvFetchAllNotifications(force = false) {
  if (mvNotifCache.loading) return mvNotifCache.items
  if (!force && mvNotifCache.loadedAt && Date.now() - mvNotifCache.loadedAt < 12_000) {
    return mvNotifCache.items
  }
  mvNotifCache.loading = true
  mvNotifCache.error = ''
  try {
    const profiles = await mvFetchAllProfiles()
    const readIds = mvLoadReadIds()
    const collected = [...mvCollectLiveApprovals()]
    let inboxCount = 0
    let hasRoutineError = false
    const recentCutoff = Date.now() - 48 * 3600_000

    await Promise.all(
      profiles.map(async p => {
        // 1. Profile-scoped inbox.list (Hermes v1.0.0)
        try {
          const res = await mvReq('inbox.list', { limit: 40, profile: p.name }, 9000)
          const arr = Array.isArray(res?.items) ? res.items : []
          for (const item of arr) {
            inboxCount += 1
            collected.push({
              id: `inbox:${p.name}:${item.session_id || item.job_id}:${item.delivered_at || 0}`,
              dedupeKey: item.session_id || `inbox:${p.name}:${item.job_id}:${item.delivered_at || 0}`,
              source: 'inbox',
              kind: item.running ? 'running' : 'inbox',
              title: item.job_name || 'Scheduled run',
              preview: item.preview || '',
              profile: p.name,
              profileTitle: p.title,
              profileColor: p.color,
              delivered_at: item.delivered_at,
              session_id: item.session_id || '',
              unread: Boolean(item.unread),
              running: Boolean(item.running)
            })
          }
        } catch {
          // inbox.list optional on older/remote gateways
        }

        // 2. Profile-scoped cron.manage recent runs & failures (always enriches + acts as fallback)
        try {
          const res = await mvReq('cron.manage', { action: 'list', include_disabled: true, profile: p.name }, 9000)
          const jobs = Array.isArray(res?.jobs) ? res.jobs : Array.isArray(res) ? res : []
          for (const j of jobs) {
            const st = String(j.last_status || '').toLowerCase()
            if (st === 'error' || st === 'failed') hasRoutineError = true
            const lastMs = mvToEpochMs(j.last_run_at || j.updated_at)
            if (!lastMs && st !== 'error' && st !== 'failed') continue
            const sid = j.last_session_id || j.session_id || ''
            const key = sid || `cron:${p.name}:${j.job_id || j.name}:${lastMs}`
            collected.push({
              id: key,
              dedupeKey: key,
              source: 'cron',
              kind: st === 'error' || st === 'failed' ? 'error' : 'routine',
              title: j.name || j.job_id || 'Routine run',
              preview: j.last_error || j.prompt_preview || (st ? `Last status: ${st}` : 'Routine finished'),
              profile: p.name,
              profileTitle: p.title,
              profileColor: p.color,
              delivered_at: lastMs || Date.now(),
              session_id: sid,
              unread: (st === 'error' || st === 'failed' || lastMs >= recentCutoff) && !readIds.has(key),
              running: st === 'running'
            })
          }
        } catch {
          // cron.manage optional
        }

        // 2b. Reflex proactive authority-blocked alerts (optional, 48h window)
        try {
          const res = await mvReq('plugin.hermes-reflex.audit.list', { limit: 15, kind: 'blocked', profile: p.name }, 6000)
          const entries = Array.isArray(res?.entries) ? res.entries : []
          for (const a of entries) {
            const ts = mvToEpochMs(a.at)
            if (!ts || ts < recentCutoff) continue
            const key = `reflex:blocked:${p.name}:${a.id || ts}`
            collected.push({
              id: key,
              dedupeKey: key,
              source: 'reflex',
              kind: 'error',
              title: a.summary || 'Proactive action blocked',
              preview: a.detail || 'Blocked by Reflex authority boundary',
              profile: p.name,
              profileTitle: p.title,
              profileColor: p.color,
              delivered_at: ts,
              session_id: '',
              unread: !readIds.has(key),
              running: false
            })
          }
        } catch {
          // hermes-reflex optional
        }
      })
    )

    // 3. Fallback: if inbox.list returned nothing across all bots, also check recent unread/cron sessions
    if (inboxCount === 0) {
      await Promise.all(
        profiles.slice(0, 8).map(async p => {
          try {
            const res = await mvReq('sessions.list', { limit: 8, profile: p.name }, 8000)
            const list = Array.isArray(res?.sessions) ? res.sessions : Array.isArray(res) ? res : []
            for (const s of list) {
              const sid = String(s.session_id || s.id || '').trim()
              if (!sid) continue
              const isCronLike = Boolean(s.cron_job_id || s.job_id || /^cron[:_-]/i.test(String(s.source || s.title || '')))
              const isUnread = Boolean(s.unread || s.has_unread)
              if (!isUnread && !isCronLike) continue
              const ts = mvToEpochMs(s.updated_at || s.last_active || s.created_at)
              collected.push({
                id: `sess:${sid}`,
                dedupeKey: sid,
                source: 'session',
                kind: isCronLike ? 'routine' : 'session',
                title: s.title || 'Bot update',
                preview: s.preview || s.last_message_preview || '',
                profile: p.name,
                profileTitle: p.title,
                profileColor: p.color,
                delivered_at: ts,
                session_id: sid,
                unread: isUnread || (isCronLike && ts >= recentCutoff && !readIds.has(sid)),
                running: Boolean(s.running)
              })
            }
          } catch {
            // sessions.list optional
          }
        })
      )
    }

    const merged = mvMergeNotifications(collected, readIds)
    mvNotifCache.items = merged.items
    mvNotifCache.loadedAt = Date.now()

    let changed = false
    if (merged.unread !== mvBadgeState.unread) {
      mvBadgeState.unread = merged.unread
      changed = true
    }
    if (hasRoutineError !== mvBadgeState.routineAlert) {
      mvBadgeState.routineAlert = hasRoutineError
      changed = true
    }
    if (changed) mvEmitBadge()
    return merged.items
  } catch (e) {
    mvNotifCache.error = String(e?.message || e || '')
    return mvNotifCache.items
  } finally {
    mvNotifCache.loading = false
  }
}

async function mvRefreshBadges() {
  await mvFetchAllNotifications(true)
}

// ── 1. Mire Routines Workspace ──────────────────────────────────────────────
const MV_SCHEDULE_PRESETS = [
  { label: 'Hourly', expr: '0 * * * *' },
  { label: 'Daily 08:00', expr: '0 8 * * *' },
  { label: 'Weekdays 09:00', expr: '0 9 * * 1-5' },
  { label: 'Sunday 10:00', expr: '0 10 * * 0' }
]

function MireRoutinesWorkspace() {
  const [profiles, setProfiles] = useState([])
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [profileFilter, setProfileFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [expandedKey, setExpandedKey] = useState('')
  const [busyKey, setBusyKey] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ profile: 'default', name: '', schedule: '0 8 * * *', prompt: '' })

  const loadAll = async () => {
    setLoading(true)
    setError('')
    try {
      const profs = await mvFetchAllProfiles()
      setProfiles(profs)
      if (profs.length && !profs.some(p => p.name === form.profile)) {
        setForm(f => ({ ...f, profile: profs[0].name }))
      }
      const perProf = await Promise.all(
        profs.map(async p => {
          try {
            const res = await mvReq('cron.manage', { action: 'list', include_disabled: true, profile: p.name }, 14000)
            const arr = Array.isArray(res?.jobs) ? res.jobs : Array.isArray(res) ? res : []
            return arr.map(j => ({
              ...j,
              key: `${p.name}::${j.job_id || j.name}`,
              name: j.name || j.job_id || 'Untitled routine',
              schedule: j.schedule_display || j.schedule || '',
              rawSchedule: j.schedule || '',
              enabled: j.enabled !== false && j.state !== 'paused',
              profile: p.name,
              profileTitle: p.title,
              profileColor: p.color
            }))
          } catch {
            return []
          }
        })
      )
      const flat = perProf.flat()
      setJobs(flat)
      const hasAlert = flat.some(j => String(j.last_status || '').toLowerCase() === 'error')
      if (hasAlert !== mvBadgeState.routineAlert) {
        mvBadgeState.routineAlert = hasAlert
        mvEmitBadge()
      }
    } catch (e) {
      setError(String(e?.message || e || 'Failed to load routines'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  const mutateJob = async (job, action) => {
    setBusyKey(`${job.key}:${action}`)
    try {
      await mvReq('cron.manage', { action, name: job.name, profile: job.profile }, 15000)
      mvSay(
        action === 'run'
          ? `Triggered "${job.name}"`
          : action === 'pause'
            ? `Paused "${job.name}"`
            : action === 'resume'
              ? `Resumed "${job.name}"`
              : `Removed "${job.name}"`
      )
      await loadAll()
    } catch (e) {
      mvSay(String(e?.message || e || 'Action failed'), 'error')
    } finally {
      setBusyKey('')
    }
  }

  const submitCreate = async event => {
    event.preventDefault()
    if (!form.name.trim() || !form.schedule.trim() || !form.prompt.trim()) {
      mvSay('Name, schedule, and prompt are required', 'error')
      return
    }
    setBusyKey('create')
    try {
      await mvReq(
        'cron.manage',
        {
          action: 'add',
          profile: form.profile,
          name: form.name.trim(),
          schedule: form.schedule.trim(),
          prompt: form.prompt.trim()
        },
        15000
      )
      mvSay(`Created "${form.name.trim()}"`)
      setCreating(false)
      setForm(f => ({ ...f, name: '', prompt: '' }))
      await loadAll()
    } catch (e) {
      mvSay(String(e?.message || e || 'Failed to create routine'), 'error')
    } finally {
      setBusyKey('')
    }
  }

  const visible = mvFilterRoutines(jobs, { query, profile: profileFilter, status: statusFilter })
  const activeCount = jobs.filter(j => j.enabled).length
  const pausedCount = jobs.length - activeCount

  return jsxs('section', {
    className: 'mg-view-page',
    children: [
      jsxs('header', {
        className: 'mg-view-head',
        children: [
          jsxs('div', {
            className: 'mg-view-title-wrap',
            children: [
              jsx('h1', { className: 'mg-view-title', children: 'Routines' }),
              jsx('span', { className: 'mg-view-sub', children: `${activeCount} active · ${pausedCount} paused` })
            ]
          }),
          jsxs('div', {
            className: 'mg-view-actions',
            children: [
              jsx('button', {
                type: 'button',
                className: 'mg-vbtn',
                onClick: () => void loadAll(),
                disabled: loading,
                children: loading ? 'Refreshing…' : 'Refresh'
              }),
              jsx('button', {
                type: 'button',
                className: 'mg-vbtn mg-vbtn-primary',
                onClick: () => setCreating(v => !v),
                children: creating ? 'Cancel' : '+ New routine'
              })
            ]
          })
        ]
      }),

      creating
        ? jsxs('form', {
            className: 'mg-view-form',
            onSubmit: submitCreate,
            children: [
              jsxs('div', {
                className: 'mg-view-form-row',
                children: [
                  jsxs('label', {
                    className: 'mg-vfield',
                    children: [
                      jsx('span', { children: 'Bot' }),
                      jsx('select', {
                        value: form.profile,
                        onChange: e => setForm(f => ({ ...f, profile: e.target.value })),
                        children: profiles.map(p => jsx('option', { value: p.name, children: p.title }, p.name))
                      })
                    ]
                  }),
                  jsxs('label', {
                    className: 'mg-vfield mg-vfield-grow',
                    children: [
                      jsx('span', { children: 'Name' }),
                      jsx('input', {
                        type: 'text',
                        placeholder: 'Morning digest…',
                        value: form.name,
                        onChange: e => setForm(f => ({ ...f, name: e.target.value }))
                      })
                    ]
                  }),
                  jsxs('label', {
                    className: 'mg-vfield',
                    children: [
                      jsx('span', { children: 'Schedule (cron)' }),
                      jsx('input', {
                        type: 'text',
                        placeholder: '0 8 * * *',
                        value: form.schedule,
                        onChange: e => setForm(f => ({ ...f, schedule: e.target.value }))
                      })
                    ]
                  })
                ]
              }),
              jsxs('div', {
                className: 'mg-view-presets',
                children: MV_SCHEDULE_PRESETS.map(p =>
                  jsx(
                    'button',
                    {
                      type: 'button',
                      className: 'mg-vchip',
                      'data-mg-on': form.schedule === p.expr ? '1' : '0',
                      onClick: () => setForm(f => ({ ...f, schedule: p.expr })),
                      children: p.label
                    },
                    p.expr
                  )
                )
              }),
              jsxs('label', {
                className: 'mg-vfield',
                children: [
                  jsx('span', { children: 'Prompt' }),
                  jsx('textarea', {
                    rows: 3,
                    placeholder: 'What should this bot run on schedule?',
                    value: form.prompt,
                    onChange: e => setForm(f => ({ ...f, prompt: e.target.value }))
                  })
                ]
              }),
              jsxs('div', {
                className: 'mg-view-form-foot',
                children: [
                  jsx('button', { type: 'button', className: 'mg-vbtn', onClick: () => setCreating(false), children: 'Cancel' }),
                  jsx('button', {
                    type: 'submit',
                    className: 'mg-vbtn mg-vbtn-primary',
                    disabled: busyKey === 'create',
                    children: busyKey === 'create' ? 'Creating…' : 'Create routine'
                  })
                ]
              })
            ]
          })
        : null,

      jsxs('div', {
        className: 'mg-view-bar',
        children: [
          jsx('input', {
            className: 'mg-vsearch',
            type: 'search',
            placeholder: 'Search routines, prompts, schedules…',
            value: query,
            onChange: e => setQuery(e.target.value)
          }),
          jsxs('div', {
            className: 'mg-vchips',
            children: [
              ['all', 'All'],
              ['active', 'Active'],
              ['paused', 'Paused']
            ].map(([id, label]) =>
              jsx(
                'button',
                {
                  type: 'button',
                  className: 'mg-vchip',
                  'data-mg-on': statusFilter === id ? '1' : '0',
                  onClick: () => setStatusFilter(id),
                  children: label
                },
                id
              )
            )
          })
        ]
      }),

      profiles.length > 1
        ? jsxs('div', {
            className: 'mg-vchips mg-vchips-bots',
            children: [
              jsx('button', {
                type: 'button',
                className: 'mg-vchip',
                'data-mg-on': profileFilter === 'all' ? '1' : '0',
                onClick: () => setProfileFilter('all'),
                children: 'All bots'
              }),
              ...profiles.map(p =>
                jsxs(
                  'button',
                  {
                    type: 'button',
                    className: 'mg-vchip',
                    'data-mg-on': profileFilter === p.name ? '1' : '0',
                    onClick: () => setProfileFilter(p.name),
                    children: [
                      jsx('span', { className: 'mg-vdot', style: { background: p.color } }),
                      jsx('span', { children: p.title })
                    ]
                  },
                  p.name
                )
              )
            ]
          })
        : null,

      error ? jsx('div', { className: 'mg-view-empty', children: error }) : null,

      loading && !jobs.length
        ? jsx('div', { className: 'mg-view-empty', children: 'Loading routines…' })
        : !visible.length
          ? jsx('div', {
              className: 'mg-view-empty',
              children: jobs.length ? 'No routines match this filter.' : 'No scheduled routines yet.'
            })
          : jsx('div', {
              className: 'mg-view-list',
              children: visible.map(job => {
                const open = expandedKey === job.key
                const toggleAction = job.enabled ? 'pause' : 'resume'
                const human = mvHumanCron(job.rawSchedule || job.schedule)
                return jsxs(
                  'div',
                  {
                    className: 'mg-vrow-card',
                    'data-mg-off': job.enabled ? '0' : '1',
                    children: [
                      jsxs('div', {
                        className: 'mg-vrow',
                        children: [
                          jsxs('button', {
                            type: 'button',
                            className: 'mg-vrow-main',
                            onClick: () => setExpandedKey(open ? '' : job.key),
                            children: [
                              jsx('span', { className: 'mg-vdot', style: { background: job.profileColor } }),
                              jsxs('span', {
                                className: 'mg-vrow-text',
                                children: [
                                  jsxs('span', {
                                    className: 'mg-vrow-t1',
                                    children: [
                                      jsx('span', { children: job.name }),
                                      jsx('span', { className: 'mg-vtag', children: job.profileTitle })
                                    ]
                                  }),
                                  jsxs('span', {
                                    className: 'mg-vrow-t2',
                                    children: [
                                      jsx('span', { children: human || job.schedule || 'Custom schedule' }),
                                      job.last_status
                                        ? jsx('span', {
                                            className: `mg-vstatus mg-vstatus-${String(job.last_status).toLowerCase()}`,
                                            children: ` · ${job.last_status}`
                                          })
                                        : null
                                    ]
                                  })
                                ]
                              })
                            ]
                          }),
                          jsxs('div', {
                            className: 'mg-vrow-ctrl',
                            children: [
                              jsx('button', {
                                type: 'button',
                                className: 'mg-vbtn mg-vbtn-sm',
                                disabled: Boolean(busyKey),
                                onClick: () => void mutateJob(job, 'run'),
                                children: busyKey === `${job.key}:run` ? 'Running…' : 'Run'
                              }),
                              jsx('button', {
                                type: 'button',
                                role: 'switch',
                                'aria-checked': String(Boolean(job.enabled)),
                                'aria-label': job.enabled ? `Pause ${job.name}` : `Resume ${job.name}`,
                                className: 'mg-vswitch',
                                'data-mg-on': job.enabled ? '1' : '0',
                                disabled: Boolean(busyKey),
                                onClick: () => void mutateJob(job, toggleAction),
                                children: jsx('i', {})
                              })
                            ]
                          })
                        ]
                      }),
                      open
                        ? jsxs('div', {
                            className: 'mg-vrow-detail',
                            children: [
                              job.rawSchedule ? jsx('div', { className: 'mg-vmono', children: job.rawSchedule }) : null,
                              job.prompt ? jsx('p', { className: 'mg-vprompt', children: job.prompt }) : null,
                              jsxs('div', {
                                className: 'mg-vdetail-foot',
                                children: [
                                  jsx('button', {
                                    type: 'button',
                                    className: 'mg-vbtn mg-vbtn-sm mg-vbtn-danger',
                                    disabled: Boolean(busyKey),
                                    onClick: () => void mutateJob(job, 'remove'),
                                    children: 'Delete'
                                  })
                                ]
                              })
                            ]
                          })
                        : null
                    ]
                  },
                  job.key
                )
              })
            })
    ]
  })
}

// ── 2. Mire Library Workspace ───────────────────────────────────────────────
function MireLibraryWorkspace() {
  const [registrySnap, setRegistrySnap] = useState(() => sdk.$artifactRegistry?.get?.() || {})
  const [sessionItems, setSessionItems] = useState([])
  const [profiles, setProfiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState('all')
  const [profileFilter, setProfileFilter] = useState('all')

  useEffect(() => {
    if (!sdk.$artifactRegistry?.listen) return
    return sdk.$artifactRegistry.listen(val => setRegistrySnap(val || {}))
  }, [])

  const loadSessions = async () => {
    setLoading(true)
    try {
      const profs = await mvFetchAllProfiles()
      setProfiles(profs)
      const res = await mvReq('sessions.list', { limit: 60 }, 12000)
      const list = Array.isArray(res?.sessions) ? res.sessions : []
      const found = []
      for (const s of list) {
        const prof = s.profile || 'default'
        const lk = mvProfileLook(prof)
        const arts = Array.isArray(s.artifacts) ? s.artifacts : []
        for (const a of arts) {
          found.push({
            id: a.id || `${s.id}:${a.title || a.path || found.length}`,
            title: a.title || a.filename || a.path || 'Artifact',
            kind: a.kind || '',
            snippet: String(a.content || a.summary || a.path || '').slice(0, 180),
            timestamp: a.timestamp || s.last_active || s.updated_at || 0,
            sessionId: s.id,
            profile: prof,
            profileTitle: lk.title,
            profileColor: lk.color,
            raw: a
          })
        }
      }
      setSessionItems(found)
    } catch {
      // keep live registry items even if sessions.list omits artifacts
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadSessions()
  }, [])

  const registryItems = Object.values(registrySnap || {}).map(rec => {
    const prof = rec?.profile || String(sdk.host?.state?.profile?.get?.() || 'default')
    const lk = mvProfileLook(prof)
    const latest = Array.isArray(rec?.versions) && rec.versions.length ? rec.versions[rec.versions.length - 1] : rec
    return {
      id: rec.id,
      title: rec.title || rec.filename || rec.id || 'Artifact',
      kind: rec.kind || '',
      snippet: String(latest?.content || rec.content || '').replace(/\s+/g, ' ').trim().slice(0, 180),
      timestamp: rec.timestamp || rec.updatedAt || Date.now(),
      sessionId: rec.sessionId || '',
      profile: prof,
      profileTitle: lk.title,
      profileColor: lk.color,
      record: rec
    }
  })

  const allItems = [...registryItems, ...sessionItems]
  const visible = mvFilterLibrary(allItems, { query, kind: kindFilter, profile: profileFilter })

  const openItemPreview = item => {
    if (item.record && typeof sdk.openPreview === 'function' && typeof sdk.artifactPreviewTarget === 'function') {
      try {
        sdk.openPreview(sdk.artifactPreviewTarget(item.record))
        return
      } catch {
        // fallback to session
      }
    }
    if (item.sessionId && typeof sdk.host?.openSession === 'function') {
      sdk.host.openSession(item.sessionId)
    }
  }

  return jsxs('section', {
    className: 'mg-view-page',
    children: [
      jsxs('header', {
        className: 'mg-view-head',
        children: [
          jsxs('div', {
            className: 'mg-view-title-wrap',
            children: [
              jsx('h1', { className: 'mg-view-title', children: 'Library' }),
              jsx('span', { className: 'mg-view-sub', children: `${visible.length} item${visible.length === 1 ? '' : 's'}` })
            ]
          }),
          jsxs('div', {
            className: 'mg-view-actions',
            children: [
              jsx('button', {
                type: 'button',
                className: 'mg-vbtn',
                onClick: () => sdk.host?.navigate?.('/artifacts'),
                children: 'Classic index'
              }),
              jsx('button', {
                type: 'button',
                className: 'mg-vbtn',
                onClick: () => void loadSessions(),
                disabled: loading,
                children: loading ? 'Scanning…' : 'Refresh'
              })
            ]
          })
        ]
      }),

      jsxs('div', {
        className: 'mg-view-bar',
        children: [
          jsx('input', {
            className: 'mg-vsearch',
            type: 'search',
            placeholder: 'Search artifacts, HTML, markdown, code…',
            value: query,
            onChange: e => setQuery(e.target.value)
          }),
          jsxs('div', {
            className: 'mg-vchips',
            children: [
              ['all', 'All'],
              ['html', 'HTML'],
              ['markdown', 'Markdown'],
              ['code', 'Code'],
              ['svg', 'SVG']
            ].map(([id, label]) =>
              jsx(
                'button',
                {
                  type: 'button',
                  className: 'mg-vchip',
                  'data-mg-on': kindFilter === id ? '1' : '0',
                  onClick: () => setKindFilter(id),
                  children: label
                },
                id
              )
            )
          })
        ]
      }),

      profiles.length > 1
        ? jsxs('div', {
            className: 'mg-vchips mg-vchips-bots',
            children: [
              jsx('button', {
                type: 'button',
                className: 'mg-vchip',
                'data-mg-on': profileFilter === 'all' ? '1' : '0',
                onClick: () => setProfileFilter('all'),
                children: 'All bots'
              }),
              ...profiles.map(p =>
                jsxs(
                  'button',
                  {
                    type: 'button',
                    className: 'mg-vchip',
                    'data-mg-on': profileFilter === p.name ? '1' : '0',
                    onClick: () => setProfileFilter(p.name),
                    children: [
                      jsx('span', { className: 'mg-vdot', style: { background: p.color } }),
                      jsx('span', { children: p.title })
                    ]
                  },
                  p.name
                )
              )
            ]
          })
        : null,

      !visible.length
        ? jsxs('div', {
            className: 'mg-view-empty',
            children: [
              jsx('div', {
                children: allItems.length
                  ? 'No artifacts match this filter.'
                  : 'Artifacts generated in this session appear here live. Use “Classic index” to browse older session files.'
              }),
              !allItems.length
                ? jsx('button', {
                    type: 'button',
                    className: 'mg-vbtn',
                    style: { marginTop: '10px' },
                    onClick: () => sdk.host?.navigate?.('/artifacts'),
                    children: 'Open full artifacts index'
                  })
                : null
            ]
          })
        : jsx('div', {
            className: 'mg-lib-grid',
            children: visible.map(item =>
              jsxs(
                'article',
                {
                  className: 'mg-lib-card',
                  children: [
                    jsxs('div', {
                      className: 'mg-lib-card-head',
                      children: [
                        jsx('span', { className: 'mg-vtag', children: item.normKind.toUpperCase() }),
                        jsx('span', { className: 'mg-lib-when', children: mvRelTime(item.timestamp) })
                      ]
                    }),
                    jsx('h2', { className: 'mg-lib-title', title: item.title, children: item.title }),
                    item.snippet ? jsx('p', { className: 'mg-lib-snip', children: item.snippet }) : null,
                    jsxs('div', {
                      className: 'mg-lib-foot',
                      children: [
                        jsxs('span', {
                          className: 'mg-lib-bot',
                          children: [
                            jsx('span', { className: 'mg-vdot', style: { background: item.profileColor } }),
                            jsx('span', { children: item.profileTitle })
                          ]
                        }),
                        jsxs('div', {
                          className: 'mg-lib-btns',
                          children: [
                            item.sessionId
                              ? jsx('button', {
                                  type: 'button',
                                  className: 'mg-vbtn mg-vbtn-sm',
                                  onClick: () => sdk.host?.openSession?.(item.sessionId),
                                  children: 'Chat'
                                })
                              : null,
                            jsx('button', {
                              type: 'button',
                              className: 'mg-vbtn mg-vbtn-sm mg-vbtn-primary',
                              onClick: () => openItemPreview(item),
                              children: 'Preview'
                            })
                          ]
                        })
                      ]
                    })
                  ]
                },
                item.id
              )
            )
          })
    ]
  })
}

// ── 3. Mire Notifications Workspace ─────────────────────────────────────────
function MireNotificationsWorkspace() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState(false)

  const loadInbox = async () => {
    setLoading(true)
    try {
      const res = await mvReq('inbox.list', { limit: 100 }, 12000)
      const list = Array.isArray(res?.items) ? res.items : []
      const summary = mvSummarizeInbox(list)
      setItems(summary.items)
      mvBadgeState.unread = Number(res?.unread_count ?? summary.unread) || 0
      mvEmitBadge()
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadInbox()
  }, [])

  const openNotification = async item => {
    if (item.unread && item.session_id) {
      try {
        await mvReq('inbox.read', { session_id: item.session_id, unread: false }, 8000)
        setItems(prev => prev.map(x => (x.session_id === item.session_id ? { ...x, unread: false } : x)))
        mvBadgeState.unread = Math.max(0, mvBadgeState.unread - 1)
        mvEmitBadge()
      } catch {
        // non-fatal
      }
    }
    if (item.session_id) {
      sdk.host?.openSession?.(item.session_id)
    }
  }

  const markAllRead = async () => {
    const unreadItems = items.filter(i => i.unread && i.session_id)
    if (!unreadItems.length) return
    setBusy(true)
    try {
      await Promise.all(
        unreadItems.map(i => mvReq('inbox.read', { session_id: i.session_id, unread: false }, 8000).catch(() => null))
      )
      setItems(prev => prev.map(i => ({ ...i, unread: false })))
      mvBadgeState.unread = 0
      mvEmitBadge()
      mvSay('All notifications marked as read')
    } finally {
      setBusy(false)
    }
  }

  const summary = mvSummarizeInbox(items)
  const visible = filter === 'unread' ? summary.items.filter(i => i.unread) : summary.items

  return jsxs('section', {
    className: 'mg-view-page',
    children: [
      jsxs('header', {
        className: 'mg-view-head',
        children: [
          jsxs('div', {
            className: 'mg-view-title-wrap',
            children: [
              jsx('h1', { className: 'mg-view-title', children: 'Notifications' }),
              jsx('span', { className: 'mg-view-sub', children: `${summary.unread} unread · ${summary.total} total` })
            ]
          }),
          jsxs('div', {
            className: 'mg-view-actions',
            children: [
              summary.unread > 0
                ? jsx('button', {
                    type: 'button',
                    className: 'mg-vbtn',
                    disabled: busy,
                    onClick: () => void markAllRead(),
                    children: 'Mark all read'
                  })
                : null,
              jsx('button', {
                type: 'button',
                className: 'mg-vbtn',
                onClick: () => void loadInbox(),
                disabled: loading,
                children: loading ? 'Refreshing…' : 'Refresh'
              })
            ]
          })
        ]
      }),

      jsxs('div', {
        className: 'mg-vchips',
        style: { marginBottom: '12px' },
        children: [
          ['all', `All (${summary.total})`],
          ['unread', `Unread (${summary.unread})`]
        ].map(([id, label]) =>
          jsx(
            'button',
            {
              type: 'button',
              className: 'mg-vchip',
              'data-mg-on': filter === id ? '1' : '0',
              onClick: () => setFilter(id),
              children: label
            },
            id
          )
        )
      }),

      loading && !items.length
        ? jsx('div', { className: 'mg-view-empty', children: 'Loading notifications…' })
        : !visible.length
          ? jsx('div', {
              className: 'mg-view-empty',
              children: filter === 'unread' ? 'All caught up.' : 'Completed routine runs and alerts appear here.'
            })
          : jsx('div', {
              className: 'mg-view-list',
              children: visible.map(item =>
                jsxs(
                  'button',
                  {
                    type: 'button',
                    className: 'mg-vrow-card mg-notif-row',
                    'data-mg-unread': item.unread ? '1' : '0',
                    onClick: () => void openNotification(item),
                    children: [
                      jsx('span', { className: 'mg-notif-dot' }),
                      jsxs('span', {
                        className: 'mg-vrow-text',
                        children: [
                          jsxs('span', {
                            className: 'mg-vrow-t1',
                            children: [
                              jsx('span', { children: item.job_name || 'Scheduled run' }),
                              item.running ? jsx('span', { className: 'mg-vtag', children: 'Running' }) : null
                            ]
                          }),
                          item.preview ? jsx('span', { className: 'mg-vrow-t2', children: item.preview }) : null
                        ]
                      }),
                      jsx('span', { className: 'mg-lib-when', children: mvRelTime(item.delivered_at) })
                    ]
                  },
                  item.session_id || `${item.job_id}:${item.delivered_at}`
                )
              )
            })
    ]
  })
}

const MV_ICON_BACK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>'

const MV_ROUTE_LABELS = {
  '/artifacts': 'Library',
  '/cron': 'Routines',
  '/inbox': 'Notifications',
  '/settings': 'Settings',
  '/capabilities': 'Connectors',
  '/command-center': 'Command Center',
  '/agents': 'Agents',
  '/messaging': 'Messaging',
  '/connections': 'Connections',
  '/webhooks': 'Webhooks',
  '/profiles': 'Profiles'
}

function mvCurrentRoute() {
  const hash = String(window.location?.hash || '')
  const raw = hash.startsWith('#/') ? hash.slice(1) : String(window.location?.pathname || '/')
  const clean = raw.split('?')[0].replace(/\/+$/, '') || '/'
  return clean
}

function mvRoutePageLabel(route = mvCurrentRoute()) {
  for (const [prefix, label] of Object.entries(MV_ROUTE_LABELS)) {
    if (route === prefix || route.startsWith(`${prefix}/`)) return label
  }
  return ''
}

let mvLastChatRoute = ''
let mvLastSessionId = ''

function mvTrackChatLocation() {
  const route = mvCurrentRoute()
  const sid = String(sdk.host?.state?.focusedStoredSessionId?.get?.() || '').trim()
  if (sid) mvLastSessionId = sid
  if (!mvRoutePageLabel(route)) {
    mvLastChatRoute = route || '/'
  }
}

function mvResolveReturnRoute(lastRoute, lastSessionId, liveSessionId) {
  const route = String(lastRoute || '').trim()
  if (route && route !== '/' && !mvRoutePageLabel(route)) {
    return route
  }
  const sid = String(liveSessionId || lastSessionId || '').trim()
  if (sid) {
    return `/${encodeURIComponent(sid)}`
  }
  return '/'
}

function mvReturnToChats() {
  const liveSid = String(sdk.host?.state?.focusedStoredSessionId?.get?.() || '').trim()
  const target = mvResolveReturnRoute(mvLastChatRoute, mvLastSessionId, liveSid)
  if (typeof sdk.host?.navigate === 'function') {
    sdk.host.navigate(target)
  } else {
    window.location.hash = `#${target}`
  }
  window.setTimeout(() => syncOptionBChrome(), 40)
}

function mvFocusNonMireTab() {
  const tabs = document.querySelectorAll('[data-zone-tabstrip] [data-tree-tab]')
  for (const tab of tabs) {
    const tid = tab.getAttribute('data-tree-tab') || ''
    if (!tid.includes(`:${ID}:`) && !tid.includes(':routines') && !tid.includes(':notifications')) {
      tab.click()
      return true
    }
  }
  return false
}

// ── Workspace & route openers ───────────────────────────────────────────────
function mvOpenWorkspace(id, title, renderFn, fallbackRoute) {
  mvTrackChatLocation()
  if (mvActiveViewId() === id && !mvRoutePageLabel()) {
    if (mvFocusNonMireTab()) {
      window.setTimeout(() => syncOptionBChrome(), 50)
      return
    }
  }
  if (mvRoutePageLabel()) {
    mvReturnToChats()
  }
  if (typeof sdk.host?.openWorkspace === 'function') {
    try {
      sdk.host.openWorkspace(`${ID}:${id}`, {
        title,
        render: renderFn
      })
      window.setTimeout(() => syncOptionBChrome(), 50)
      return
    } catch {
      // fallback to route
    }
  }
  if (fallbackRoute) {
    sdk.host?.navigate?.(fallbackRoute)
    window.setTimeout(() => syncOptionBChrome(), 40)
  }
}

// Library opens Hermes' full indexed /artifacts gallery directly (toggle back to Chats on repeat click)
const mvOpenLibrary = () => {
  if (mvCurrentRoute().startsWith('/artifacts')) {
    mvReturnToChats()
    return
  }
  mvTrackChatLocation()
  sdk.host?.navigate?.('/artifacts')
  window.setTimeout(() => syncOptionBChrome(), 40)
}

const mvOpenRoutines = () => mvOpenWorkspace('routines', 'Routines', () => jsx(MireRoutinesWorkspace, {}), '/cron')
const mvOpenNotifications = () => mvToggleNotifPopover(true)

const mvOpenSettings = () => {
  if (mvCurrentRoute().startsWith('/settings')) {
    mvReturnToChats()
    return
  }
  mvTrackChatLocation()
  if (typeof sdk.host?.navigate === 'function') {
    sdk.host.navigate('/settings')
  } else {
    sdk.host?.runAction?.('view.openSettings')
  }
  window.setTimeout(() => syncOptionBChrome(), 40)
}

function mvNavigatePage(route) {
  if (mvCurrentRoute() === route.split('?')[0]) {
    mvReturnToChats()
    return
  }
  mvTrackChatLocation()
  if (typeof sdk.host?.navigate === 'function') {
    sdk.host.navigate(route)
  } else {
    window.location.hash = `#${route}`
  }
  window.setTimeout(() => syncOptionBChrome(), 40)
}

function mvOpenUpdates() {
  mvTrackChatLocation()
  try {
    window.hermesDesktop?.updates?.check?.()
  } catch {
    // ignore if unavailable
  }
  const route = '/settings?tab=about&page=updates'
  if (typeof sdk.host?.navigate === 'function') {
    sdk.host.navigate(route)
  } else {
    window.location.hash = `#${route}`
  }
  window.setTimeout(() => syncOptionBChrome(), 40)
}

function mvOpenMireSettings() {
  mvTrackChatLocation()
  const href = typeof sdk.pluginSettingsHref === 'function' ? sdk.pluginSettingsHref(ID) : '/settings?tab=plugins'
  if (typeof sdk.host?.navigate === 'function') {
    sdk.host.navigate(href)
  } else {
    window.location.hash = `#${href}`
  }
  window.setTimeout(() => syncOptionBChrome(), 40)
}

function mvSafeConfig() {
  try {
    return typeof getConfig === 'function' ? getConfig() || {} : {}
  } catch {
    return {}
  }
}

function mvApplyConfig(patch) {
  try {
    if (typeof setConfig === 'function') setConfig(patch)
  } catch {
    // ignore
  }
}

function mvUserIdentity(cfg = mvSafeConfig()) {
  const name = String(cfg?.name || '').trim() || 'You'
  const avatar = typeof cfg?.avatar === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(cfg.avatar) ? cfg.avatar : ''
  const initial = Array.from(name)[0]?.toLocaleUpperCase() || 'Y'
  return { name, avatar, initial }
}

const MV_ICON_CHEV_DOWN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
const MV_ICON_CHEV_RIGHT =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>'
const MV_ICON_WORKSPACE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 4.5h5.5v5.5H4.5zM14 4.5h5.5v5.5H14zM4.5 14h5.5v5.5H4.5zM16.75 14v5.5M14 16.75h5.5"/></svg>'
const MV_ICON_GLOBE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18"/></svg>'
const MV_ICON_SUN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
const MV_ICON_UPDATE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m16 12-4-4-4 4"/><path d="M12 16V8"/></svg>'
const MV_ICON_HELP =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
const MV_ICON_REFLEX =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>'
const MV_ICON_TOPICS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/></svg>'

function mvOpenReflex() {
  if (mvRoutePageLabel()) {
    mvReturnToChats()
  }
  window.dispatchEvent(new CustomEvent('hermes-reflex:open'))
}

function mvOpenTopics() {
  if (mvRoutePageLabel()) {
    mvReturnToChats()
  }
  window.dispatchEvent(new CustomEvent('hermes-topics:open'))
}

// ── Account Pill Upward Popover Menu with Submenus (#mg-acct-menu) ──────────
let mvAcctMenuEl = null
let mvAcctCleanup = null

function mvCloseAcctMenu() {
  mvAcctCleanup?.()
  mvAcctCleanup = null
  mvAcctMenuEl?.remove()
  mvAcctMenuEl = null
  const pill = document.getElementById('mg-acct-pill')
  if (pill) {
    pill.dataset.mgOpen = '0'
    pill.setAttribute('aria-expanded', 'false')
  }
}

function mvMakeMenuBtn(label, { icon = '', kbd = '', onClick } = {}) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'mg-am-item'
  if (icon) {
    const ic = document.createElement('span')
    ic.className = 'mg-am-ic'
    ic.innerHTML = icon
    btn.appendChild(ic)
  }
  const tx = document.createElement('span')
  tx.className = 'mg-am-lbl'
  tx.textContent = label
  btn.appendChild(tx)
  if (kbd) {
    const k = document.createElement('span')
    k.className = 'mg-am-kbd'
    k.textContent = kbd
    btn.appendChild(k)
  }
  btn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    onClick?.()
  }
  return btn
}

function mvBuildAppearanceSubmenu() {
  const panel = document.createElement('div')
  panel.className = 'mg-am-sub mg-am-ap'

  const renderPanel = () => {
    const cfg = mvSafeConfig()
    const theme = cfg.theme === 'light' || cfg.theme === 'system' ? cfg.theme : 'dark'
    const density = cfg.density === 'compact' ? 'compact' : 'comfortable'
    const chatStyle = cfg.chatStyle === 'editorial' ? 'editorial' : 'bubbles'
    const measure = cfg.measure === 'narrow' || cfg.measure === 'wide' ? cfg.measure : 'normal'
    const thinking = cfg.thinking === 'line' ? 'line' : 'live'
    const toolsOn = cfg.tools !== 'hidden'
    const accentOn = cfg.botAccent !== 'off'
    const topicsOn = cfg.topicsBar !== 'off'
    const motionOn = cfg.motion !== 'off'

    panel.replaceChildren()

    const addSeg = (label, options, current, onPick) => {
      const row = document.createElement('div')
      row.className = 'mg-am-ctrl'
      const lbl = document.createElement('span')
      lbl.className = 'mg-am-clbl'
      lbl.textContent = label
      const seg = document.createElement('div')
      seg.className = 'mg-am-seg'
      for (const [val, text] of options) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'mg-am-sbtn'
        b.dataset.mgOn = current === val ? '1' : '0'
        b.textContent = text
        b.onclick = e => {
          e.preventDefault()
          e.stopPropagation()
          onPick(val)
          renderPanel()
        }
        seg.appendChild(b)
      }
      row.append(lbl, seg)
      panel.appendChild(row)
    }

    const addSwitch = (label, checked, onToggle) => {
      const row = document.createElement('button')
      row.type = 'button'
      row.className = 'mg-am-trow'
      const lbl = document.createElement('span')
      lbl.className = 'mg-am-clbl'
      lbl.textContent = label
      const sw = document.createElement('span')
      sw.className = 'mg-am-sw'
      sw.dataset.mgOn = checked ? '1' : '0'
      sw.appendChild(document.createElement('i'))
      row.append(lbl, sw)
      row.onclick = e => {
        e.preventDefault()
        e.stopPropagation()
        onToggle(!checked)
        renderPanel()
      }
      panel.appendChild(row)
    }

    addSeg('Theme', [['dark', 'Dark'], ['light', 'Light'], ['system', 'Auto']], theme, v => mvApplyConfig({ theme: v }))
    addSeg('Density', [['comfortable', 'Comfy'], ['compact', 'Compact']], density, v => mvApplyConfig({ density: v }))
    addSeg('Chat style', [['bubbles', 'Bubbles'], ['editorial', 'Editorial']], chatStyle, v => mvApplyConfig({ chatStyle: v }))
    addSeg('Width', [['narrow', 'S'], ['normal', 'M'], ['wide', 'L']], measure, v => mvApplyConfig({ measure: v }))
    addSeg('Thinking', [['live', 'Live'], ['line', 'Hidden']], thinking, v => mvApplyConfig({ thinking: v }))

    const sep1 = document.createElement('div')
    sep1.className = 'mg-am-sep'
    panel.appendChild(sep1)

    addSwitch('Show tool calls', toolsOn, v => mvApplyConfig({ tools: v ? 'shown' : 'hidden' }))
    addSwitch('Bot colour accent', accentOn, v => mvApplyConfig({ botAccent: v ? 'on' : 'off' }))
    addSwitch('Topics sidebar', topicsOn, v => mvApplyConfig({ topicsBar: v ? 'on' : 'off' }))
    addSwitch('Animations', motionOn, v => mvApplyConfig({ motion: v ? 'on' : 'off' }))

    const sep2 = document.createElement('div')
    sep2.className = 'mg-am-sep'
    panel.appendChild(sep2)

    panel.appendChild(
      mvMakeMenuBtn('All Mire settings →', {
        onClick: () => {
          mvCloseAcctMenu()
          mvOpenMireSettings()
        }
      })
    )
  }

  renderPanel()
  return { panel, renderPanel }
}

function mvOpenAcctMenu(pillEl) {
  const pill = pillEl || document.getElementById('mg-acct-pill')
  if (!pill) return
  if (mvAcctMenuEl && mvAcctMenuEl.isConnected) {
    mvCloseAcctMenu()
    return
  }
  mvCloseNotifPopover()

  const menu = document.createElement('div')
  menu.id = 'mg-acct-menu'
  menu.setAttribute('role', 'menu')
  menu.setAttribute('aria-label', 'Account and navigation')

  const subWraps = []
  const activateSub = activeWrap => {
    for (const w of subWraps) {
      const on = w === activeWrap
      w.dataset.mgSubOpen = on ? '1' : '0'
      if (on) {
        const sub = w.querySelector(':scope > .mg-am-sub')
        if (sub) {
          sub.style.top = ''
          sub.style.bottom = '-6px'
          const r = sub.getBoundingClientRect()
          if (r.top < 10) {
            sub.style.bottom = ''
            sub.style.top = `${Math.round(10 - w.getBoundingClientRect().top)}px`
          }
        }
      }
    }
  }

  const addSubmenu = (label, icon, subEl) => {
    const wrap = document.createElement('div')
    wrap.className = 'mg-am-sub-wrap'
    wrap.dataset.mgSubOpen = '0'
    const trig = document.createElement('button')
    trig.type = 'button'
    trig.className = 'mg-am-item'
    trig.innerHTML = `<span class="mg-am-ic">${icon}</span><span class="mg-am-lbl">${label}</span><span class="mg-am-arr">${MV_ICON_CHEV_RIGHT}</span>`
    trig.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      activateSub(wrap.dataset.mgSubOpen === '1' ? null : wrap)
    }
    wrap.addEventListener('mouseenter', () => activateSub(wrap))
    wrap.append(trig, subEl)
    subWraps.push(wrap)
    menu.appendChild(wrap)
  }

  const clearHoverSub = el => {
    el.addEventListener('mouseenter', () => activateSub(null))
    return el
  }

  // Row 1: Settings
  menu.appendChild(
    clearHoverSub(
      mvMakeMenuBtn('Settings', {
        icon: MV_ICON_GEAR,
        kbd: '⌘,',
        onClick: () => {
          mvCloseAcctMenu()
          mvOpenSettings()
        }
      })
    )
  )

  // Row 2: Workspace ›
  const wsSub = document.createElement('div')
  wsSub.className = 'mg-am-sub'
  wsSub.append(
    mvMakeMenuBtn('Topics', { icon: MV_ICON_TOPICS, onClick: () => { mvCloseAcctMenu(); mvOpenTopics() } }),
    mvMakeMenuBtn('Reflex', { icon: MV_ICON_REFLEX, kbd: '⌥⇧X', onClick: () => { mvCloseAcctMenu(); mvOpenReflex() } }),
    mvMakeMenuBtn('Library', { icon: MV_ICON_LIBRARY, kbd: '⌥⇧L', onClick: () => { mvCloseAcctMenu(); mvOpenLibrary() } }),
    mvMakeMenuBtn('Connectors & Skills', { icon: MV_ICON_WORKSPACE, onClick: () => { mvCloseAcctMenu(); mvNavigatePage('/capabilities?tab=connectors') } }),
    mvMakeMenuBtn('Command Center', { onClick: () => { mvCloseAcctMenu(); mvNavigatePage('/command-center') } }),
    mvMakeMenuBtn('Agents & Profiles', { onClick: () => { mvCloseAcctMenu(); mvNavigatePage('/agents') } })
  )
  addSubmenu('Workspace', MV_ICON_WORKSPACE, wsSub)

  // Row 3: Network & Channels ›
  const netSub = document.createElement('div')
  netSub.className = 'mg-am-sub'
  netSub.append(
    mvMakeMenuBtn('Messaging', { onClick: () => { mvCloseAcctMenu(); mvNavigatePage('/messaging') } }),
    mvMakeMenuBtn('Connections', { onClick: () => { mvCloseAcctMenu(); mvNavigatePage('/connections') } }),
    mvMakeMenuBtn('Webhooks', { onClick: () => { mvCloseAcctMenu(); mvNavigatePage('/webhooks') } })
  )
  addSubmenu('Network & Channels', MV_ICON_GLOBE, netSub)

  // Row 4: Appearance › (rich Mire plugin settings)
  const { panel: apSub } = mvBuildAppearanceSubmenu()
  addSubmenu('Appearance', MV_ICON_SUN, apSub)

  const sep = document.createElement('div')
  sep.className = 'mg-am-sep'
  menu.appendChild(sep)

  // Row 5: Check for updates (replaces Export chat)
  menu.appendChild(
    clearHoverSub(
      mvMakeMenuBtn('Check for updates', {
        icon: MV_ICON_UPDATE,
        onClick: () => {
          mvCloseAcctMenu()
          mvOpenUpdates()
        }
      })
    )
  )

  // Row 6: Shortcuts & What's new
  menu.appendChild(
    clearHoverSub(
      mvMakeMenuBtn("Shortcuts & What's new", {
        icon: MV_ICON_HELP,
        onClick: () => {
          mvCloseAcctMenu()
          window.dispatchEvent(new CustomEvent('mire:open-whats-new'))
        }
      })
    )
  )

  document.body.appendChild(menu)
  mvAcctMenuEl = menu
  pill.dataset.mgOpen = '1'
  pill.setAttribute('aria-expanded', 'true')

  const pr = pill.getBoundingClientRect()
  const foot = pill.closest('#mf-footer')
  const fr = foot ? foot.getBoundingClientRect() : pr
  const w = Math.max(220, Math.min(254, Math.round(fr.width - 20)))
  menu.style.width = `${w}px`
  menu.style.left = `${Math.max(8, Math.round(fr.left + 10))}px`
  menu.style.bottom = `${Math.max(12, Math.round(window.innerHeight - fr.top + 6))}px`

  const onDown = e => {
    if (menu.contains(e.target) || pill.contains(e.target)) return
    mvCloseAcctMenu()
  }
  const onKey = e => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      mvCloseAcctMenu()
    }
  }
  window.addEventListener('pointerdown', onDown, true)
  window.addEventListener('keydown', onKey, true)
  mvAcctCleanup = () => {
    window.removeEventListener('pointerdown', onDown, true)
    window.removeEventListener('keydown', onKey, true)
  }
}

// ── Notifications Hover / Click Popover (#mg-notif-pop) ─────────────────────
let mvNotifPopEl = null
let mvNotifPinned = false
let mvNotifFilter = 'all' // 'all' | 'unread'
let mvNotifHoverOpenT = 0
let mvNotifHoverCloseT = 0
let mvNotifOutsideCleanup = null

function mvClearNotifTimers() {
  if (mvNotifHoverOpenT) { window.clearTimeout(mvNotifHoverOpenT); mvNotifHoverOpenT = 0 }
  if (mvNotifHoverCloseT) { window.clearTimeout(mvNotifHoverCloseT); mvNotifHoverCloseT = 0 }
}

function mvCloseNotifPopover() {
  mvClearNotifTimers()
  mvNotifPinned = false
  mvNotifOutsideCleanup?.()
  mvNotifOutsideCleanup = null
  mvNotifPopEl?.remove()
  mvNotifPopEl = null
  const bell = document.querySelector('#mg-top-views [data-mg-view-btn="notifications"]')
  if (bell) bell.dataset.mgOn = '0'
}

function mvScheduleNotifClose() {
  if (mvNotifPinned) return
  if (mvNotifHoverCloseT) window.clearTimeout(mvNotifHoverCloseT)
  mvNotifHoverCloseT = window.setTimeout(() => {
    mvNotifHoverCloseT = 0
    if (!mvNotifPinned) mvCloseNotifPopover()
  }, 240)
}

async function mvMarkNotifRead(item) {
  const readIds = mvLoadReadIds()
  readIds.add(item.dedupeKey || item.id)
  mvSaveReadIds(readIds)
  if (item.source === 'inbox' && item.session_id) {
    try {
      await mvReq('inbox.read', { session_id: item.session_id, unread: false, profile: item.profile }, 8000)
    } catch {
      // ignore
    }
  }
  mvNotifCache.items = mvNotifCache.items.map(x =>
    x.dedupeKey === item.dedupeKey ? { ...x, unread: false } : x
  )
  const unread = mvNotifCache.items.filter(x => x.unread).length
  if (unread !== mvBadgeState.unread) {
    mvBadgeState.unread = unread
    mvEmitBadge()
  }
}

async function mvMarkAllNotifsRead() {
  const readIds = mvLoadReadIds()
  const inboxUnread = []
  for (const item of mvNotifCache.items) {
    if (item.kind !== 'approval') {
      readIds.add(item.dedupeKey || item.id)
      if (item.source === 'inbox' && item.unread && item.session_id) {
        inboxUnread.push(item)
      }
    }
  }
  mvSaveReadIds(readIds)
  if (inboxUnread.length) {
    await Promise.allSettled(
      inboxUnread.map(it => mvReq('inbox.read', { session_id: it.session_id, unread: false, profile: it.profile }, 8000))
    )
  }
  mvNotifCache.items = mvNotifCache.items.map(x => (x.kind === 'approval' ? x : { ...x, unread: false }))
  mvBadgeState.unread = mvNotifCache.items.filter(x => x.unread).length
  mvEmitBadge()
  mvRenderNotifPopoverBody()
}

function mvActivateNotifItem(item) {
  mvCloseNotifPopover()
  if (item.kind === 'approval' && item.focusCard?.isConnected) {
    if (mvRoutePageLabel()) mvReturnToChats()
    try {
      item.focusCard.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } catch {}
    return
  }
  if (item.source === 'reflex') {
    if (item.unread) void mvMarkNotifRead(item)
    window.dispatchEvent(new CustomEvent('hermes-reflex:open', { detail: { profile: item.profile, tab: 'activity' } }))
    return
  }
  if (item.unread) void mvMarkNotifRead(item)
  if (item.session_id) {
    if (mvRoutePageLabel()) mvReturnToChats()
    if (typeof sdk.host?.openSession === 'function') {
      void sdk.host.openSession(item.session_id, { intent: 'tab', profile: item.profile }).catch(() => {
        sdk.host?.navigate?.(`/${encodeURIComponent(item.session_id)}`)
      })
    } else {
      sdk.host?.navigate?.(`/${encodeURIComponent(item.session_id)}`)
    }
    return
  }
  mvOpenRoutines()
}

function mvRenderNotifPopoverBody() {
  if (!mvNotifPopEl || !mvNotifPopEl.isConnected) return
  const listEl = mvNotifPopEl.querySelector('.mg-np-list')
  const countEl = mvNotifPopEl.querySelector('.mg-np-cnt')
  const markBtn = mvNotifPopEl.querySelector('.mg-np-mark')
  const allBtn = mvNotifPopEl.querySelector('[data-np-tab="all"]')
  const unreadBtn = mvNotifPopEl.querySelector('[data-np-tab="unread"]')
  if (!listEl) return

  const items = mvNotifCache.items || []
  const unreadCount = items.filter(i => i.unread).length
  const visible = mvNotifFilter === 'unread' ? items.filter(i => i.unread) : items

  if (countEl) {
    countEl.textContent = unreadCount > 0 ? String(unreadCount) : ''
    countEl.hidden = unreadCount === 0
  }
  if (markBtn) markBtn.disabled = unreadCount === 0
  if (allBtn) allBtn.dataset.mgOn = mvNotifFilter === 'all' ? '1' : '0'
  if (unreadBtn) unreadBtn.dataset.mgOn = mvNotifFilter === 'unread' ? '1' : '0'

  if (mvNotifCache.loading && !items.length) {
    listEl.innerHTML = '<div class="mg-np-empty">Loading notifications…</div>'
    return
  }

  if (!visible.length) {
    const msg = mvNotifFilter === 'unread' ? 'All caught up.' : 'No recent alerts or routine runs.'
    listEl.innerHTML = `<div class="mg-np-empty">${msg}</div>`
    return
  }

  listEl.replaceChildren()
  for (const item of visible.slice(0, 30)) {
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'mg-np-row'
    row.dataset.mgUnread = item.unread ? '1' : '0'
    row.dataset.mgKind = item.kind || 'inbox'

    const dot = document.createElement('span')
    dot.className = 'mg-np-dot'
    dot.style.background = item.profileColor || '#d4d4d4'

    const text = document.createElement('span')
    text.className = 'mg-np-tx'

    const top = document.createElement('span')
    top.className = 'mg-np-t1'
    const ttl = document.createElement('span')
    ttl.className = 'mg-np-title'
    ttl.textContent = item.title || 'Notification'
    top.appendChild(ttl)

    if (item.kind === 'error') {
      const tag = document.createElement('span')
      tag.className = 'mg-np-tag mg-np-tag-err'
      tag.textContent = 'Error'
      top.appendChild(tag)
    } else if (item.kind === 'approval') {
      const tag = document.createElement('span')
      tag.className = 'mg-np-tag mg-np-tag-warn'
      tag.textContent = 'Approval'
      top.appendChild(tag)
    } else if (item.running) {
      const tag = document.createElement('span')
      tag.className = 'mg-np-tag'
      tag.textContent = 'Running'
      top.appendChild(tag)
    }

    const sub = document.createElement('span')
    sub.className = 'mg-np-t2'
    const metaParts = [item.profileTitle, item.preview].filter(Boolean)
    sub.textContent = metaParts.join(' · ')

    text.append(top, sub)

    const right = document.createElement('span')
    right.className = 'mg-np-right'
    const when = document.createElement('span')
    when.className = 'mg-np-when'
    when.textContent = mvRelTime(item.delivered_at)
    right.appendChild(when)
    if (item.unread) {
      const u = document.createElement('span')
      u.className = 'mg-np-udot'
      right.appendChild(u)
    }

    row.append(dot, text, right)
    row.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      mvActivateNotifItem(item)
    }
    listEl.appendChild(row)
  }
}

function mvPositionNotifPopover(anchor) {
  if (!mvNotifPopEl) return
  const r = anchor?.getBoundingClientRect?.()
  const w = 340
  const maxH = Math.min(440, window.innerHeight - 24)
  let left = r ? r.left - 24 : 16
  let top = r ? r.bottom + 8 : 72
  if (left + w > window.innerWidth - 12) left = window.innerWidth - w - 12
  if (left < 10) left = 10
  if (top + maxH > window.innerHeight - 12) top = Math.max(12, window.innerHeight - maxH - 12)
  mvNotifPopEl.style.left = `${Math.round(left)}px`
  mvNotifPopEl.style.top = `${Math.round(top)}px`
}

function mvOpenNotifPopover(anchorEl, pin = false) {
  mvClearNotifTimers()
  if (pin) mvNotifPinned = true
  const anchor = anchorEl || document.querySelector('#mg-top-views [data-mg-view-btn="notifications"]')
  if (anchor) anchor.dataset.mgOn = '1'

  if (!mvNotifPopEl || !mvNotifPopEl.isConnected) {
    const pop = document.createElement('div')
    pop.id = 'mg-notif-pop'
    pop.setAttribute('role', 'dialog')
    pop.setAttribute('aria-label', 'Notifications')

    const head = document.createElement('div')
    head.className = 'mg-np-head'

    const hLeft = document.createElement('div')
    hLeft.className = 'mg-np-hleft'
    const hTitle = document.createElement('span')
    hTitle.className = 'mg-np-htitle'
    hTitle.textContent = 'Notifications'
    const hCnt = document.createElement('span')
    hCnt.className = 'mg-np-cnt'
    hCnt.hidden = true
    hLeft.append(hTitle, hCnt)

    const hRight = document.createElement('div')
    hRight.className = 'mg-np-hright'

    const seg = document.createElement('div')
    seg.className = 'mg-np-seg'
    for (const [k, lbl] of [['all', 'All'], ['unread', 'Unread']]) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'mg-np-tab'
      b.dataset.npTab = k
      b.dataset.mgOn = mvNotifFilter === k ? '1' : '0'
      b.textContent = lbl
      b.onclick = e => {
        e.stopPropagation()
        mvNotifFilter = k
        mvNotifPinned = true
        mvRenderNotifPopoverBody()
      }
      seg.appendChild(b)
    }

    const markBtn = document.createElement('button')
    markBtn.type = 'button'
    markBtn.className = 'mg-np-icon mg-np-mark'
    markBtn.title = 'Mark all read'
    markBtn.setAttribute('aria-label', 'Mark all read')
    markBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>'
    markBtn.onclick = e => {
      e.stopPropagation()
      mvNotifPinned = true
      void mvMarkAllNotifsRead()
    }

    const refBtn = document.createElement('button')
    refBtn.type = 'button'
    refBtn.className = 'mg-np-icon'
    refBtn.title = 'Refresh'
    refBtn.setAttribute('aria-label', 'Refresh notifications')
    refBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>'
    refBtn.onclick = e => {
      e.stopPropagation()
      mvNotifPinned = true
      void mvFetchAllNotifications(true).then(() => mvRenderNotifPopoverBody())
    }

    hRight.append(seg, markBtn, refBtn)
    head.append(hLeft, hRight)

    const listEl = document.createElement('div')
    listEl.className = 'mg-np-list'

    const foot = document.createElement('div')
    foot.className = 'mg-np-foot'
    const footHint = document.createElement('span')
    footHint.className = 'mg-np-fhint'
    footHint.textContent = 'All bots · routines & alerts'
    const footLink = document.createElement('button')
    footLink.type = 'button'
    footLink.className = 'mg-np-flink'
    footLink.textContent = 'Routines →'
    footLink.onclick = e => {
      e.stopPropagation()
      mvCloseNotifPopover()
      mvOpenRoutines()
    }
    foot.append(footHint, footLink)

    pop.append(head, listEl, foot)
    pop.addEventListener('mouseenter', () => { mvClearNotifTimers() })
    pop.addEventListener('mouseleave', () => { mvScheduleNotifClose() })

    document.body.appendChild(pop)
    mvNotifPopEl = pop

    const onDown = e => {
      const bell = document.querySelector('#mg-top-views [data-mg-view-btn="notifications"]')
      if (pop.contains(e.target) || (bell && bell.contains(e.target))) return
      mvCloseNotifPopover()
    }
    const onKey = e => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        mvCloseNotifPopover()
      }
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    mvNotifOutsideCleanup = () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }

  mvPositionNotifPopover(anchor)
  mvRenderNotifPopoverBody()
  void mvFetchAllNotifications(false).then(() => mvRenderNotifPopoverBody())
}

function mvToggleNotifPopover(pin = true) {
  if (mvNotifPopEl && mvNotifPopEl.isConnected && mvNotifPinned) {
    mvCloseNotifPopover()
    return
  }
  mvOpenNotifPopover(null, pin)
}

// ── Option A: 2 Top Icons next to Filter (Routines + Notifications) & 4 Bottom Icons in #mf-footer ──
function mvFindFooterHost() {
  return document.getElementById('mf-footer')
}

function mvFindFilterHost() {
  const leftZone = document.querySelector('[data-bb-left-zone]') || document.querySelector('[data-slot="sidebar"]')
  if (!leftZone) return null
  for (const ic of leftZone.querySelectorAll('.codicon-list-filter')) {
    const btn = ic.closest('button')
    if (!btn || !btn.isConnected || btn.closest('[inert], [aria-hidden="true"]')) continue
    const sessionsGroup = btn.closest('.group\\/section > div')
    if (sessionsGroup) return { container: sessionsGroup, kind: 'sessions' }
    if (btn.parentElement) return { container: btn.parentElement, kind: 'bots' }
  }
  return null
}

function mvActiveViewId() {
  const route = mvCurrentRoute()
  if (route.startsWith('/artifacts')) return 'library'
  if (route.startsWith('/settings')) return 'settings'
  if (route.startsWith('/cron')) return 'routines'
  if (route.startsWith('/inbox')) return 'notifications'
  const activeTab = document.querySelector('[data-zone-tabstrip] [data-tree-tab][data-active="true"], [data-zone-tabstrip] [data-tree-tab][aria-selected="true"]')
  const tid = activeTab?.getAttribute('data-tree-tab') || ''
  if (tid.includes(':routines')) return 'routines'
  if (tid.includes(':notifications')) return 'notifications'
  if (tid.includes(':library')) return 'library'
  return ''
}

function mvMakeMiniBtn(id, label, iconSvg, onClick, isActive, badgeCount = 0, hasDot = false) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'mg-sbar-btn'
  btn.dataset.mgViewBtn = id
  btn.dataset.mgOn = isActive ? '1' : '0'
  btn.title = label
  btn.setAttribute('aria-label', label)
  btn.innerHTML = iconSvg

  if (badgeCount > 0) {
    const cnt = document.createElement('span')
    cnt.className = 'mg-sbar-cnt'
    cnt.textContent = badgeCount > 99 ? '99+' : String(badgeCount)
    btn.appendChild(cnt)
  } else if (hasDot) {
    const dot = document.createElement('span')
    dot.className = 'mg-sbar-dot'
    btn.appendChild(dot)
  }

  btn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    onClick()
  }
  return btn
}

function syncPageBackBar() {
  const label = mvRoutePageLabel()
  let back = document.getElementById('mg-page-back')

  if (!label) {
    back?.remove()
    return
  }

  // Mount inside Hermes' workspace-page-layer so the back bar sits strictly in the
  // right page pane's 34px top strip (never floating over the sidebar or page search bar).
  const pageLayer = document.querySelector('[data-slot="workspace-page-layer"]')
  const hostEl = pageLayer || document.body

  if (!back || back.parentElement !== hostEl) {
    back?.remove()
    back = document.createElement('div')
    back.id = 'mg-page-back'
    back.setAttribute('role', 'navigation')
    back.setAttribute('aria-label', 'Return to chats')

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'mg-back-btn'
    btn.title = 'Back to chats (Esc)'
    btn.innerHTML = `${MV_ICON_BACK}<span>Chats</span><kbd class="mg-back-kbd">Esc</kbd>`
    btn.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      mvReturnToChats()
    }

    const title = document.createElement('span')
    title.className = 'mg-back-title'
    back.append(btn, title)
    hostEl.appendChild(back)
  }

  const titleEl = back.querySelector('.mg-back-title')
  if (titleEl && titleEl.textContent !== label) {
    titleEl.textContent = label
  }
  const rect = pageLayer ? pageLayer.getBoundingClientRect() : null
  const needsInset = !pageLayer || (rect ? rect.left < 90 : false)
  back.dataset.mgFixed = pageLayer ? '0' : '1'
  back.dataset.mgInset = needsInset ? '1' : '0'
}

function syncOptionBChrome() {
  mvTrackChatLocation()
  const active = mvActiveViewId()

  // 1. Top search-row icons (next to Filter): Routines + Notifications (hover/click popover)
  const filterHost = mvFindFilterHost()
  if (filterHost) {
    const { container, kind } = filterHost
    let topBar = document.getElementById('mg-top-views')
    const notifOpen = Boolean(mvNotifPopEl && mvNotifPopEl.isConnected)
    const topSig = `${active === 'routines' ? 1 : 0}:${notifOpen ? 1 : 0}:${mvBadgeState.unread}:${mvBadgeState.routineAlert ? 1 : 0}:${kind}`

    if (!topBar || topBar.parentElement !== container) {
      topBar?.remove()
      topBar = document.createElement('div')
      topBar.id = 'mg-top-views'
      topBar.setAttribute('role', 'toolbar')
      topBar.setAttribute('aria-label', 'Routines and notifications')
      topBar.dataset.mgKind = kind
      container.appendChild(topBar)
      topBar.dataset.mgSig = ''
    }

    if (kind === 'sessions') {
      const sb = container.closest('[data-slot="sidebar"]')
      if (sb && sb.dataset.mgHasTopViews !== '1') sb.dataset.mgHasTopViews = '1'
    }

    if (topBar.dataset.mgSig !== topSig) {
      topBar.dataset.mgSig = topSig
      topBar.dataset.mgKind = kind
      const routBtn = mvMakeMiniBtn('routines', 'Routines (⌥⇧R)', MV_ICON_ROUTINES, mvOpenRoutines, active === 'routines', 0, mvBadgeState.routineAlert)
      const bellBtn = mvMakeMiniBtn('notifications', 'Notifications (⌥⇧N)', MV_ICON_BELL, () => mvToggleNotifPopover(true), notifOpen, mvBadgeState.unread, false)
      bellBtn.addEventListener('mouseenter', () => {
        if (mvNotifHoverCloseT) { window.clearTimeout(mvNotifHoverCloseT); mvNotifHoverCloseT = 0 }
        if (mvNotifPopEl && mvNotifPopEl.isConnected) return
        mvNotifHoverOpenT = window.setTimeout(() => {
          mvNotifHoverOpenT = 0
          mvOpenNotifPopover(bellBtn, false)
        }, 140)
      })
      bellBtn.addEventListener('mouseleave', () => {
        if (mvNotifHoverOpenT) { window.clearTimeout(mvNotifHoverOpenT); mvNotifHoverOpenT = 0 }
        mvScheduleNotifClose()
      })
      topBar.replaceChildren(routBtn, bellBtn)
    }
  }

  // 2. Bottom footer (#mf-footer): Option C — clean Profile Pill (opens upward submenu) + Bots↔Chats button
  const foot = mvFindFooterHost()
  if (foot) {
    document.getElementById('mg-views-bar')?.remove()
    if (foot.dataset.mgAcctDock !== '1') foot.dataset.mgAcctDock = '1'
    delete foot.dataset.mgUnifiedDock

    let pill = document.getElementById('mg-acct-pill')
    const id = mvUserIdentity()
    const isOpen = Boolean(mvAcctMenuEl && mvAcctMenuEl.isConnected)
    const pillSig = `${id.name}|${id.avatar ? id.avatar.slice(-24) : id.initial}|${isOpen ? 1 : 0}`

    if (!pill || pill.parentElement !== foot || pill !== foot.firstElementChild) {
      pill?.remove()
      pill = document.createElement('button')
      pill.id = 'mg-acct-pill'
      pill.type = 'button'
      pill.setAttribute('aria-haspopup', 'menu')
      pill.setAttribute('aria-expanded', isOpen ? 'true' : 'false')
      pill.onclick = event => {
        event.preventDefault()
        event.stopPropagation()
        mvOpenAcctMenu(pill)
      }
      foot.prepend(pill)
      pill.dataset.mgSig = ''
    }

    if (pill.dataset.mgSig !== pillSig) {
      pill.dataset.mgSig = pillSig
      pill.dataset.mgOpen = isOpen ? '1' : '0'
      pill.setAttribute('aria-expanded', isOpen ? 'true' : 'false')

      const av = document.createElement('span')
      av.className = 'mg-ap-av'
      if (id.avatar) {
        const img = document.createElement('img')
        img.src = id.avatar
        img.alt = ''
        img.draggable = false
        av.appendChild(img)
      } else {
        av.textContent = id.initial
      }

      const name = document.createElement('span')
      name.className = 'mg-ap-name'
      name.textContent = id.name

      const chev = document.createElement('span')
      chev.className = 'mg-ap-chev'
      chev.innerHTML = MV_ICON_CHEV_DOWN

      pill.replaceChildren(av, name, chev)
    }
  }

  syncPageBackBar()
}

MODULES.push({
  id: 'mire-views',
  start(ctx) {
    const cleanups = []
    let timer = 0
    const schedule = () => {
      if (timer) return
      timer = window.setTimeout(() => {
        timer = 0
        syncOptionBChrome()
      }, 60)
    }

    // Lightweight targeted observer: ignores streaming prose & SVG redraws; only reacts to pane mounts or tab swaps
    const mo = new MutationObserver(recs => {
      for (const r of recs) {
        const t = r.target
        if (r.type === 'attributes') {
          if (t instanceof Element && (t.hasAttribute('data-tree-tab') || t.hasAttribute('data-bb-left-zone'))) {
            schedule()
            return
          }
          continue
        }
        if (t instanceof Element && (t.id === 'mf-live' || t.tagName === 'svg' || t.tagName === 'SVG' || t.closest?.('[data-slot="thread"]'))) {
          continue
        }
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1 || n.id === 'mg-views-bar' || n.id === 'mg-top-views' || n.id === 'mg-page-back' || n.id === 'mg-notif-pop' || n.id === 'mg-acct-pill' || n.id === 'mg-acct-menu' || n.id === 'mg-topics-rail') continue
          if (n.id === 'mf-footer' || n.matches?.('[data-slot="workspace-page-layer"], [data-bb-left-zone], [data-slot="sidebar"], [data-slot="bots-roster"]')) {
            schedule()
            return
          }
          if (n.childElementCount > 0 && n.querySelector?.('#mf-footer, [data-slot="workspace-page-layer"], .codicon-list-filter')) {
            schedule()
            return
          }
        }
      }
    })
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-active', 'aria-selected', 'data-bb-left-zone']
    })
    cleanups.push(() => mo.disconnect())

    const onRoute = () => schedule()
    window.addEventListener('hashchange', onRoute)
    window.addEventListener('popstate', onRoute)
    const unsubSid = sdk.host?.state?.focusedStoredSessionId?.listen?.(() => mvTrackChatLocation())
    cleanups.push(() => {
      window.removeEventListener('hashchange', onRoute)
      window.removeEventListener('popstate', onRoute)
      if (typeof unsubSid === 'function') unsubSid()
    })

    const onBadge = () => syncOptionBChrome()
    mvBadgeListeners.add(onBadge)
    cleanups.push(() => mvBadgeListeners.delete(onBadge))

    if (typeof subscribe === 'function') {
      const unsubCfg = subscribe(() => syncOptionBChrome())
      if (typeof unsubCfg === 'function') cleanups.push(unsubCfg)
    }

    const onKey = event => {
      if (event.defaultPrevented) return
      const el = document.activeElement
      const inField = Boolean(el && el.matches('input, textarea, select, [contenteditable="true"]'))
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !inField) {
        const search = document.querySelector('.mg-view-page .mg-vsearch')
        if (search instanceof HTMLInputElement && search.offsetParent !== null) {
          event.preventDefault()
          search.focus()
          search.select()
          return
        }
      }
      if (event.key === 'Escape' && !event.metaKey && !event.ctrlKey && !event.altKey && mvRoutePageLabel()) {
        if (!inField && (!el || !el.closest('[role="dialog"], [role="menu"], [data-slot="popover-content"]'))) {
          event.preventDefault()
          mvReturnToChats()
          return
        }
      }
      if (event.metaKey || event.ctrlKey || !event.altKey || !event.shiftKey) return
      const key = String(event.key || '').toLowerCase()
      if (key === 'l') { event.preventDefault(); mvOpenLibrary() }
      else if (key === 'r') { event.preventDefault(); mvOpenRoutines() }
      else if (key === 'n') { event.preventDefault(); mvOpenNotifications() }
      else if (key === 'x') { event.preventDefault(); mvOpenReflex() }
    }
    window.addEventListener('keydown', onKey, true)
    cleanups.push(() => window.removeEventListener('keydown', onKey, true))

    // Clicking a bot, group chat, or session in the sidebar while on /artifacts or /settings returns to Chats
    const onSidebarSelect = event => {
      if (!mvRoutePageLabel()) return
      const target = event.target instanceof Element ? event.target : null
      if (!target) return
      if (target.closest('#bb-hero, [data-roster-key], [data-bb-group-row], .bb-pinned-group, [data-session-id]')) {
        window.setTimeout(() => {
          if (mvRoutePageLabel()) mvReturnToChats()
        }, 0)
      }
    }
    document.addEventListener('click', onSidebarSelect, true)
    cleanups.push(() => document.removeEventListener('click', onSidebarSelect, true))

    const onResize = () => schedule()
    window.addEventListener('resize', onResize, { passive: true })
    cleanups.push(() => window.removeEventListener('resize', onResize))

    const onEvLib = () => mvOpenLibrary()
    const onEvRout = () => mvOpenRoutines()
    const onEvNotif = () => mvOpenNotifications()
    window.addEventListener('mire:open-library', onEvLib)
    window.addEventListener('mire:open-routines', onEvRout)
    window.addEventListener('mire:open-notifications', onEvNotif)
    cleanups.push(() => {
      window.removeEventListener('mire:open-library', onEvLib)
      window.removeEventListener('mire:open-routines', onEvRout)
      window.removeEventListener('mire:open-notifications', onEvNotif)
    })

    // Register Command Palette commands when SDK exposes PALETTE_AREA
    if (ctx?.register && sdk.PALETTE_AREA) {
      const cmds = [
        { id: 'mire-open-library', label: 'Mire: Open Library', keywords: ['library', 'artifacts', 'files'], run: mvOpenLibrary },
        { id: 'mire-open-routines', label: 'Mire: Open Routines', keywords: ['routines', 'cron', 'scheduled'], run: mvOpenRoutines },
        { id: 'mire-open-notifications', label: 'Mire: Open Notifications', keywords: ['notifications', 'inbox', 'alerts'], run: mvOpenNotifications },
        { id: 'mire-return-chats', label: 'Mire: Back to Chats', keywords: ['chats', 'back', 'home'], run: mvReturnToChats }
      ]
      for (const cmd of cmds) {
        try {
          const undo = ctx.register({ id: cmd.id, area: sdk.PALETTE_AREA, data: cmd })
          if (typeof undo === 'function') cleanups.push(undo)
        } catch {
          // ignore on older SDKs
        }
      }
    }

    const poll = window.setInterval(() => {
      if (!document.hidden) void mvRefreshBadges()
    }, 60_000)
    cleanups.push(() => window.clearInterval(poll))

    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        schedule()
        void mvRefreshBadges()
      }
    }
    window.addEventListener('focus', onFocus)
    cleanups.push(() => window.removeEventListener('focus', onFocus))

    syncOptionBChrome()
    void mvRefreshBadges()

    return () => {
      window.clearTimeout(timer)
      for (const fn of cleanups) {
        try { fn() } catch {}
      }
      mvCloseNotifPopover()
      mvCloseAcctMenu()
      document.getElementById('mg-top-views')?.remove()
      document.getElementById('mg-acct-pill')?.remove()
      document.getElementById('mg-views-bar')?.remove()
      document.getElementById('mg-page-back')?.remove()
      document.querySelectorAll('[data-mg-has-top-views]').forEach(n => delete n.dataset.mgHasTopViews)
      document.querySelectorAll('[data-mg-acct-dock]').forEach(n => delete n.dataset.mgAcctDock)
    }
  }
})
