// ── Usage limits: glanceable subscription quotas at the bottom-left sidebar ─
// Reads live subscription usage windows (`usage.windows`, `usage.accounts`,
// `plan_usage.gauges`, `limit`) from Hermes' `model.options` RPC, deduplicates
// providers that share the same underlying OAuth account (e.g. `anthropic` and
// `claude-subscription-directsdk-experimental`), and renders each window with
// its remaining percentage, colour-coded progress ring, and reset countdown.

const USAGE_POLL_MS = 60_000
const USAGE_COLD_RETRY_MS = 4_000
const USAGE_FOCUS_MIN_MS = 25_000
const USAGE_PINNED_KEY = 'monograph.usage.pinned'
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

function usageFormatReset(ms, nowMs, compact = false) {
  if (!ms || ms <= nowMs) {
    return ''
  }

  const totalMin = Math.max(1, Math.round((ms - nowMs) / 60_000))
  const prefix = compact ? '' : 'Resets in '

  if (totalMin < 60) {
    return `${prefix}${totalMin}m`
  }

  const hours = Math.floor(totalMin / 60)
  const mins = totalMin % 60

  if (hours < 24) {
    return mins ? `${prefix}${hours}h ${mins}m` : `${prefix}${hours}h`
  }

  const days = Math.floor(hours / 24)
  const remH = hours % 24

  return remH ? `${prefix}${days}d ${remH}h` : `${prefix}${days}d`
}

function usageRenderKey(groups, collapsed, nowMs) {
  const parts = [collapsed ? '1' : '0']

  for (const g of groups) {
    parts.push(g.name)

    for (const w of g.windows) {
      parts.push(`${w.label}=${w.remaining}@${usageFormatReset(w.resetMs, nowMs, true)}`)
    }
  }

  return parts.join('|')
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

  const addMetered = (name, windows) => {
    const sorted = [...windows].sort((a, b) => usageWindowOrder(a.label) - usageWindowOrder(b.label))
    const fp = usageFingerprint(name, sorted)

    if (seenFingerprints.has(fp)) {
      return
    }

    seenFingerprints.add(fp)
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
      }
    }
  }

  return metered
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

function usageReadPinned() {
  try {
    return window.localStorage.getItem(USAGE_PINNED_KEY) === '1'
  } catch {
    return false
  }
}

function usageWritePinned(value) {
  try {
    window.localStorage.setItem(USAGE_PINNED_KEY, value ? '1' : '0')
  } catch {
    // Storage unavailable.
  }
}

MODULES.push({
  id: 'usage-limits',
  start() {
    let disposed = false
    let pinned = usageReadPinned()
    let groups = []
    let inflight = null
    let lastFetched = 0
    let lastRenderKey = ''
    let lastFootH = -1
    let lastBoxH = -1
    let coldRetried = false
    let discoveredProfiles = false
    const meteredProfiles = new Set(['default'])
    let coldTimer = 0
    let busyTimer = 0
    let pollTimer = 0
    let mountTimer = 0
    let mountedZone = null

    const openProviderSettings = () => {
      try {
        if (typeof sdk.host?.navigate === 'function') {
          sdk.host.navigate('/settings')

          return
        }
      } catch {
        // Fall through to surface registry.
      }

      const settingsSurface = SHARED.surfaces?.find?.(s => s?.key === 'settings')

      settingsSurface?.run?.()
    }

    const setPinned = (next, dismissHover = false) => {
      pinned = Boolean(next)
      usageWritePinned(pinned)

      const box = document.getElementById('mg-usage-limits')

      if (box) {
        box.toggleAttribute('data-mg-pinned', pinned)

        if (dismissHover && !pinned) {
          box.setAttribute('data-mg-dismissed', '')
        } else {
          box.removeAttribute('data-mg-dismissed')
        }

        const head = box.querySelector('.mg-usage-head')

        head?.setAttribute('aria-expanded', String(pinned))
      }

      if (pinned) {
        void fetchUsage(false)
      }
    }

    const clearZoneSpace = () => {
      if (mountedZone) {
        mountedZone.style.removeProperty('--mg-usage-h')
        mountedZone.style.removeProperty('--mg-footer-h')
        mountedZone = null
      }

      lastFootH = -1
      lastBoxH = -1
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

      if (footH !== lastFootH) {
        lastFootH = footH
        hostEl.style.setProperty('--mg-footer-h', `${footH}px`)
      }

      if (boxH !== lastBoxH) {
        lastBoxH = boxH
        hostEl.style.setProperty('--mg-usage-h', `${boxH}px`)
      }
    }

    const render = (force = false) => {
      if (disposed) {
        return
      }

      const existing = document.getElementById('mg-usage-limits')

      if (!groups.length) {
        if (existing) {
          existing.remove()
        }

        lastRenderKey = ''
        clearZoneSpace()

        return
      }

      const isPortal = document.documentElement.getAttribute('data-shell') === 'portal'
      const hostEl =
        (isPortal ? document.querySelector('[data-slot="sidebar"]') : null) ||
        document.querySelector('[data-bb-left-zone]') ||
        document.querySelector('[data-slot="sidebar-content"]') ||
        document.querySelector('[data-slot="sidebar-inner"]')

      if (!hostEl) {
        return
      }

      const footer =
        hostEl.querySelector(':scope > #mg-b-foot') ||
        hostEl.querySelector(':scope > #mf-footer')
      const nowMs = Date.now()
      const nextKey = usageRenderKey(groups, pinned, nowMs)
      const properlyPlaced =
        existing && existing.parentElement === hostEl && (!footer || existing.nextElementSibling === footer)

      // Zero DOM churn & zero layout read when nothing changed.
      if (!force && properlyPlaced && nextKey === lastRenderKey) {
        return
      }

      let box = existing

      if (!box) {
        box = document.createElement('section')
        box.id = 'mg-usage-limits'
        box.className = 'mg-usage-mini'
        box.setAttribute('aria-label', 'Usage limits')
        box.addEventListener('mouseleave', () => {
          box.removeAttribute('data-mg-dismissed')
        })
        box.addEventListener('mouseenter', () => {
          void fetchUsage(false)
        })
        box.addEventListener('contextmenu', event => {
          event.preventDefault()
          event.stopPropagation()
          openProviderSettings()
        })
      }

      if (!properlyPlaced) {
        if (footer) {
          hostEl.insertBefore(box, footer)
        } else {
          hostEl.appendChild(box)
        }
      }

      const frag = document.createDocumentFragment()

      // Floating popover shown on hover or while toggled open (pinned).
      const pop = document.createElement('div')

      pop.className = 'mg-usage-popover'
      pop.setAttribute('role', 'region')
      pop.setAttribute('aria-label', 'Usage details')

      const popHead = document.createElement('div')

      popHead.className = 'mg-usage-pop-head'

      const popTitle = document.createElement('span')

      popTitle.className = 'mg-usage-pop-title'
      popTitle.textContent = 'Usage limits'

      const refreshBtn = document.createElement('button')

      refreshBtn.type = 'button'
      refreshBtn.className = 'mg-usage-refresh'
      refreshBtn.title = 'Refresh usage'
      refreshBtn.setAttribute('aria-label', 'Refresh usage')
      refreshBtn.textContent = '↻'
      refreshBtn.onclick = event => {
        event.stopPropagation()
        void fetchUsage(true)
      }
      popHead.append(popTitle, refreshBtn)
      pop.appendChild(popHead)

      const body = document.createElement('div')

      body.className = 'mg-usage-body'

      for (const group of groups) {
        const sec = document.createElement('div')

        sec.className = 'mg-usage-group'

        const gTitle = document.createElement('button')

        gTitle.type = 'button'
        gTitle.className = 'mg-usage-provider'
        gTitle.textContent = group.name
        gTitle.title = 'Open provider settings'
        gTitle.onclick = () => openProviderSettings()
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

      pop.appendChild(body)
      frag.appendChild(pop)

      // Compact single-line toggle trigger anchored above the sidebar footer.
      const head = document.createElement('button')

      head.type = 'button'
      head.className = 'mg-usage-head'
      head.setAttribute('aria-expanded', String(pinned))
      head.title = 'Hover to inspect, click to pin/unpin (right-click for Settings)'
      head.onclick = () => {
        setPinned(!pinned, true)
      }

      const headLeft = document.createElement('span')

      headLeft.className = 'mg-usage-head-l'

      const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg')

      chev.setAttribute('viewBox', '0 0 16 16')
      chev.setAttribute('width', '12')
      chev.setAttribute('height', '12')
      chev.setAttribute('fill', 'none')
      chev.setAttribute('stroke', 'currentColor')
      chev.setAttribute('stroke-width', '1.8')
      chev.setAttribute('stroke-linecap', 'round')
      chev.setAttribute('stroke-linejoin', 'round')
      chev.setAttribute('aria-hidden', 'true')
      chev.setAttribute('class', 'mg-usage-chev')
      const chevPath = document.createElementNS('http://www.w3.org/2000/svg', 'path')

      chevPath.setAttribute('d', 'm4.5 9.5 3.5-3.5 3.5 3.5')
      chev.appendChild(chevPath)

      const title = document.createElement('span')

      title.className = 'mg-usage-title'
      title.textContent = 'Usage'
      headLeft.append(chev, title)
      head.appendChild(headLeft)

      const allWins = groups.flatMap(g => g.windows)
      const tightest = [...allWins].sort((a, b) => a.remaining - b.remaining)[0]

      if (tightest) {
        const tone = usageTone(tightest.remaining)
        const shortReset = tone === 'crit' ? usageFormatReset(tightest.resetMs, nowMs, true) : ''
        const sum = document.createElement('span')

        sum.className = 'mg-usage-summary'
        sum.dataset.tone = tone
        sum.append(
          document.createTextNode(shortReset ? `${tightest.remaining}% · ${shortReset}` : `${tightest.remaining}% left`),
          usageRingSvg(tightest.remaining, tone)
        )
        head.appendChild(sum)
      }

      frag.appendChild(head)

      box.replaceChildren(frag)
      box.toggleAttribute('data-mg-pinned', pinned)
      lastRenderKey = nextKey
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
      const isDiscovery = !discoveredProfiles && knownProfiles.length > 0
      const targets = isDiscovery
        ? [...new Set(['default', activeProfile, ...knownProfiles].filter(Boolean))].slice(0, 6)
        : [...new Set(['default', activeProfile, ...meteredProfiles].filter(Boolean))]

      inflight = (async () => {
        const optionResults = await Promise.all(
          targets.map(profile =>
            sdk.host
              .request(
                'model.options',
                profile === 'default'
                  ? { explicit_only: false, include_unconfigured: false }
                  : { explicit_only: false, include_unconfigured: false, profile },
                25_000
              )
              .then(res => ({ profile, res }))
              .catch(() => ({ profile, res: null }))
          )
        )

        if (disposed) {
          return
        }

        const nowMs = Date.now()
        const merged = []

        if (isDiscovery) {
          discoveredProfiles = true
        }

        for (const { profile, res } of optionResults) {
          if (Array.isArray(res?.providers)) {
            merged.push(...res.providers)

            if (usageExtract(res.providers, nowMs).length > 0) {
              meteredProfiles.add(profile)
            }
          }
        }

        lastFetched = nowMs
        groups = usageExtract(merged, nowMs)
        render()

        // First read warms Hermes' background usage cache; re-read once shortly after.
        if (!groups.length && !coldRetried) {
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
        discoveredProfiles = false
        void fetchUsage(true)
      }
    })

    if (typeof stopGateway === 'function') {
      undo.push(stopGateway)
    }

    if (typeof SHARED.profiles?.subscribe === 'function') {
      undo.push(
        SHARED.profiles.subscribe(() => {
          if (!discoveredProfiles && (SHARED.profiles.snapshot?.()?.items?.length || 0) > 1) {
            void fetchUsage(true)
          }
        })
      )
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

    const onOutsideDown = event => {
      if (!pinned) {
        return
      }

      const box = document.getElementById('mg-usage-limits')

      if (box && !box.contains(event.target)) {
        setPinned(false)
      }
    }

    const onKeyDown = event => {
      if (pinned && event.key === 'Escape') {
        event.preventDefault()
        setPinned(false, true)
      }
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('pointerdown', onOutsideDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    undo.push(() => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
      window.removeEventListener('pointerdown', onOutsideDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
    })

    // Lightweight check: re-attaches after sidebar mode swaps or minute rollovers, no-op otherwise.
    mountTimer = window.setInterval(() => {
      if (!document.hidden && groups.length) {
        render()
      }
    }, 10_000)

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
