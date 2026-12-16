// ── Mire Topics Add-on (Variante A · Linear Clean: Compact Branco Header, 1-line Topics, Tab Badges & Context Menu) ──
// Reads topics from plugin.hermes-topics.* when enabled, supports photo/emoji/colored-bubble badges,
// topic color tinting, tab icons, search cleanup, composer anchoring, and right-click context actions.
// Zero toggle UI; 100% toggleable via Appearance -> Topics sidebar.

const MG_ICON_PLUS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" width="12" height="12"><path d="M12 5v14M5 12h14"/></svg>'
const MG_ICON_CHAT =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v6M9 10h6"/></svg>'
const MG_ICON_EDIT =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>'
const MG_ICON_SLIDERS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/></svg>'
const MG_ICON_TRASH =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'
const MG_ICON_HANDOFF =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>'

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
    color: String(topic.color || '#8a8a92'),
    emoji: String(topic.emoji || ''),
    avatar: String(topic.avatar || '')
  }
}

function mgTopicBadgeKind(topic) {
  if (!topic || !topic.id) return 'hash'
  if (typeof topic.avatar === 'string' && topic.avatar.startsWith('data:image/')) return 'avatar'
  if (typeof topic.emoji === 'string' && topic.emoji.trim()) return 'emoji'
  return 'bubble'
}

function mgComputeMenuPosition(x, y, menuW, menuH, viewW, viewH, margin = 8) {
  const maxX = Math.max(margin, viewW - menuW - margin)
  const maxY = Math.max(margin, viewH - menuH - margin)
  const flipX = x + menuW + margin > viewW && x - menuW >= margin
  const flipY = y + menuH + margin > viewH && y - menuH >= margin
  const rawX = flipX ? x - menuW : x
  const rawY = flipY ? y - menuH : y
  const left = Math.round(Math.max(margin, Math.min(maxX, rawX)))
  const top = Math.round(Math.max(margin, Math.min(maxY, rawY)))
  const origin = `${flipX ? 'right' : 'left'} ${flipY ? 'bottom' : 'top'}`
  return { left, top, origin }
}

function mgTopicForTab(tabId, tabTitle, sessionsMap, topics) {
  const list = Array.isArray(topics) ? topics : []
  const rawId = String(tabId || '').trim()
  const cleanSid = rawId.replace(/^(?:session|chat|tile):/i, '').trim()
  const candidates = cleanSid && cleanSid !== rawId ? [cleanSid, rawId] : rawId ? [rawId] : []
  if (sessionsMap && typeof sessionsMap === 'object') {
    for (const key of candidates) {
      const boundId = String(sessionsMap[key] || '').trim()
      if (boundId) {
        const hit = list.find(t => t && t.enabled !== false && t.id === boundId)
        if (hit) return hit
      }
    }
  }
  const titleNorm = String(tabTitle || '').trim().toLowerCase()
  if (titleNorm) {
    const byName = list.find(t => t && t.enabled !== false && String(t.name || '').trim().toLowerCase() === titleNorm)
    if (byName) return byName
  }
  return null
}

function mgTopicKey(topicId) {
  return String(topicId || '').trim() || 'general'
}

function mgIsSupersededOpenError(err) {
  return /superseded/i.test(String(err?.message || err || ''))
}

function mgResolveTopicClickAction({
  topicId = '',
  forceNew = false,
  currentSessionId = '',
  sessionsMap = {},
  activeByTopic = {},
  lastGeneralSid = '',
  onChatSurface = true
} = {}) {
  const tid = String(topicId || '').trim()
  const key = mgTopicKey(tid)
  if (forceNew) {
    return { action: 'create', topicId: tid, key, sessionId: '' }
  }
  const curSid = String(currentSessionId || '').trim()
  const curTid = curSid ? mgActiveTopicForSession(curSid, sessionsMap, '') : ''
  if (onChatSurface && curSid && curTid === tid) {
    return { action: 'noop', topicId: tid, key, sessionId: curSid }
  }
  let activeSid = ''
  if (tid) {
    activeSid = String(activeByTopic?.[tid] || '').trim()
    if (!activeSid && sessionsMap && typeof sessionsMap === 'object') {
      const entries = Object.entries(sessionsMap)
      for (let i = entries.length - 1; i >= 0; i--) {
        if (String(entries[i][1] || '').trim() === tid) {
          activeSid = String(entries[i][0] || '').trim()
          if (activeSid) break
        }
      }
    }
  } else {
    activeSid = String(activeByTopic?.general || lastGeneralSid || '').trim()
  }
  if (!activeSid && curSid && curTid === tid) {
    activeSid = curSid
  }
  if (activeSid) {
    return { action: 'open', topicId: tid, key, sessionId: activeSid }
  }
  return { action: 'create', topicId: tid, key, sessionId: '' }
}

function mgIsWorkspaceTabId(tabId) {
  const id = String(tabId || '').trim().toLowerCase()
  return Boolean(id && (id.includes(':topics') || id.includes(':routines') || id.includes(':board') || id.startsWith('mire:') || id.startsWith('hermes-')))
}

if (typeof TEST !== 'undefined') {
  TEST.topics = {
    mgSortTopics,
    mgActiveTopicForSession,
    mgTopicThemeFor,
    mgTopicBadgeKind,
    mgComputeMenuPosition,
    mgTopicForTab,
    mgIsWorkspaceTabId,
    mgTopicKey,
    mgIsSupersededOpenError,
    mgResolveTopicClickAction
  }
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
let mgTpCtxEl = null
let mgTpCtxCleanup = null
let mgTpPendingIntent = null
let mgTpFetchPromise = null
let mgLastGeneralSid = ''
let mgTpActivatingKey = ''
let mgTpActivateGen = 0

const MG_TP_EMOJIS = [
  '✍️', '🔍', '💻', '📈', '⚙️', '🧠', '🚀', '🎬', '📝', '🎯', '💡', '🔥',
  '📊', '⚡', '🛠️', '🎨', '📚', '📬', '🛡️', '🧩', '🧪', '📣', '💬', '🌐',
  '🗂️', '🧭', '📌', '🏷️', '💎', '🤖', '🎥', '🎙️', '🧱', '📡', '✅', '✨'
]

const MG_TP_SWATCHES = [
  '#ec4899', '#eab308', '#22c55e', '#38bdf8',
  '#f97316', '#a78bfa', '#ef4444', '#14b8a6'
]

const MG_TP_EMPTY_FORM = {
  id: '',
  name: '',
  color: '#ec4899',
  emoji: '',
  avatar: '',
  order: '60',
  mission: '',
  instructions: '',
  skills: '',
  routines: '',
  out_of_scope: '',
  compaction_focus: '',
  enabled: true
}

function mgParseTopicList(raw) {
  return String(raw || '')
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean)
}

async function mgCropTopicAvatar(file) {
  if (!file) throw new Error('No file chosen')
  if (file.type && !file.type.startsWith('image/')) throw new Error('File must be an image')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const out = Math.max(1, Math.min(96, side))
    const canvas = document.createElement('canvas')
    canvas.width = out
    canvas.height = out
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out)
    for (const [mime, q] of [['image/webp', 0.85], ['image/webp', 0.6], ['image/jpeg', 0.8], ['image/jpeg', 0.5]]) {
      const uri = canvas.toDataURL(mime, q)
      if (uri.startsWith('data:image/') && uri.length <= 36000) return uri
    }
    throw new Error('Image is too large even after resize')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function mgTopicWorkspaceBadge(topic, large = false) {
  const cls = large ? 'mg-tpw-badge mg-tpw-badge-lg' : 'mg-tpw-badge'
  if (topic?.avatar && topic.avatar.startsWith('data:image/')) {
    return jsx('span', { className: cls, children: jsx('img', { src: topic.avatar, alt: '' }) })
  }
  if (topic?.emoji) {
    return jsx('span', { className: cls, children: topic.emoji })
  }
  const initial = String(topic?.name || topic?.id || 'T').trim().slice(0, 1).toLowerCase()
  return jsx('span', {
    className: cls,
    children: jsx('span', { className: 'mg-tp-ic-bubble', style: { background: topic?.color || '#8a8a92' }, children: initial })
  })
}

function MireTopicsWorkspace() {
  const [topics, setTopics] = useState([])
  const [activeByTopic, setActiveByTopic] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(MG_TP_EMPTY_FORM)
  const fileRef = React.useRef(null)
  const pageRef = React.useRef(null)

  const refresh = React.useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await sdk.host?.request?.('plugin.hermes-topics.list', { profile: 'default' }, 8000)
      setTopics(mgSortTopics(res?.topics || []))
      setActiveByTopic(res?.active_by_topic && typeof res.active_by_topic === 'object' ? res.active_by_topic : {})
    } catch (e) {
      setError(String(e?.message || e || 'hermes-topics backend is not enabled on this gateway yet.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const startEdit = React.useCallback(t => {
    setForm({
      id: t.id || '',
      name: t.name || '',
      color: t.color || '#8a8a92',
      emoji: t.emoji || '',
      avatar: t.avatar || '',
      order: String(t.order ?? 60),
      mission: t.mission || '',
      instructions: t.instructions || '',
      skills: Array.isArray(t.skills) ? t.skills.join('\n') : '',
      routines: Array.isArray(t.routines) ? t.routines.join('\n') : '',
      out_of_scope: t.out_of_scope || '',
      compaction_focus: t.compaction_focus || '',
      enabled: t.enabled !== false
    })
    setShowForm(true)
  }, [])

  const applyIntent = React.useCallback((intent, list) => {
    if (!intent || typeof intent !== 'object') return false
    if (intent.create) {
      mgTpPendingIntent = null
      setForm(MG_TP_EMPTY_FORM)
      setShowForm(true)
      if (pageRef.current) pageRef.current.scrollTop = 0
      return true
    }
    if (intent.editId && Array.isArray(list)) {
      const target = list.find(t => t.id === intent.editId)
      if (target) {
        mgTpPendingIntent = null
        startEdit(target)
        if (pageRef.current) pageRef.current.scrollTop = 0
        return true
      }
    }
    return false
  }, [startEdit])

  useEffect(() => {
    if (!loading && mgTpPendingIntent) applyIntent(mgTpPendingIntent, topics)
  }, [loading, topics, applyIntent])

  useEffect(() => {
    const onIntent = e => {
      const detail = e?.detail || mgTpPendingIntent
      if (detail) applyIntent(detail, topics)
    }
    window.addEventListener('mg-topics:intent', onIntent)
    return () => window.removeEventListener('mg-topics:intent', onIntent)
  }, [topics, applyIntent])

  const pickPhoto = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const uri = await mgCropTopicAvatar(file)
      setForm(f => ({ ...f, avatar: uri }))
    } catch (err) {
      sdk.host?.notify?.({ kind: 'error', message: String(err?.message || err || 'Could not load image') })
    }
  }

  const saveTopic = async e => {
    e.preventDefault()
    if (!form.name.trim()) return
    try {
      const payload = {
        profile: 'default',
        id: form.id || undefined,
        name: form.name.trim(),
        color: form.color.trim() || '#8a8a92',
        emoji: form.emoji.trim(),
        avatar: form.avatar,
        order: Number(form.order) || 60,
        mission: form.mission.trim(),
        instructions: form.instructions.trim(),
        skills: mgParseTopicList(form.skills),
        routines: mgParseTopicList(form.routines),
        out_of_scope: form.out_of_scope.trim(),
        compaction_focus: form.compaction_focus.trim(),
        enabled: Boolean(form.enabled)
      }
      await sdk.host?.request?.('plugin.hermes-topics.upsert', payload, 8000)
      setShowForm(false)
      setForm(MG_TP_EMPTY_FORM)
      sdk.host?.notify?.({ kind: 'success', message: 'Topic saved' })
      await refresh()
      window.dispatchEvent(new CustomEvent('hermes-topics:updated'))
    } catch (err) {
      sdk.host?.notify?.({ kind: 'error', message: String(err?.message || err || 'Could not save topic') })
    }
  }

  const removeTopic = async id => {
    try {
      await sdk.host?.request?.('plugin.hermes-topics.delete', { profile: 'default', id }, 8000)
      sdk.host?.notify?.({ kind: 'success', message: 'Topic deleted' })
      await refresh()
      window.dispatchEvent(new CustomEvent('hermes-topics:updated'))
    } catch (err) {
      sdk.host?.notify?.({ kind: 'error', message: String(err?.message || err || 'Could not delete topic') })
    }
  }

  return jsxs('section', {
    ref: pageRef,
    className: 'mg-tpw-page',
    children: [
      jsxs('header', {
        className: 'mg-tpw-head',
        children: [
          jsxs('div', {
            className: 'mg-tpw-title-wrap',
            children: [
              jsx('h1', { className: 'mg-tpw-title', children: 'Topics' }),
              jsx('span', {
                className: 'mg-tpw-sub',
                children: `${topics.filter(t => t.enabled !== false).length} active domain presets · single shared memory (default profile)`
              })
            ]
          }),
          jsxs('div', {
            className: 'mg-tpw-actions',
            children: [
              jsx('button', {
                type: 'button',
                className: 'mg-tpw-btn',
                disabled: loading,
                onClick: () => void refresh(),
                children: loading ? 'Loading…' : 'Refresh'
              }),
              jsx('button', {
                type: 'button',
                className: 'mg-tpw-btn mg-tpw-btn-pri',
                onClick: () => {
                  if (showForm) {
                    setShowForm(false)
                    setForm(MG_TP_EMPTY_FORM)
                  } else {
                    setForm(MG_TP_EMPTY_FORM)
                    setShowForm(true)
                  }
                },
                children: showForm ? 'Close' : '+ Topic'
              })
            ]
          })
        ]
      }),

      error ? jsx('div', { className: 'mg-tpw-err', children: error }) : null,

      showForm
        ? jsxs('form', {
            className: 'mg-tpw-form',
            onSubmit: saveTopic,
            children: [
              jsxs('div', {
                className: 'mg-tpw-form-row',
                children: [
                  jsxs('label', {
                    className: 'mg-tpw-lbl',
                    children: [
                      'Name',
                      jsx('input', {
                        className: 'mg-tpw-in',
                        placeholder: 'e.g. SEO',
                        value: form.name,
                        onChange: e => setForm(f => ({ ...f, name: e.target.value }))
                      })
                    ]
                  }),
                  jsxs('label', {
                    className: 'mg-tpw-lbl',
                    style: { flex: '0 0 110px' },
                    children: [
                      'Accent color',
                      jsx('input', {
                        className: 'mg-tpw-in',
                        value: form.color,
                        onChange: e => setForm(f => ({ ...f, color: e.target.value }))
                      })
                    ]
                  }),
                  jsxs('label', {
                    className: 'mg-tpw-lbl',
                    style: { flex: '0 0 90px' },
                    children: [
                      'Order',
                      jsx('input', {
                        className: 'mg-tpw-in',
                        type: 'number',
                        value: form.order,
                        onChange: e => setForm(f => ({ ...f, order: e.target.value }))
                      })
                    ]
                  })
                ]
              }),

              jsxs('div', {
                className: 'mg-tpw-picker',
                children: [
                  jsxs('div', {
                    className: 'mg-tpw-picker-top',
                    children: [
                      mgTopicWorkspaceBadge(form, true),
                      jsx('button', {
                        type: 'button',
                        className: 'mg-tpw-btn mg-tpw-btn-sm',
                        onClick: () => fileRef.current?.click(),
                        children: form.avatar ? 'Change photo' : 'Upload photo'
                      }),
                      form.avatar
                        ? jsx('button', {
                            type: 'button',
                            className: 'mg-tpw-btn mg-tpw-btn-sm',
                            onClick: () => setForm(f => ({ ...f, avatar: '' })),
                            children: 'Remove photo'
                          })
                        : null,
                      jsx('input', {
                        ref: fileRef,
                        type: 'file',
                        accept: 'image/png,image/jpeg,image/webp,image/gif',
                        style: { display: 'none' },
                        onChange: pickPhoto
                      }),
                      jsx('input', {
                        className: 'mg-tpw-in',
                        style: { flex: '0 0 88px', height: 26, fontSize: 13 },
                        placeholder: 'Emoji…',
                        value: form.emoji,
                        onChange: e => setForm(f => ({ ...f, emoji: e.target.value, avatar: '' }))
                      }),
                      jsx('button', {
                        type: 'button',
                        className: 'mg-tpw-btn mg-tpw-btn-sm',
                        onClick: () => setForm(f => ({ ...f, emoji: '', avatar: '' })),
                        children: 'Letter bubble'
                      }),
                      jsx('div', {
                        className: 'mg-tpw-swatches',
                        children: MG_TP_SWATCHES.map(c =>
                          jsx('button', {
                            type: 'button',
                            className: 'mg-tpw-sw',
                            style: { background: c },
                            'data-on': form.color.toLowerCase() === c ? '1' : '0',
                            'aria-label': `Color ${c}`,
                            onClick: () => setForm(f => ({ ...f, color: c }))
                          }, c)
                        )
                      })
                    ]
                  }),
                  jsx('div', {
                    className: 'mg-tpw-emojis',
                    children: MG_TP_EMOJIS.map(em =>
                      jsx('button', {
                        type: 'button',
                        className: 'mg-tpw-em-btn',
                        'data-on': !form.avatar && form.emoji === em ? '1' : '0',
                        onClick: () => setForm(f => ({ ...f, emoji: em, avatar: '' })),
                        children: em
                      }, em)
                    )
                  })
                ]
              }),

              jsxs('label', {
                className: 'mg-tpw-lbl',
                children: [
                  'Mission (1 sentence)',
                  jsx('input', {
                    className: 'mg-tpw-in',
                    value: form.mission,
                    onChange: e => setForm(f => ({ ...f, mission: e.target.value }))
                  })
                ]
              }),
              jsxs('label', {
                className: 'mg-tpw-lbl',
                children: [
                  'Domain Instructions (injected once per session)',
                  jsx('textarea', {
                    className: 'mg-tpw-ta',
                    value: form.instructions,
                    onChange: e => setForm(f => ({ ...f, instructions: e.target.value }))
                  })
                ]
              }),
              jsxs('div', {
                className: 'mg-tpw-form-row',
                children: [
                  jsxs('label', {
                    className: 'mg-tpw-lbl',
                    children: [
                      'Priority skills (comma or line separated)',
                      jsx('textarea', {
                        className: 'mg-tpw-ta',
                        value: form.skills,
                        onChange: e => setForm(f => ({ ...f, skills: e.target.value }))
                      })
                    ]
                  }),
                  jsxs('label', {
                    className: 'mg-tpw-lbl',
                    children: [
                      'Linked routines (comma or line separated)',
                      jsx('textarea', {
                        className: 'mg-tpw-ta',
                        value: form.routines,
                        onChange: e => setForm(f => ({ ...f, routines: e.target.value }))
                      })
                    ]
                  })
                ]
              }),
              jsxs('label', {
                className: 'mg-tpw-lbl',
                children: [
                  'Out of scope (explicit refusals / redirects)',
                  jsx('input', {
                    className: 'mg-tpw-in',
                    value: form.out_of_scope,
                    onChange: e => setForm(f => ({ ...f, out_of_scope: e.target.value }))
                  })
                ]
              }),
              jsxs('label', {
                className: 'mg-tpw-lbl',
                children: [
                  'Preserve on compaction / handoff',
                  jsx('input', {
                    className: 'mg-tpw-in',
                    value: form.compaction_focus,
                    onChange: e => setForm(f => ({ ...f, compaction_focus: e.target.value }))
                  })
                ]
              }),
              jsxs('div', {
                className: 'mg-tpw-actions',
                style: { justifyContent: 'flex-end' },
                children: [
                  jsx('button', { type: 'submit', className: 'mg-tpw-btn mg-tpw-btn-pri', children: form.id ? 'Update topic' : 'Create topic' })
                ]
              })
            ]
          })
        : null,

      jsxs('div', {
        className: 'mg-tpw-list',
        children: [
          jsxs('div', {
            className: 'mg-tpw-card',
            children: [
              jsxs('div', {
                className: 'mg-tpw-tx',
                children: [
                  jsxs('div', {
                    className: 'mg-tpw-t1',
                    children: [
                      jsx('span', { className: 'mg-tpw-badge mg-tp-ic-hash', children: '#' }),
                      jsx('span', { children: 'Général' }),
                      jsx('span', { className: 'mg-tpw-tag', children: 'default' })
                    ]
                  }),
                  jsx('div', {
                    className: 'mg-tpw-mission',
                    children: 'Conversation principale sur le profil default sans surcharge de topic (Chief of Staff, stratégie, offre & doctrine).'
                  })
                ]
              }),
              jsxs('div', {
                className: 'mg-tpw-actions',
                children: [
                  jsx('button', {
                    type: 'button',
                    className: 'mg-tpw-btn mg-tpw-btn-sm mg-tpw-btn-pri',
                    onClick: () => void mgActivateTopic('', false),
                    children: activeByTopic.general ? 'Open' : 'New chat'
                  }),
                  activeByTopic.general
                    ? jsx('button', {
                        type: 'button',
                        className: 'mg-tpw-btn mg-tpw-btn-sm',
                        onClick: () => void mgActivateTopic('', true),
                        children: '+ New'
                      })
                    : null
                ]
              })
            ]
          }, 'general'),

          topics.map(t =>
            jsxs('div', {
              className: 'mg-tpw-card',
              'data-off': t.enabled === false ? '1' : '0',
              children: [
                jsxs('div', {
                  className: 'mg-tpw-tx',
                  children: [
                    jsxs('div', {
                      className: 'mg-tpw-t1',
                      children: [
                        mgTopicWorkspaceBadge(t),
                        jsx('span', { children: t.name }),
                        jsx('span', { className: 'mg-tpw-tag', children: `${(t.skills || []).length} skills` }),
                        (t.routines || []).length
                          ? jsx('span', { className: 'mg-tpw-tag', children: `${t.routines.length} routines` })
                          : null
                      ]
                    }),
                    t.mission ? jsx('div', { className: 'mg-tpw-mission', children: t.mission }) : null,
                    t.out_of_scope
                      ? jsx('div', { className: 'mg-tpw-meta', children: `Hors-périmètre : ${t.out_of_scope}` })
                      : null
                  ]
                }),
                jsxs('div', {
                  className: 'mg-tpw-actions',
                  children: [
                    jsx('button', {
                      type: 'button',
                      className: 'mg-tpw-btn mg-tpw-btn-sm mg-tpw-btn-pri',
                      onClick: () => void mgActivateTopic(t.id, false),
                      children: activeByTopic[t.id] ? 'Open' : 'New chat'
                    }),
                    activeByTopic[t.id]
                      ? jsx('button', {
                          type: 'button',
                          className: 'mg-tpw-btn mg-tpw-btn-sm',
                          onClick: () => void mgActivateTopic(t.id, true),
                          children: '+ New'
                        })
                      : null,
                    jsx('button', {
                      type: 'button',
                      className: 'mg-tpw-btn mg-tpw-btn-sm',
                      onClick: () => startEdit(t),
                      children: 'Edit'
                    }),
                    jsx('button', {
                      type: 'button',
                      className: 'mg-tpw-btn mg-tpw-btn-sm mg-tpw-btn-danger',
                      onClick: () => void removeTopic(t.id),
                      children: 'Delete'
                    })
                  ]
                })
              ]
            }, t.id)
          )
        ]
      })
    ]
  })
}

function mgOpenBuiltInTopicsWorkspace(detail = null) {
  mgTpPendingIntent = detail && typeof detail === 'object' ? detail : null
  if (typeof mvTrackChatLocation === 'function') mvTrackChatLocation()
  if (typeof sdk.host?.openWorkspace === 'function') {
    sdk.host.openWorkspace(`${ID}:topics`, {
      title: 'Topics',
      render: () => jsx(MireTopicsWorkspace, {})
    })
    window.dispatchEvent(new CustomEvent('mg-topics:intent', { detail: mgTpPendingIntent }))
    if (typeof syncOptionBChrome === 'function') {
      window.setTimeout(() => syncOptionBChrome(), 50)
    }
  }
}

function mgOpenTopicsManager(detail = null) {
  if (typeof window !== 'undefined' && window.__htpReady === true) {
    window.dispatchEvent(new CustomEvent('hermes-topics:open', detail ? { detail } : undefined))
    return
  }
  mgOpenBuiltInTopicsWorkspace(detail)
}

function mgRenderTopicBadgeEl(topic) {
  const wrap = document.createElement('span')
  const kind = mgTopicBadgeKind(topic)
  if (kind === 'hash') {
    wrap.className = 'mg-tp-ic mg-tp-ic-hash'
    wrap.textContent = '#'
    return wrap
  }
  if (kind === 'avatar') {
    wrap.className = 'mg-tp-ic'
    const img = document.createElement('img')
    img.className = 'mg-tp-ic-img'
    img.src = topic.avatar
    img.alt = ''
    img.draggable = false
    wrap.appendChild(img)
    return wrap
  }
  if (kind === 'emoji') {
    wrap.className = 'mg-tp-ic'
    wrap.textContent = topic.emoji
    return wrap
  }
  wrap.className = 'mg-tp-ic'
  const b = document.createElement('span')
  b.className = 'mg-tp-ic-bubble'
  b.style.background = topic.color || '#8a8a92'
  b.textContent = String(topic.name || topic.id || 't').trim().slice(0, 1).toLowerCase()
  wrap.appendChild(b)
  return wrap
}

function mgCloseTopicCtx() {
  mgTpCtxCleanup?.()
  mgTpCtxCleanup = null
  mgTpCtxEl?.remove()
  mgTpCtxEl = null
}

async function mgTriggerTopicHandoff(topicObj) {
  const sid = mgCurrentSessionFromState()
  const composer = sdk.host?.composer
  const targets = sid ? [sid, 'new'] : ['new']
  for (const addr of targets) {
    if (typeof composer?.setDraft === 'function') {
      const ok = await composer.setDraft(addr, '/handoff').catch(() => false)
      if (ok) {
        composer.focus?.(addr)
        sdk.host?.notify?.({ kind: 'success', message: `Press Enter to generate ${topicObj?.name || 'Général'} handoff summary` })
        return
      }
    }
  }
  const ta = document.querySelector('[data-slot="composer-dock"] textarea, [data-composer-surface] textarea, textarea')
  if (ta instanceof HTMLTextAreaElement) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
    setter?.call(ta, '/handoff')
    ta.dispatchEvent(new Event('input', { bubbles: true }))
    ta.focus()
    return
  }
  try {
    await navigator.clipboard?.writeText?.('/handoff')
    sdk.host?.notify?.({ kind: 'info', message: 'Copied /handoff to clipboard' })
  } catch {
    // ignore
  }
}

async function mgDeleteTopicById(id) {
  if (!id) return
  try {
    await sdk.host?.request?.('plugin.hermes-topics.delete', { profile: 'default', id }, 6000)
    MG_TP_CACHE.topics = MG_TP_CACHE.topics.filter(t => t.id !== id)
    delete MG_TP_CACHE.activeByTopic[id]
    for (const [sid, tid] of Object.entries(MG_TP_CACHE.sessions)) {
      if (tid === id) delete MG_TP_CACHE.sessions[sid]
    }
    if (MG_TP_CACHE.armedTopicId === id) MG_TP_CACHE.armedTopicId = ''
    MG_TP_CACHE.loadedAt = 0
    await mgFetchTopics(true)
    mgSyncTopicsRail()
  } catch {
    // ignore
  }
}

function mgOpenTopicCtx(e, topicObj) {
  e.preventDefault()
  e.stopPropagation()
  mgCloseTopicCtx()

  const menu = document.createElement('div')
  menu.id = 'mg-topic-ctx'
  menu.setAttribute('role', 'menu')

  const addItem = (iconHtml, label, onSelect, danger = false) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = danger ? 'mg-tpm-opt mg-tpm-danger' : 'mg-tpm-opt'
    b.setAttribute('role', 'menuitem')
    const ic = document.createElement('span')
    ic.className = 'mg-tpm-ic'
    ic.innerHTML = iconHtml
    const tx = document.createElement('span')
    tx.style.flex = '1'
    tx.textContent = label
    b.append(ic, tx)
    b.onclick = ev => {
      ev.preventDefault()
      ev.stopPropagation()
      mgCloseTopicCtx()
      onSelect()
    }
    menu.appendChild(b)
  }

  const addSep = () => {
    const sep = document.createElement('div')
    sep.className = 'mg-tpm-sep'
    menu.appendChild(sep)
  }

  if (topicObj !== undefined) {
    const label = topicObj?.name || 'Général'
    const tid = topicObj?.id || ''
    const activeTid = mgActiveTopicForSession(
      mgCurrentSessionFromState(),
      MG_TP_CACHE.sessions,
      document.documentElement.dataset.mgActiveTopic || ''
    )
    addItem(MG_ICON_CHAT, `New chat in ${label}`, () => void mgActivateTopic(tid, true))
    if (tid === activeTid) {
      addItem(MG_ICON_HANDOFF, 'Handoff summary (/handoff)', () => void mgTriggerTopicHandoff(topicObj))
    }
    if (topicObj && topicObj.id) {
      addItem(MG_ICON_EDIT, 'Customize icon, photo & color…', () => {
        mgOpenTopicsManager({ editId: topicObj.id })
      })
    }
    addSep()
  }

  addItem(MG_ICON_PLUS, 'New topic…', () => {
    mgOpenTopicsManager({ create: true })
  })
  addItem(MG_ICON_SLIDERS, 'Manage all topics…', () => {
    mgOpenTopicsManager()
  })

  if (topicObj && topicObj.id) {
    addSep()
    addItem(MG_ICON_TRASH, `Delete ${topicObj.name}`, () => void mgDeleteTopicById(topicObj.id), true)
  }

  document.body.appendChild(menu)
  mgTpCtxEl = menu

  const mw = menu.offsetWidth || 228
  const mh = menu.offsetHeight || 180
  const pos = mgComputeMenuPosition(e.clientX, e.clientY, mw, mh, window.innerWidth, window.innerHeight, 8)
  menu.style.left = `${pos.left}px`
  menu.style.top = `${pos.top}px`
  menu.style.transformOrigin = pos.origin

  const onOutsideDown = ev => {
    if (!(ev.target instanceof Element)) return
    if (menu.contains(ev.target)) return
    mgCloseTopicCtx()
  }
  const onEsc = ev => {
    if (ev.key === 'Escape') mgCloseTopicCtx()
  }
  const onDismiss = () => mgCloseTopicCtx()
  const tid = window.setTimeout(() => {
    document.addEventListener('pointerdown', onOutsideDown, true)
    document.addEventListener('contextmenu', onOutsideDown, true)
    document.addEventListener('keydown', onEsc, true)
    window.addEventListener('scroll', onDismiss, true)
    window.addEventListener('blur', onDismiss)
  }, 0)

  mgTpCtxCleanup = () => {
    window.clearTimeout(tid)
    document.removeEventListener('pointerdown', onOutsideDown, true)
    document.removeEventListener('contextmenu', onOutsideDown, true)
    document.removeEventListener('keydown', onEsc, true)
    window.removeEventListener('scroll', onDismiss, true)
    window.removeEventListener('blur', onDismiss)
  }
}

async function mgFetchTopics(force = false) {
  if (mgTpFetchPromise) {
    if (!force) return mgTpFetchPromise
    try { await mgTpFetchPromise } catch {}
  }
  if (!force && MG_TP_CACHE.loadedAt && Date.now() - MG_TP_CACHE.loadedAt < 15_000) {
    return MG_TP_CACHE
  }
  MG_TP_CACHE.loading = true
  mgTpFetchPromise = (async () => {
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
      mgTpFetchPromise = null
    }
    return MG_TP_CACHE
  })()
  return mgTpFetchPromise
}

function mgTopicsEnabled() {
  try {
    return getConfig().topicsBar !== 'off'
  } catch {
    return true
  }
}

function mgIsOnChatSurface() {
  const raw = String(window.location.hash || window.location.pathname || '').split('?')[0].replace(/^#/, '')
  const trimmed = raw.replace(/^\/+/, '')
  if (/^(artifacts|settings|cron|inbox|capabilities|command-center|agents|messaging|connections|webhooks)(?:\/|$)/i.test(trimmed)) {
    return false
  }
  const strip = document.querySelector('[data-zone-tabstrip][data-mg-has-ws-tab="1"]')
  if (strip && strip.isConnected) return false
  for (const tab of document.querySelectorAll('[data-zone-tabstrip] [data-tree-tab]')) {
    if (!tab.isConnected || tab.closest('[inert], [aria-hidden="true"], [data-bb-left-zone], [data-slot="sidebar"]')) continue
    const selected = tab.getAttribute('data-active') === 'true' || tab.getAttribute('aria-selected') === 'true'
    const tabId = tab.getAttribute('data-tree-tab') || tab.getAttribute('data-pane-tab-id') || ''
    if (selected && mgIsWorkspaceTabId(tabId)) return false
  }
  return true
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

function mgFocusTopicComposer() {
  for (const ta of document.querySelectorAll('[data-slot="composer-dock"] textarea, [data-composer-surface] textarea')) {
    if (ta instanceof HTMLTextAreaElement && ta.isConnected && !ta.closest('[inert], [aria-hidden="true"]')) {
      ta.focus({ preventScroll: true })
      return
    }
  }
}

async function mgRebindCurrentSession(topicId) {
  const sid = mgCurrentSessionFromState()
  const tid = String(topicId || '').trim()
  if (!sid) {
    await mgActivateTopic(tid, true)
    return
  }
  try {
    await sdk.host?.request?.('plugin.hermes-topics.bind', { profile: 'default', session_id: sid, topic_id: tid, set_active: true }, 6000)
    if (tid) {
      MG_TP_CACHE.sessions[sid] = tid
      MG_TP_CACHE.activeByTopic[tid] = sid
    } else {
      const prev = MG_TP_CACHE.sessions[sid]
      delete MG_TP_CACHE.sessions[sid]
      if (prev && MG_TP_CACHE.activeByTopic?.[prev] === sid) delete MG_TP_CACHE.activeByTopic[prev]
      MG_TP_CACHE.activeByTopic.general = sid
      mgLastGeneralSid = sid
    }
    mgSyncTopicsRail()
  } catch {
    // ignore
  }
}

async function mgActivateTopic(topicId, forceNew = false) {
  const tid = String(topicId || '').trim()
  const key = mgTopicKey(tid)
  if (!forceNew && mgTpActivatingKey === key) return
  const gen = ++mgTpActivateGen
  mgTpActivatingKey = key

  try {
    if (!forceNew) {
      if (!MG_TP_CACHE.loadedAt || MG_TP_CACHE.loading) {
        await mgFetchTopics(false)
      }
      if (!MG_TP_CACHE.activeByTopic?.[key]) {
        await mgFetchTopics(true)
      }
      if (gen !== mgTpActivateGen) return
    }

    const curSid = mgCurrentSessionFromState()
    const plan = mgResolveTopicClickAction({
      topicId: tid,
      forceNew,
      currentSessionId: curSid,
      sessionsMap: MG_TP_CACHE.sessions,
      activeByTopic: MG_TP_CACHE.activeByTopic,
      lastGeneralSid: mgLastGeneralSid,
      onChatSurface: mgIsOnChatSurface()
    })

    if (plan.action === 'noop') {
      MG_TP_CACHE.armedTopicId = ''
      if (!tid && plan.sessionId) mgLastGeneralSid = plan.sessionId
      mgSyncTopicsRail()
      mgFocusTopicComposer()
      return
    }

    if (plan.action === 'open' && plan.sessionId) {
      try {
        if (typeof sdk.host?.openSession === 'function') {
          await sdk.host.openSession(plan.sessionId, { intent: 'tab', profile: 'default' })
        } else {
          sdk.host?.navigate?.(`/${encodeURIComponent(plan.sessionId)}`)
        }
        MG_TP_CACHE.armedTopicId = ''
        if (!tid) mgLastGeneralSid = plan.sessionId
        mgSyncTopicsRail()
        return
      } catch (err) {
        if (gen !== mgTpActivateGen || mgIsSupersededOpenError(err)) return
        await mgFetchTopics(true)
        if (gen !== mgTpActivateGen) return
        const stillSid = String(MG_TP_CACHE.activeByTopic?.[key] || '').trim()
        if (stillSid) {
          sdk.host?.navigate?.(`/${encodeURIComponent(stillSid)}`)
          if (!tid) mgLastGeneralSid = stillSid
          mgSyncTopicsRail()
          return
        }
      }
    }

    await sdk.host?.request?.('plugin.hermes-topics.arm_next', { profile: 'default', topic_id: tid }, 6000)
    MG_TP_CACHE.armedTopicId = tid

    const created = await sdk.host?.request?.('session.create', { profile: 'default' }, 8000)
    const runtimeId = String(created?.session_id || '').trim()
    const storedId = String(created?.stored_session_id || runtimeId).trim()

    if (storedId) {
      if (tid) {
        const topic = MG_TP_CACHE.topics.find(t => t.id === tid)
        await sdk.host?.request?.('plugin.hermes-topics.bind', { profile: 'default', session_id: storedId, topic_id: tid, set_active: true }, 6000).catch(() => null)
        if (runtimeId && runtimeId !== storedId) {
          await sdk.host?.request?.('plugin.hermes-topics.bind', { profile: 'default', session_id: runtimeId, topic_id: tid, set_active: false }, 6000).catch(() => null)
        }
        MG_TP_CACHE.activeByTopic[tid] = storedId
        MG_TP_CACHE.sessions[storedId] = tid
        if (runtimeId) MG_TP_CACHE.sessions[runtimeId] = tid
        if (topic?.name && runtimeId) {
          await sdk.host?.request?.('session.title', { profile: 'default', session_id: runtimeId, title: `${topic.name}` }, 6000).catch(() => null)
        }
      } else {
        await sdk.host?.request?.('plugin.hermes-topics.bind', { profile: 'default', session_id: storedId, topic_id: 'general', set_active: true }, 6000).catch(() => null)
        MG_TP_CACHE.activeByTopic.general = storedId
        mgLastGeneralSid = storedId
        if (runtimeId) {
          await sdk.host?.request?.('session.title', { profile: 'default', session_id: runtimeId, title: 'Général' }, 6000).catch(() => null)
        }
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
  } finally {
    if (mgTpActivateGen === gen) mgTpActivatingKey = ''
  }

  sdk.host?.navigate?.('/')
  mgSyncTopicsRail()
}

function mgFindTopicsAnchor() {
  // Mount as a sibling directly AFTER [data-slot="bots-roster"] so Branco's pinned Bloub stays at top above Topics,
  // while keeping #mg-topics-rail outside React's roster DOM.
  for (const roster of document.querySelectorAll('[data-slot="bots-roster"]')) {
    if (!roster.isConnected || roster.closest('[inert], [aria-hidden="true"]')) continue
    if (roster.parentElement) {
      return { parent: roster.parentElement, before: roster.nextElementSibling }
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

function mgSyncSidebarSearch(active) {
  for (const inp of document.querySelectorAll('[data-bb-left-zone] input[placeholder]')) {
    if (!inp.isConnected) continue
    if (active) {
      if (inp.dataset.mgOrigPh === undefined) {
        inp.dataset.mgOrigPh = inp.getAttribute('placeholder') || ''
      }
      if (inp.placeholder !== 'Search…') inp.placeholder = 'Search…'
    } else if (inp.dataset.mgOrigPh !== undefined) {
      if (inp.placeholder !== inp.dataset.mgOrigPh) inp.placeholder = inp.dataset.mgOrigPh
      delete inp.dataset.mgOrigPh
    }
  }
}

function mgSyncComposerHint(theme) {
  const hint = theme?.name ? `Message ${theme.name}…` : ''
  for (const ta of document.querySelectorAll('[data-slot="composer-dock"] textarea, [data-composer-surface] textarea')) {
    if (!ta.isConnected || ta.closest('[inert], [aria-hidden="true"]')) continue
    if (hint) {
      if (ta.dataset.mgOrigPh === undefined) {
        ta.dataset.mgOrigPh = ta.getAttribute('placeholder') || ''
      }
      if (ta.placeholder !== hint) ta.placeholder = hint
    } else if (ta.dataset.mgOrigPh !== undefined) {
      if (ta.placeholder !== ta.dataset.mgOrigPh) ta.placeholder = ta.dataset.mgOrigPh
      delete ta.dataset.mgOrigPh
    }
  }
}

function mgSyncTopHeader(active, activeTid) {
  if (!active) {
    document.querySelectorAll('[data-mg-topics-hidden-tabs]').forEach(el => {
      delete el.dataset.mgTopicsHiddenTabs
      delete el.dataset.mgHasWsTab
    })
    document.querySelectorAll('[data-mg-ws-tab]').forEach(el => delete el.dataset.mgWsTab)
    document.getElementById('mg-tp-hdr-title')?.remove()
    return
  }

  let hostStrip = null
  for (const ts of document.querySelectorAll('[data-zone-tabstrip]')) {
    if (!ts.isConnected) continue
    if (ts.closest('[inert], [aria-hidden="true"], [data-bb-left-zone], [data-bb-sidebar-tabs], [data-slot="sidebar"]')) continue
    const r = ts.getBoundingClientRect?.()
    if (r && (r.width < 40 || r.height < 12)) continue
    hostStrip = ts
    break
  }
  if (!hostStrip) return

  hostStrip.dataset.mgTopicsHiddenTabs = '1'
  let hasActiveWs = false
  for (const tab of hostStrip.querySelectorAll('[data-tree-tab]')) {
    if (!tab.isConnected) continue
    const tabId = tab.getAttribute('data-tree-tab') || tab.getAttribute('data-pane-tab-id') || ''
    const isSelected = tab.getAttribute('data-active') === 'true' || tab.getAttribute('aria-selected') === 'true'
    if (isSelected && mgIsWorkspaceTabId(tabId)) {
      tab.dataset.mgWsTab = '1'
      hasActiveWs = true
    } else {
      delete tab.dataset.mgWsTab
    }
  }

  if (hasActiveWs) {
    hostStrip.dataset.mgHasWsTab = '1'
    document.getElementById('mg-tp-hdr-title')?.remove()
    return
  }
  delete hostStrip.dataset.mgHasWsTab

  const topicObj = activeTid ? MG_TP_CACHE.topics.find(t => t.id === activeTid) : null
  const label = topicObj?.name || 'Général'
  let hdr = document.getElementById('mg-tp-hdr-title')
  if (!hdr || hdr.parentElement !== hostStrip) {
    hdr?.remove()
    hdr = document.createElement('div')
    hdr.id = 'mg-tp-hdr-title'
    hostStrip.prepend(hdr)
    hdr.dataset.mgSig = ''
  }

  hdr.oncontextmenu = e => mgOpenTopicCtx(e, topicObj || null)
  const sig = topicObj ? `${topicObj.id}:${label}:${topicObj.color}:${topicObj.emoji}:${topicObj.avatar?.slice(-12) || ''}` : 'general'
  if (hdr.dataset.mgSig !== sig) {
    hdr.dataset.mgSig = sig
    const ic = mgRenderTopicBadgeEl(topicObj)
    const tx = document.createElement('span')
    tx.className = 'mg-tp-hdr-name'
    tx.textContent = label
    hdr.replaceChildren(ic, tx)
  }
}

function mgSyncTopicVisuals(activeTid) {
  const root = document.documentElement
  const topicObj = activeTid ? MG_TP_CACHE.topics.find(t => t.id === activeTid) : null
  const theme = mgTopicsEnabled() ? mgTopicThemeFor(topicObj) : null

  if (!theme) {
    delete root.dataset.mgActiveTopic
    root.style.removeProperty('--mg-topic-color')
    mgSyncComposerHint(null)
    return
  }

  if (root.dataset.mgActiveTopic !== theme.id) {
    root.dataset.mgActiveTopic = theme.id
  }
  root.style.setProperty('--mg-topic-color', theme.color)
  mgSyncComposerHint(theme)
}

function mgCreateAddTopicBtn() {
  let btn = document.getElementById('mg-tp-add-btn')
  if (!btn) {
    btn = document.createElement('button')
    btn.id = 'mg-tp-add-btn'
    btn.type = 'button'
    btn.className = 'mg-tp-lbtn'
    btn.title = 'New topic'
    btn.setAttribute('aria-label', 'New topic')
    btn.innerHTML = MG_ICON_PLUS
    btn.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      mgOpenTopicsManager({ create: true })
    }
  }
  return btn
}

function mgClearTopicEnhancements() {
  delete document.documentElement.dataset.mgTopicsActive
  delete document.documentElement.dataset.mgActiveTopic
  document.documentElement.style.removeProperty('--mg-topic-color')
  document.getElementById('mg-topics-rail')?.remove()
  document.getElementById('mg-tp-add-btn')?.remove()
  mgSyncTopHeader(false, '')
  mgSyncSidebarSearch(false)
  mgSyncComposerHint(null)
}

function mgSyncTopicsRail() {
  if (!mgTopicsEnabled() || !MG_TP_CACHE.available || !MG_TP_CACHE.topics.length) {
    mgClearTopicEnhancements()
    return
  }

  document.documentElement.dataset.mgTopicsActive = '1'
  const curSid = mgCurrentSessionFromState()
  if (curSid && !MG_TP_CACHE.sessions?.[curSid]) {
    mgLastGeneralSid = curSid
  }
  const activeTid = mgActiveTopicForSession(curSid, MG_TP_CACHE.sessions, curSid ? '' : MG_TP_CACHE.armedTopicId)
  mgSyncTopicVisuals(activeTid)
  mgSyncTopHeader(true, activeTid)
  mgSyncSidebarSearch(true)

  const anchor = mgFindTopicsAnchor()
  if (!anchor || !anchor.parent) return

  let rail = document.getElementById('mg-topics-rail')
  const wrongPos =
    !rail ||
    rail.parentElement !== anchor.parent ||
    (anchor.before ? rail.nextElementSibling !== anchor.before : rail !== anchor.parent.lastElementChild)
  if (wrongPos) {
    rail?.remove()
    rail = document.createElement('section')
    rail.id = 'mg-topics-rail'
    rail.setAttribute('aria-label', 'Topics')
    if (anchor.before && anchor.before.parentElement === anchor.parent) {
      anchor.parent.insertBefore(rail, anchor.before)
    } else {
      anchor.parent.appendChild(rail)
    }
    rail.dataset.mgSig = ''
  }

  // Mount + New Topic button inside Branco's compact header (#bb-pinned-bar) when available.
  const pinnedBar = document.querySelector('[data-slot="bots-roster"] #bb-pinned-bar:not([data-bb-multi])')
  const addBtn = mgCreateAddTopicBtn()
  const mountedInHeader = Boolean(pinnedBar && pinnedBar.isConnected)
  if (mountedInHeader && addBtn.parentElement !== pinnedBar) {
    pinnedBar.appendChild(addBtn)
  }

  const openKeys = MG_TP_CACHE.topics.filter(t => MG_TP_CACHE.activeByTopic?.[t.id]).map(t => t.id).join(',')
  const sig = `rail|${activeTid}|${mountedInHeader ? 1 : 0}|${openKeys}|${MG_TP_CACHE.topics.map(t => `${t.id}:${t.name}:${t.color}:${t.emoji}:${t.avatar?.slice(-12) || ''}`).join(',')}`
  if (rail.dataset.mgSig === sig) return
  rail.dataset.mgSig = sig

  const nodes = []
  if (!mountedInHeader) {
    const tools = document.createElement('div')
    tools.className = 'mg-tp-tools'
    tools.appendChild(addBtn)
    nodes.push(tools)
  }

  const list = document.createElement('div')
  list.className = 'mg-tp-list'
  rail.oncontextmenu = e => {
    if (e.target === rail || e.target === list) {
      mgOpenTopicCtx(e, undefined)
    }
  }

  const addRow = (topicObj, name) => {
    const id = topicObj?.id || ''
    const isActive = activeTid === id
    const hasOpen = Boolean(id && MG_TP_CACHE.activeByTopic?.[id])
    const row = document.createElement('div')
    row.className = 'mg-tp-row'
    row.dataset.mgOn = isActive ? '1' : '0'
    row.oncontextmenu = e => mgOpenTopicCtx(e, topicObj)

    const main = document.createElement('button')
    main.type = 'button'
    main.className = 'mg-tp-main'
    main.title = topicObj?.mission ? `${name} — ${topicObj.mission}` : `${name} — Agent principal · mémoire partagée`
    const ic = mgRenderTopicBadgeEl(topicObj)
    const tx = document.createElement('span')
    tx.className = 'mg-tp-tx'
    const lbl = document.createElement('span')
    lbl.className = 'mg-tp-name'
    lbl.textContent = name
    tx.appendChild(lbl)
    main.append(ic, tx)
    if (hasOpen) {
      const dot = document.createElement('span')
      dot.className = 'mg-tp-open-dot'
      dot.style.background = topicObj.color || 'var(--mg-text-3)'
      main.appendChild(dot)
    }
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
    plus.innerHTML = MG_ICON_PLUS
    plus.onclick = e => {
      e.preventDefault()
      e.stopPropagation()
      void mgActivateTopic(id, true)
    }

    row.append(main, plus)
    list.appendChild(row)
  }

  addRow(null, 'Général')
  for (const t of MG_TP_CACHE.topics) {
    addRow(t, t.name)
  }

  nodes.push(list)
  rail.replaceChildren(...nodes)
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
    const onOpenReq = e => {
      if (window.__htpReady !== true) {
        mgOpenBuiltInTopicsWorkspace(e?.detail || null)
      }
    }
    const onRoute = () => schedule()
    window.addEventListener('hermes-topics:updated', onUpdated)
    window.addEventListener('hermes-topics:open', onOpenReq)
    window.addEventListener('hashchange', onRoute)
    window.addEventListener('popstate', onRoute)
    cleanups.push(() => {
      window.removeEventListener('hermes-topics:updated', onUpdated)
      window.removeEventListener('hermes-topics:open', onOpenReq)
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
        if (t instanceof Element && (t.id === 'mf-live' || t.id === 'mg-tp-hdr-title' || t.tagName === 'svg' || t.tagName === 'SVG' || t.closest?.('[data-slot="thread"]'))) {
          continue
        }
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1 || n.id === 'mg-topics-rail' || n.id === 'mg-tp-add-btn' || n.id === 'mg-tp-hdr-title' || n.id === 'mg-topic-ctx') continue
          if (n.id === 'bb-pinned-bar' || n.id === 'bb-hero' || n.matches?.('[data-zone-tabstrip], [data-tree-tab], [data-slot="sidebar"], [data-slot="sidebar-content"], [data-bb-left-zone], [data-slot="bots-roster"], [data-slot="composer-dock"], [data-composer-surface]')) {
            schedule()
            return
          }
          if (n.childElementCount > 0 && n.querySelector?.('[data-zone-tabstrip], [data-tree-tab], [data-slot="sidebar-content"], [data-slot="bots-roster"], #bb-pinned-bar, [data-slot="composer-dock"], [data-composer-surface]')) {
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
      mgCloseTopicCtx()
      mgClearTopicEnhancements()
    }
  }
})
