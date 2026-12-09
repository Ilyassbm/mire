// ── Thread Redesigns (1C Approvals, 3A Code/Tables, 4A Attachments, 5B Delegate)
// All injected helpers are appended as trailing children (order: -1 in CSS) or
// sibling controls so React reconciliation on Hermes' own nodes never breaks.

function copyTextFlash(btn, text, doneLabel = 'Copié ✓') {
  const prev = btn.textContent

  navigator.clipboard?.writeText(text).catch(() => undefined)
  btn.textContent = doneLabel
  window.setTimeout(() => {
    if (btn.isConnected) {
      btn.textContent = prev
    }
  }, 1100)
}

// ── 1C: Tool Approval Cards (collapsible command + 1-click "Toujours") ──────
function triggerNativeAlwaysAllow(actionsEl) {
  const trigger = actionsEl.querySelector('button[aria-haspopup="menu"]')

  if (!trigger || trigger.disabled) {
    return
  }

  trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, ctrlKey: false }))
  trigger.click()

  let tries = 0
  const pickAlways = () => {
    const menus = [...document.querySelectorAll('[data-slot="dropdown-menu-content"][data-state="open"], [role="menu"]')]
    const menu = menus[menus.length - 1]

    if (menu) {
      const items = [...menu.querySelectorAll('[data-slot="dropdown-menu-item"], [role="menuitem"]')]
      const match =
        items.find(item => /always|toujours|permanent/i.test(item.textContent || '')) ||
        items.filter(item => item.getAttribute('data-variant') !== 'destructive').at(-1)

      if (match) {
        match.click()
        return
      }
    }

    if (++tries < 8) {
      window.setTimeout(pickAlways, 25)
    }
  }

  window.setTimeout(pickAlways, 20)
}

function enhanceApprovalCard(card) {
  if (!card || !card.isConnected) {
    return
  }

  // Collapsible command bar before <pre> (React-safe: never wraps <pre>)
  const pre = card.querySelector(':scope > pre')

  if (pre && !card.querySelector(':scope > .mg-appr-cmd-bar')) {
    const bar = document.createElement('div')
    bar.className = 'mg-appr-cmd-bar'

    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'mg-appr-toggle'
    toggle.textContent = '▾ Masquer la commande'
    toggle.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      const collapsed = card.dataset.mgApprCollapsed === '1'
      card.dataset.mgApprCollapsed = collapsed ? '0' : '1'
      toggle.textContent = collapsed ? '▾ Masquer la commande' : '▸ Voir la commande'
    }

    const copyBtn = document.createElement('button')
    copyBtn.type = 'button'
    copyBtn.className = 'mg-appr-copy'
    copyBtn.textContent = 'Copier'
    copyBtn.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      copyTextFlash(copyBtn, pre.textContent || '')
    }

    bar.append(toggle, copyBtn)
    card.insertBefore(bar, pre)
  }

  // 1-click "Toujours" pill on CommandApprovalCard (which nests Always in a dropdown)
  const actions = card.querySelector('[data-slot="tool-approval-actions"]')

  if (actions && !actions.querySelector('.mg-appr-always-btn')) {
    const menuTrigger = actions.querySelector('button[aria-haspopup="menu"]')
    const runBtn = actions.querySelector('[data-approval-run]')

    if (menuTrigger && runBtn) {
      const alwaysBtn = document.createElement('button')
      alwaysBtn.type = 'button'
      alwaysBtn.className = 'mg-appr-always-btn'
      alwaysBtn.textContent = 'Toujours'
      alwaysBtn.title = 'Toujours autoriser cette commande'
      alwaysBtn.onclick = event => {
        event.preventDefault()
        event.stopPropagation()
        triggerNativeAlwaysAllow(actions)
      }
      actions.insertBefore(alwaysBtn, runBtn)
    }
  }
}

// ── 3A: Code Blocks (Hairline Studio header: lang + Wrap + Replier + Copy) ──
function detectCodeLanguage(card) {
  const code = card.querySelector('code')
  const cls = code?.className || ''
  const match = cls.match(/language-([a-z0-9_+#.-]+)/i)

  if (match) {
    return match[1]
  }

  const pre = card.querySelector('pre')
  const attr = pre?.getAttribute('data-language') || code?.getAttribute('data-language')

  if (attr) {
    return attr
  }

  if (card.querySelector('[class*="ui-diff-"]')) {
    return 'diff'
  }

  return 'code'
}

function enhanceCodeCard(card) {
  if (!card || !card.isConnected || card.dataset.mgCodeReady === '1') {
    return
  }

  if (card.closest('#mg-whats-new, .mg-draft-host')) {
    return
  }

  const body = card.querySelector('[data-slot="code-card-body"]')
  const pre = body?.querySelector('pre')

  if (!body || !pre) {
    return
  }

  const rawText = pre.textContent || ''

  if (!rawText.trim()) {
    return
  }

  card.dataset.mgCodeReady = '1'

  const lang = detectCodeLanguage(card)
  const lineCount = rawText.replace(/\n$/, '').split('\n').length

  const bar = document.createElement('div')
  bar.className = 'mg-code-bar'

  const left = document.createElement('div')
  left.className = 'mg-code-bar-left'

  const badge = document.createElement('span')
  badge.className = 'mg-code-lang'
  badge.textContent = lang

  const lines = document.createElement('span')
  lines.className = 'mg-code-lines'
  lines.textContent = `${lineCount} ${lineCount > 1 ? 'lignes' : 'ligne'}`

  left.append(badge, lines)

  const right = document.createElement('div')
  right.className = 'mg-code-bar-right'

  const wrapBtn = document.createElement('button')
  wrapBtn.type = 'button'
  wrapBtn.className = 'mg-code-btn'
  wrapBtn.textContent = 'Wrap'
  wrapBtn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    const next = card.dataset.mgCodeWrap === '1' ? '0' : '1'
    card.dataset.mgCodeWrap = next
    wrapBtn.dataset.mgOn = next
  }
  right.appendChild(wrapBtn)

  if (lineCount > 12) {
    const foldBtn = document.createElement('button')
    foldBtn.type = 'button'
    foldBtn.className = 'mg-code-btn'
    foldBtn.textContent = 'Replier'
    foldBtn.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      const next = card.dataset.mgCodeFold === '1' ? '0' : '1'
      card.dataset.mgCodeFold = next
      foldBtn.dataset.mgOn = next
      foldBtn.textContent = next === '1' ? 'Déplier' : 'Replier'
    }
    right.appendChild(foldBtn)
  }

  const copyBtn = document.createElement('button')
  copyBtn.type = 'button'
  copyBtn.className = 'mg-code-btn'
  copyBtn.textContent = 'Copier'
  copyBtn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    copyTextFlash(copyBtn, pre.textContent || '')
  }
  right.appendChild(copyBtn)

  bar.append(left, right)
  card.appendChild(bar)
}

// ── 3A: Markdown Tables (meta bar + Copy CSV / Copy MD) ─────────────────────
function tableToCsv(table) {
  const rows = [...table.querySelectorAll('tr')]

  return rows
    .map(tr =>
      [...tr.children]
        .map(cell => {
          const v = (cell.textContent || '').replace(/\s+/g, ' ').trim()
          return /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v
        })
        .join(',')
    )
    .join('\n')
}

function tableToMarkdown(table) {
  const rows = [...table.querySelectorAll('tr')].map(tr =>
    [...tr.children].map(cell => (cell.textContent || '').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|'))
  )

  if (!rows.length) {
    return ''
  }

  const head = `| ${rows[0].join(' | ')} |`
  const sep = `| ${rows[0].map(() => '---').join(' | ')} |`
  const body = rows.slice(1).map(r => `| ${r.join(' | ')} |`)

  return [head, sep, ...body].join('\n')
}

function enhanceMarkdownTable(wrap) {
  if (!wrap || !wrap.isConnected || wrap.dataset.mgTblReady === '1') {
    return
  }

  const table = wrap.querySelector('table')

  if (!table) {
    return
  }

  const bodyRows = table.tBodies[0]?.rows.length ?? Math.max(0, table.rows.length - 1)
  const cols = table.tHead?.rows[0]?.cells.length ?? table.rows[0]?.cells.length ?? 0

  if (cols === 0) {
    return
  }

  wrap.dataset.mgTblReady = '1'

  const bar = document.createElement('div')
  bar.className = 'mg-tbl-bar'

  const meta = document.createElement('span')
  meta.textContent = `${bodyRows} ${bodyRows > 1 ? 'lignes' : 'ligne'} · ${cols} col.`

  const actions = document.createElement('div')
  actions.className = 'mg-tbl-actions'

  const csvBtn = document.createElement('button')
  csvBtn.type = 'button'
  csvBtn.className = 'mg-code-btn'
  csvBtn.textContent = 'CSV'
  csvBtn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    copyTextFlash(csvBtn, tableToCsv(table))
  }

  const mdBtn = document.createElement('button')
  mdBtn.type = 'button'
  mdBtn.className = 'mg-code-btn'
  mdBtn.textContent = 'MD'
  mdBtn.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    copyTextFlash(mdBtn, tableToMarkdown(table))
  }

  actions.append(csvBtn, mdBtn)
  bar.append(meta, actions)
  wrap.appendChild(bar)
}

// ── 4A: Composer attachment pills extension badges ──────────────────────────
function enhanceComposerAttachments() {
  for (const row of document.querySelectorAll('[data-slot="composer-status-stack"] [data-slot="status-row"]')) {
    if (row.dataset.mgAttReady === '1') {
      continue
    }

    const text = (row.textContent || '').trim()
    const extMatch = text.match(/\.([a-z0-9]{1,6})\b/i)

    if (!extMatch) {
      continue
    }

    const content = row.querySelector('.status-row-content')

    if (!content) {
      continue
    }

    row.dataset.mgAttReady = '1'
    const badge = document.createElement('span')
    badge.className = 'mg-att-ext'
    badge.textContent = extMatch[1].toUpperCase()
    content.appendChild(badge)
  }
}

// ── 5B: Delegate Tool -> 1-line capsule toggle + 2-column sub-agent cards ───
function enhanceDelegateCard(card) {
  if (!card || !card.isConnected) {
    return
  }

  const rows = [...card.querySelectorAll(':scope > div')]

  if (!rows.length) {
    return
  }

  const live = Boolean(card.querySelector('.shimmer'))
  let cap = card.querySelector(':scope > .mg-del-cap')

  if (!cap) {
    cap = document.createElement('button')
    cap.type = 'button'
    cap.className = 'mg-del-cap'
    card.dataset.mgDelOpen = '1'

    const dot = document.createElement('span')
    dot.className = 'mg-del-dot'

    const label = document.createElement('span')
    label.className = 'mg-del-label'

    const chev = document.createElement('span')
    chev.className = 'mg-del-chev'

    cap.append(dot, label, chev)
    cap.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      const open = card.dataset.mgDelOpen !== '0'
      card.dataset.mgDelOpen = open ? '0' : '1'
      chev.textContent = open ? '▸' : '▾'
    }
    card.appendChild(cap)
  }

  const dot = cap.querySelector('.mg-del-dot')
  const label = cap.querySelector('.mg-del-label')
  const chev = cap.querySelector('.mg-del-chev')
  const open = card.dataset.mgDelOpen !== '0'
  const count = rows.length
  const nextText = `${count} ${count > 1 ? 'sous-agents' : 'sous-agent'} · ${live ? 'en cours' : 'terminé'}`

  if (dot) {
    dot.dataset.mgLive = live ? '1' : '0'
    dot.dataset.mgDone = live ? '0' : '1'
  }

  if (label && label.textContent !== nextText) {
    label.textContent = nextText
  }

  if (chev) {
    chev.textContent = open ? '▾' : '▸'
  }
}

// ── Generative UI Inline Preview Iframe Polish ──────────────────────────────
// Upgrades ::preview{file="..."} sandboxed srcdoc widgets with Mire's surface
// hierarchy, calm contrast, segmented active tabs, and clear Primary vs
// Secondary CTA hierarchy (no harsh 1px white wireframe borders or black-on-black
// cards). Injected once per unique srcdoc before </body>.
function buildPreviewPolishCss() {
  const cs = getComputedStyle(document.documentElement)
  const isLight =
    document.documentElement.dataset.mgTheme === 'light' ||
    (document.documentElement.dataset.mgTheme === 'system' &&
      window.matchMedia?.('(prefers-color-scheme: light)')?.matches)
  const accent = cs.getPropertyValue('--mg-bot-accent').trim() || (isLight ? '#161618' : '#ededef')
  const accentFg = cs.getPropertyValue('--mg-bot-accent-fg').trim() || (isLight ? '#ffffff' : '#111112')
  const card = isLight ? '#ffffff' : '#19191c'
  const well = isLight ? '#f2f2f5' : '#121214'
  const raised2 = isLight ? '#ececf0' : '#232327'
  const hover = isLight ? '#e4e4ea' : '#2b2b31'
  const fg = isLight ? '#161618' : '#ececef'
  const prose = isLight ? '#2c2c32' : '#d6d6dc'
  const muted = isLight ? '#6e6e78' : '#8e8e98'
  const line = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'
  const lineStrong = isLight ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.13)'
  const lineBold = isLight ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.22)'

  return `<style id="mg-preview-polish">
:root {
  --card: ${card} !important;
  --surface: ${card} !important;
  --panel: ${card} !important;
  --well: ${well} !important;
  --border: ${lineStrong} !important;
  --line: ${line} !important;
  --foreground: ${fg} !important;
  --text: ${fg} !important;
  --muted-foreground: ${muted} !important;
  --muted: ${muted} !important;
  --accent: ${accent} !important;
  --accent-fg: ${accentFg} !important;
}
html, body {
  -webkit-font-smoothing: antialiased;
  color: ${prose};
}
h1, h2, h3, h4 {
  color: ${fg};
  letter-spacing: -0.018em;
}
/* Soft elevated cards instead of flat black-on-black wireframes */
[class*="card"], [class*="panel"], [class*="box"], [class*="sheet"], [class*="table-wrap"] {
  background-color: ${card} !important;
  border-color: ${lineStrong} !important;
  border-radius: 12px !important;
  box-shadow: none !important;
}
/* Calm row separation & readable contrast inside key/value lists & tables */
table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
th { color: ${muted} !important; font-weight: 600 !important; border-color: ${line} !important; }
td { color: ${prose} !important; border-color: ${line} !important; }
dt, [class*="label"], [class*="key"] { color: ${muted}; }
dd, [class*="value"], [class*="desc"] { color: ${prose}; }

/* Buttons & Tabs: kill harsh 1px white wireframe borders; add Emil press feedback */
button, [role="button"], [role="tab"] {
  border-radius: 8px !important;
  border: 1px solid ${lineStrong} !important;
  background: ${raised2} !important;
  color: ${prose} !important;
  font-weight: 500 !important;
  box-shadow: none !important;
  transition: background-color 120ms cubic-bezier(0.23,1,0.32,1), border-color 120ms cubic-bezier(0.23,1,0.32,1), color 120ms cubic-bezier(0.23,1,0.32,1), filter 120ms cubic-bezier(0.23,1,0.32,1), transform 110ms cubic-bezier(0.23,1,0.32,1) !important;
}
button:hover:not(:disabled), [role="button"]:hover:not(:disabled), [role="tab"]:hover:not(:disabled) {
  background: ${hover} !important;
  border-color: ${lineBold} !important;
  color: ${fg} !important;
}
button:active:not(:disabled), [role="button"]:active:not(:disabled), [role="tab"]:active:not(:disabled) {
  transform: scale(0.97) !important;
}
button:focus-visible, [role="button"]:focus-visible, [role="tab"]:focus-visible {
  outline: none !important;
  box-shadow: 0 0 0 2px ${lineBold} !important;
}

/* Segmented Tabs: calm inactive tabs, crisp elevated active tab (zero harsh white outline) */
[role="tab"], [class*="tab"]:is(button), [data-tab]:is(button) {
  background: transparent !important;
  border-color: ${line} !important;
  color: ${muted} !important;
}
[role="tab"]:hover, [class*="tab"]:is(button):hover, [data-tab]:is(button):hover {
  background: ${raised2} !important;
  color: ${fg} !important;
}
[role="tab"][aria-selected="true"],
[aria-pressed="true"]:is(button),
button.active, button.is-active, button.on, button.selected,
button[data-active="true"], button[data-state="active"] {
  background: ${hover} !important;
  border-color: ${lineBold} !important;
  color: ${fg} !important;
  font-weight: 600 !important;
}

/* Action CTAs ([data-hermes-send] / .primary): clear Primary solid vs Secondary subtle */
button[data-hermes-send]:first-of-type,
button.primary, button.btn-primary, button[data-primary="true"] {
  background: ${accent} !important;
  border-color: transparent !important;
  color: ${accentFg} !important;
  font-weight: 600 !important;
}
button[data-hermes-send]:first-of-type:hover:not(:disabled),
button.primary:hover:not(:disabled), button.btn-primary:hover:not(:disabled), button[data-primary="true"]:hover:not(:disabled) {
  background: ${accent} !important;
  color: ${accentFg} !important;
  filter: brightness(1.08);
}
input, textarea, select {
  background: ${well} !important;
  border: 1px solid ${lineStrong} !important;
  border-radius: 8px !important;
  color: ${fg} !important;
}
input:focus, textarea:focus, select:focus {
  outline: none !important;
  border-color: ${lineBold} !important;
}
</style>`
}

function enhancePreviewIframes() {
  const frames = document.querySelectorAll('[data-slot="thread"] iframe[srcdoc], [data-role="assistant"] iframe[srcdoc]')

  if (!frames.length) {
    return
  }

  const themeKey = `${document.documentElement.dataset.mgTheme || 'dark'}:${getComputedStyle(document.documentElement).getPropertyValue('--mg-bot-accent').trim()}`
  let styleTag = ''

  for (const frame of frames) {
    const raw = frame.getAttribute('srcdoc') || ''

    if (!raw) {
      continue
    }

    if (frame.dataset.mgPreviewTheme === themeKey && raw.includes('id="mg-preview-polish"')) {
      continue
    }

    if (!styleTag) {
      styleTag = buildPreviewPolishCss()
    }

    const stripped = raw.replace(/<style id="mg-preview-polish">[\s\S]*?<\/style>/, '')
    const bodyClose = /<\/body\s*>/i.exec(stripped)
    const next = bodyClose
      ? stripped.slice(0, bodyClose.index) + styleTag + stripped.slice(bodyClose.index)
      : stripped + styleTag

    frame.dataset.mgPreviewTheme = themeKey
    frame.setAttribute('srcdoc', next)
  }
}

function scanThreadRedesigns() {
  for (const card of document.querySelectorAll('[data-slot="tool-approval-card"]')) {
    enhanceApprovalCard(card)
  }

  for (const card of document.querySelectorAll('[data-slot="code-card"]')) {
    enhanceCodeCard(card)
  }

  for (const wrap of document.querySelectorAll('.aui-md-table')) {
    enhanceMarkdownTable(wrap)
  }

  enhanceComposerAttachments()
  enhancePreviewIframes()

  for (const card of document.querySelectorAll('[data-delegate-card]')) {
    enhanceDelegateCard(card)
  }
}

const THREAD_REDESIGN_SEL = '[data-slot="tool-approval-card"], [data-slot="code-card"], .aui-md-table, [data-delegate-card], [data-slot="status-row"], iframe[srcdoc]'

function threadRedesignRelevant(records) {
  for (const record of records) {
    const t = record.target

    if (t instanceof Element && (t.id === 'mf-live' || t.tagName === 'svg' || t.tagName === 'SVG')) {
      continue
    }

    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) {
        continue
      }

      if (node.matches?.(THREAD_REDESIGN_SEL)) {
        return true
      }

      if (node.childElementCount > 0 && node.querySelector?.(THREAD_REDESIGN_SEL)) {
        return true
      }
    }
  }

  return false
}

MODULES.push({
  id: 'redesign-thread',
  start() {
    let timer = 0
    const schedule = records => {
      if (timer || !threadRedesignRelevant(records)) {
        return
      }

      timer = window.setTimeout(() => {
        timer = 0
        scanThreadRedesigns()
      }, 90)
    }

    const observer = new MutationObserver(schedule)
    observer.observe(document.body, { childList: true, subtree: true })
    scanThreadRedesigns()

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      document.querySelectorAll('.mg-appr-cmd-bar, .mg-appr-always-btn, .mg-code-bar, .mg-tbl-bar, .mg-att-ext, .mg-del-cap').forEach(node => node.remove())
      document.querySelectorAll('[data-mg-appr-collapsed], [data-mg-code-ready], [data-mg-code-wrap], [data-mg-code-fold], [data-mg-tbl-ready], [data-mg-att-ready], [data-mg-del-open]').forEach(node => {
        delete node.dataset.mgApprCollapsed
        delete node.dataset.mgCodeReady
        delete node.dataset.mgCodeWrap
        delete node.dataset.mgCodeFold
        delete node.dataset.mgTblReady
        delete node.dataset.mgAttReady
        delete node.dataset.mgDelOpen
      })
    }
  }
})
