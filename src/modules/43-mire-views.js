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

async function mvRefreshBadges() {
  try {
    const res = await mvReq('inbox.list', { limit: 100 }, 10000)
    const nextUnread = Number(res?.unread_count ?? (Array.isArray(res?.items) ? res.items.filter(i => i.unread).length : 0)) || 0
    if (nextUnread !== mvBadgeState.unread) {
      mvBadgeState.unread = nextUnread
      mvEmitBadge()
    }
  } catch {
    // inbox.list optional on older gateways
  }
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
  '/capabilities': 'Capabilities',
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
const mvOpenNotifications = () => mvOpenWorkspace('notifications', 'Notifications', () => jsx(MireNotificationsWorkspace, {}), '/inbox')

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

// ── Unified Bottom Footer Icon Bar (#mf-footer) + ← Chats Page Back Bar ──
function mvFindFooterHost() {
  return document.getElementById('mf-footer')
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
  const foot = mvFindFooterHost()
  if (foot) {
    let bar = document.getElementById('mg-views-bar')
    const active = mvActiveViewId()
    const sig = `${active}:${mvBadgeState.unread}:${mvBadgeState.routineAlert ? 1 : 0}`

    if (!bar || bar.parentElement !== foot || bar !== foot.firstElementChild) {
      bar?.remove()
      bar = document.createElement('div')
      bar.id = 'mg-views-bar'
      bar.setAttribute('role', 'toolbar')
      bar.setAttribute('aria-label', 'Mire views')
      foot.prepend(bar)
      bar.dataset.mgSig = ''
    }

    const footW = foot.clientWidth
    const compact = footW > 0 && footW < 224 ? '1' : '0'
    if (bar.dataset.mgCompact !== compact) bar.dataset.mgCompact = compact
    if (foot.dataset.mgUnifiedDock !== '1') foot.dataset.mgUnifiedDock = '1'

    if (bar.dataset.mgSig !== sig) {
      bar.dataset.mgSig = sig
      bar.replaceChildren(
        mvMakeMiniBtn('library', 'Library (⌥⇧L)', MV_ICON_LIBRARY, mvOpenLibrary, active === 'library', 0, false),
        mvMakeMiniBtn('routines', 'Routines (⌥⇧R)', MV_ICON_ROUTINES, mvOpenRoutines, active === 'routines', 0, mvBadgeState.routineAlert),
        mvMakeMiniBtn('notifications', 'Notifications (⌥⇧N)', MV_ICON_BELL, mvOpenNotifications, active === 'notifications', mvBadgeState.unread, false),
        mvMakeMiniBtn('settings', 'Settings (⌘,)', MV_ICON_GEAR, mvOpenSettings, active === 'settings', 0, false)
      )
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
          if (n.nodeType !== 1 || n.id === 'mg-views-bar' || n.id === 'mg-page-back') continue
          if (n.id === 'mf-footer' || n.matches?.('[data-slot="workspace-page-layer"], [data-bb-left-zone], [data-slot="sidebar"]')) {
            schedule()
            return
          }
          if (n.childElementCount > 0 && n.querySelector?.('#mf-footer, [data-slot="workspace-page-layer"]')) {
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
      document.getElementById('mg-views-bar')?.remove()
      document.getElementById('mg-page-back')?.remove()
    }
  }
})
