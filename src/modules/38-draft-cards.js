// ── Draft & Approval Cards ──────────────────────────────────────────────────
// Turns fenced ```drafts / ```draft JSON code blocks inside assistant replies
// into a horizontal carousel of interactive review cards (X posts, LinkedIn,
// emails, DMs, Slack messages) with inline Edit, Copy, Discard, and Approve /
// Post buttons. Approving submits a clear confirmation prompt into the active
// composer so the bot can execute the action immediately.

const DRAFT_STORAGE_KEY = 'hermes.plugin.monograph.drafts-v1'
const DRAFT_LANG_RE = /\blanguage-drafts?\b/i

const DRAFT_PLATFORM_META = {
  x: { label: 'X Post', action: 'Post', maxChars: 280, icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>' },
  twitter: { label: 'X Post', action: 'Post', maxChars: 280, icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>' },
  linkedin: { label: 'LinkedIn', action: 'Post', maxChars: 3000, icon: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002ZM7 8.48H3V21h4V8.48Zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68Z"/></svg>' },
  email: { label: 'Email', action: 'Send', maxChars: 0, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>' },
  dm: { label: 'Message', action: 'Send', maxChars: 0, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' },
  chat: { label: 'Message', action: 'Send', maxChars: 0, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' },
  slack: { label: 'Slack', action: 'Send', maxChars: 0, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/></svg>' },
  invoice: { label: 'Invoice', action: 'Approve', maxChars: 0, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2v20l3-2 3 2 2-2 2 2 3-2 3 2V2H4Z"/><path d="M8 7h8M8 11h8M8 15h5"/></svg>' },
  action: { label: 'Action', action: 'Approve', maxChars: 0, icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>' }
}

const DRAFT_COPY_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M3.5 10.5H3a1.5 1.5 0 0 1-1.5-1.5V3A1.5 1.5 0 0 1 3 1.5h6A1.5 1.5 0 0 1 10.5 3v.5"/></svg>'
const DRAFT_CHECK_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4 6.5 11.7 12.8 4.8"/></svg>'
const DRAFT_EDIT_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.4 2.6a1.4 1.4 0 0 1 2 2L5.5 12.5 2.5 13.5l1-3 7.9-7.9Z"/></svg>'

function draftHash(str) {
  let h = 2166136261

  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }

  return (h >>> 0).toString(36)
}

function loadDraftStates() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(DRAFT_STORAGE_KEY) || '{}')

    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

function saveDraftState(id, state) {
  try {
    const all = loadDraftStates()

    if (!state) {
      delete all[id]
    } else {
      all[id] = state
    }

    const keys = Object.keys(all)

    if (keys.length > 200) {
      for (const old of keys.slice(0, keys.length - 200)) {
        delete all[old]
      }
    }

    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Ignore storage quota errors.
  }
}

function parseDraftPayload(rawText) {
  const trimmed = String(rawText || '').trim()

  if (!trimmed || (trimmed[0] !== '[' && trimmed[0] !== '{')) {
    return null
  }

  let parsed = null

  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return null
  }

  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.cards)
      ? parsed.cards
      : Array.isArray(parsed?.drafts)
        ? parsed.drafts
        : parsed && typeof parsed === 'object' && (parsed.body || parsed.text || parsed.content)
          ? [parsed]
          : null

  if (!list || !list.length) {
    return null
  }

  const cards = list
    .map((item, index) => {
      if (!item || typeof item !== 'object') {
        return null
      }

      const body = String(item.body ?? item.text ?? item.content ?? '').trim()

      if (!body) {
        return null
      }

      const platform = String(item.platform || item.channel || item.type || 'x').trim().toLowerCase()
      const meta = DRAFT_PLATFORM_META[platform] || DRAFT_PLATFORM_META.dm
      const author = String(item.author || item.from || item.name || meta.label).trim()
      const handle = String(item.handle || item.to || item.recipient || '').trim()
      const subject = String(item.subject || item.title || '').trim()
      const actionLabel = String(item.actionLabel || item.action || meta.action).trim() || 'Approve'
      const maxChars = Number.isFinite(Number(item.maxChars)) ? Number(item.maxChars) : meta.maxChars

      return {
        actionLabel,
        author,
        body,
        handle,
        id: `${draftHash(`${platform}|${author}|${handle}|${subject}|${body}`)}_${index}`,
        index,
        maxChars,
        meta,
        platform,
        subject
      }
    })
    .filter(Boolean)

  return cards.length ? cards : null
}

function submitDraftApproval(card, finalBody) {
  const target = card.handle ? ` (${card.handle})` : ''
  const subj = card.subject ? `\nSubject: ${card.subject}` : ''
  const prompt = `Approved ${card.meta.label}${target} — go ahead and ${card.actionLabel.toLowerCase()} it:${subj}\n\n${finalBody}`

  // Prefer the active composer in the current thread or group workspace.
  const input =
    document.querySelector('[data-slot="room-composer-surface"] textarea, [data-slot="room-composer-surface"] input[type="text"]') ||
    document.querySelector('[data-slot="composer-input"], textarea[placeholder], [contenteditable="true"][role="textbox"]')

  if (!input) {
    navigator.clipboard?.writeText?.(finalBody).catch(() => {})
    return
  }

  if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
    const proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set

    if (setter) {
      setter.call(input, prompt)
    } else {
      input.value = prompt
    }

    input.dispatchEvent(new Event('input', { bubbles: true }))
  } else {
    input.focus()
    document.execCommand('selectAll', false)
    document.execCommand('insertText', false, prompt)
  }

  input.focus()

  // Submit automatically on the next frame if a send button is enabled.
  requestAnimationFrame(() => {
    const form = input.closest('form') || input.closest('[data-slot="room-composer-surface"]') || input.parentElement?.parentElement
    const sendBtn = form?.querySelector('button[type="submit"]:not(:disabled), button[aria-label*="Send" i]:not(:disabled)')

    if (sendBtn) {
      sendBtn.click()
    } else {
      input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }))
    }
  })
}

function buildDraftCard(card) {
  const states = loadDraftStates()
  let state = states[card.id] || 'pending'
  let currentBody = card.body
  let editing = false

  const el = document.createElement('article')
  el.className = 'mg-draft-card'
  el.dataset.state = state

  const head = document.createElement('div')
  head.className = 'mg-draft-head'

  const av = document.createElement('div')
  av.className = 'mg-draft-av'
  av.innerHTML = card.meta.icon

  const who = document.createElement('div')
  who.className = 'mg-draft-who'
  const authorEl = document.createElement('div')
  authorEl.className = 'mg-draft-author'
  authorEl.textContent = card.author
  const handleEl = document.createElement('div')
  handleEl.className = 'mg-draft-handle'
  handleEl.textContent = card.handle || card.meta.label
  who.append(authorEl, handleEl)

  const tools = document.createElement('div')
  tools.className = 'mg-draft-tools'

  const editBtn = document.createElement('button')
  editBtn.type = 'button'
  editBtn.className = 'mg-draft-icon-btn'
  editBtn.title = 'Edit draft'
  editBtn.setAttribute('aria-label', 'Edit draft')
  editBtn.innerHTML = DRAFT_EDIT_SVG

  const copyBtn = document.createElement('button')
  copyBtn.type = 'button'
  copyBtn.className = 'mg-draft-icon-btn'
  copyBtn.title = 'Copy text'
  copyBtn.setAttribute('aria-label', 'Copy text')
  copyBtn.innerHTML = DRAFT_COPY_SVG
  copyBtn.onclick = () => {
    navigator.clipboard?.writeText?.(currentBody).catch(() => {})
    copyBtn.innerHTML = DRAFT_CHECK_SVG
    copyBtn.dataset.on = '1'
    setTimeout(() => {
      copyBtn.innerHTML = DRAFT_COPY_SVG
      delete copyBtn.dataset.on
    }, 1400)
  }

  tools.append(editBtn, copyBtn)
  head.append(av, who, tools)
  el.appendChild(head)

  if (card.subject) {
    const subj = document.createElement('div')
    subj.className = 'mg-draft-subject'
    subj.textContent = card.subject
    el.appendChild(subj)
  }

  const bodyHost = document.createElement('div')
  bodyHost.className = 'mg-draft-body'
  bodyHost.textContent = currentBody
  el.appendChild(bodyHost)

  const metaRow = document.createElement('div')
  metaRow.className = 'mg-draft-meta'
  const platSpan = document.createElement('span')
  platSpan.textContent = card.meta.label
  const countSpan = document.createElement('span')
  countSpan.className = 'mg-draft-count'
  metaRow.append(platSpan, countSpan)

  const updateCount = () => {
    if (card.maxChars > 0) {
      countSpan.textContent = `${currentBody.length} / ${card.maxChars}`
      countSpan.dataset.over = currentBody.length > card.maxChars ? '1' : '0'
    } else {
      countSpan.textContent = `${currentBody.length} chars`
      countSpan.dataset.over = '0'
    }
  }

  updateCount()
  el.appendChild(metaRow)

  const footHost = document.createElement('div')
  el.appendChild(footHost)

  const renderFoot = () => {
    el.dataset.state = state
    footHost.replaceChildren()

    if (state === 'pending') {
      const row = document.createElement('div')
      row.className = 'mg-draft-actions'

      const discardBtn = document.createElement('button')
      discardBtn.type = 'button'
      discardBtn.className = 'mg-draft-btn discard'
      discardBtn.textContent = 'Discard'
      discardBtn.onclick = () => {
        state = 'discarded'
        saveDraftState(card.id, state)
        renderFoot()
      }

      const approveBtn = document.createElement('button')
      approveBtn.type = 'button'
      approveBtn.className = 'mg-draft-btn approve'
      approveBtn.textContent = card.actionLabel
      approveBtn.onclick = () => {
        state = 'approved'
        saveDraftState(card.id, state)
        renderFoot()
        submitDraftApproval(card, currentBody)
      }

      row.append(discardBtn, approveBtn)
      footHost.appendChild(row)
      return
    }

    const pill = document.createElement('div')
    pill.className = 'mg-draft-status'
    pill.dataset.state = state

    const label = document.createElement('span')
    label.textContent = state === 'approved' ? `${card.actionLabel} approved` : 'Discarded'

    const undo = document.createElement('button')
    undo.type = 'button'
    undo.className = 'mg-draft-undo'
    undo.textContent = 'Undo'
    undo.onclick = () => {
      state = 'pending'
      saveDraftState(card.id, null)
      renderFoot()
    }

    pill.append(label, undo)
    footHost.appendChild(pill)
  }

  editBtn.onclick = () => {
    editing = !editing
    editBtn.dataset.on = editing ? '1' : ''

    if (editing) {
      const ta = document.createElement('textarea')
      ta.className = 'mg-draft-editor'
      ta.value = currentBody
      ta.oninput = () => {
        currentBody = ta.value
        updateCount()
      }
      bodyHost.replaceChildren(ta)
      ta.focus()
    } else {
      bodyHost.textContent = currentBody
      updateCount()
    }
  }

  renderFoot()
  return el
}

function upgradeDraftBlocks() {
  // Tag wide Generative UI boards without CSS :has() invalidation during streaming
  for (const board of document.querySelectorAll('.hb-blocks')) {
    const md = board.closest('.aui-md')

    if (md && md.dataset.mgWide !== '1') {
      md.dataset.mgWide = '1'
    }
  }

  const codeNodes = document.querySelectorAll('[data-role="assistant"] code[class*="language-draft"], [data-room-message="member"] code[class*="language-draft"]')

  for (const code of codeNodes) {
    if (!DRAFT_LANG_RE.test(code.className || '')) {
      continue
    }

    const host = code.closest('[data-slot="code-card"]') || code.closest('pre')

    if (!host || host.dataset.mgDraftDone) {
      continue
    }

    const cards = parseDraftPayload(code.textContent)

    if (!cards) {
      continue
    }

    host.dataset.mgDraftDone = '1'
    host.dataset.mgDraftSrc = '1'

    const md = host.closest('.aui-md')

    if (md) {
      md.dataset.mgWide = '1'
    }

    const rail = document.createElement('div')
    rail.className = 'mg-draft-rail'
    rail.setAttribute('role', 'region')
    rail.setAttribute('aria-label', 'Draft cards')

    for (const card of cards) {
      rail.appendChild(buildDraftCard(card))
    }

    host.parentElement?.insertBefore(rail, host.nextSibling)
  }
}

function draftMutationRelevant(records) {
  for (const record of records) {
    const t = record.target

    if (t instanceof Element && (t.id === 'mf-live' || t.tagName === 'svg' || t.tagName === 'SVG')) {
      continue
    }

    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) {
        continue
      }

      const tag = node.tagName

      if (tag === 'CODE' || tag === 'PRE' || node.classList?.contains('hb-blocks')) {
        return true
      }

      if (node.childElementCount > 0 && node.querySelector?.('code[class*="language-draft"], .hb-blocks')) {
        return true
      }
    }
  }

  return false
}

MODULES.push({
  id: 'draft-cards',
  start() {
    let timer = 0
    const schedule = records => {
      if (timer || !draftMutationRelevant(records)) {
        return
      }

      timer = window.setTimeout(() => {
        timer = 0
        upgradeDraftBlocks()
      }, 140)
    }

    const observer = new MutationObserver(schedule)

    observer.observe(document.body, { childList: true, subtree: true })
    upgradeDraftBlocks()

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      document.querySelectorAll('.mg-draft-rail').forEach(node => node.remove())
      document.querySelectorAll('[data-mg-draft-src]').forEach(node => {
        delete node.dataset.mgDraftSrc
        delete node.dataset.mgDraftDone
      })
      document.querySelectorAll('[data-mg-wide]').forEach(node => {
        delete node.dataset.mgWide
      })
    }
  }
})
