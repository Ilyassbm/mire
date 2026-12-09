/**
 * bot-panel — right-sidebar inspector for the focused profile/bot, styled after
 * the Monograph / Grok Bot panel mockup. Clicking the top chat pill (`#bb-pill`,
 * which fires `bb:toggle-bot-panel`) reveals or hides it in any sidebar mode.
 */
import {
  Button, host, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Textarea, useQuery, useQueryClient, useValue
} from '@hermes/plugin-sdk'
import { useEffect, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'bot-panel'
const PANE = 'pane'
const PANE_ID = `${ID}:${PANE}`
const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

const req = (method, params = {}, ms = 20000) => host.request(method, params, ms)
const say = (message, kind = 'success') => { try { host.notify({ kind, message }) } catch {} }
const errMsg = e => String(e?.message || e || 'failed')

const shortModel = raw => {
  const s = String(raw || '').split('/').filter(Boolean).pop() || ''
  return s.replace(/\[1m\]$/i, '').replace(/^claude-/, '').replace(/-/g, ' ').replace(/\b([a-z])/g, c => c.toUpperCase()).replace(/\b(\d+) (\d+)\b/g, '$1.$2')
}

const relWhen = sec => {
  if (!sec) return ''
  const ms = sec > 1e12 ? sec : sec * 1000
  const age = Math.max(0, Date.now() - ms) / 1000
  if (age < 60) return 'now'
  if (age < 3600) return `${Math.floor(age / 60)}m ago`
  if (age < 86400) return `${Math.floor(age / 3600)}h ago`
  if (age < 7 * 86400) return `${Math.floor(age / 86400)}d ago`
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

const whenIso = iso => {
  if (!iso) return ''
  const t = new Date(iso)
  return isNaN(t) ? String(iso) : t.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const relFuture = iso => {
  if (!iso) return ''
  const ms = Date.parse(String(iso))
  if (!Number.isFinite(ms)) return ''
  const diffMin = Math.round((ms - Date.now()) / 60_000)
  if (diffMin <= 0) return 'soon'
  if (diffMin < 60) return `in ${diffMin}m`
  const h = Math.floor(diffMin / 60), m = diffMin % 60
  if (h < 24) return m ? `in ${h}h ${m}m` : `in ${h}h`
  const d = Math.floor(h / 24), remH = h % 24
  return remH ? `in ${d}d ${remH}h` : `in ${d}d`
}

const CRON_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const pad2 = n => String(n).padStart(2, '0')
function humanCron(raw) {
  const expr = String(raw || '').trim()
  if (!expr) return ''
  const parts = expr.split(/\s+/)
  if (parts.length !== 5) return expr
  const [min, hr, dom, mon, dow] = parts
  if (/^\*\/(\d+)$/.test(min) && hr === '*' && dom === '*' && mon === '*' && dow === '*') {
    return `Every ${RegExp.$1}m`
  }
  if (min === '0' && /^\*\/(\d+)$/.test(hr) && dom === '*' && mon === '*' && dow === '*') {
    return `Every ${RegExp.$1}h`
  }
  if (/^\d{1,2}$/.test(min) && /^\d{1,2}$/.test(hr) && mon === '*') {
    const time = `${pad2(hr)}:${pad2(min)}`
    if (dom === '*' && dow === '*') return `Daily ${time}`
    if (dom === '*' && (dow === '1-5' || dow === 'MON-FRI')) return `Weekdays ${time}`
    if (dom === '*' && (dow === '0,6' || dow === '6,0' || dow === '6-7' || dow === 'SAT,SUN')) return `Weekends ${time}`
    if (dom === '*' && /^[0-7]$/.test(dow)) return `${CRON_DAYS[Number(dow)]} ${time}`
    if (/^\d{1,2}$/.test(dom) && dow === '*') return `Day ${dom} · ${time}`
  }
  return expr
}

// ---------- crisp inline icons (from mockup) ----------
const Svg = ({ d, size = 16, viewBox = '0 0 24 24', className, children, strokeWidth = 1.7 }) =>
  jsx('svg', {
    width: size, height: size, viewBox, fill: 'none', stroke: 'currentColor',
    strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', className, 'aria-hidden': true,
    children: children || jsx('path', { d })
  })

const IconGear = () => jsxs(Svg, { size: 16, children: [
  jsx('circle', { cx: 12, cy: 12, r: 3 }),
  jsx('path', { d: 'M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6' })
] })
const IconX = () => jsx(Svg, { size: 16, d: 'M6 6l12 12M18 6 6 18', strokeWidth: 1.8 })
const IconChev = () => jsx(Svg, { size: 14, className: 'bp-chev', d: 'm9 6 6 6-6 6', strokeWidth: 1.8 })
const IconClock = () => jsxs(Svg, { size: 17, children: [
  jsx('circle', { cx: 12, cy: 12, r: 8 }),
  jsx('path', { d: 'M12 8v4.5l3 2' })
] })
const IconCheck = () => jsx('span', {
  className: 'bp-ok-ic', 'aria-hidden': true,
  children: jsx(Svg, { size: 10, d: 'm5 12.5 4.5 4.5L19 7.5', strokeWidth: 3 })
})
const IconSpin = () => jsxs('svg', {
  className: 'bp-spin', width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', 'aria-hidden': true,
  children: [
    jsx('path', { d: 'M12 3v3.5', opacity: 1 }),
    jsx('path', { d: 'm18.4 5.6-2.5 2.5', opacity: 0.88 }),
    jsx('path', { d: 'M21 12h-3.5', opacity: 0.76 }),
    jsx('path', { d: 'm18.4 18.4-2.5-2.5', opacity: 0.64 }),
    jsx('path', { d: 'M12 21v-3.5', opacity: 0.52 }),
    jsx('path', { d: 'm5.6 18.4 2.5-2.5', opacity: 0.4 }),
    jsx('path', { d: 'M3 12h3.5', opacity: 0.3 }),
    jsx('path', { d: 'm5.6 5.6 2.5 2.5', opacity: 0.2 })
  ]
})
const IconSpark = () => jsx(Svg, { size: 16, d: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2Z' })
const IconWrench = () => jsx(Svg, { size: 16, d: 'M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8l-5.2 5.2a1.5 1.5 0 1 0 2.1 2.1l5.2-5.2a4.5 4.5 0 0 0 5.8-5.8l-2.4 2.4-2.1-2.1 2.4-2.4Z' })
const IconPlug = () => jsx(Svg, { size: 16, d: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4' })
const IconFile = () => jsxs(Svg, { size: 16, children: [
  jsx('path', { d: 'M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20V3.5Z' }),
  jsx('path', { d: 'M14 3.5V8h4' })
] })
const IconCpu = () => jsxs(Svg, { size: 16, children: [
  jsx('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2 }),
  jsx('path', { d: 'M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4' })
] })

const IconPencil = () => jsx(Svg, { size: 12, d: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z', strokeWidth: 1.9 })
const IconPhoto = () => jsxs(Svg, { size: 14, children: [
  jsx('rect', { x: 3, y: 5, width: 18, height: 14, rx: 2.5 }),
  jsx('circle', { cx: 8.5, cy: 10, r: 1.5 }),
  jsx('path', { d: 'm21 15-4.5-4.5L7 19' })
] })

const DEFAULT_SHAPES = ['circle', 'blob', 'squircle', 'pill', 'triangle', 'hexagon', 'cloud', 'drop']
const DEFAULT_COLORS = ['#f4f4f4', '#a3a3a3', '#e8483f', '#f08a24', '#f0b429', '#3ecf8e', '#2fbfa0', '#3b93f0', '#8b5cf6', '#e152b0', '#8b5e3c', '#f1efe9']
const AVATARS_STORAGE_KEY = 'hermes.plugin.bot-panel.avatars'
let panelCtx = null

function readSavedAvatars() {
  try {
    const fromCtx = panelCtx?.storage?.get?.('avatars', null)
    if (fromCtx && typeof fromCtx === 'object') return fromCtx
  } catch {}
  try {
    const raw = JSON.parse(localStorage.getItem(AVATARS_STORAGE_KEY) || 'null')
    return raw && typeof raw === 'object' ? raw : {}
  } catch { return {} }
}

function writeSavedAvatar(profile, entry) {
  const next = { ...readSavedAvatars(), [profile]: entry }
  try { panelCtx?.storage?.set?.('avatars', next) } catch {}
  try { localStorage.setItem(AVATARS_STORAGE_KEY, JSON.stringify(next)) } catch {}
  // Mirror into hermes-bots local meta store so custom photos survive reloads in Bot Mode too.
  try {
    for (const key of ['hermes.plugin.hermes-bots.bot-meta-v2', 'hermes.plugin.hermes-bots.bot-meta']) {
      const raw = JSON.parse(localStorage.getItem(key) || 'null')
      if (!raw || typeof raw !== 'object') continue
      let touched = false
      for (const k of Object.keys(raw)) {
        if (k === profile || k.endsWith(`::${profile}`)) {
          raw[k] = { ...(raw[k] || {}), ...entry, imageKind: entry.image ? 'photo' : 'shape', custom: true }
          touched = true
        }
      }
      if (touched) localStorage.setItem(key, JSON.stringify(raw))
    }
  } catch {}
}

function resizeImageFile(file, size = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image file'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        const side = Math.min(img.width, img.height)
        const sx = (img.width - side) / 2
        const sy = (img.height - side) / 2
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
        try {
          const webp = canvas.toDataURL('image/webp', 0.88)
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png'))
        } catch {
          resolve(canvas.toDataURL('image/png'))
        }
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

// Mounts the real Bloub engine avatar (shared by bloub-bots), or renders the custom photo.
function RealBotAvatar({ shape, color, image, size = 76, mode = 'idle', gaze = false }) {
  const hostRef = useRef(null)
  const avRef = useRef(null)

  useEffect(() => {
    const el = hostRef.current
    if (!el || image) {
      avRef.current?.destroy()
      avRef.current = null
      return undefined
    }
    const bb = window.__bloubBots
    if (!bb?.mount) return undefined
    el.replaceChildren()
    const av = bb.mount(el, {
      size,
      shape: shape || 'circle',
      color: color || '#f4f4f4',
      paper: bb.paper || '#141416',
      mode
    })
    avRef.current = av
    const gazeTarget = gaze ? (el.closest('.bp-avatar-btn') || el) : null
    const offGaze = gazeTarget && bb.bindGaze ? bb.bindGaze(gazeTarget, () => avRef.current) : null
    return () => {
      offGaze?.()
      av.destroy()
      if (avRef.current === av) avRef.current = null
    }
  }, [Boolean(image), size, gaze])

  useEffect(() => {
    if (image || !avRef.current) return
    avRef.current.set({ shape: shape || 'circle', color: color || '#f4f4f4', mode })
  }, [shape, color, image, mode])

  if (image) {
    return jsx('img', {
      alt: '', className: 'bp-face-img', draggable: false, src: image,
      style: { width: `${size}px`, height: `${size}px` }
    })
  }

  return jsx('span', {
    className: 'bp-face-mount', ref: hostRef,
    style: { width: `${size}px`, height: `${size}px` }
  })
}

function AvatarCustomizer({ profile, prow, look, onClose, onSaved }) {
  const qc = useQueryClient()
  const bb = window.__bloubBots
  const shapes = bb?.shapes || DEFAULT_SHAPES
  const colors = bb?.colors || DEFAULT_COLORS
  const fileRef = useRef(null)
  const [name, setName] = useState(look.title || '')
  const [shape, setShape] = useState(look.shape || 'circle')
  const [color, setColor] = useState(look.color || '#f4f4f4')
  const [image, setImage] = useState(look.image || null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setName(look.title || '')
    setShape(look.shape || 'circle')
    setColor(look.color || '#f4f4f4')
    setImage(look.image || null)
  }, [profile])

  const persist = async next => {
    const merged = {
      title: (next.title !== undefined ? next.title : name).trim(),
      shape: next.shape !== undefined ? next.shape : shape,
      color: next.color !== undefined ? next.color : color,
      image: next.image !== undefined ? next.image : image
    }
    setSaving(true)
    // Instant live update across Bot Panel, top pill, hero, and sidebar rows.
    writeSavedAvatar(profile, merged)
    window.__bloubBots?.setLook?.(profile, merged)
    try {
      const existing = prow?.ui_meta?.['hermes-bots'] && typeof prow.ui_meta['hermes-bots'] === 'object'
        ? { ...prow.ui_meta['hermes-bots'] }
        : {}
      const payload = {
        ...existing,
        shape: merged.shape,
        color: merged.color,
        imageKind: merged.image ? 'photo' : 'shape',
        custom: true,
        ...(merged.title ? { title: merged.title } : {})
      }
      const params = { name: profile, ui_meta: { 'hermes-bots': payload } }
      const rev = prow?.ui_meta_revisions?.['hermes-bots']
      if (typeof rev === 'number') params.ui_meta_expected_revisions = { 'hermes-bots': rev }
      await req('profiles.configure', params)
      qc.invalidateQueries({ queryKey: [ID, 'profiles'] })
      onSaved?.()
    } catch (e) {
      say(errMsg(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  const pickFile = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const dataUrl = await resizeImageFile(file, 256)
      setImage(dataUrl)
      await persist({ image: dataUrl })
      say('Avatar updated')
    } catch (err) {
      say(errMsg(err), 'error')
    }
  }

  return jsxs('div', {
    className: 'bp-customizer',
    children: [
      jsxs('div', {
        className: 'bp-cust-head',
        children: [
          jsx('span', { children: 'Customize avatar' }),
          jsx('button', { type: 'button', className: 'bp-link', onClick: onClose, children: 'Done' })
        ]
      }),
      jsxs('div', {
        className: 'bp-cust-name',
        children: [
          jsx(Input, {
            value: name,
            onChange: e => setName(e.target.value),
            onBlur: () => { if (name.trim() && name.trim() !== look.title) void persist({ title: name.trim() }) },
            onKeyDown: e => { if (e.key === 'Enter' && name.trim()) { e.currentTarget.blur() } },
            placeholder: 'Display name'
          })
        ]
      }),
      jsx('div', {
        className: 'bp-shapes',
        children: shapes.map(sh => jsx('button', {
          type: 'button',
          className: !image && shape === sh ? 'bp-shape on' : 'bp-shape',
          title: sh,
          disabled: saving,
          onClick: () => { setImage(null); setShape(sh); void persist({ image: null, shape: sh }) },
          children: jsx(RealBotAvatar, { shape: sh, color, image: null, size: 28, mode: 'still' })
        }, sh))
      }),
      jsxs('div', {
        className: 'bp-colors',
        children: [
          ...colors.map(c => jsx('button', {
            type: 'button',
            className: color.toLowerCase() === c.toLowerCase() ? 'bp-color on' : 'bp-color',
            style: { background: c },
            title: c,
            disabled: saving,
            onClick: () => { setColor(c); void persist({ color: c }) }
          }, c)),
          jsxs('label', {
            className: 'bp-color bp-color-pick',
            title: 'Custom colour',
            children: [
              jsx('span', { children: '+' }),
              jsx('input', {
                type: 'color',
                value: /^#[0-9a-f]{6}$/i.test(color) ? color : '#f4f4f4',
                onChange: e => { const c = e.target.value; setColor(c); void persist({ color: c }) }
              })
            ]
          })
        ]
      }),
      jsxs('div', {
        className: 'bp-cust-foot',
        children: [
          jsx('input', { ref: fileRef, type: 'file', accept: 'image/*', hidden: true, onChange: pickFile }),
          jsxs('button', {
            type: 'button', className: 'bp-pill-btn',
            onClick: () => fileRef.current?.click(),
            children: [jsx(IconPhoto, {}), jsx('span', { children: image ? 'Change photo' : 'Upload photo' })]
          }),
          image ? jsx('button', {
            type: 'button', className: 'bp-link',
            onClick: () => { setImage(null); void persist({ image: null }) },
            children: 'Use Bloub'
          }) : null
        ]
      })
    ]
  })
}

// ---------- mockup primitives ----------
const PillToggle = ({ checked, onChange, label }) =>
  jsx('button', {
    type: 'button', role: 'switch', 'aria-checked': !!checked, 'aria-label': label,
    className: checked ? 'bp-toggle on' : 'bp-toggle',
    onClick: e => { e.stopPropagation(); onChange(!checked) },
    children: jsx('i', {})
  })

const GroupHead = ({ title, right }) =>
  jsxs('div', { className: 'bp-h3', children: [jsx('span', { children: title }), right || null] })

const CardList = ({ children }) => jsx('div', { className: 'bp-cardlist', children })

const Row = ({ label, hint, children }) => jsxs('div', {
  className: 'bp-srow',
  children: [
    jsxs('div', { className: 'bp-srow-l', children: [jsx('div', { className: 'bp-t1', children: label }), hint ? jsx('div', { className: 'bp-t2', children: hint }) : null] }),
    jsx('div', { className: 'bp-srow-c', children })
  ]
})

const Sel = ({ value, options, onChange, placeholder }) => jsxs(Select, {
  value: value || undefined,
  onValueChange: onChange,
  children: [
    jsx(SelectTrigger, { className: 'bp-sel', children: jsx(SelectValue, { placeholder: placeholder || '—' }) }),
    jsx(SelectContent, { children: options.map(o => jsx(SelectItem, { value: o.value, children: o.label }, o.value)) })
  ]
})

const Muted = ({ children }) => jsx('div', { className: 'bp-muted', children })

const IconChat = () => jsx(Svg, { size: 16, d: 'M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H11l-4 3.5V15H7.5A2.5 2.5 0 0 1 5 12.5v-6Z' })

// ---------- Activity tab: Work + Scheduled + Files + Overview ----------
function openProfileSession(profile, sessionId) {
  if (typeof host.openSession === 'function') {
    void host.openSession(sessionId, { intent: 'tab', profile }).catch(() => host.navigate(`/${encodeURIComponent(sessionId)}`))
  } else {
    try { host.navigate(`/${encodeURIComponent(sessionId)}`) } catch { window.location.hash = `#/${encodeURIComponent(sessionId)}` }
  }
}

async function startProfileNewChat(profile, label) {
  if (typeof host.newChat !== 'function') return
  const name = String(profile || 'default').trim() || 'default'
  const activeConn = String(host.state.connectionId?.get?.() || '').trim() || 'local'
  let routes = []
  try { routes = typeof host.profileRoutes === 'function' ? await host.profileRoutes() : [] } catch {}
  const match =
    (Array.isArray(routes) && routes.find(r => r?.profile === name && r?.connectionId === activeConn)) ||
    (Array.isArray(routes) && routes.find(r => r?.profile === name))
  const route = match
    ? {
        connectionId: String(match.connectionId || activeConn),
        mode: match.mode === 'remote' ? 'remote' : 'local',
        profile: name,
        targetProfile: String(match.targetProfile || name)
      }
    : {
        connectionId: activeConn,
        mode: activeConn === 'local' ? 'local' : 'remote',
        profile: name,
        targetProfile: name
      }
  const ownerKey = `bot:${route.connectionId}::${route.profile}`
  if (label && typeof host.setWorkspaceOwnerLabel === 'function') {
    try { host.setWorkspaceOwnerLabel(ownerKey, label) } catch {}
  }
  try {
    host.newChat(route, { workspaceMode: 'bots', workspaceOwnerKey: ownerKey })
  } catch {}
}

function WorkSection({ profile, title: profileTitle, canonical }) {
  const [expanded, setExpanded] = useState(false)
  const busyMap = useValue(host.state.busyBySession) || {}
  const focusedId = useValue(host.state.focusedStoredSessionId)
  const q = useQuery({
    queryKey: [ID, 'sessions', profile],
    queryFn: async () => {
      if (typeof host.listPersistedSessions !== 'function') return []
      const res = await host.listPersistedSessions(null, { limit: 16, profile })
      return (res?.sessions || [])
        .filter(s => s?.id && !s.hidden && Number(s.message_count ?? 0) > 0)
        .sort((a, b) => Number(b.last_active || b.started_at || 0) - Number(a.last_active || a.started_at || 0))
    },
    staleTime: 15000, refetchInterval: 30000, refetchIntervalInBackground: false
  })

  const rows = q.data || []
  const shown = expanded ? rows.slice(0, 12) : rows.slice(0, 4)
  const canonicalId = canonical?.resolved_id || canonical?.id || null
  const canonicalCount = Number(canonical?.live_message_count ?? canonical?.message_count ?? 0)
  const canonicalSub = [
    canonicalCount ? `${canonicalCount} msgs` : '',
    relWhen(Number(canonical?.last_active || canonical?.started_at || 0))
  ].filter(Boolean).join(' · ')
  const canonicalActive = Boolean(canonicalId && (focusedId === canonicalId || focusedId === canonical?.id))

  return jsxs('div', {
    children: [
      jsx(GroupHead, {
        title: 'Work',
        right: jsx('button', {
          type: 'button', className: 'bp-link',
          title: `Start a new chat with ${profileTitle || profile}`,
          onClick: () => void startProfileNewChat(profile, profileTitle),
          children: '+ New'
        })
      }),
      jsx(CardList, {
        children: [
          canonicalId ? jsxs('button', {
            type: 'button',
            className: canonicalActive ? 'bp-item bp-item-on' : 'bp-item',
            onClick: () => openProfileSession(profile, canonicalId),
            title: String(canonical?.preview || 'Open main bot chat'),
            children: [
              jsx('span', { className: 'bp-ic bp-ic-dim', children: jsx(IconChat, {}) }),
              jsxs('span', {
                className: 'bp-tx',
                children: [
                  jsx('span', { className: 'bp-t1', children: 'Main chat' }),
                  jsx('span', { className: 'bp-t2', children: canonicalSub || 'Canonical thread' })
                ]
              }),
              canonicalActive ? jsx('span', { className: 'bp-active-pill', children: 'Open' }) : jsx(IconChev, {})
            ]
          }, 'canonical') : null,
          ...(q.isLoading
            ? [jsx(Muted, { children: 'Loading…' }, 'loading')]
            : !shown.length && !canonicalId
              ? [jsx(Muted, { children: 'No recent work yet.' }, 'empty')]
              : [
                  ...shown.map(s => {
                    const running = Boolean(busyMap[s.id])
                    const active = focusedId === s.id
                    const title = String(s.title || s.preview || 'Untitled session').trim().replace(/\s+/g, ' ')
                    const model = shortModel(s.model)
                    const sub = running
                      ? 'Running'
                      : [model, relWhen(Number(s.last_active || s.started_at || 0))].filter(Boolean).join(' · ')
                    return jsxs('button', {
                      type: 'button',
                      className: active ? 'bp-item bp-item-on' : 'bp-item',
                      onClick: () => openProfileSession(profile, s.id),
                      children: [
                        jsx('span', { className: 'bp-ic', children: running ? jsx(IconSpin, {}) : jsx(IconCheck, {}) }),
                        jsxs('span', {
                          className: 'bp-tx',
                          children: [
                            jsx('span', { className: 'bp-t1', title, children: title }),
                            sub ? jsx('span', { className: 'bp-t2', children: sub }) : null
                          ]
                        }),
                        active ? jsx('span', { className: 'bp-active-pill', children: 'Open' }) : jsx(IconChev, {})
                      ]
                    }, s.id)
                  }),
                  rows.length > 4
                    ? jsx('button', {
                        type: 'button', className: 'bp-more',
                        onClick: () => setExpanded(e => !e),
                        children: expanded ? 'Show less' : 'Show more'
                      }, 'more')
                    : null
                ])
        ]
      })
    ]
  })
}

function extractFilesFromTranscript(payload) {
  const rows = Array.isArray(payload?.rows) ? payload.rows : (Array.isArray(payload?.messages) ? payload.messages : [])
  const seen = new Map()
  const record = (rawPath, edited) => {
    const p = String(rawPath || '').trim()
    if (!p || p.length > 320 || /^https?:\/\//i.test(p)) return
    const prev = seen.get(p)
    if (!prev || (edited && !prev.edited)) {
      const parts = p.split('/').filter(Boolean)
      const name = parts.pop() || p
      const dir = parts.slice(-2).join('/') || '/'
      seen.set(p, { dir, edited: Boolean(edited), name, path: p })
    }
  }
  const visitCall = (name, args) => {
    const tool = String(name || '').toLowerCase()
    const edited = /write|edit|patch|replace|create|delete|save|mv|cp/.test(tool)
    let obj = args
    if (typeof obj === 'string') {
      try { obj = JSON.parse(obj) } catch { obj = null }
    }
    if (!obj || typeof obj !== 'object') return
    for (const key of ['path', 'file_path', 'filepath', 'file', 'target', 'target_file', 'destination']) {
      if (typeof obj[key] === 'string') record(obj[key], edited)
    }
  }
  for (const row of rows) {
    const calls = row?.tool_calls || row?.calls || []
    for (const c of Array.isArray(calls) ? calls : []) {
      visitCall(c?.function?.name || c?.name || c?.tool_name, c?.function?.arguments || c?.arguments || c?.args)
    }
    if (row?.tool_name) visitCall(row.tool_name, row.arguments || row.args)
  }
  return [...seen.values()].slice(0, 6)
}

function FilesSection({ profile, fallbackSessionId }) {
  const [hidden, setHidden] = useState(false)
  const focusedId = useValue(host.state.focusedStoredSessionId)
  const targetId = focusedId || fallbackSessionId || null

  const q = useQuery({
    queryKey: [ID, 'files', profile, targetId],
    enabled: Boolean(targetId) && !hidden,
    queryFn: async () => {
      try {
        const res = await req('session.transcript', { limit: 60, order: 'latest', session_id: targetId }, 12000)
        return extractFilesFromTranscript(res)
      } catch {
        return []
      }
    },
    staleTime: 25000
  })

  const files = q.data || []
  if (!files.length) return null

  const copyPath = async path => {
    try {
      await navigator.clipboard?.writeText?.(path)
      say('Path copied')
    } catch {}
  }

  return jsxs('div', {
    children: [
      jsx(GroupHead, {
        title: 'Files',
        right: jsxs('span', {
          className: 'bp-head-actions',
          children: [
            jsx('button', {
              type: 'button',
              className: 'bp-link',
              title: 'Open full Library (⌥⇧L)',
              onClick: () => window.dispatchEvent(new CustomEvent('mire:open-library')),
              children: 'Library →'
            }),
            jsx('button', { type: 'button', className: 'bp-link', onClick: () => setHidden(h => !h), children: hidden ? 'Show' : 'Hide' })
          ]
        })
      }),
      hidden ? null : jsx(CardList, {
        children: files.map(f => jsxs('button', {
          type: 'button', className: 'bp-item', title: `${f.path} (click to copy)`,
          onClick: () => void copyPath(f.path),
          children: [
            jsx('span', { className: 'bp-ic bp-ic-dim', children: jsx(IconFile, {}) }),
            jsxs('span', {
              className: 'bp-tx',
              children: [
                jsx('span', { className: 'bp-t1', children: f.name }),
                jsx('span', { className: 'bp-t2', children: `${f.edited ? 'Edited' : 'Read'} · ${f.dir}` })
              ]
            }),
            jsx(IconChev, {})
          ]
        }, f.path))
      })
    ]
  })
}

function CronSection({ profile }) {
  const q = useQuery({
    queryKey: [ID, 'cron', profile],
    queryFn: () => req('cron.manage', { action: 'list', include_disabled: true, profile }),
    staleTime: 15000, refetchInterval: 45000, refetchIntervalInBackground: false
  })
  const [adding, setAdding] = useState(false)
  const [openJob, setOpenJob] = useState(null)
  const [form, setForm] = useState({ name: '', schedule: '', prompt: '' })

  const act = async (action, name, label) => {
    try {
      const r = await req('cron.manage', { action, name, profile })
      if (r && r.success === false) throw new Error(r.error || `${action} failed`)
      say(label); q.refetch()
    } catch (e) { say(errMsg(e), 'error') }
  }
  const add = async () => {
    try {
      const r = await req('cron.manage', { action: 'add', profile, name: form.name, schedule: form.schedule, prompt: form.prompt })
      if (r && r.success === false) throw new Error(r.error || 'Could not create job')
      say('Job created'); setAdding(false); setForm({ name: '', schedule: '', prompt: '' }); q.refetch()
    } catch (e) { say(errMsg(e), 'error') }
  }
  const jobs = q.data?.jobs || []

  return jsxs('div', {
    children: [
      jsx(GroupHead, {
        title: 'Scheduled',
        right: jsxs('span', {
          className: 'bp-head-actions',
          children: [
            jsx('button', {
              type: 'button',
              className: 'bp-link',
              title: 'Open all Routines (⌥⇧R)',
              onClick: () => window.dispatchEvent(new CustomEvent('mire:open-routines')),
              children: 'All →'
            }),
            jsx('button', { type: 'button', className: 'bp-link', onClick: () => setAdding(a => !a), children: adding ? 'Cancel' : '+ New' })
          ]
        })
      }),
      adding ? jsx(CardList, {
        children: jsxs('div', {
          className: 'bp-form',
          children: [
            jsx(Input, { value: form.name, onChange: e => setForm({ ...form, name: e.target.value }), placeholder: 'Job name' }),
            jsx(Input, { value: form.schedule, onChange: e => setForm({ ...form, schedule: e.target.value }), placeholder: 'Schedule — e.g. 0 9 * * 1-5' }),
            jsx(Textarea, { value: form.prompt, onChange: e => setForm({ ...form, prompt: e.target.value }), placeholder: 'What should it do?' }),
            jsx('div', { className: 'bp-actions', children: jsx(Button, { size: 'sm', disabled: !form.schedule.trim() || !form.prompt.trim(), onClick: add, children: 'Create' }) })
          ]
        })
      }) : null,
      jsx(CardList, {
        children: q.isLoading
          ? jsx(Muted, { children: 'Loading…' })
          : q.error
            ? jsx(Muted, { children: errMsg(q.error) })
            : !jobs.length
              ? jsx(Muted, { children: 'No scheduled jobs.' })
              : jobs.map(j => {
                  const enabled = j.enabled !== false
                  const expanded = openJob === j.job_id
                  const sched = humanCron(j.schedule)
                  const nextRel = relFuture(j.next_run_at)
                  const sub = enabled
                    ? [sched, nextRel].filter(Boolean).join(' · ')
                    : `Paused · ${sched}`
                  const subTitle = j.next_run_at
                    ? `${j.schedule} · Next: ${whenIso(j.next_run_at)}`
                    : j.schedule
                  return jsxs('div', {
                    className: 'bp-job-wrap', 'data-off': !enabled ? '' : undefined,
                    children: [
                      jsxs('div', {
                        className: 'bp-item',
                        onClick: () => setOpenJob(id => id === j.job_id ? null : j.job_id),
                        children: [
                          jsx('span', { className: 'bp-ic bp-ic-dim', children: jsx(IconClock, {}) }),
                          jsxs('span', {
                            className: 'bp-tx',
                            children: [
                              jsx('span', { className: 'bp-t1', title: j.name, children: j.name || 'Untitled job' }),
                              jsx('span', { className: 'bp-t2', title: subTitle, children: sub })
                            ]
                          }),
                          jsx(PillToggle, {
                            checked: enabled, label: `Toggle ${j.name}`,
                            onChange: v => act(v ? 'resume' : 'pause', j.job_id, v ? 'Job resumed' : 'Job paused')
                          })
                        ]
                      }),
                      expanded ? jsxs('div', {
                        className: 'bp-job-detail',
                        children: [
                          j.prompt_preview ? jsx('div', { className: 'bp-job-p', children: j.prompt_preview }) : null,
                          j.last_status ? jsx('div', { className: 'bp-t2', children: `Last: ${j.last_status}${j.last_run_at ? ' · ' + whenIso(j.last_run_at) : ''}` }) : null,
                          jsxs('div', {
                            className: 'bp-actions',
                            children: [
                              jsx('button', { type: 'button', className: 'bp-link', onClick: () => act('run', j.name || j.job_id, `Triggered "${j.name || 'job'}"`), children: 'Run now' }),
                              jsx('button', { type: 'button', className: 'bp-link bp-danger', onClick: () => act('remove', j.job_id, 'Job removed'), children: 'Remove' })
                            ]
                          })
                        ]
                      }) : null
                    ]
                  }, j.job_id)
                })
      })
    ]
  })
}

const IconMonitor = () => jsx(Svg, { children: [jsx('rect', { x: 2, y: 3, width: 20, height: 14, rx: 2 }, 'a'), jsx('path', { d: 'M8 21h8M12 17v4' }, 'b')] })

function ScreenSection({ profile }) {
  const qc = useQueryClient()
  const [busyAction, setBusyAction] = useState('')
  const q = useQuery({
    queryKey: [ID, 'screen-status', profile],
    queryFn: async () => {
      try {
        return await req('display.status', { profile }, 8000)
      } catch (e) {
        const msg = String(e?.message || e || '')
        if (/method not found|-32601|unknown method/i.test(msg)) return { unsupported: true }
        return null
      }
    },
    staleTime: 15000,
    retry: false
  })

  const st = q.data
  if (!st || st.unsupported || st.supported === false) return null

  const running = Boolean(st.running)
  const installed = st.installed !== false
  const tone = !installed ? 'missing' : running ? 'live' : 'off'
  const subtitle = !installed ? 'Not installed' : running ? (st.display ? `Live · ${st.display}` : 'Live · ready') : 'Screen is off'

  const openNativeScreen = () => {
    const conn = String(host.state?.connectionId?.get?.() || 'local').trim() || 'local'
    const candidates = [
      `plugin-workspace:hermes-bots:screen:${conn}::${profile}`,
      `plugin-workspace:hermes-bots:screen:${profile}`
    ]
    for (const pid of candidates) {
      try {
        if (typeof host.paneVisibility === 'function' && host.paneVisibility(pid)) {
          host.revealPane?.(pid)
        }
      } catch {}
    }
    // Also check if Hermes mounted a ScreenPortal button for this bot in the sidebar
    const portalBtn = document.querySelector('[data-slot="sidebar"] button[aria-label*="Screen"], [data-slot="sidebar"] button[aria-label*="Écran"]')
    if (portalBtn) {
      portalBtn.click()
      return true
    }
    return false
  }

  const startOrStop = async action => {
    setBusyAction(action)
    try {
      await req(action === 'start' ? 'display.start' : 'display.stop', { profile }, 20000)
      await q.refetch()
      qc.invalidateQueries({ queryKey: [ID, 'screen-status'] })
      if (action === 'start') {
        say('Bot screen started')
        openNativeScreen()
      } else {
        say('Bot screen stopped')
      }
    } catch (e) {
      say(errMsg(e), 'error')
    } finally {
      setBusyAction('')
    }
  }

  return jsxs('div', {
    children: [
      jsx(GroupHead, {
        title: 'Screen',
        right: running
          ? jsx('button', {
              type: 'button',
              className: 'bp-link',
              disabled: Boolean(busyAction),
              onClick: () => void startOrStop('stop'),
              children: busyAction === 'stop' ? 'Stopping…' : 'Stop'
            })
          : null
      }),
      jsx(CardList, {
        children: jsxs('div', {
          className: 'bp-screen-row',
          children: [
            jsxs('span', {
              className: 'bp-screen-ic',
              children: [
                jsx(IconMonitor, {}),
                jsx('span', { className: `bp-screen-dot bp-screen-dot-${tone}` })
              ]
            }),
            jsxs('span', {
              className: 'bp-tx',
              children: [
                jsx('span', { className: 'bp-t1', children: 'Virtual display' }),
                jsx('span', { className: 'bp-t2', children: subtitle })
              ]
            }),
            running
              ? jsx('button', {
                  type: 'button',
                  className: 'bp-pill-btn',
                  onClick: () => {
                    if (!openNativeScreen()) {
                      say('Right-click the bot in the sidebar → Open Screen', 'info')
                    }
                  },
                  children: 'Open'
                })
              : installed
                ? jsx('button', {
                    type: 'button',
                    className: 'bp-pill-btn',
                    disabled: Boolean(busyAction),
                    onClick: () => void startOrStop('start'),
                    children: busyAction === 'start' ? 'Starting…' : 'Start'
                  })
                : null
          ]
        })
      })
    ]
  })
}

function LibraryOverview({ desc, onJump }) {
  const skills = desc?.skills || []
  const toolsets = desc?.toolsets || []
  const mcp = desc?.mcp_servers || []
  const model = shortModel(desc?.model?.default) || 'Default model'
  const soulLine = String(desc?.description || '').trim() || 'Edit SOUL.md'

  const rows = [
    { key: 'model', icon: jsx(IconCpu, {}), t1: 'Model', t2: model },
    { key: 'skills', icon: jsx(IconSpark, {}), t1: 'Skills', t2: `${skills.filter(i => i.enabled).length} of ${skills.length} enabled` },
    { key: 'toolsets', icon: jsx(IconWrench, {}), t1: 'Toolsets', t2: `${toolsets.filter(i => i.enabled).length} of ${toolsets.length} enabled` },
    { key: 'mcp', icon: jsx(IconPlug, {}), t1: 'MCP servers', t2: `${mcp.filter(i => i.enabled).length} of ${mcp.length} connected` },
    { key: 'soul', icon: jsx(IconFile, {}), t1: 'Soul', t2: soulLine }
  ]

  return jsxs('div', {
    children: [
      jsx(GroupHead, {
        title: 'Capabilities',
        right: jsx('button', { type: 'button', className: 'bp-link', onClick: () => onJump('model'), children: 'Edit' })
      }),
      jsx(CardList, {
        children: rows.map(r => jsxs('button', {
          type: 'button', className: 'bp-item',
          onClick: () => onJump(r.key),
          children: [
            jsx('span', { className: 'bp-ic bp-ic-dim', children: r.icon }),
            jsxs('span', { className: 'bp-tx', children: [jsx('span', { className: 'bp-t1', children: r.t1 }), jsx('span', { className: 'bp-t2', children: r.t2 })] }),
            jsx(IconChev, {})
          ]
        }, r.key))
      })
    ]
  })
}

// ---------- Settings tab: Model, Behaviour, Soul, Capabilities ----------
function ModelSection({ profile, desc, refetch }) {
  const qc = useQueryClient()
  const opts = useQuery({
    queryKey: [ID, 'model-options'],
    queryFn: () => req('model.options', { include_unconfigured: false, explicit_only: false }, 30000),
    staleTime: 120000, retry: false
  })
  const cur = desc?.model || {}
  const [prov, setProv] = useState(cur.provider || '')
  const [model, setModel] = useState(cur.default || '')
  const [confirm, setConfirm] = useState(null)
  useEffect(() => { setProv(cur.provider || ''); setModel(cur.default || ''); setConfirm(null) }, [profile, cur.provider, cur.default])
  const providers = (opts.data?.providers || []).filter(p => p && p.slug)
  const pRow = providers.find(p => p.slug === prov)
  const models = (pRow?.models || []).map(m => typeof m === 'string' ? m : (m?.id || m?.name)).filter(Boolean)
  const modelOpts = [...new Set([...(model && !models.includes(model) ? [model] : []), ...models])].map(m => ({ value: m, label: m }))
  const provOpts = [...(prov && !pRow ? [{ value: prov, label: prov }] : []), ...providers.map(p => ({ value: p.slug, label: p.name || p.slug }))]
  const dirty = prov !== (cur.provider || '') || model !== (cur.default || '')
  const save = async (force = false) => {
    try {
      const r = await req('profiles.configure', { name: profile, provider: prov, model, ...(force ? { confirm_expensive_model: true } : {}) })
      if (r?.confirm_required) { setConfirm(r.confirm_message || 'This model needs confirmation.'); return }
      setConfirm(null); say(`Model set to ${model}`); refetch(); qc.invalidateQueries({ queryKey: [ID] })
    } catch (e) { say(errMsg(e), 'error') }
  }
  return jsxs('div', {
    children: [
      jsx(GroupHead, { title: 'Model' }),
      jsxs(CardList, {
        children: [
          jsx(Row, { label: 'Provider', children: jsx(Sel, { value: prov, options: provOpts, onChange: v => { setProv(v); setModel('') }, placeholder: opts.isLoading ? 'Loading…' : 'Provider' }) }),
          jsx(Row, { label: 'Model', children: jsx(Sel, { value: model, options: modelOpts, onChange: setModel, placeholder: 'Model' }) }),
          confirm ? jsxs('div', { className: 'bp-warn', children: [jsx('div', { children: confirm }), jsx(Button, { size: 'sm', onClick: () => save(true), children: 'Use anyway' })] }) : null,
          dirty && prov && model ? jsx('div', { className: 'bp-actions bp-pad', children: jsx(Button, { size: 'sm', onClick: () => save(false), children: 'Save model' }) }) : null
        ]
      })
    ]
  })
}

function BehaviourSection({ profile }) {
  const q = useQuery({
    queryKey: [ID, 'behaviour', profile],
    queryFn: async () => {
      const [r, f] = await Promise.all([
        req('config.get', { key: 'reasoning', profile }).catch(() => null),
        req('config.get', { key: 'fast', profile }).catch(() => null)
      ])
      return { effort: r?.value || 'medium', fast: f?.value === 'fast' || f?.value === 'ultrafast' }
    },
    staleTime: 10000
  })
  const set = async (key, value, label) => {
    try { await req('config.set', { key, value, profile, scope: 'global' }); say(label); q.refetch() } catch (e) { say(errMsg(e), 'error') }
  }
  return jsxs('div', {
    children: [
      jsx(GroupHead, { title: 'Behaviour' }),
      jsxs(CardList, {
        children: [
          jsx(Row, { label: 'Effort', hint: 'Reasoning depth', children: jsx(Sel, { value: q.data?.effort, options: EFFORTS.map(e => ({ value: e, label: e })), onChange: v => set('reasoning', v, `Effort set to ${v}`) }) }),
          jsx(Row, { label: 'Fast mode', hint: 'Priority tier when supported', children: jsx(PillToggle, { checked: !!q.data?.fast, label: 'Fast mode', onChange: v => set('fast', v ? 'fast' : 'normal', v ? 'Fast mode on' : 'Fast mode off') }) })
        ]
      })
    ]
  })
}

function SoulSection({ profile, desc, refetch }) {
  const [soul, setSoul] = useState(desc?.soul || '')
  const [d, setD] = useState(desc?.description || '')
  useEffect(() => { setSoul(desc?.soul || ''); setD(desc?.description || '') }, [profile, desc?.soul, desc?.description])
  const dirty = soul !== (desc?.soul || '') || d !== (desc?.description || '')
  const save = async () => {
    try {
      const r = await req('profiles.configure', { name: profile, soul, description: d })
      if (r?.applied && Object.values(r.applied).some(v => !v)) throw new Error('Some fields were not saved')
      say('Soul saved'); refetch()
    } catch (e) { say(errMsg(e), 'error') }
  }
  return jsxs('div', {
    children: [
      jsx(GroupHead, { title: 'Soul' }),
      jsx(CardList, {
        children: jsxs('div', {
          className: 'bp-form',
          children: [
            jsx('div', { className: 'bp-lbl', children: 'Description' }),
            jsx(Input, { value: d, onChange: e => setD(e.target.value), placeholder: 'What this bot does' }),
            jsx('div', { className: 'bp-lbl', children: 'SOUL.md' }),
            jsx(Textarea, { className: 'bp-soul', value: soul, onChange: e => setSoul(e.target.value), placeholder: 'Personality, role, tone…' }),
            dirty ? jsxs('div', {
              className: 'bp-actions',
              children: [
                jsx(Button, { size: 'sm', variant: 'ghost', onClick: () => { setSoul(desc?.soul || ''); setD(desc?.description || '') }, children: 'Revert' }),
                jsx(Button, { size: 'sm', onClick: save, children: 'Save' })
              ]
            }) : null
          ]
        })
      })
    ]
  })
}

function ToggleList({ title, items, onToggle, empty, sub, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  useEffect(() => { if (defaultOpen) setOpen(true) }, [defaultOpen])
  const on = items.filter(i => i.enabled).length
  return jsxs('div', {
    children: [
      jsx(GroupHead, {
        title: `${title} · ${on}/${items.length}`,
        right: items.length ? jsx('button', { type: 'button', className: 'bp-link', onClick: () => setOpen(o => !o), children: open ? 'Hide' : 'Show' }) : null
      }),
      open || !items.length
        ? jsx(CardList, {
            children: !items.length
              ? jsx(Muted, { children: empty })
              : items.map(i => jsx(Row, {
                  label: i.label || i.name, hint: sub ? sub(i) : null,
                  children: jsx(PillToggle, { checked: !!i.enabled, label: i.label || i.name, onChange: v => onToggle(i, v) })
                }, i.name))
          })
        : null
    ]
  })
}

function CapabilitySections({ profile, desc, refetch, focusSection }) {
  const save = async (params, label) => {
    try {
      const r = await req('profiles.configure', { name: profile, ...params })
      if (r?.confirm_required) throw new Error(r.confirm_message || 'Needs confirmation')
      say(label); refetch()
    } catch (e) { say(errMsg(e), 'error') }
  }
  const skills = desc?.skills || [], toolsets = desc?.toolsets || [], mcp = desc?.mcp_servers || []
  return jsxs('div', {
    children: [
      jsx(ToggleList, {
        title: 'Skills', items: skills, empty: 'No skills installed.', defaultOpen: focusSection === 'skills',
        onToggle: (s, v) => save({ disabled_skills: skills.filter(x => (x.name === s.name ? !v : !x.enabled)).map(x => x.name) }, `${s.name} ${v ? 'enabled' : 'disabled'}`)
      }),
      jsx(ToggleList, {
        title: 'Toolsets', items: toolsets, empty: 'No toolsets.', defaultOpen: focusSection === 'toolsets',
        sub: t => t.description ? t.description.slice(0, 80) : (t.tool_count ? `${t.tool_count} tools` : ''),
        onToggle: (t, v) => save({ enabled_toolsets: toolsets.filter(x => (x.name === t.name ? v : x.enabled)).map(x => x.name) }, `${t.label || t.name} ${v ? 'enabled' : 'disabled'}`)
      }),
      jsx(ToggleList, {
        title: 'MCP servers', items: mcp, empty: 'No MCP servers.', defaultOpen: focusSection === 'mcp',
        sub: m => m.transport,
        onToggle: (m, v) => save({ enabled_mcp_servers: mcp.filter(x => (x.name === m.name ? v : x.enabled)).map(x => x.name) }, `${m.name} ${v ? 'enabled' : 'disabled'}`)
      })
    ]
  })
}

const IconPin = () => jsx(Svg, { size: 15, d: 'M9.8 2.6 13.4 6.2 11.7 7.9 10.6 7.4 7.9 10.1 8.4 11.6 7.1 12.9 4.8 10.6 2.5 13.5 5.4 11.2 3.1 8.9 4.4 7.6 5.9 8.1 8.6 5.4 8.1 4.3Z', viewBox: '0 0 16 16', strokeWidth: 1.5 })
const IconTrash = () => jsx(Svg, { size: 15, d: 'M4 6h16M9 6V4h6v2M6 6l1 13a1.5 1.5 0 0 0 1.5 1.4h7A1.5 1.5 0 0 0 17 19l1-13' })
const IconUsers = () => jsxs(Svg, { size: 15, children: [
  jsx('circle', { cx: 9, cy: 8.5, r: 3 }),
  jsx('path', { d: 'M3.5 19a5.5 5.5 0 0 1 11 0' }),
  jsx('circle', { cx: 16.5, cy: 9.5, r: 2.2 }),
  jsx('path', { d: 'M15.5 19a4 4 0 0 1 5-3.2' })
] })

function GroupAvatarView({ name, members, pref, size = 76 }) {
  const hostRef = useRef(null)
  const holderRef = useRef({ sig: '', avs: [] })
  const memberKey = members.join(',')

  useEffect(() => {
    const el = hostRef.current
    const bb = window.__bloubBots
    if (!el || !bb?.paintGroupAvatar) return undefined
    bb.paintGroupAvatar(el, holderRef.current, { name, members, size, pref })
    return undefined
  }, [name, memberKey, size, pref?.iconKind, pref?.color, pref?.image, pref?.title])

  useEffect(() => () => {
    for (const av of holderRef.current.avs || []) { try { av.destroy() } catch {} }
    holderRef.current = { sig: '', avs: [] }
  }, [])

  return jsx('span', { className: 'bp-face-mount', ref: hostRef, style: { width: `${size}px`, height: `${size}px` } })
}

function GroupPanel({ info, onRefresh }) {
  const bb = window.__bloubBots
  const colors = bb?.colors || DEFAULT_COLORS
  const fileRef = useRef(null)
  const [editingLook, setEditingLook] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const { name, title, pref, members, workingCount } = info
  const memberNames = members.map(m => m.name)
  const curKind = pref.iconKind || (pref.image ? 'photo' : 'cluster')
  const curColor = pref.color || '#3b93f0'

  useEffect(() => {
    setEditingLook(false)
    setEditingName(false)
  }, [name])

  const update = patch => {
    bb?.setGroupPref?.(name, patch)
    onRefresh()
  }

  const commitName = () => {
    const next = draftName.trim()
    setEditingName(false)
    if (next !== (pref.title || '')) update({ title: next })
  }

  const pickFile = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const url = await (bb?.resizeGroupImage ? bb.resizeGroupImage(file, 256) : resizeImageFile(file, 256))
      update({ image: url, iconKind: 'photo' })
      say('Group photo updated')
    } catch (err) {
      say(errMsg(err), 'error')
    }
  }

  const subParts = [
    `${members.length} ${members.length === 1 ? 'bot' : 'bots'}`,
    workingCount > 0 ? `${workingCount} working` : ''
  ].filter(Boolean)

  return jsxs('div', {
    className: 'bp-root',
    children: [
      jsxs('div', {
        className: 'bp-head',
        children: [
          jsx('button', {
            type: 'button',
            className: pref.pinned ? 'bp-round on' : 'bp-round',
            'aria-label': pref.pinned ? 'Unpin group' : 'Pin group to top',
            title: pref.pinned ? 'Unpin from sidebar top' : 'Pin to sidebar top',
            onClick: () => update({ pinned: !pref.pinned }),
            children: jsx(IconPin, {})
          }),
          jsx('button', {
            type: 'button',
            className: 'bp-round',
            'aria-label': 'Close group panel',
            title: 'Close',
            onClick: () => window.dispatchEvent(new CustomEvent('bb:toggle-bot-panel')),
            children: jsx(IconX, {})
          })
        ]
      }),
      jsxs('div', {
        className: 'bp-profile',
        children: [
          jsxs('button', {
            type: 'button',
            className: editingLook ? 'bp-avatar-btn on' : 'bp-avatar-btn',
            title: 'Customize group avatar',
            'aria-label': 'Customize group avatar',
            'aria-expanded': editingLook,
            onClick: () => setEditingLook(v => !v),
            children: [
              jsx(GroupAvatarView, { members: memberNames, name, pref, size: 76 }),
              jsx('span', { className: 'bp-avatar-edit', 'aria-hidden': true, children: jsx(IconPencil, {}) })
            ]
          }),
          editingName
            ? jsx('input', {
                className: 'bp-name-input',
                autoFocus: true,
                value: draftName,
                placeholder: name,
                onChange: e => setDraftName(e.target.value),
                onBlur: commitName,
                onKeyDown: e => {
                  if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                  if (e.key === 'Escape') { e.preventDefault(); setEditingName(false) }
                },
                'aria-label': 'Group name'
              })
            : jsx('button', {
                type: 'button',
                className: 'bp-name-btn',
                title: 'Click to rename',
                onClick: () => { setDraftName(title); setEditingName(true) },
                children: jsx('h2', { className: 'bp-name', children: title })
              }),
          jsx('div', { className: 'bp-sub', children: subParts.join(' · ') }),
          editingLook ? jsxs('div', {
            className: 'bp-customizer',
            children: [
              jsxs('div', {
                className: 'bp-cust-head',
                children: [
                  jsx('span', { children: 'Customize group' }),
                  jsx('button', { type: 'button', className: 'bp-link', onClick: () => setEditingLook(false), children: 'Done' })
                ]
              }),
              jsx('div', {
                className: 'bp-seg bp-seg-full',
                children: [['cluster', 'Bloubs'], ['badge', 'Badge'], ['photo', 'Photo']].map(([k, lbl]) => jsx('button', {
                  type: 'button',
                  className: curKind === k ? 'on' : '',
                  onClick: () => {
                    if (k === 'photo' && !pref.image) { fileRef.current?.click(); return }
                    update({ iconKind: k })
                  },
                  children: lbl
                }, k))
              }),
              jsx('div', {
                className: 'bp-colors',
                children: colors.map(c => jsx('button', {
                  type: 'button',
                  className: curColor.toLowerCase() === c.toLowerCase() ? 'bp-color on' : 'bp-color',
                  style: { background: c },
                  title: c,
                  onClick: () => update({ color: c, iconKind: curKind === 'photo' ? 'badge' : curKind })
                }, c))
              }),
              jsxs('div', {
                className: 'bp-cust-foot',
                children: [
                  jsx('input', { ref: fileRef, type: 'file', accept: 'image/*', hidden: true, onChange: pickFile }),
                  jsxs('button', {
                    type: 'button', className: 'bp-pill-btn',
                    onClick: () => fileRef.current?.click(),
                    children: [jsx(IconPhoto, {}), jsx('span', { children: pref.image ? 'Change photo' : 'Upload photo' })]
                  }),
                  pref.image ? jsx('button', {
                    type: 'button', className: 'bp-link',
                    onClick: () => update({ image: null, iconKind: 'cluster' }),
                    children: 'Use Bloubs'
                  }) : null
                ]
              })
            ]
          }) : null
        ]
      }),
      jsxs('div', {
        className: 'bp-body',
        children: [
          jsx(GroupHead, {
            title: `Members · ${members.length}`,
            right: info.hasEdit ? jsx('button', { type: 'button', className: 'bp-link', onClick: () => info.triggerEdit(), children: 'Manage' }) : null
          }),
          jsx(CardList, {
            children: !members.length
              ? jsx(Muted, { children: 'No members in this group.' })
              : members.map(m => {
                  const tone = m.status === 'working' ? 'ok' : (m.status === 'failed' || m.status === 'unavailable' ? 'err' : '')
                  return jsxs('button', {
                    type: 'button',
                    className: 'bp-item',
                    title: `Click to @mention ${m.label} · ${m.statusText}`,
                    onClick: () => info.mention(m.name),
                    children: [
                      jsx('span', {
                        className: 'bp-ic',
                        children: jsx(RealBotAvatar, {
                          color: m.look?.color, image: m.look?.image,
                          mode: m.status === 'working' ? 'work' : 'still',
                          shape: m.look?.shape, size: 22
                        })
                      }),
                      jsxs('span', {
                        className: 'bp-tx',
                        children: [
                          jsx('span', { className: 'bp-t1', children: m.look?.title || m.label }),
                          jsx('span', { className: tone ? `bp-t2 bp-tone-${tone}` : 'bp-t2', children: m.statusText })
                        ]
                      }),
                      jsx('span', { className: 'bp-at', children: '@' })
                    ]
                  }, m.name)
                })
          }),
          jsx(GroupHead, { title: 'Settings' }),
          jsxs(CardList, {
            children: [
              jsx(Row, {
                label: 'Pin to top', hint: 'Show beside lead bot in sidebar',
                children: jsx(PillToggle, { checked: Boolean(pref.pinned), label: 'Pin group to top', onChange: v => update({ pinned: v }) })
              }),
              info.hasStop ? jsxs('button', {
                type: 'button', className: 'bp-item',
                onClick: () => info.triggerStop(),
                children: [
                  jsx('span', { className: 'bp-ic bp-ic-dim', children: jsx(IconSpin, {}) }),
                  jsx('span', { className: 'bp-tx', children: jsx('span', { className: 'bp-t1', children: 'Stop current round' }) }),
                  jsx(IconChev, {})
                ]
              }) : null,
              info.hasEdit ? jsxs('button', {
                type: 'button', className: 'bp-item',
                onClick: () => info.triggerEdit(),
                children: [
                  jsx('span', { className: 'bp-ic bp-ic-dim', children: jsx(IconUsers, {}) }),
                  jsx('span', { className: 'bp-tx', children: jsx('span', { className: 'bp-t1', children: 'Edit group & members' }) }),
                  jsx(IconChev, {})
                ]
              }) : null,
              info.hasDelete ? jsxs('button', {
                type: 'button', className: 'bp-item bp-item-danger',
                onClick: () => info.triggerDelete(),
                children: [
                  jsx('span', { className: 'bp-ic bp-ic-dim', children: jsx(IconTrash, {}) }),
                  jsx('span', { className: 'bp-tx', children: jsx('span', { className: 'bp-t1', children: 'Delete group' }) }),
                  jsx(IconChev, {})
                ]
              }) : null
            ]
          })
        ]
      })
    ]
  })
}

function InspectorPane() {
  const [, bump] = useState(0)
  const focusedSession = useValue(host.state.focusedStoredSessionId)
  const focusedProfile = useValue(host.state.focusedSessionProfile)

  useEffect(() => {
    const refresh = () => bump(n => n + 1)
    window.addEventListener('bb:group-changed', refresh)
    window.addEventListener('bb:look-changed', refresh)
    return () => {
      window.removeEventListener('bb:group-changed', refresh)
      window.removeEventListener('bb:look-changed', refresh)
    }
  }, [])

  const groupInfo = window.__bloubBots?.getActiveGroup?.() || null
  if (groupInfo) {
    return jsx(GroupPanel, { info: groupInfo, onRefresh: () => bump(n => n + 1) })
  }
  return jsx(BotPanel, { key: `${focusedProfile || ''}:${focusedSession || ''}` })
}

// ---------- pane ----------
function BotPanel() {
  const qc = useQueryClient()
  const profile = String(useValue(host.state.focusedSessionProfile) || useValue(host.state.profile) || 'default').trim() || 'default'
  const busy = Boolean(useValue(host.state.busy))
  const [tab, setTab] = useState('activity')
  const [focusSection, setFocusSection] = useState(null)
  const [editingLook, setEditingLook] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [, bumpLook] = useState(0)

  useEffect(() => {
    setEditingLook(false)
    setEditingName(false)
  }, [profile])

  useEffect(() => {
    const onLook = () => bumpLook(n => n + 1)
    window.addEventListener('bb:look-changed', onLook)
    return () => window.removeEventListener('bb:look-changed', onLook)
  }, [])

  const meta = useQuery({
    queryKey: [ID, 'profiles'],
    queryFn: () => req('profiles.list', { include_sessions: true }),
    staleTime: 30000
  })
  const desc = useQuery({
    queryKey: [ID, 'describe', profile],
    queryFn: () => req('profiles.describe', { name: profile }),
    staleTime: 15000
  })

  const prow = (meta.data?.profiles || []).find(p => p.name === profile)
  const bmeta = prow?.ui_meta?.['hermes-bots'] || {}
  const liveLook = window.__bloubBots?.getLook?.(profile) || {}
  const saved = readSavedAvatars()[profile] || {}
  const title = saved.title || liveLook.title || bmeta.title || prow?.display_name || (profile === 'default' ? 'Hermes' : profile.charAt(0).toUpperCase() + profile.slice(1))
  const color = saved.color || liveLook.color || bmeta.color || '#f4f4f4'
  const shape = saved.shape || liveLook.shape || bmeta.shape || (profile === 'default' ? 'circle' : 'blob')
  const image = saved.image !== undefined ? saved.image : (liveLook.image || null)
  const look = { color, image, shape, title }
  const skillsEnabled = (desc.data?.skills || []).filter(s => s.enabled).length
  const modelLabel = shortModel(desc.data?.model?.default)
  const subParts = [modelLabel, desc.data?.skills ? `${skillsEnabled} skills` : ''].filter(Boolean)
  const subtitle = subParts.join(' · ') || (profile === 'default' ? 'Main profile' : `Profile · ${profile}`)
  const refetch = () => desc.refetch()

  const commitInlineName = async () => {
    const nextTitle = draftName.trim()
    setEditingName(false)
    if (!nextTitle || nextTitle === title) return
    const merged = { ...look, title: nextTitle }
    writeSavedAvatar(profile, merged)
    window.__bloubBots?.setLook?.(profile, { title: nextTitle })
    try {
      const existing = prow?.ui_meta?.['hermes-bots'] && typeof prow.ui_meta['hermes-bots'] === 'object'
        ? { ...prow.ui_meta['hermes-bots'] }
        : {}
      const params = { name: profile, ui_meta: { 'hermes-bots': { ...existing, title: nextTitle, custom: true } } }
      const rev = prow?.ui_meta_revisions?.['hermes-bots']
      if (typeof rev === 'number') params.ui_meta_expected_revisions = { 'hermes-bots': rev }
      await req('profiles.configure', params)
      qc.invalidateQueries({ queryKey: [ID, 'profiles'] })
      meta.refetch()
    } catch (e) {
      say(errMsg(e), 'error')
    }
  }

  const jumpToSettings = section => {
    setFocusSection(section || null)
    setTab('settings')
  }

  return jsxs('div', {
    className: 'bp-root',
    children: [
      jsxs('div', {
        className: 'bp-head',
        children: [
          jsx('button', {
            type: 'button',
            className: tab === 'settings' ? 'bp-round on' : 'bp-round',
            'aria-label': 'Bot settings',
            title: tab === 'settings' ? 'Back to activity' : 'Bot settings',
            onClick: () => setTab(t => (t === 'settings' ? 'activity' : 'settings')),
            children: jsx(IconGear, {})
          }),
          jsx('button', {
            type: 'button',
            className: 'bp-round',
            'aria-label': 'Close bot panel',
            title: 'Close',
            onClick: () => window.dispatchEvent(new CustomEvent('bb:toggle-bot-panel')),
            children: jsx(IconX, {})
          })
        ]
      }),
      jsxs('div', {
        className: 'bp-profile',
        children: [
          jsxs('button', {
            type: 'button',
            className: editingLook ? 'bp-avatar-btn on' : 'bp-avatar-btn',
            title: 'Customize avatar',
            'aria-label': 'Customize avatar',
            'aria-expanded': editingLook,
            onClick: () => setEditingLook(v => !v),
            children: [
              jsx(RealBotAvatar, {
                color, gaze: true, image,
                mode: window.__bloubBots?.resolveMode?.(busy ? 'work' : '', `panel::${profile}`) || (busy ? 'work' : 'idle'),
                shape, size: 76
              }),
              jsx('span', { className: 'bp-avatar-edit', 'aria-hidden': true, children: jsx(IconPencil, {}) })
            ]
          }),
          editingName
            ? jsx('input', {
                className: 'bp-name-input',
                autoFocus: true,
                value: draftName,
                onChange: e => setDraftName(e.target.value),
                onBlur: () => void commitInlineName(),
                onKeyDown: e => {
                  if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
                  if (e.key === 'Escape') { e.preventDefault(); setEditingName(false) }
                },
                'aria-label': 'Bot name'
              })
            : jsx('button', {
                type: 'button',
                className: 'bp-name-btn',
                title: 'Click to rename',
                onClick: () => { setDraftName(title); setEditingName(true) },
                children: jsx('h2', { className: 'bp-name', children: title })
              }),
          jsx('div', { className: 'bp-sub', children: subtitle }),
          editingLook ? jsx(AvatarCustomizer, {
            look, onClose: () => setEditingLook(false), onSaved: () => meta.refetch(), profile, prow
          }) : null,
          jsxs('div', {
            className: 'bp-seg', role: 'tablist', 'aria-label': 'Bot panel sections',
            children: [
              jsx('button', {
                type: 'button', role: 'tab', 'aria-selected': tab === 'activity',
                className: tab === 'activity' ? 'on' : '',
                onClick: () => setTab('activity'),
                children: 'Activity'
              }),
              jsx('button', {
                type: 'button', role: 'tab', 'aria-selected': tab === 'settings',
                className: tab === 'settings' ? 'on' : '',
                onClick: () => setTab('settings'),
                children: 'Settings'
              })
            ]
          })
        ]
      }),
      tab === 'activity'
        ? jsxs('div', {
            className: 'bp-body',
            children: [
              jsx(ScreenSection, { profile }),
              jsx(WorkSection, { canonical: prow?.canonical_session || null, profile, title }),
              jsx(CronSection, { profile }),
              jsx(FilesSection, { fallbackSessionId: prow?.last_session?.id || prow?.canonical_session?.resolved_id || null, profile }),
              desc.data ? jsx(LibraryOverview, { desc: desc.data, onJump: jumpToSettings }) : null
            ]
          })
        : desc.isLoading
          ? jsx(Muted, { children: 'Loading…' })
          : desc.error
            ? jsx(Muted, { children: errMsg(desc.error) })
            : jsxs('div', {
                className: 'bp-body',
                children: [
                  jsx(ModelSection, { profile, desc: desc.data, refetch }),
                  jsx(BehaviourSection, { profile }),
                  jsx(SoulSection, { profile, desc: desc.data, refetch }),
                  jsx(CapabilitySections, { profile, desc: desc.data, refetch, focusSection })
                ]
              })
    ]
  })
}

const CSS = `
.bp-root{height:100%;overflow-y:auto;padding:12px 14px 28px;font-size:13px;color:var(--mg-text,var(--ui-text-primary,#f2f2f2));background:var(--mg-surface,var(--ui-bg-sidebar,#161616))}
.bp-head{display:flex;justify-content:space-between;align-items:center}
.bp-round{width:32px;height:32px;border-radius:50%;border:0;background:var(--mg-raised,#262626);color:var(--mg-text-2,#a3a3a3);display:grid;place-items:center;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 140ms ease}
.bp-round:hover{background:var(--mg-raised-2,#2e2e2e);color:var(--mg-text,#f2f2f2)}
.bp-round.on{background:var(--mg-active,#333);color:var(--mg-text,#f2f2f2)}
.bp-round:active{transform:scale(.95)}
.bp-profile{display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0 12px;text-align:center}
.bp-avatar-btn{position:relative;display:grid;place-items:center;width:82px;height:82px;padding:0;border:0;border-radius:9999px;background:transparent;cursor:pointer;transition:transform 180ms cubic-bezier(.3,1.6,.5,1)}
.bp-avatar-btn:hover{transform:scale(1.04)}
.bp-avatar-btn:active{transform:scale(.96)}
.bp-face-mount{display:grid;place-items:center;line-height:0;pointer-events:none}
.bp-face-img{display:block;border-radius:9999px;object-fit:cover;box-shadow:inset 0 0 0 1px var(--mg-hairline-strong,rgba(255,255,255,.12));pointer-events:none}
.bp-avatar-edit{position:absolute;right:0;bottom:0;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:var(--mg-raised-2,#262626);border:1px solid var(--mg-hairline-strong,rgba(255,255,255,.12));color:var(--mg-text-2,#b0b0b0);opacity:0;transition:opacity 140ms ease,color 140ms ease}
.bp-avatar-btn:is(:hover,:focus-visible,.on) .bp-avatar-edit{opacity:1;color:var(--mg-text,#f2f2f2)}
.bp-customizer{width:100%;margin-top:6px;padding:10px;border-radius:14px;background:var(--mg-raised,#1c1c1e);border:1px solid var(--mg-hairline,rgba(255,255,255,.07));display:flex;flex-direction:column;gap:10px;text-align:left}
.bp-cust-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:500;color:var(--mg-text-2,#b0b0b0)}
.bp-cust-name input{height:30px;font-size:12.5px}
.bp-shapes{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.bp-shape{height:40px;border-radius:9px;border:1px solid transparent;background:transparent;display:grid;place-items:center;cursor:pointer;transition:background-color 120ms ease,border-color 120ms ease}
.bp-shape:hover{background:var(--mg-hover,rgba(255,255,255,.04))}
.bp-shape.on{background:var(--mg-active,rgba(255,255,255,.08));border-color:var(--mg-hairline-strong,rgba(255,255,255,.14))}
.bp-colors{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:2px 0}
.bp-color{width:18px;height:18px;border-radius:50%;border:0;padding:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);transition:transform 140ms ease}
.bp-color:hover{transform:scale(1.14)}
.bp-color.on{box-shadow:0 0 0 2px var(--mg-raised,#1c1c1e),0 0 0 3.5px var(--mg-primary,#fff)}
.bp-color-pick{position:relative;display:grid;place-items:center;background:var(--mg-raised-2,#28282a);color:var(--mg-text-2,#b0b0b0);font-size:13px;line-height:1;overflow:hidden}
.bp-color-pick input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}
.bp-cust-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:2px}
.bp-pill-btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid var(--mg-hairline-strong,rgba(255,255,255,.11));border-radius:8px;background:var(--mg-raised-2,#232325);color:var(--mg-text-2,#d0d0d0);font-size:12px;cursor:pointer;transition:background-color 120ms ease,color 120ms ease}
.bp-pill-btn:hover{background:var(--mg-active,rgba(255,255,255,.1));color:var(--mg-text,#f2f2f2)}
.bp-name-btn{border:0;background:transparent;padding:2px 8px;border-radius:8px;cursor:pointer;transition:background-color 140ms ease}
.bp-name-btn:hover{background:var(--mg-hover,rgba(255,255,255,.05))}
.bp-name{margin:0;font-size:17px;font-weight:500;letter-spacing:-.01em;color:var(--mg-text,#f2f2f2)}
.bp-name-input{width:170px;height:28px;padding:0 8px;border-radius:8px;border:1px solid var(--mg-hairline-strong,rgba(255,255,255,.16));background:var(--mg-raised,#1c1c1e);color:var(--mg-text,#f2f2f2);font-size:15px;font-weight:500;text-align:center;outline:none}
.bp-active-pill{flex:none;font-size:11px;font-weight:500;color:var(--mg-text-2,#b0b0b0);background:var(--mg-raised-2,#28282a);padding:2px 7px;border-radius:999px}
.bp-seg-full{display:grid;grid-template-columns:repeat(3,1fr);width:100%;background:var(--mg-surface,#141416);border:1px solid var(--mg-hairline,rgba(255,255,255,.07));border-radius:9px;margin-top:0}
.bp-seg-full button{height:26px;border-radius:7px;font-size:12px}
.bp-at{flex:none;font-size:12px;color:var(--mg-text-4,#6f6f6f);opacity:0;transition:opacity 120ms ease}
.bp-item:hover .bp-at{opacity:1}
.bp-tone-ok{color:#3fb26b!important}
.bp-tone-err{color:#e5534b!important}
.bp-item-danger .bp-t1,.bp-item-danger .bp-ic{color:#e5534b}
.bp-sub{font-size:12.5px;color:var(--mg-text-3,#8e8e8e);margin-top:-3px}
.bp-seg{display:inline-flex;gap:2px;padding:3px;border-radius:999px;margin-top:4px}
.bp-seg button{height:28px;padding:0 12px;border:0;border-radius:999px;background:transparent;font-size:13px;color:var(--mg-text-3,#8e8e8e);cursor:pointer;transition:background-color 140ms ease,color 140ms ease}
.bp-seg button:hover{color:var(--mg-text-2,#b0b0b0)}
.bp-seg button.on{background:var(--mg-raised-2,#262626);color:var(--mg-text,#f2f2f2)}
.bp-body{display:flex;flex-direction:column}
.bp-h3{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:500;color:var(--mg-text-3,#8e8e8e);padding:16px 2px 7px}
.bp-head-actions{display:inline-flex;align-items:center;gap:8px}
.bp-cardlist{background:var(--mg-raised,#1c1c1e);border:1px solid var(--mg-hairline,rgba(255,255,255,.07));border-radius:14px;padding:4px;display:flex;flex-direction:column;gap:1px}
.bp-item{width:100%;display:flex;align-items:center;gap:10px;padding:8px 8px;border:0;border-radius:10px;background:transparent;color:inherit;text-align:left;cursor:pointer;transition:background-color 140ms ease}
.bp-item:hover{background:var(--mg-raised-2,#232325)}
.bp-item-on{background:var(--mg-active,rgba(255,255,255,.07))}
.bp-ic{width:18px;height:18px;flex:none;display:grid;place-items:center}
.bp-ic-dim{color:var(--mg-text-2,#a3a3a3)}
.bp-tx{flex:1;min-width:0;display:flex;flex-direction:column}
.bp-t1{font-size:13px;line-height:1.3;color:var(--mg-text,#f2f2f2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp-t2{font-size:12px;line-height:1.3;color:var(--mg-text-3,#8e8e8e);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp-chev{color:var(--mg-text-4,#6f6f6f);flex:none}
.bp-more{display:block;width:100%;border:0;background:transparent;text-align:center;font-size:12.5px;color:var(--mg-text-2,#a3a3a3);padding:7px 0 5px;border-radius:8px;cursor:pointer}
.bp-more:hover{color:var(--mg-text,#f2f2f2);background:var(--mg-hover,rgba(255,255,255,.04))}
.bp-ok-ic{width:18px;height:18px;border-radius:50%;background:#3fb26b;color:#0d2416;display:grid;place-items:center}
.bp-spin{color:#3fb26b;animation:bp-rot 1s steps(8) infinite}
@keyframes bp-rot{to{transform:rotate(360deg)}}
.bp-toggle{width:36px;height:20px;border-radius:10px;border:0;background:#3a3a3a;position:relative;flex:none;cursor:pointer;transition:background-color 180ms ease}
.bp-toggle i{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform 180ms cubic-bezier(.23,1,.32,1)}
.bp-toggle.on{background:#3fb26b}
.bp-toggle.on i{transform:translateX(16px)}
.bp-job-wrap[data-off] .bp-t1,.bp-job-wrap[data-off] .bp-t2{opacity:.65}
.bp-job-detail{padding:4px 10px 8px 36px;display:flex;flex-direction:column;gap:5px}
.bp-job-p{font-size:12px;color:var(--mg-text-2,#b0b0b0);line-height:1.4;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.bp-srow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 8px;min-height:36px}
.bp-srow-l{min-width:0;flex:1}
.bp-srow-c{flex-shrink:1;min-width:0;max-width:64%;display:flex;align-items:center;justify-content:flex-end}
.bp-sel{width:154px!important;max-width:100%!important;min-width:0!important;height:28px;font-size:12px;overflow:hidden}
.bp-sel > span,.bp-sel [data-slot="select-value"]{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.bp-form{display:flex;flex-direction:column;gap:7px;padding:8px}
.bp-lbl{font-size:11.5px;color:var(--mg-text-3,#8e8e8e);margin-top:2px}
.bp-soul{min-height:170px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5}
.bp-actions{display:flex;justify-content:flex-end;gap:6px}
.bp-pad{padding:4px 8px 6px}
.bp-link{font-size:12px;font-weight:500;color:var(--mg-text-2,#a3a3a3);cursor:pointer;background:none;border:0;padding:0}
.bp-link:hover{color:var(--mg-text,#f2f2f2)}
.bp-danger{color:var(--mg-text-3,#8e8e8e)}
.bp-muted{font-size:12.5px;color:var(--mg-text-3,#8e8e8e);padding:8px 10px}
.bp-warn{font-size:12px;display:flex;flex-direction:column;gap:6px;padding:8px;margin:4px 8px;border:1px solid var(--mg-hairline-strong,rgba(255,255,255,.11));border-radius:10px}
.bp-screen-row{display:flex;align-items:center;gap:10px;padding:7px 8px}
.bp-screen-ic{position:relative;width:28px;height:28px;border-radius:8px;background:var(--mg-raised-2,#262626);color:var(--mg-text-2,#b0b0b0);display:grid;place-items:center;flex:none}
.bp-screen-dot{position:absolute;right:-2px;top:-2px;width:8px;height:8px;border-radius:9999px;border:2px solid var(--mg-raised,#1c1c1e);background:var(--mg-text-4,#666)}
.bp-screen-dot-live{background:#3fb26b}
.bp-screen-dot-missing{background:#f5b942}
`

export default {
  id: ID,
  name: 'Bot Panel',
  register(ctx) {
    panelCtx = ctx
    let styleEl = document.getElementById('bp-styles')
    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = 'bp-styles'
      styleEl.textContent = CSS
      document.head.appendChild(styleEl)
    }
    let unregister = null
    let disposed = false
    let open = false

    const sync = () => {
      if (disposed) return
      if (open) {
        if (!unregister) {
          unregister = ctx.register({
            id: PANE,
            area: 'panes',
            title: 'Bot',
            data: { placement: 'right', width: '300px' },
            render: () => jsx(InspectorPane, {})
          })
        }
      } else if (unregister) {
        try { unregister() } catch {}
        unregister = null
      }
    }

    const paneVis = () => typeof host.paneVisibility === 'function' ? !!host.paneVisibility(PANE_ID).get() : !!unregister
    let lastToggle = 0
    const toggle = () => {
      const now = Date.now()
      if (now - lastToggle < 350) return
      lastToggle = now
      if (open && unregister && !paneVis()) open = false
      open = !open
      sync()
      if (!open) return
      if (typeof host.undismissPane === 'function') host.undismissPane(PANE_ID)
      const later = ctx.setTimeout || setTimeout
      later(() => { if (open && !paneVis()) host.revealPane?.(PANE_ID) }, 80)
    }

    window.addEventListener('bb:toggle-bot-panel', toggle)
    ctx.onDispose(() => {
      disposed = true
      if (panelCtx === ctx) panelCtx = null
      window.removeEventListener('bb:toggle-bot-panel', toggle)
      document.getElementById('bp-styles')?.remove()
      try { unregister?.() } catch {}
      unregister = null
    })
  }
}
