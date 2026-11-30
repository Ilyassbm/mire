// ── Usage limits: glanceable subscription quotas at the bottom-left sidebar ─
// Reads live subscription usage windows (`usage.windows`, `usage.accounts`,
// `plan_usage.gauges`, `limit`) from Hermes' `model.options` RPC, deduplicates
// providers that share the same underlying OAuth account (e.g. `anthropic` and
// `claude-subscription-directsdk-experimental`), and renders each window with
// its remaining percentage, colour-coded progress ring, and reset countdown.
// Other authenticated providers without a quota API are listed quietly below.

const USAGE_POLL_MS = 60_000
const USAGE_COLD_RETRY_MS = 4_000
const USAGE_FOCUS_MIN_MS = 25_000
const USAGE_ACTIVITY_DAYS = 7
const USAGE_COLLAPSED_KEY = 'monograph.usage.collapsed'
const USAGE_RING_R = 7.5
const USAGE_RING_C = 2 * Math.PI * USAGE_RING_R

const usageParseMs = value => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000
  }

  const ms = value ? Date.parse(String(value)) : NaN

  return Number.isFinite(ms) ? ms : null
}

function usageProviderLabel(provider) {
  const slug = String(provider?.slug || '').toLowerCase()
  const raw = String(provider?.name || provider?.slug || '').trim()

  if (slug === 'anthropic' || slug.startsWith('claude-subscription')) {
    return 'Claude'
  }

  if (slug === 'openai-codex') {
    return 'Codex'
  }

  if (slug === 'xai-oauth' || slug === 'xai') {
    return 'Grok'
  }

  if (slug === 'mistral-vibe' || slug === 'mistral') {
    return 'Mistral'
  }

  if (slug === 'nous') {
    return 'Nous'
  }

  if (slug === 'openrouter') {
    return 'OpenRouter'
  }

  if (!raw) {
    return ''
  }

  return (
    raw
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+(?:subscription|oauth|directsdk|portal)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || raw
  )
}

function usageWindowLabel(label) {
  const text = String(label || '').trim()

  if (!text) {
    return 'Limit'
  }

  if (/5\s*h|five[-_\s]?hour|current\s+session|^session$/i.test(text)) {
    return '5h limit'
  }

  if (/opus.*(?:week|7\s*d)/i.test(text)) {
    return 'Opus weekly'
  }

  if (/sonnet.*(?:week|7\s*d)/i.test(text)) {
    return 'Sonnet weekly'
  }

  if (/7\s*d|seven[-_\s]?day|current\s+week|this\s+week|^week(?:ly)?$/i.test(text)) {
    return 'Weekly limit'
  }

  if (/24\s*h|daily|^day$/i.test(text)) {
    return 'Daily limit'
  }

  if (/30\s*d|monthly|^month$/i.test(text)) {
    return 'Monthly limit'
  }

  return text
}

function usageWindowOrder(label) {
  if (label === '5h limit') return 0
  if (label === 'Daily limit') return 1
  if (label === 'Weekly limit') return 2
  if (label.includes('weekly')) return 3
  if (label === 'Monthly limit') return 4

  return 5
}

function usageFormatReset(ms, nowMs) {
  if (!ms || ms <= nowMs) {
    return ''
  }

  const totalMin = Math.max(1, Math.round((ms - nowMs) / 60_000))

  if (totalMin < 60) {
    return `Resets in ${totalMin}m`
  }

  const hours = Math.floor(totalMin / 60)
  const mins = totalMin % 60

  if (hours < 24) {
    return mins ? `Resets in ${hours}h ${mins}m` : `Resets in ${hours}h`
  }

  const days = Math.floor(hours / 24)
  const remH = hours % 24

  return remH ? `Resets in ${days}d ${remH}h` : `Resets in ${days}d`
}

function usageTone(remaining) {
  if (remaining <= 10) {
    return 'crit'
  }

  if (remaining <= 25) {
    return 'warn'
  }

  return 'ok'
}

// Fingerprint a set of windows (ignoring sub-minute clock drift) so two
// provider rows pointing at the exact same OAuth login collapse into one.
function usageFingerprint(name, windows) {
  const sig = windows
    .map(w => `${w.label}:${w.remaining}:${w.resetMs ? Math.round(w.resetMs / 60_000) : 0}`)
    .join('|')

  return `${name.toLowerCase()}::${sig}`
}

function usageExtract(providers, nowMs = Date.now()) {
  const metered = []
  const seenFingerprints = new Set()
  const meteredNames = new Set()
  const unmetered = []
  const seenUnmetered = new Set()

  const addMetered = (name, windows) => {
    const sorted = [...windows].sort((a, b) => usageWindowOrder(a.label) - usageWindowOrder(b.label))
    const fp = usageFingerprint(name, sorted)

    if (seenFingerprints.has(fp)) {
      return
    }

    seenFingerprints.add(fp)
    meteredNames.add(name.toLowerCase())
    metered.push({ name, windows: sorted })
  }

  for (const provider of Array.isArray(providers) ? providers : []) {
    if (!provider || typeof provider !== 'object') {
      continue
    }

    const baseName = usageProviderLabel(provider)

    if (!baseName) {
      continue
    }

    let added = false

    // 1. Multi-account credential pool
    const accounts = Array.isArray(provider.usage?.accounts) ? provider.usage.accounts : []

    if (accounts.length) {
      for (let i = 0; i < accounts.length; i++) {
        const acc = accounts[i]
        const wins = (Array.isArray(acc?.windows) ? acc.windows : [])
          .filter(w => Number.isFinite(w?.used_percent))
          .map(w => {
            const used = Math.max(0, Math.min(100, Math.round(w.used_percent)))

            return {
              label: usageWindowLabel(w.label),
              remaining: 100 - used,
              resetMs: usageParseMs(w.resets_at),
              used
            }
          })
          .filter(w => w.resetMs === null || w.resetMs > nowMs)

        if (!wins.length && acc?.state === 'limited') {
          const resetMs = usageParseMs(acc.resets_at)

          if (resetMs === null || resetMs > nowMs) {
            wins.push({ label: 'Rate limit', remaining: 0, resetMs, used: 100 })
          }
        }

        if (wins.length) {
          const suffix = accounts.length > 1 ? ` · ${String(acc.label || i + 1).trim()}` : ''

          addMetered(`${baseName}${suffix}`, wins)
          added = true
        }
      }
    }

    // 2. Single-account subscription windows (Claude, Codex, …)
    if (!added) {
      const wins = (Array.isArray(provider.usage?.windows) ? provider.usage.windows : [])
        .filter(w => Number.isFinite(w?.used_percent))
        .map(w => {
          const used = Math.max(0, Math.min(100, Math.round(w.used_percent)))

          return {
            label: usageWindowLabel(w.label),
            remaining: 100 - used,
            resetMs: usageParseMs(w.resets_at),
            used
          }
        })
        .filter(w => w.resetMs === null || w.resetMs > nowMs)

      if (wins.length) {
        addMetered(baseName, wins)
        added = true
      }
    }

    // 3. Usage-window plan gauges (OpenCode Go, Nous window plan, …)
    if (!added) {
      const gauges = (Array.isArray(provider.plan_usage?.gauges) ? provider.plan_usage.gauges : [])
        .filter(g => Number.isFinite(g?.left_fraction))
        .map(g => {
          const remaining = Math.max(0, Math.min(100, Math.round(g.left_fraction * 100)))

          return {
            label: usageWindowLabel(g.title || g.label),
            remaining,
            resetMs: usageParseMs(g.resets_at_ms),
            used: 100 - remaining
          }
        })
        .filter(g => g.resetMs === null || g.resetMs > nowMs)

      if (gauges.length) {
        addMetered(baseName, gauges)
        added = true
      }
    }

    // 4. Exhausted account-level cooldown without numeric windows
    if (!added && provider.limit?.scope === 'account') {
      const resetMs = usageParseMs(provider.limit.resets_at)

      if (resetMs === null || resetMs > nowMs) {
        addMetered(baseName, [{ label: 'Rate limit', remaining: 0, resetMs, used: 100 }])
        added = true
      }
    }

    // 5. Authenticated providers without a quota endpoint in Hermes
    if (!added && provider.authenticated === true) {
      const key = baseName.toLowerCase()

      if (!seenUnmetered.has(key)) {
        seenUnmetered.add(key)
        unmetered.push(baseName)
      }
    }
  }

  return {
    metered,
    unmetered: unmetered.filter(name => !meteredNames.has(name.toLowerCase()))
  }
}

function usageSessionProvider(session) {
  const billing = String(session?.billing_provider || session?.provider || '').trim()

  if (billing) {
    return usageProviderLabel({ slug: billing, name: billing })
  }

  const model = String(session?.model || '').toLowerCase()

  if (!model) {
    return ''
  }

  if (model.includes('claude')) return 'Claude'
  if (model.includes('grok')) return 'Grok'
  if (model.includes('mistral') || model.includes('codestral') || model.includes('devstral')) return 'Mistral'
  if (model.includes('gemini')) return 'Gemini'
  if (model.includes('deepseek')) return 'DeepSeek'
  if (model.includes('nous') || model.includes('hermes')) return 'Nous'
  if (/\b(?:gpt|o1|o3|o4|codex)\b/.test(model)) return 'OpenAI'

  return ''
}

function usageAggregateSessions(sessions, nowMs = Date.now(), days = USAGE_ACTIVITY_DAYS) {
  const cutoff = nowMs - days * 86_400_000
  const seenIds = new Set()
  const byProvider = new Map()

  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!session || typeof session !== 'object') {
      continue
    }

    const id = String(session.id || session.session_id || '').trim()

    if (id) {
      if (seenIds.has(id)) {
        continue
      }

      seenIds.add(id)
    }

    const ts = usageParseMs(session.last_active ?? session.updated_at ?? session.started_at ?? session.created_at)

    if (ts !== null && ts < cutoff) {
      continue
    }

    const label = usageSessionProvider(session)

    if (!label) {
      continue
    }

    const key = label.toLowerCase()
    const inputTokens = Math.max(0, Number(session.input_tokens) || 0)
    const outputTokens = Math.max(0, Number(session.output_tokens) || 0)
    const cacheTokens =
      Math.max(0, Number(session.cache_read_tokens) || 0) + Math.max(0, Number(session.cache_write_tokens) || 0)
    const tokens = inputTokens + outputTokens + cacheTokens
    const calls = Math.max(0, Number(session.api_call_count) || Number(session.message_count) || 0)
    const rawCost =
      session.actual_cost_usd != null && Number.isFinite(Number(session.actual_cost_usd))
        ? Number(session.actual_cost_usd)
        : Number(session.estimated_cost_usd) || 0
    const costUsd = Math.max(0, rawCost)

    if (tokens <= 0 && calls <= 0 && costUsd <= 0) {
      continue
    }

    const acc = byProvider.get(key) || {
      calls: 0,
      cacheTokens: 0,
      costUsd: 0,
      inputTokens: 0,
      name: label,
      outputTokens: 0,
      sessions: 0,
      tokens: 0
    }

    acc.sessions += 1
    acc.calls += calls
    acc.inputTokens += inputTokens
    acc.outputTokens += outputTokens
    acc.cacheTokens += cacheTokens
    acc.tokens += tokens
    acc.costUsd += costUsd
    byProvider.set(key, acc)
  }

  return byProvider
}

function usageFormatCompactTokens(count) {
  const n = Math.max(0, Number(count) || 0)

  if (n >= 1e9) {
    return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B`
  }

  if (n >= 1e6) {
    return `${(n / 1e6).toFixed(n >= 10e6 ? 0 : 1).replace(/\.0$/, '')}M`
  }

  if (n >= 1e3) {
    return `${(n / 1e3).toFixed(n >= 100e3 ? 0 : 1).replace(/\.0$/, '')}k`
  }

  return String(Math.round(n))
}

function usageFormatCost(usd) {
  const n = Math.max(0, Number(usd) || 0)

  if (n < 0.01) {
    return ''
  }

  return `$${n >= 10 ? n.toFixed(1) : n.toFixed(2)}`
}

function usageFormatActivityValue(stat) {
  if (!stat || (stat.tokens <= 0 && stat.calls <= 0 && stat.costUsd < 0.01)) {
    return 'Idle'
  }

  const cost = usageFormatCost(stat.costUsd)

  if (cost && stat.tokens > 0) {
    return `${cost} · ${usageFormatCompactTokens(stat.tokens)}`
  }

  if (cost) {
    return cost
  }

  if (stat.tokens > 0) {
    return `${usageFormatCompactTokens(stat.tokens)} tok`
  }

  return `${stat.calls} ${stat.calls === 1 ? 'call' : 'calls'}`
}

function usageFormatActivityTooltip(name, stat) {
  if (!stat || (stat.tokens <= 0 && stat.calls <= 0 && stat.costUsd < 0.01)) {
    return `${name}: connected without a quota API (no activity in the last ${USAGE_ACTIVITY_DAYS}d)`
  }

  const parts = []
  const cost = usageFormatCost(stat.costUsd)

  if (cost) {
    parts.push(cost)
  }

  if (stat.calls > 0) {
    parts.push(`${stat.calls} ${stat.calls === 1 ? 'call' : 'calls'}`)
  }

  if (stat.tokens > 0) {
    const breakdown = [`${usageFormatCompactTokens(stat.inputTokens)} in`, `${usageFormatCompactTokens(stat.outputTokens)} out`]

    if (stat.cacheTokens > 0) {
      breakdown.push(`${usageFormatCompactTokens(stat.cacheTokens)} cache`)
    }

    parts.push(`${usageFormatCompactTokens(stat.tokens)} tok (${breakdown.join(' / ')})`)
  }

  if (stat.sessions > 0) {
    parts.push(`${stat.sessions} ${stat.sessions === 1 ? 'chat' : 'chats'}`)
  }

  return `${name} (${USAGE_ACTIVITY_DAYS}d): ${parts.join(' · ')}`
}

function usageBuildActivity(extracted, statsByProvider) {
  const meteredKeys = new Set(extracted.metered.map(g => g.name.split(' · ')[0].trim().toLowerCase()))
  const rows = []
  const seen = new Set()

  for (const name of extracted.unmetered) {
    const key = name.toLowerCase()

    if (seen.has(key) || meteredKeys.has(key)) {
      continue
    }

    seen.add(key)
    rows.push({ name, stat: statsByProvider.get(key) || null })
  }

  for (const [key, stat] of statsByProvider.entries()) {
    if (seen.has(key) || meteredKeys.has(key)) {
      continue
    }

    seen.add(key)
    rows.push({ name: stat.name, stat })
  }

  rows.sort((a, b) => {
    const aActive = a.stat ? 1 : 0
    const bActive = b.stat ? 1 : 0

    if (aActive !== bActive) {
      return bActive - aActive
    }

    if (a.stat && b.stat) {
      if (b.stat.costUsd !== a.stat.costUsd) return b.stat.costUsd - a.stat.costUsd
      if (b.stat.tokens !== a.stat.tokens) return b.stat.tokens - a.stat.tokens
      if (b.stat.calls !== a.stat.calls) return b.stat.calls - a.stat.calls
    }

    return a.name.localeCompare(b.name)
  })

  return rows
}

function usageRingSvg(remaining, tone) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')

  svg.setAttribute('viewBox', '0 0 20 20')
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'mg-usage-ring')
  svg.dataset.tone = tone

  const track = document.createElementNS(ns, 'circle')

  track.setAttribute('cx', '10')
  track.setAttribute('cy', '10')
  track.setAttribute('r', String(USAGE_RING_R))
  track.setAttribute('class', 'mg-usage-ring-track')

  const arc = document.createElementNS(ns, 'circle')
  const filled = Math.max(0, Math.min(USAGE_RING_C, (remaining / 100) * USAGE_RING_C))

  arc.setAttribute('cx', '10')
  arc.setAttribute('cy', '10')
  arc.setAttribute('r', String(USAGE_RING_R))
  arc.setAttribute('class', 'mg-usage-ring-arc')
  arc.setAttribute('stroke-dasharray', `${filled.toFixed(2)} ${USAGE_RING_C.toFixed(2)}`)
  arc.setAttribute('transform', 'rotate(-90 10 10)')

  svg.append(track, arc)

  return svg
}

function usageReadCollapsed() {
  try {
    return window.localStorage.getItem(USAGE_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function usageWriteCollapsed(value) {
  try {
    window.localStorage.setItem(USAGE_COLLAPSED_KEY, value ? '1' : '0')
  } catch {
    // Storage unavailable.
  }
}

MODULES.push({
  id: 'usage-limits',
  start() {
    let disposed = false
    let collapsed = usageReadCollapsed()
    let data = { activity: [], metered: [], stats: new Map(), unmetered: [] }
    let inflight = null
    let lastFetched = 0
    let coldRetried = false
    let coldTimer = 0
    let busyTimer = 0
    let pollTimer = 0
    let mountTimer = 0
    let mountedZone = null

    const hasVisibleUsage = () =>
      data.metered.length > 0 ||
      data.activity.some(row => row.stat && (row.stat.tokens > 0 || row.stat.calls > 0 || row.stat.costUsd >= 0.01))

    const clearZoneSpace = () => {
      if (mountedZone) {
        mountedZone.style.removeProperty('--mg-usage-h')
        mountedZone.style.removeProperty('--mg-footer-h')
        mountedZone = null
      }
    }

    const syncSpace = (hostEl, box) => {
      if (!hostEl?.hasAttribute?.('data-bb-left-zone')) {
        clearZoneSpace()

        return
      }

      if (mountedZone && mountedZone !== hostEl) {
        clearZoneSpace()
      }

      mountedZone = hostEl

      const foot = hostEl.querySelector(':scope > #mf-footer')
      const footH = foot ? Math.ceil(foot.getBoundingClientRect().height) : 0
      const boxH = box ? Math.ceil(box.getBoundingClientRect().height) : 0

      hostEl.style.setProperty('--mg-footer-h', `${footH}px`)
      hostEl.style.setProperty('--mg-usage-h', `${boxH}px`)
    }

    const render = () => {
      if (disposed) {
        return
      }

      const existing = document.getElementById('mg-usage-limits')

      if (!hasVisibleUsage()) {
        existing?.remove()
        clearZoneSpace()

        return
      }

      const hostEl =
        document.querySelector('[data-bb-left-zone]') ||
        document.querySelector('[data-slot="sidebar-content"]') ||
        document.querySelector('[data-slot="sidebar-inner"]')

      if (!hostEl) {
        return
      }

      let box = existing

      if (!box) {
        box = document.createElement('section')
        box.id = 'mg-usage-limits'
        box.className = 'mg-usage-mini'
        box.setAttribute('aria-label', 'Usage limits')
      }

      const footer = hostEl.querySelector(':scope > #mf-footer')

      if (box.parentElement !== hostEl || (footer && box.nextElementSibling !== footer)) {
        if (footer) {
          hostEl.insertBefore(box, footer)
        } else {
          hostEl.appendChild(box)
        }
      }

      const nowMs = Date.now()
      const frag = document.createDocumentFragment()

      // Header row: "Usage" (click to fold/unfold) + tightest summary when folded
      const head = document.createElement('button')

      head.type = 'button'
      head.className = 'mg-usage-head'
      head.setAttribute('aria-expanded', String(!collapsed))
      head.onclick = () => {
        collapsed = !collapsed
        usageWriteCollapsed(collapsed)
        render()

        if (!collapsed) {
          void fetchUsage(false)
        }
      }

      const title = document.createElement('span')

      title.className = 'mg-usage-title'
      title.textContent = 'Usage'
      head.appendChild(title)

      if (collapsed) {
        const allWins = data.metered.flatMap(g => g.windows)
        const tightest = [...allWins].sort((a, b) => a.remaining - b.remaining)[0]

        if (tightest) {
          const tone = usageTone(tightest.remaining)
          const sum = document.createElement('span')

          sum.className = 'mg-usage-summary'
          sum.dataset.tone = tone
          sum.append(document.createTextNode(`${tightest.remaining}% left`), usageRingSvg(tightest.remaining, tone))
          head.appendChild(sum)
        } else {
          const topAct = data.activity.find(row => row.stat)

          if (topAct) {
            const sum = document.createElement('span')

            sum.className = 'mg-usage-summary'
            sum.textContent = `${topAct.name} · ${usageFormatActivityValue(topAct.stat)}`
            head.appendChild(sum)
          }
        }
      } else {
        const refreshBtn = document.createElement('span')

        refreshBtn.className = 'mg-usage-refresh'
        refreshBtn.title = 'Refresh usage'
        refreshBtn.textContent = '↻'
        refreshBtn.onclick = event => {
          event.stopPropagation()
          void fetchUsage(true)
        }
        head.appendChild(refreshBtn)
      }

      frag.appendChild(head)

      if (!collapsed) {
        const body = document.createElement('div')

        body.className = 'mg-usage-body'

        for (const group of data.metered) {
          const sec = document.createElement('div')

          sec.className = 'mg-usage-group'

          const gTitle = document.createElement('div')
          const groupStat = data.stats.get(group.name.split(' · ')[0].trim().toLowerCase())

          gTitle.className = 'mg-usage-provider'
          gTitle.textContent = group.name
          if (groupStat) {
            gTitle.title = usageFormatActivityTooltip(group.name, groupStat)
          }
          sec.appendChild(gTitle)

          for (const w of group.windows) {
            const tone = usageTone(w.remaining)
            const reset = usageFormatReset(w.resetMs, nowMs)
            const row = document.createElement('div')

            row.className = 'mg-usage-win'
            row.dataset.tone = tone
            row.title = `${group.name} · ${w.label}: ${w.remaining}% left (${w.used}% used)${reset ? ` · ${reset}` : ''}`

            const left = document.createElement('div')

            left.className = 'mg-usage-win-l'

            const lbl = document.createElement('div')

            lbl.className = 'mg-usage-win-name'
            lbl.textContent = w.label
            left.appendChild(lbl)

            if (reset) {
              const rst = document.createElement('div')

              rst.className = 'mg-usage-win-reset'
              rst.textContent = reset
              left.appendChild(rst)
            }

            const right = document.createElement('div')

            right.className = 'mg-usage-win-r'

            const pct = document.createElement('span')

            pct.className = 'mg-usage-win-pct'
            pct.textContent = `${w.remaining}% left`
            right.append(pct, usageRingSvg(w.remaining, tone))

            row.append(left, right)
            sec.appendChild(row)
          }

          body.appendChild(sec)
        }

        if (data.activity.length) {
          const actSec = document.createElement('div')

          actSec.className = 'mg-usage-activity'
          if (data.metered.length) {
            actSec.setAttribute('data-mg-divided', '')
          }

          const actHead = document.createElement('div')

          actHead.className = 'mg-usage-act-head'
          actHead.textContent = `Other accounts · ${USAGE_ACTIVITY_DAYS}d`
          actSec.appendChild(actHead)

          for (const item of data.activity) {
            const row = document.createElement('div')
            const idle = !item.stat

            row.className = 'mg-usage-act-row'
            row.toggleAttribute('data-mg-idle', idle)
            row.title = usageFormatActivityTooltip(item.name, item.stat)

            const nameEl = document.createElement('span')

            nameEl.className = 'mg-usage-act-name'
            nameEl.textContent = item.name

            const valEl = document.createElement('span')

            valEl.className = 'mg-usage-act-val'
            valEl.textContent = usageFormatActivityValue(item.stat)

            row.append(nameEl, valEl)
            actSec.appendChild(row)
          }

          body.appendChild(actSec)
        }

        frag.appendChild(body)
      }

      box.replaceChildren(frag)
      box.toggleAttribute('data-collapsed', collapsed)
      syncSpace(hostEl, box)
    }

    const fetchUsage = async (force = false) => {
      if (disposed || inflight || typeof sdk.host?.request !== 'function') {
        return
      }

      if (sdk.host?.state?.gateway?.get?.() !== 'open') {
        return
      }

      if (!force && Date.now() - lastFetched < USAGE_FOCUS_MIN_MS) {
        return
      }

      const activeProfile = String(sdk.host?.state?.focusedSessionProfile?.get?.() || sdk.host?.state?.profile?.get?.() || '').trim()
      const knownProfiles = (SHARED.profiles?.snapshot?.()?.items || []).map(item => item?.name).filter(Boolean)
      const sessionProfiles = [...new Set(['default', activeProfile, ...knownProfiles].filter(Boolean))].slice(0, 8)

      inflight = (async () => {
        const optionCalls = [
          sdk.host.request('model.options', { explicit_only: false, include_unconfigured: false }, 25_000).catch(() => null)
        ]

        if (activeProfile && activeProfile !== 'default') {
          optionCalls.push(
            sdk.host
              .request('model.options', { explicit_only: false, include_unconfigured: false, profile: activeProfile }, 25_000)
              .catch(() => null)
          )
        }

        const sessionCalls =
          typeof sdk.host?.listPersistedSessions === 'function'
            ? sessionProfiles.map(profile =>
                sdk.host.listPersistedSessions(null, { limit: 100, profile }).catch(() => [])
              )
            : []

        const [optionResults, sessionResults] = await Promise.all([
          Promise.all(optionCalls),
          Promise.all(sessionCalls)
        ])

        if (disposed) {
          return
        }

        const merged = []

        for (const res of optionResults) {
          if (Array.isArray(res?.providers)) {
            merged.push(...res.providers)
          }
        }

        const allSessions = []

        for (const res of sessionResults) {
          const list = Array.isArray(res) ? res : Array.isArray(res?.sessions) ? res.sessions : []

          if (list.length) {
            allSessions.push(...list)
          }
        }

        const nowMs = Date.now()
        const extracted = usageExtract(merged, nowMs)
        const stats = usageAggregateSessions(allSessions, nowMs, USAGE_ACTIVITY_DAYS)
        const activity = usageBuildActivity(extracted, stats)

        lastFetched = nowMs
        data = { ...extracted, activity, stats }
        render()

        // First read warms Hermes' background usage cache; re-read once shortly after.
        if (!data.metered.length && !coldRetried) {
          coldRetried = true
          coldTimer = window.setTimeout(() => void fetchUsage(true), USAGE_COLD_RETRY_MS)
        }
      })().finally(() => {
        inflight = null
      })

      await inflight
    }

    const undo = []

    const stopGateway = sdk.host?.state?.gateway?.listen?.(() => {
      if (sdk.host?.state?.gateway?.get?.() === 'open') {
        coldRetried = false
        void fetchUsage(true)
      }
    })

    if (typeof stopGateway === 'function') {
      undo.push(stopGateway)
    }

    let wasBusy = Boolean(sdk.host?.state?.busy?.get?.())
    const stopBusy = sdk.host?.state?.busy?.listen?.(() => {
      const nowBusy = Boolean(sdk.host?.state?.busy?.get?.())

      if (wasBusy && !nowBusy) {
        window.clearTimeout(busyTimer)
        busyTimer = window.setTimeout(() => void fetchUsage(true), 3_000)
      }

      wasBusy = nowBusy
    })

    if (typeof stopBusy === 'function') {
      undo.push(stopBusy)
    }

    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        render()
        void fetchUsage(false)
      }
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    undo.push(() => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    })

    // Keep attached across sidebar mode swaps (Sessions <-> Bots).
    mountTimer = window.setInterval(() => {
      if (!document.hidden && hasVisibleUsage()) {
        render()
      }
    }, 2_000)

    pollTimer = window.setInterval(() => {
      if (!document.hidden) {
        void fetchUsage(true)
      }
    }, USAGE_POLL_MS)

    void fetchUsage(true)

    return () => {
      disposed = true
      window.clearTimeout(coldTimer)
      window.clearTimeout(busyTimer)
      window.clearInterval(pollTimer)
      window.clearInterval(mountTimer)
      undo.forEach(stop => stop())
      document.getElementById('mg-usage-limits')?.remove()
      clearZoneSpace()
    }
  }
})
