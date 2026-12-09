// ── Clarify Focus Stepper (Proposal C) ──────────────────────────────────────
// Enhances Hermes' native [data-clarify-batch] forms with a Focus Stepper:
//   - Stepper pill bar showing every question and its live answered checkmark
//   - Shows one question at a time for multi-question batches (2+ questions)
//   - Auto-advances to the next step when picking a single-select option
//   - Keeps Hermes' native React handlers, keyboard shortcuts, and submit intact

const clarifyStates = new WeakMap() // form -> { step, autoTimer }

function clarifyQuestionAnswered(qEl) {
  if (qEl.querySelector('button[data-choice][aria-pressed="true"]')) {
    return true
  }

  const ta = qEl.querySelector('textarea')

  return Boolean(ta && ta.value.trim())
}

function clarifyShortLabel(qEl, index) {
  const raw = qEl.querySelector(':scope > div:first-child > span:first-child')?.textContent?.trim() || ''

  if (!raw) {
    return `Question ${index + 1}`
  }

  // Strip leading punctuation/numbers and keep a concise pill label
  const clean = raw.replace(/[?:.]+$/, '').trim()

  return clean.length > 26 ? `${clean.slice(0, 24).trimEnd()}…` : clean
}

function syncClarifyForm(form) {
  if (!form || !form.isConnected) {
    return
  }

  const shell = form.querySelector(':scope > [data-slot="clarify-inline"]')

  if (!shell) {
    return
  }

  const questions = [...shell.querySelectorAll(':scope > [data-clarify-batch-question]')]

  if (!questions.length) {
    return
  }

  // Tag native header row & "Other" label rows once so CSS needs zero :has()
  const firstChild = shell.firstElementChild

  if (firstChild && !firstChild.classList.contains('mg-cs-bar') && !firstChild.hasAttribute('data-clarify-batch-question')) {
    firstChild.setAttribute('data-mg-cs-native-head', '1')
  }

  for (const qEl of questions) {
    for (const label of qEl.querySelectorAll('label')) {
      if (label.querySelector('textarea') && label.getAttribute('data-mg-cs-other') !== '1') {
        label.setAttribute('data-mg-cs-other', '1')
      }
    }
  }

  const isMulti = questions.length > 1
  let state = clarifyStates.get(form)

  if (!state) {
    state = { autoTimer: 0, manualLockUntil: 0, step: 0 }
    clarifyStates.set(form, state)
  }

  if (state.step >= questions.length) {
    state.step = questions.length - 1
  }

  // Follow Hermes' keyboard cursor (useClarifyKeys) when the user drives clarify via keyboard
  if (isMulti && Date.now() >= state.manualLockUntil && !state.autoTimer) {
    const hiIdx = questions.findIndex(q => q.querySelector('[data-highlighted]'))

    if (hiIdx >= 0 && hiIdx !== state.step) {
      state.autoTimer = window.setTimeout(() => {
        state.autoTimer = 0

        if (form.isConnected && Date.now() >= state.manualLockUntil) {
          const liveQ = [...form.querySelectorAll('[data-clarify-batch-question]')]
          const liveHi = liveQ.findIndex(q => q.querySelector('[data-highlighted]'))

          if (liveHi >= 0 && liveHi !== state.step) {
            state.step = liveHi
            syncClarifyForm(form)
          }
        }
      }, 170)
    }
  }

  form.setAttribute('data-mg-cs-ready', '1')
  form.setAttribute('data-mg-cs-multi', isMulti ? '1' : '0')

  // Build or update top stepper bar
  let bar = shell.querySelector(':scope > .mg-cs-bar')

  if (!bar) {
    bar = document.createElement('div')
    bar.className = 'mg-cs-bar'
    shell.prepend(bar)
  }

  const activateStep = idx => {
    const clamped = Math.max(0, Math.min(questions.length - 1, idx))

    if (state.autoTimer) {
      window.clearTimeout(state.autoTimer)
      state.autoTimer = 0
    }

    state.manualLockUntil = Date.now() + 250
    state.step = clamped
    syncClarifyForm(form)

    // Notify Hermes' own useClarifyKeys via focusin (onFocus) — never a synthetic
    // pointerdown, which Radix ContextMenu treats as a touch long-press at (0, 0).
    const targetQ = questions[clamped]

    if (targetQ) {
      targetQ.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    }
  }

  const sig = questions
    .map((q, i) => `${i}:${state.step === i ? 1 : 0}:${clarifyQuestionAnswered(q) ? 1 : 0}:${clarifyShortLabel(q, i)}`)
    .join('|')

  if (bar.dataset.mgCsSig !== sig) {
    bar.dataset.mgCsSig = sig
    bar.replaceChildren()

    questions.forEach((q, idx) => {
      const done = clarifyQuestionAnswered(q)
      const tab = document.createElement('button')
      tab.type = 'button'
      tab.className = 'mg-cs-tab'
      tab.dataset.mgCsActive = state.step === idx ? '1' : '0'
      tab.dataset.mgCsDone = done ? '1' : '0'

      const num = document.createElement('span')
      num.className = 'mg-cs-tab-num'
      num.textContent = done ? '✓' : String(idx + 1)

      const tx = document.createElement('span')
      tx.className = 'mg-cs-tab-tx'
      tx.textContent = clarifyShortLabel(q, idx)

      tab.append(num, tx)
      tab.onclick = event => {
        event.preventDefault()
        event.stopPropagation()
        activateStep(idx)
      }
      bar.appendChild(tab)
    })

    const count = document.createElement('span')
    count.className = 'mg-cs-count'
    count.textContent = isMulti ? `${state.step + 1} / ${questions.length}` : '1 / 1'
    bar.appendChild(count)
  }

  // Show only the active question when multi-question
  questions.forEach((q, idx) => {
    const active = !isMulti || idx === state.step
    const want = active ? '1' : '0'

    if (q.getAttribute('data-mg-cs-active') !== want) {
      q.setAttribute('data-mg-cs-active', want)
    }
  })

  // Upgrade footer bar with Prev / Next controls for multi-question batches
  const foot = form.lastElementChild

  if (foot && foot !== shell && foot.tagName === 'DIV') {
    foot.setAttribute('data-mg-cs-foot', '1')

    if (isMulti) {
      let prevBtn = foot.querySelector(':scope > .mg-cs-prev-btn')

      if (!prevBtn) {
        prevBtn = document.createElement('button')
        prevBtn.type = 'button'
        prevBtn.className = 'mg-cs-prev-btn'
        prevBtn.textContent = '←'
        prevBtn.title = 'Previous question'
        prevBtn.setAttribute('aria-label', 'Previous question')
        prevBtn.onclick = event => {
          event.preventDefault()
          event.stopPropagation()
          activateStep(state.step - 1)
        }
        foot.prepend(prevBtn)
      }

      prevBtn.hidden = state.step === 0

      let nextBtn = foot.querySelector(':scope > .mg-cs-next-btn')
      const submitBtn = foot.querySelector('button[type="submit"]')

      if (!nextBtn) {
        nextBtn = document.createElement('button')
        nextBtn.type = 'button'
        nextBtn.className = 'mg-cs-next-btn'
        nextBtn.textContent = 'Next →'
        nextBtn.onclick = event => {
          event.preventDefault()
          event.stopPropagation()
          activateStep(state.step + 1)
        }

        if (submitBtn) {
          foot.insertBefore(nextBtn, submitBtn)
        } else {
          foot.appendChild(nextBtn)
        }
      }

      const onLast = state.step >= questions.length - 1

      nextBtn.hidden = onLast

      if (submitBtn) {
        submitBtn.hidden = !onLast
      }
    } else {
      const prevBtn = foot.querySelector(':scope > .mg-cs-prev-btn')
      const nextBtn = foot.querySelector(':scope > .mg-cs-next-btn')
      const submitBtn = foot.querySelector('button[type="submit"]')

      if (prevBtn) {
        prevBtn.hidden = true
      }

      if (nextBtn) {
        nextBtn.hidden = true
      }

      if (submitBtn) {
        submitBtn.hidden = false
      }
    }
  }

  // Bind one-time listeners on the form for live checkmark sync & single-select auto-advance
  if (!form.dataset.mgCsBound) {
    form.dataset.mgCsBound = '1'

    form.addEventListener('click', event => {
      const choiceBtn = event.target instanceof Element ? event.target.closest('button[data-choice]') : null

      if (!choiceBtn) {
        return
      }

      const qEl = choiceBtn.closest('[data-clarify-batch-question]')
      const mode = qEl?.querySelector('[data-clarify-select-mode]')?.getAttribute('data-clarify-select-mode')

      window.setTimeout(() => {
        syncClarifyForm(form)

        if (mode === 'single') {
          const allQ = [...form.querySelectorAll('[data-clarify-batch-question]')]
          const curIdx = allQ.indexOf(qEl)

          if (curIdx >= 0 && curIdx < allQ.length - 1 && clarifyQuestionAnswered(qEl)) {
            if (state.autoTimer) {
              window.clearTimeout(state.autoTimer)
            }

            state.autoTimer = window.setTimeout(() => {
              state.autoTimer = 0
              const nextIdx = curIdx + 1

              if (form.isConnected && state.step === curIdx) {
                state.step = nextIdx
                syncClarifyForm(form)
                allQ[nextIdx]?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
              }
            }, 190)
          }
        }
      }, 20)
    })

    form.addEventListener('input', () => {
      syncClarifyForm(form)
    })
  }
}

function scanClarifyForms() {
  for (const form of document.querySelectorAll('form[data-clarify-batch]')) {
    syncClarifyForm(form)
  }
}

function clarifyMutationRelevant(records) {
  for (const record of records) {
    if (record.type === 'attributes') {
      const target = record.target

      if (target instanceof Element && target.closest('form[data-clarify-batch]')) {
        return true
      }

      continue
    }

    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) {
        continue
      }

      if (node.tagName === 'FORM' && node.hasAttribute('data-clarify-batch')) {
        return true
      }

      if (node.childElementCount > 0 && node.querySelector?.('form[data-clarify-batch]')) {
        return true
      }
    }
  }

  return false
}

MODULES.push({
  id: 'clarify-stepper',
  start() {
    let timer = 0
    const schedule = records => {
      if (timer || !clarifyMutationRelevant(records)) {
        return
      }

      timer = window.setTimeout(() => {
        timer = 0
        scanClarifyForms()
      }, 40)
    }

    const observer = new MutationObserver(schedule)

    observer.observe(document.body, {
      attributeFilter: ['aria-pressed', 'data-clarify-batch', 'data-highlighted'],
      attributes: true,
      childList: true,
      subtree: true
    })
    scanClarifyForms()

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
      document.querySelectorAll('.mg-cs-bar, .mg-cs-prev-btn, .mg-cs-next-btn').forEach(node => node.remove())
      document.querySelectorAll('form[data-clarify-batch]').forEach(form => {
        delete form.dataset.mgCsReady
        delete form.dataset.mgCsMulti
        delete form.dataset.mgCsBound
        form.querySelectorAll('button[type="submit"]').forEach(btn => {
          btn.hidden = false
        })
      })
      document.querySelectorAll('[data-mg-cs-active], [data-mg-cs-other], [data-mg-cs-foot], [data-mg-cs-native-head]').forEach(node => {
        node.removeAttribute('data-mg-cs-active')
        node.removeAttribute('data-mg-cs-other')
        node.removeAttribute('data-mg-cs-foot')
        node.removeAttribute('data-mg-cs-native-head')
      })
    }
  }
})
