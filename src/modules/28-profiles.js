// ── Profiles: inventory, route resolution and sidebar click → new tab ─────
// Keeps a shared list of available profiles (with display title, bot colour
// and connection route) for Home's profile picker, and intercepts clicks on
// sidebar profile/bot rows so clicking a profile opens a fresh empty
// conversation tab for it instead of resuming the single canonical Bot Chat.
// Alt+click still falls through to Hermes' default open path.

const PROFILES_STALE_MS = 10_000
const PROFILES_DEFAULT_COLOR = '#f4f4f4'

let profilesState = { items: [], routes: [], status: 'idle' }
let profilesLoadedAt = 0
let profilesInflight = null
const profilesListeners = new Set()

const profilesSubscribe = listener => {
  profilesListeners.add(listener)

  return () => profilesListeners.delete(listener)
}

const profilesSnapshot = () => profilesState

function profilesSet(patch) {
  profilesState = { ...profilesState, ...patch }
  profilesListeners.forEach(listener => listener())
}

const normalizeProfileName = value => String(value || '').trim() || 'default'

function parseRosterKey(rosterKey) {
  const raw = String(rosterKey || '').trim()

  if (!raw) {
    return { connectionId: '', profile: '' }
  }

  const sep = raw.indexOf('::')

  if (sep < 0) {
    return { connectionId: '', profile: normalizeProfileName(raw) }
  }

  return {
    connectionId: raw.slice(0, sep).trim(),
    profile: normalizeProfileName(raw.slice(sep + 2))
  }
}

function activeConnectionIdNow() {
  const id = String(sdk.host?.state?.connectionId?.get?.() || '').trim()

  return id || 'local'
}

function normalizeRoute(route) {
  if (!route || typeof route !== 'object') {
    return null
  }

  const connectionId = String(route.connectionId || '').trim()
  const profile = normalizeProfileName(route.profile)
  const targetProfile = normalizeProfileName(route.targetProfile || profile)

  if (!connectionId) {
    return null
  }

  return {
    connectionId,
    mode: route.mode === 'remote' ? 'remote' : 'local',
    profile,
    targetProfile
  }
}

function buildProfilesList(rawProfiles, rawRoutes) {
  const routes = (Array.isArray(rawRoutes) ? rawRoutes : []).map(normalizeRoute).filter(Boolean)
  const routeByProfile = new Map()
  const activeConn = activeConnectionIdNow()

  for (const route of routes) {
    const existing = routeByProfile.get(route.profile)

    if (!existing || route.connectionId === activeConn || (route.mode === 'local' && existing.mode !== 'local')) {
      routeByProfile.set(route.profile, route)
    }
  }

  const list = Array.isArray(rawProfiles) ? rawProfiles : []
  const seen = new Set()
  const items = []

  for (const entry of list) {
    const name = normalizeProfileName(entry?.name)

    if (!entry?.name || seen.has(name)) {
      continue
    }

    const botMeta = entry?.ui_meta?.['hermes-bots']

    if (botMeta?.hidden === true) {
      continue
    }

    seen.add(name)

    const color =
      typeof botMeta?.color === 'string' && /^#|^rgb|^hsl/i.test(botMeta.color.trim())
        ? botMeta.color.trim()
        : name === 'default'
          ? PROFILES_DEFAULT_COLOR
          : null
    const label = String(botMeta?.title || entry?.display_name || (name === 'default' ? 'Hermes' : name)).trim() || name
    const route =
      routeByProfile.get(name) ?? {
        connectionId: activeConn,
        mode: activeConn === 'local' ? 'local' : 'remote',
        profile: name,
        targetProfile: name
      }

    items.push({
      color,
      connectionId: route.connectionId,
      label,
      name,
      route
    })
  }

  // Keep the primary (`default`) profile first, preserving backend order for the rest.
  items.sort((a, b) => (a.name === 'default' ? -1 : b.name === 'default' ? 1 : 0))

  return { items, routes }
}

async function profilesLoad(force = false) {
  if (profilesInflight) {
    return profilesInflight
  }

  if (!force && profilesState.status === 'ready' && Date.now() - profilesLoadedAt < PROFILES_STALE_MS) {
    return undefined
  }

  const readList =
    typeof sdk.host?.request === 'function'
      ? () => sdk.host.request('profiles.list', { include_sessions: false }).then(res => res?.profiles ?? [])
      : typeof sdk.host?.profiles?.list === 'function'
        ? () => sdk.host.profiles.list()
        : null

  if (!readList) {
    return undefined
  }

  profilesInflight = (async () => {
    const [rawProfiles, rawRoutes] = await Promise.all([
      readList().catch(() => null),
      typeof sdk.host?.profileRoutes === 'function' ? sdk.host.profileRoutes().catch(() => []) : Promise.resolve([])
    ])

    if (!Array.isArray(rawProfiles)) {
      return
    }

    const { items, routes } = buildProfilesList(rawProfiles, rawRoutes)

    profilesLoadedAt = Date.now()
    profilesSet({ items, routes, status: 'ready' })
  })().finally(() => {
    profilesInflight = null
  })

  return profilesInflight
}

function resolveProfileRoute(target) {
  const { connectionId, profile } =
    typeof target === 'string'
      ? parseRosterKey(target)
      : {
          connectionId: String(target?.route?.connectionId || target?.connectionId || '').trim(),
          profile: normalizeProfileName(target?.route?.profile || target?.name || target?.profile)
        }

  if (!profile) {
    return null
  }

  const explicit = target && typeof target === 'object' ? normalizeRoute(target.route) : null

  if (explicit) {
    return explicit
  }

  const exact =
    connectionId && connectionId !== 'legacy'
      ? profilesState.routes.find(route => route.connectionId === connectionId && route.profile === profile)
      : null

  if (exact) {
    return exact
  }

  const byItem = profilesState.items.find(
    item => item.name === profile && (!connectionId || connectionId === 'legacy' || item.connectionId === connectionId)
  )

  if (byItem?.route) {
    return byItem.route
  }

  const byRoute = profilesState.routes.find(route => route.profile === profile)

  if (byRoute) {
    return byRoute
  }

  const conn = connectionId && connectionId !== 'legacy' ? connectionId : activeConnectionIdNow()

  return {
    connectionId: conn,
    mode: conn === 'local' ? 'local' : 'remote',
    profile,
    targetProfile: profile
  }
}

function openProfileNewTab(target, labelHint = '') {
  if (typeof sdk.host?.newChat !== 'function') {
    return false
  }

  const route = resolveProfileRoute(target)

  if (!route) {
    return false
  }

  const ownerKey = `bot:${route.connectionId}::${route.profile}`
  const item = profilesState.items.find(entry => entry.name === route.profile && entry.connectionId === route.connectionId)
  const label = String(labelHint || item?.label || '').trim()

  if (label && typeof sdk.host?.setWorkspaceOwnerLabel === 'function') {
    try {
      sdk.host.setWorkspaceOwnerLabel(ownerKey, label)
    } catch {
      // Older Desktop builds do not expose setWorkspaceOwnerLabel.
    }
  }

  try {
    sdk.host.newChat(route, {
      workspaceMode: 'bots',
      workspaceOwnerKey: ownerKey
    })

    return true
  } catch {
    try {
      sdk.host.newChat(route.profile)

      return true
    } catch {
      return false
    }
  }
}

SHARED.profiles = {
  load: profilesLoad,
  openTab: openProfileNewTab,
  resolveRoute: resolveProfileRoute,
  snapshot: profilesSnapshot,
  subscribe: profilesSubscribe
}

MODULES.push({
  id: 'profiles',
  start(ctx) {
    const undo = []

    const refresh = (force = false) => {
      if (sdk.host?.state?.gateway?.get?.() === 'open') {
        void profilesLoad(force)
      }
    }

    const stopGateway = sdk.host?.state?.gateway?.listen?.(() => refresh(true))

    if (typeof stopGateway === 'function') {
      undo.push(stopGateway)
    }

    const stopProfile = sdk.host?.state?.profile?.listen?.(() => refresh(false))

    if (typeof stopProfile === 'function') {
      undo.push(stopProfile)
    }

    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        refresh(false)
      }
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    undo.push(() => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    })

    for (const type of ['profiles.changed', 'config.changed']) {
      const stopEvent = ctx.onEvent?.(type, () => {
        profilesLoadedAt = 0
        refresh(true)
      })

      if (typeof stopEvent === 'function') {
        undo.push(stopEvent)
      }
    }

    // Clicking a profile/bot in the sidebar (both the lead hero and any roster
    // row) opens a fresh empty conversation tab for that profile instead of
    // reopening its single canonical chat. Alt+click keeps Hermes' default open.
    const onSidebarProfileClick = event => {
      if (event.defaultPrevented || event.button !== 0 || event.altKey) {
        return
      }

      const target = event.target

      if (!(target instanceof Element)) {
        return
      }

      if (target.closest('[role="menu"], [role="dialog"]')) {
        return
      }

      const hero = target.closest('#bb-hero')
      const row = hero ? null : target.closest('[data-roster-key]')

      if (!hero && !row) {
        return
      }

      const interactive = target.closest('button, a, [role="menuitem"]')

      if (interactive && interactive !== hero && interactive !== row) {
        return
      }

      let rosterKey = ''
      let label = ''

      if (hero) {
        const backing = [...document.querySelectorAll('[data-roster-key]')].find(node =>
          String(node.getAttribute('data-roster-key') || '').endsWith('::default')
        )

        rosterKey = backing?.getAttribute('data-roster-key') || `${activeConnectionIdNow()}::default`
        label = hero.querySelector('.bb-hero-name')?.textContent?.trim() || ''
      } else {
        rosterKey = row.getAttribute('data-roster-key') || ''
        label = row.querySelector('.truncate.font-medium')?.textContent?.trim() || ''
      }

      if (!rosterKey) {
        return
      }

      if (openProfileNewTab(rosterKey, label)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }

    window.addEventListener('click', onSidebarProfileClick, true)
    undo.push(() => window.removeEventListener('click', onSidebarProfileClick, true))

    // Surfaces menu: Bot panel (letter I, global shortcut ⌃⇧I / Alt+Shift+I).
    if (SHARED.surfaces) {
      const row = {
        icon: 'account',
        key: 'bot-panel',
        label: 'Bot panel',
        letter: 'i',
        rank: 2,
        run: () => window.dispatchEvent(new CustomEvent('bb:toggle-bot-panel'))
      }
      const after = SHARED.surfaces.findIndex(other => (other?.rank ?? 9) > row.rank)

      SHARED.surfaces.splice(after < 0 ? SHARED.surfaces.length : after, 0, row)
      undo.push(() => {
        const index = SHARED.surfaces.indexOf(row)

        if (index >= 0) {
          SHARED.surfaces.splice(index, 1)
        }
      })
    }

    refresh(true)

    return () => {
      undo.forEach(stop => stop())
    }
  }
})
