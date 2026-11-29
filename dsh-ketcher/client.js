/**
 * Client half of the Ketcher Draw bundle.
 *
 * Two seats:
 *  - `conversation.input.right`: a compact "draw a structure" button in the
 *    composer tool row, just before the model selector. It captures the composer
 *    caret, opens the editor, and on insert writes the SMILES back into that
 *    same draft.
 *  - `shell.overlay`: the editor dialog itself. It lives in the frame-wide
 *    overlay layer because the docked composer contains fixed overlays.
 *
 * The chemistry editor is the released Ketcher embed bundle, served by this
 * bundle's Host half from `/ketcher-draw/embed/`; the page never imports it
 * through the client module table.
 */
window.__ModuleLoader__.load({
  id: 'dsh-ketcher',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const LOCALE_NS = 'ketcher-draw'
    const EMBED_PATH = '/ketcher-draw/embed/ketcher-embed.js'

    /** Every user-visible string of this plugin; `{name}` placeholders are filled by the locale service. */
    const DICTIONARIES = {
      en: {
        'trigger.title': 'Draw a chemical structure',
        'panel.title': 'Chemical structure',
        'panel.loading': 'Loading the structure editor…',
        'panel.preparing': 'Preparing the editor…',
        'panel.firstRun': 'The first opening loads about 15 MB of chemistry engine from this app, so it can take a moment.',
        'panel.loadError': 'The structure editor could not load.',
        'panel.retry': 'Retry',
        'panel.smiles': 'SMILES',
        'panel.noStructure': 'Nothing drawn yet',
        'panel.empty': 'The canvas is empty.',
        'panel.unavailable': 'The editor could not read the structure. Try again.',
        'panel.copy': 'Copy',
        'panel.copied': 'SMILES copied.',
        'panel.insert': 'Insert SMILES',
        'panel.cancel': 'Cancel',
        'copy.failed': 'Could not access the clipboard.',
        'insert.noComposer': 'No composer to insert into. Use Copy and paste the SMILES yourself.',
        'insert.fallback': 'The composer did not accept the text. The SMILES was copied to the clipboard instead.',
        'insert.failed': 'The composer did not accept the text, and the clipboard is unavailable.',
      },
      zh: {
        'trigger.title': '绘制化学结构',
        'panel.title': '化学结构',
        'panel.loading': '正在加载结构编辑器…',
        'panel.preparing': '正在准备编辑器…',
        'panel.firstRun': '首次打开会从本应用加载约 15 MB 的化学引擎，请稍候。',
        'panel.loadError': '结构编辑器加载失败。',
        'panel.retry': '重试',
        'panel.smiles': 'SMILES',
        'panel.noStructure': '尚未绘制结构',
        'panel.empty': '画布为空。',
        'panel.unavailable': '编辑器无法读取结构，请重试。',
        'panel.copy': '复制',
        'panel.copied': 'SMILES 已复制。',
        'panel.insert': '插入 SMILES',
        'panel.cancel': '取消',
        'copy.failed': '无法访问剪贴板。',
        'insert.noComposer': '没有可插入的输入框，请用「复制」自行粘贴 SMILES。',
        'insert.fallback': '输入框未接受该文本，已将 SMILES 复制到剪贴板。',
        'insert.failed': '输入框未接受该文本，且剪贴板不可用。',
      },
    }

    /** Bound translate function; replaced on activation, reads the active locale at call time. */
    let t = (key) => key

    /** Current editor request, or null when the dialog is closed. */
    let request = null
    /** Monotonic id so each opening mounts a fresh dialog with fresh state. */
    let sequence = 0
    /** True once one editor instance initialized; the 15 MB note is only honest before that. */
    let loadedOnce = false
    /** The trigger node, so closing the dialog returns focus to where it started. */
    let triggerEl = null
    const listeners = new Set()

    function publish() {
      for (const listener of listeners) listener()
    }

    function openEditor(next) {
      if (request !== null) return
      sequence += 1
      request = { ...next, seq: sequence }
      publish()
    }

    function closeEditor() {
      if (request === null) return
      request = null
      publish()
    }

    /** Lazy Promise for the released embed bundle; a failure is retried on the next opening or Retry. */
    let embedPromise = null
    function loadEmbed() {
      if (embedPromise === null) {
        const url = new URL(EMBED_PATH, window.location.origin).href
        embedPromise = import(url).catch((cause) => {
          embedPromise = null
          throw cause
        })
      }
      return embedPromise
    }

    /** Read the composer caret, so the SMILES lands where the user left it. */
    function captureSpan(actions) {
      try {
        if (actions && typeof actions.captureInsertion === 'function') return actions.captureInsertion()
      } catch {
        /* an unfocused or locked editor simply yields no span */
      }
      return null
    }

    /**
     * Write SMILES into the draft, re-capturing the caret once if the first span
     * went stale. Never replaces the draft: a refused insertion is reported.
     */
    function insertSmiles(actions, span, smiles) {
      if (!actions || typeof actions.insertText !== 'function') return { ok: false, message: t('insert.noComposer') }
      if (span) {
        try {
          if (actions.insertText(smiles, span)) return { ok: true }
        } catch {
          /* fall through to a fresh span */
        }
      }
      try {
        const fresh = captureSpan(actions)
        if (fresh && actions.insertText(smiles, fresh)) return { ok: true }
      } catch {
        /* reported below */
      }
      return { ok: false }
    }

    /** Clipboard write; returns whether the browser accepted it. */
    async function copyText(text) {
      try {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') return false
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        return false
      }
    }

    /** Subscribe one component to the module-level editor store (opening and locale changes). */
    function useEditorRequest() {
      const [, rerender] = useState(0)
      useEffect(() => {
        const listener = () => rerender((n) => n + 1)
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      }, [])
      return request
    }

    const STYLES = `
.kd-trigger{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;flex:none;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color .12s,color .12s}
.kd-trigger:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.kd-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.kd-backdrop{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.45)}
.kd-panel{display:flex;flex-direction:column;width:100%;max-width:1080px;height:100%;max-height:760px;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);box-shadow:0 24px 64px rgba(0,0,0,.34);outline:none}
.kd-body{position:relative;flex:1;min-height:0}
.kd-editor{position:absolute;inset:0;background:#ffffff}
.kd-status{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:32px;text-align:center;font-size:13px;line-height:19px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-overlay)}
.kd-status-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.kd-status-detail{max-width:52ch;font-size:12px;line-height:17px}
.kd-status-detail code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:16px;word-break:break-word}
.kd-spinner{width:22px;height:22px;border-radius:50%;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);animation:kd-spin .9s linear infinite}
@keyframes kd-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.kd-spinner{animation-duration:3s}}
.kd-footer{display:flex;align-items:center;gap:12px;padding:11px 16px;border-top:1px solid var(--dsw-alias-border-l1)}
.kd-readout{display:flex;align-items:center;gap:8px;flex:1;min-width:0}
.kd-readout-label{flex:none;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
.kd-smiles{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:var(--dsw-alias-label-primary)}
.kd-smiles-empty{color:var(--dsw-alias-label-secondary)}
.kd-note{font-size:12px;line-height:16px;color:var(--dsw-alias-state-warn-primary);max-width:38ch}
.kd-actions{display:flex;align-items:center;gap:8px;flex:none}
.kd-button{height:30px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1;cursor:pointer}
.kd-button:hover{background:var(--dsw-alias-interactive-bg-hover)}
.kd-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.kd-button:disabled{opacity:.5;cursor:default}
.kd-button:disabled:hover{background:transparent}
.kd-button-primary{border-color:transparent;background:var(--dsw-alias-button-info-fill);color:var(--dsw-alias-label-on-color)}
.kd-button-primary:hover{background:var(--dsw-alias-button-info-hover)}
.kd-button-primary:disabled:hover{background:var(--dsw-alias-button-info-fill)}
@media (max-width:640px){.kd-backdrop{padding:12px}.kd-footer{flex-wrap:wrap}.kd-readout{flex-basis:100%}}
`

    /** The plugin's own stylesheet, mounted with the seat that renders it. */
    function Styles() {
      return h('style', { 'data-dsh-plugin': 'ketcher-draw', dangerouslySetInnerHTML: { __html: STYLES } })
    }

    /** A benzene ring: hexagon plus the aromatic circle, legible at 16 px. */
    function MoleculeIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M8 2.5 12.76 5.25v5.5L8 13.5 3.24 10.75v-5.5Z',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.25,
          strokeLinejoin: 'round',
        }),
        h('circle', { cx: 8, cy: 8, r: 2.4, fill: 'none', stroke: 'currentColor', strokeWidth: 1.1 }),
      )
    }

    /** Composer tool-row entry: opens the editor with an empty canvas. */
    function DrawButton(props) {
      useEditorRequest()
      const actions = props ? props.inputActions : undefined
      const label = t('trigger.title')
      const onClick = () => {
        const span = captureSpan(actions)
        openEditor({ insert: (smiles) => insertSmiles(actions, span, smiles) })
      }
      return h(
        React.Fragment,
        null,
        h(Styles, null),
        h(
          'button',
          {
            type: 'button',
            className: 'kd-trigger',
            title: label,
            'aria-label': label,
            'aria-haspopup': 'dialog',
            ref: (node) => {
              triggerEl = node
            },
            onMouseDown: (event) => event.preventDefault(),
            onClick,
          },
          h(MoleculeIcon, null),
        ),
      )
    }

    /** Frame-wide dialog seat: mounts one keyed dialog per opening. */
    function EditorDialog() {
      const active = useEditorRequest()
      if (!active) return null
      return h(EditorInstance, { key: active.seq, request: active })
    }

    /**
     * One opening of the dialog. Its state is per-instance, so a new opening
     * never paints the previous structure, note, or error.
     */
    function EditorInstance(props) {
      const request = props.request
      const hostRef = useRef(null)
      const apiRef = useRef(null)
      const panelRef = useRef(null)
      const [status, setStatus] = useState('loading')
      const [failure, setFailure] = useState('')
      const [live, setLive] = useState('')
      const [note, setNote] = useState('')
      const [attempt, setAttempt] = useState(0)

      useEffect(() => {
        let disposed = false
        setStatus('loading')
        setFailure('')
        setLive('')
        setNote('')
        loadEmbed()
          .then((mod) => {
            if (disposed || hostRef.current === null) return null
            return mod.createKetcherEmbed(hostRef.current, {
              onChange: (smiles) => {
                if (!disposed) setLive(typeof smiles === 'string' ? smiles : '')
              },
            })
          })
          .then((api) => {
            if (!api) return
            if (disposed) {
              try {
                api.destroy()
              } catch {
                /* the dialog is already gone */
              }
              return
            }
            apiRef.current = api
            loadedOnce = true
            setStatus('ready')
          })
          .catch((cause) => {
            if (disposed) return
            setStatus('error')
            setFailure(String((cause && cause.message) || cause || 'unknown error'))
          })
        return () => {
          disposed = true
          const api = apiRef.current
          apiRef.current = null
          if (api) {
            try {
              api.destroy()
            } catch {
              /* ignore teardown races */
            }
          }
        }
      }, [attempt])

      // Lock the page behind the dialog and give focus back to the trigger on close.
      useEffect(() => {
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        if (panelRef.current) panelRef.current.focus()
        return () => {
          document.body.style.overflow = previousOverflow
          if (triggerEl && typeof triggerEl.focus === 'function') triggerEl.focus()
        }
      }, [])

      /** Read the current structure: '' for an empty canvas, null when the conversion failed. */
      const readSmiles = async () => {
        const api = apiRef.current
        if (!api) return null
        try {
          return ((await api.getSmiles()) || '').trim()
        } catch {
          return null
        }
      }

      const insert = async () => {
        const smiles = await readSmiles()
        if (smiles === null) {
          setNote(t('panel.unavailable'))
          return
        }
        if (smiles === '') {
          setNote(t('panel.empty'))
          return
        }
        const outcome = request.insert(smiles) || {}
        if (outcome.ok) {
          closeEditor()
          return
        }
        if (outcome.message) {
          setNote(outcome.message)
          return
        }
        const copied = await copyText(smiles)
        setNote(copied ? t('insert.fallback') : t('insert.failed'))
      }

      const copy = async () => {
        const smiles = await readSmiles()
        if (smiles === null) {
          setNote(t('panel.unavailable'))
          return
        }
        if (smiles === '') {
          setNote(t('panel.empty'))
          return
        }
        setNote((await copyText(smiles)) ? t('panel.copied') : t('copy.failed'))
      }

      /** Escape closes the dialog shell; Tab stays inside it. */
      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          if (event.defaultPrevented) return
          event.stopPropagation()
          closeEditor()
          return
        }
        if (event.key !== 'Tab' || panelRef.current === null) return
        const nodes = Array.from(
          panelRef.current.querySelectorAll(
            'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
          ),
        ).filter((node) => node === document.activeElement || node.getClientRects().length > 0)
        if (nodes.length === 0) return
        const first = nodes[0]
        const last = nodes[nodes.length - 1]
        const current = document.activeElement
        if (event.shiftKey) {
          if (current === first || !panelRef.current.contains(current)) {
            event.preventDefault()
            last.focus()
          }
        } else if (current === last) {
          event.preventDefault()
          first.focus()
        }
      }

      const ready = status === 'ready'
      const loadingText = loadedOnce ? t('panel.preparing') : t('panel.loading')

      return h(
        React.Fragment,
        null,
        h(Styles, null),
        h(
          'div',
          { className: 'kd-backdrop' },
          h(
            'div',
            {
              className: 'kd-panel',
              ref: panelRef,
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': t('panel.title'),
              tabIndex: -1,
              onKeyDown,
            },
            h(
              'div',
              { className: 'kd-body' },
              h('div', { key: request.seq, ref: hostRef, className: 'kd-editor' }),
              ready
                ? null
                : h(
                    'div',
                    { className: 'kd-status', role: 'status', 'aria-live': 'polite' },
                    status === 'error' ? null : h('div', { className: 'kd-spinner', 'aria-hidden': 'true' }),
                    h(
                      'span',
                      { className: 'kd-status-title' },
                      status === 'error' ? t('panel.loadError') : loadingText,
                    ),
                    status === 'error'
                      ? h('span', { className: 'kd-status-detail' }, h('code', null, failure))
                      : loadedOnce
                        ? null
                        : h('span', { className: 'kd-status-detail' }, t('panel.firstRun')),
                    status === 'error'
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'kd-button',
                            onClick: () => setAttempt((value) => value + 1),
                          },
                          t('panel.retry'),
                        )
                      : null,
                  ),
            ),
            h(
              'div',
              { className: 'kd-footer' },
              h(
                'div',
                { className: 'kd-readout' },
                h('span', { className: 'kd-readout-label' }, t('panel.smiles')),
                h(
                  'code',
                  { className: live === '' ? 'kd-smiles kd-smiles-empty' : 'kd-smiles', title: live },
                  live === '' ? t('panel.noStructure') : live,
                ),
              ),
              note === '' ? null : h('span', { className: 'kd-note', role: 'status' }, note),
              h(
                'div',
                { className: 'kd-actions' },
                h(
                  'button',
                  { type: 'button', className: 'kd-button', onClick: copy, disabled: !ready },
                  t('panel.copy'),
                ),
                h('button', { type: 'button', className: 'kd-button', onClick: closeEditor }, t('panel.cancel')),
                h(
                  'button',
                  { type: 'button', className: 'kd-button kd-button-primary', onClick: insert, disabled: !ready },
                  t('panel.insert'),
                ),
              ),
            ),
          ),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(LOCALE_NS, DICTIONARIES), 'ketcher-draw: dictionaries')
        t = ctx.locale.bind(LOCALE_NS)
        ctx.effect(() => ctx.locale.subscribe(() => publish()), 'ketcher-draw: active locale')
        ctx.slots.inject('conversation.input.right', () =>
          ctx.slots.register({ name: 'conversation.input.right', id: 'ketcher-draw.trigger', order: 90 }, DrawButton),
        )
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register({ name: 'shell.overlay', id: 'ketcher-draw.editor' }, EditorDialog),
        )
      },
    }
  },
})
