// ── Thread UX: Jump-to-bottom pill, Markdown export & "What's new" modal ────
// Adds three high-value quality-of-life touches across 1:1 and group chats:
//   1. Floating ↓ pill when scrolled up in a long thread.
//   2. Command Palette: "Export conversation as Markdown" (copies & downloads .md).
//   3. Command Palette: "What's new in Monograph" overview modal.

const WHATS_NEW_ITEMS = [
  ['Draft & Approval Cards', 'Bots present outgoing X posts, LinkedIn posts, emails, invoices, and messages as a horizontal carousel of review cards with inline Edit, Copy, Discard, and Post / Approve.'],
  ['Generative UI & Reading Width', 'Interactive charts, tables, calculators, forms, and dashboards render in full column width. Adjust Narrow / Normal / Wide in Settings → Mire.'],
  ['Profile Bloubs & Session Filter', 'Every session row shows its profile Bloub and display name, plus a one-click profile filter bar at the top of the Sessions sidebar.'],
  ['Group Chat Upgrades', 'Floating top pill, Group Panel, Pin to top with 2×2 Bloub clusters, 1:1 composer with group-wide Approval mode & Effort, plus live @mention autocomplete.'],
  ['Chat Readability & Bot Accent', 'Top scroll fade masks, Bubbles vs Editorial mode, and WCAG-safe bot colour accents on user bubbles and group speaker names.']
]

const WHATS_NEW_KEYS = [
  ['⌃⇧H', 'New Home tab'],
  ['⌃⇧I', 'Bot / Group panel'],
  ['⌃⇧U', 'Switch profile'],
  ['⌥1–9', 'Jump to bot 1–9'],
  ['Esc', 'Leave Connectors']
]

function closeWhatsNew() {
  document.getElementById('mg-whats-new-backdrop')?.remove()
}

function openWhatsNew() {
  if (document.getElementById('mg-whats-new-backdrop')) {
    closeWhatsNew()
    return
  }

  const backdrop = document.createElement('div')
  backdrop.id = 'mg-whats-new-backdrop'
  backdrop.onclick = event => {
    if (event.target === backdrop) {
      closeWhatsNew()
    }
  }

  const modal = document.createElement('div')
  modal.id = 'mg-whats-new'
  modal.setAttribute('role', 'dialog')
  modal.setAttribute('aria-label', "What's new in Mire")

  const head = document.createElement('div')
  head.className = 'mg-wn-head'
  const title = document.createElement('div')
  title.className = 'mg-wn-title'
  title.textContent = `What's new in Mire · v${VERSION}`
  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.className = 'mg-wn-close'
  closeBtn.setAttribute('aria-label', 'Close')
  closeBtn.textContent = '×'
  closeBtn.onclick = closeWhatsNew
  head.append(title, closeBtn)

  const list = document.createElement('div')
  list.className = 'mg-wn-list'

  for (const [heading, desc] of WHATS_NEW_ITEMS) {
    const item = document.createElement('div')
    item.className = 'mg-wn-item'
    const b = document.createElement('b')
    b.textContent = heading
    const span = document.createElement('span')
    span.textContent = desc
    item.append(b, span)
    list.appendChild(item)
  }

  const keys = document.createElement('div')
  keys.className = 'mg-wn-keys'

  for (const [combo, label] of WHATS_NEW_KEYS) {
    const chip = document.createElement('span')
    chip.className = 'mg-wn-key'
    const kbd = document.createElement('kbd')
    kbd.textContent = combo
    const txt = document.createElement('span')
    txt.textContent = label
    chip.append(kbd, txt)
    keys.appendChild(chip)
  }

  modal.append(head, list, keys)
  backdrop.appendChild(modal)
  document.body.appendChild(backdrop)

  const onKey = event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeWhatsNew()
      window.removeEventListener('keydown', onKey, true)
    }
  }

  window.addEventListener('keydown', onKey, true)
}

function collectActiveThreadMarkdown() {
  // Check group workspace first if visible
  const groupWs = [...document.querySelectorAll('[data-bb-group-workspace]')].find(el => el.offsetParent)

  if (groupWs) {
    const title = document.querySelector('#bb-group-pill .bb-gp-tx')?.textContent?.trim() || 'Group Chat'
    const lines = [`# ${title}`, '']

    for (const row of groupWs.querySelectorAll('[data-room-message]')) {
      const kind = row.getAttribute('data-room-message')
      const who = kind === 'user' ? 'You' : row.querySelector('.font-semibold, .font-medium')?.textContent?.trim() || 'Bot'
      const body = row.querySelector('[data-selectable-text]')?.innerText?.trim() || ''

      if (body) {
        lines.push(`### ${who}`, '', body, '')
      }
    }

    return { markdown: lines.join('\n').trim() + '\n', title }
  }

  const thread = [...document.querySelectorAll('[data-slot="thread"]')].find(el => el.offsetParent)

  if (!thread) {
    return null
  }

  const title = document.querySelector('#bb-pill .bb-pill-tx')?.textContent?.trim() || 'Conversation'
  const lines = [`# ${title}`, '']

  for (const msg of thread.querySelectorAll('[data-role="user"], [data-role="assistant"]')) {
    const role = msg.getAttribute('data-role')

    if (role === 'user') {
      const text = msg.querySelector('.composer-human-message')?.innerText?.trim() || ''

      if (text) {
        lines.push('### You', '', text, '')
      }
    } else {
      const parts = [...msg.querySelectorAll('.aui-md')].map(n => n.innerText?.trim()).filter(Boolean)

      if (parts.length) {
        lines.push(`### ${title}`, '', parts.join('\n\n'), '')
      }
    }
  }

  return lines.length > 2 ? { markdown: lines.join('\n').trim() + '\n', title } : null
}

function exportActiveThreadMarkdown() {
  const result = collectActiveThreadMarkdown()

  if (!result) {
    sdk.host?.notify?.({ kind: 'warning', message: 'No active conversation to export.' })
    return
  }

  navigator.clipboard?.writeText?.(result.markdown).catch(() => {})

  try {
    const slug = result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'conversation'
    const blob = new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug}.md`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    // Clipboard copy still succeeded.
  }

  sdk.host?.notify?.({ kind: 'success', message: `Exported "${result.title}" as Markdown (copied + downloaded).` })
}

function findActiveScrollViewport() {
  const groupScroller = document.querySelector('[data-bb-group-scroller]')

  if (groupScroller && groupScroller.offsetParent) {
    return groupScroller
  }

  const focused = sdk.host?.state?.focusedStoredSessionId?.get?.()

  if (focused) {
    const match = document.querySelector(`[data-composer-target="tile:${CSS.escape(String(focused))}"] [data-slot="aui_thread-viewport"]`)

    if (match) {
      return match
    }
  }

  const viewports = document.querySelectorAll('[data-slot="aui_thread-viewport"]')

  for (const el of viewports) {
    if (el.offsetParent && !el.closest('[inert], [aria-hidden="true"]:not([data-aria-hidden])')) {
      return el
    }
  }

  return null
}

function uxMutationTouchesChrome(records) {
  for (const record of records) {
    const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement

    if (!target || !target.closest('[data-slot="thread"], [data-bb-group-scroller], svg[data-bloub], #mf-live')) {
      return true
    }

    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) {
        continue
      }

      if (node.getAttribute?.('data-slot')?.startsWith('tool-approval')) {
        return true
      }

      if (node.childElementCount > 0 && node.querySelector?.('[data-slot="tool-approval"], [data-slot="tool-approval-card"]')) {
        return true
      }
    }
  }

  return false
}

MODULES.push({
  id: 'thread-ux',
  start(ctx) {
    const undo = []

    // 1. Floating jump-to-bottom pill
    const btn = document.createElement('button')
    btn.id = 'mg-jump-bottom'
    btn.type = 'button'
    btn.title = 'Jump to latest message'
    btn.setAttribute('aria-label', 'Jump to latest message')
    btn.innerHTML = '<span aria-hidden="true">↓</span><span>Latest</span>'
    document.body.appendChild(btn)

    let currentViewport = null
    let raf = 0
    let lastShown = false
    let lastLeft = ''
    let lastTop = ''

    const updateJump = (recheckViewport = false) => {
      raf = 0
      const vp = !recheckViewport && currentViewport?.isConnected ? currentViewport : findActiveScrollViewport()

      if (vp !== currentViewport) {
        currentViewport?.removeEventListener('scroll', onViewportScroll)
        currentViewport = vp
        currentViewport?.addEventListener('scroll', onViewportScroll, { passive: true })
      }

      if (!vp) {
        if (lastShown) {
          lastShown = false
          btn.dataset.visible = '0'
        }

        return
      }

      const dist = vp.scrollHeight - vp.scrollTop - vp.clientHeight
      const show = dist > 220

      if (!show) {
        if (lastShown) {
          lastShown = false
          btn.dataset.visible = '0'
        }

        return
      }

      // Only read getBoundingClientRect when the pill actually needs to be shown
      const rect = vp.getBoundingClientRect()

      if (rect.height <= 180 || rect.width <= 200) {
        if (lastShown) {
          lastShown = false
          btn.dataset.visible = '0'
        }

        return
      }

      const nextLeft = `${Math.round(rect.left + rect.width / 2)}px`
      const nextTop = `${Math.round(Math.max(64, rect.bottom - 44))}px`

      if (nextLeft !== lastLeft) {
        lastLeft = nextLeft
        btn.style.left = nextLeft
      }

      if (nextTop !== lastTop) {
        lastTop = nextTop
        btn.style.top = nextTop
      }

      if (!lastShown) {
        lastShown = true
        btn.dataset.visible = '1'
      }
    }

    const onViewportScroll = () => {
      if (!raf) {
        raf = window.requestAnimationFrame(() => updateJump(false))
      }
    }

    const scheduleJump = () => {
      if (!raf) {
        raf = window.requestAnimationFrame(() => updateJump(true))
      }
    }

    btn.onclick = () => {
      const vp = currentViewport || findActiveScrollViewport()

      if (vp) {
        vp.scrollTo({ behavior: 'smooth', top: vp.scrollHeight })
      }
    }

    const mo = new MutationObserver(records => {
      if (!uxMutationTouchesChrome(records)) {
        return
      }

      scheduleJump()
    })

    mo.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('resize', scheduleJump, { passive: true })
    const unsubSession = sdk.host?.state?.focusedStoredSessionId?.listen?.(scheduleJump)
    scheduleJump()

    const onOpenWhatsNew = () => openWhatsNew()
    window.addEventListener('mire:open-whats-new', onOpenWhatsNew)
    undo.push(() => {
      window.removeEventListener('mire:open-whats-new', onOpenWhatsNew)
      mo.disconnect()
      window.removeEventListener('resize', scheduleJump)
      currentViewport?.removeEventListener('scroll', onViewportScroll)
      unsubSession?.()

      if (raf) {
        window.cancelAnimationFrame(raf)
      }

      btn.remove()
      closeWhatsNew()
    })

    // 2. Command Palette entries: Export Markdown + What's new
    if (sdk.PALETTE_AREA && typeof ctx.register === 'function') {
      const add = data => {
        const stop = ctx.register({ area: sdk.PALETTE_AREA, data, id: data.id })

        if (typeof stop === 'function') {
          undo.push(stop)
        }
      }

      add({
        id: 'mire-export-markdown',
        keywords: ['mire', 'monograph', 'export', 'markdown', 'download', 'copy', 'thread', 'conversation'],
        label: 'Export conversation as Markdown',
        run: exportActiveThreadMarkdown
      })

      add({
        id: 'mire-whats-new',
        keywords: ['mire', 'monograph', 'whats', 'new', 'changelog', 'updates', 'shortcuts', 'features'],
        label: "What's new in Mire",
        run: openWhatsNew
      })
    }

    return () => {
      for (const stop of undo.splice(0)) {
        try {
          stop()
        } catch {
          // Ignore teardown errors.
        }
      }
    }
  }
})
