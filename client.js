window.__ModuleLoader__.load({
  id: 'dsh-translateconveniently',
  factory(require) {
    'use strict'

    const React = require('react')
    const { useCallback, useEffect, useRef, useState } = React
    const h = React.createElement

    /** Dictionary namespace owned by this plugin. */
    const NS = 'zhEnTranslate'
    /** The id shared by the sidebar entry and the main panel it opens. */
    const PANEL_ID = 'zh-en-translate'
    /**
     * Exact Fetch route the Host half mounts on the Connection carrier.
     * Relative on purpose: the app is served from the origin root, and the
     * carrier admits the browser session before the handler runs.
     */
    const ROUTE = 'api/dsh-translateconveniently/translate'
    /** Translator default; the Host reports the real limit in each response. */
    const DEFAULT_LIMIT = 4000
    /** Pause after typing stops before the page translates on its own. */
    const AUTO_DELAY_MS = 900
    /** How long a copied / clear confirmation stays visible. */
    const CONFIRM_MS = 1800
    /** Newest-first list length the page renders. */
    const HISTORY_LIMIT = 200
    /** Browser storage key for whether typing pauses translate on their own. */
    const AUTO_KEY = 'zh-en-translate.auto'

    const EN = {
      panel: 'Translate',
      title: 'Chinese-English translation',
      intro: 'Paste Chinese or English; the other language appears beside it. A single word returns its main senses. Enter translates, Shift+Enter adds a line. Listen reads English aloud.',
      directionLabel: 'Direction',
      directionAuto: 'Auto',
      directionZhEn: 'Chinese → English',
      directionEnZh: 'English → Chinese',
      sourceLabel: 'Original',
      targetLabel: 'Translation',
      sourcePlaceholder: 'Paste or type the text to translate.',
      targetPlaceholder: 'The translation appears here.',
      translating: 'Translating…',
      translateAction: 'Translate',
      clearInput: 'Clear',
      speak: 'Listen',
      stopSpeak: 'Stop',
      retry: 'Retry',
      copy: 'Copy',
      copied: 'Copied',
      copyFailed: 'Copy failed',
      leave: 'Back to conversation',
      charCount: '{n} / {limit}',
      tooLong: 'The text is longer than {limit} characters; translate it in shorter parts.',
      alreadyTarget: 'The text is already in {language}; no translation is needed.',
      autoTranslate: 'Auto-translate',
      engineModel: 'Translated by the model',
      engineMachine: 'Machine translation',
      languageZh: 'Chinese',
      languageEn: 'English',
      historyTitle: 'History',
      historyCount: '{n} saved',
      historyEmpty: 'No translations yet.',
      historyLoading: 'Reading saved history…',
      historyLoadFailed: 'Saved history could not be read. Translation still works.',
      historyOpen: 'Open this saved translation',
      clear: 'Clear history',
      clearConfirm: 'Confirm clear',
      errorAuth: 'This page is not authorized. Reload the page and try again.',
      errorUnavailable: 'The translation service is not mounted in this installation.',
      errorLimit: 'The text is longer than the provider allows ({limit} characters).',
      errorTimeout: 'The translation timed out. Try again.',
      errorHttp: 'The translation service returned an error. Try again later.',
      errorRequest: 'The translation request failed. Try again later.',
      errorResponse: 'The translation service returned an unexpected response.',
      errorNetwork: 'The translation service could not be reached. Check the network and try again.',
      errorEmpty: 'Enter text to translate.',
      errorGeneric: 'Translation failed ({code}).',
    }

    const ZH = {
      panel: '中英互译',
      title: '中英互译',
      intro: '粘贴中文或英文，译文显示在旁边；单词会列出主要义项。按 Enter 翻译，Shift+Enter 换行。英文可点「朗读」听发音。',
      directionLabel: '翻译方向',
      directionAuto: '自动',
      directionZhEn: '中 → 英',
      directionEnZh: '英 → 中',
      sourceLabel: '原文',
      targetLabel: '译文',
      sourcePlaceholder: '在这里粘贴或输入要翻译的文字。',
      targetPlaceholder: '译文会显示在这里。',
      translating: '正在翻译…',
      translateAction: '翻译',
      clearInput: '清空',
      speak: '朗读',
      stopSpeak: '停止',
      retry: '重试',
      copy: '复制',
      copied: '已复制',
      copyFailed: '复制失败',
      leave: '返回对话',
      charCount: '{n} / {limit}',
      tooLong: '文字超过 {limit} 个字符，请分段粘贴。',
      alreadyTarget: '输入已经是{language}，无需翻译。',
      autoTranslate: '自动翻译',
      engineModel: '由模型翻译',
      engineMachine: '机器翻译',
      languageZh: '中文',
      languageEn: '英文',
      historyTitle: '翻译记录',
      historyCount: '共 {n} 条',
      historyEmpty: '还没有翻译记录。',
      historyLoading: '正在读取本机记录…',
      historyLoadFailed: '本机记录读取失败，翻译仍可正常使用。',
      historyOpen: '重新打开这条记录',
      clear: '清空记录',
      clearConfirm: '确认清空',
      errorAuth: '页面未通过授权，请刷新页面后重试。',
      errorUnavailable: '当前安装没有加载翻译服务。',
      errorLimit: '文字超过翻译服务允许的 {limit} 个字符。',
      errorTimeout: '翻译超时，请重试。',
      errorHttp: '翻译服务返回错误，请稍后重试。',
      errorRequest: '翻译请求失败，请稍后重试。',
      errorResponse: '翻译服务返回了无法识别的结果。',
      errorNetwork: '无法连接翻译服务，请检查网络后重试。',
      errorEmpty: '请输入要翻译的文字。',
      errorGeneric: '翻译失败（{code}）。',
    }

    const LANGUAGE_KEYS = { zh: 'languageZh', en: 'languageEn' }
    const DIRECTIONS = [
      { id: 'auto', key: 'directionAuto' },
      { id: 'zh-en', key: 'directionZhEn' },
      { id: 'en-zh', key: 'directionEnZh' },
    ]

    /** Automatic translation is off until the reader turns it on. */
    function readAutoPreference() {
      try {
        return window.localStorage.getItem(AUTO_KEY) === 'on'
      } catch (failure) {
        return false
      }
    }

    /** Remember the choice across page opens; a blocked storage keeps it per page. */
    function saveAutoPreference(value) {
      try {
        window.localStorage.setItem(AUTO_KEY, value ? 'on' : 'off')
      } catch (failure) {
        /* Private mode or a blocked origin simply loses the preference. */
      }
    }

    /** Whether this page can read text aloud through the system speech engine. */
    function speechSupported() {
      return typeof window !== 'undefined'
        && typeof window.speechSynthesis === 'object' && window.speechSynthesis !== null
        && typeof window.speechSynthesis.speak === 'function'
        && typeof SpeechSynthesisUtterance === 'function'
    }

    /** Pick an English system voice: en-US first, then en-GB, then any English. */
    function englishVoice() {
      let voices = []
      try {
        voices = window.speechSynthesis.getVoices()
      } catch (failure) {
        return null
      }
      if (!Array.isArray(voices)) return null
      const english = voices.filter(voice => typeof voice.lang === 'string' && /^en([-_]|$)/i.test(voice.lang))
      return english.find(voice => /^en[-_]US/i.test(voice.lang))
        || english.find(voice => /^en[-_]GB/i.test(voice.lang))
        || english[0]
        || null
    }

    /**
     * The English portion of a pane: the whole text when it has no Chinese,
     * otherwise the Latin-script chunks with the Chinese runs dropped, so a
     * mixed passage reads only its English parts.
     */
    function englishSpeechText(value) {
      const HAN = /[\u3400-\u9fff\uf900-\ufaff]/
      if (!HAN.test(value)) return /[A-Za-z]/.test(value) ? value : ''
      return value.split(/[\u3400-\u9fff\uf900-\ufaff]+/)
        .map(part => part.trim())
        .filter(part => /[A-Za-z]/.test(part))
        .join('. ')
    }

    const CSS = [
      /* Page frame: the main column scrolls, the inner column is centred. */
      '.zht-root{display:flex;flex-direction:column;box-sizing:border-box;height:100%;overflow-y:auto;',
      'padding:0 clamp(20px,4vw,48px) 48px;color:var(--dsw-alias-label-primary);',
      'font-size:14px;line-height:22px;}',
      '.zht-inner{display:flex;flex-direction:column;gap:20px;width:100%;max-width:960px;margin:0 auto;}',
      '.zht-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-top:28px;}',
      "[data-platform='darwin'] .zht-head{padding-top:calc(28px + var(--dsh-frame-top-clearance,0px));}",
      '.zht-heading{display:flex;flex-direction:column;gap:4px;min-width:0;}',
      '.zht-title{margin:0;font-size:20px;font-weight:500;line-height:28px;}',
      '.zht-intro{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);}',
      /* Buttons: outline by default, one brand-filled primary action. */
      '.zht-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;',
      'padding:0 12px;border:0.5px solid transparent;border-radius:var(--dsw-radius-md,8px);',
      'background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;',
      'line-height:20px;white-space:nowrap;cursor:pointer;}',
      '.zht-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid ',
      'var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px;}',
      '@media (hover:hover){.zht-btn:not([disabled]):hover{background:',
      'var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);}}',
      '.zht-btn[disabled]{opacity:.5;cursor:default;}',
      '.zht-btn-outline{border-color:var(--dsw-alias-border-l2);}',
      '.zht-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);',
      'color:var(--dsw-alias-label-primary-foreground,#fff);}',
      '@media (hover:hover){.zht-btn-primary:not([disabled]):hover{background:var(--dsw-alias-brand-primary);',
      'color:var(--dsw-alias-label-primary-foreground,#fff);opacity:.9;}}',
      '.zht-leave{flex:none;}',
      /* Editor card. */
      '.zht-editor{display:flex;flex-direction:column;gap:10px;padding:12px 14px;',
      'border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);',
      'background:var(--dsw-alias-bg-layer-1);}',
      '.zht-editor:focus-within{border-color:var(--dsw-alias-brand-primary);}',
      '.zht-textarea{width:100%;box-sizing:border-box;min-height:132px;max-height:320px;resize:vertical;',
      'padding:0;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;',
      'line-height:22px;outline:none;}',
      '.zht-textarea::placeholder{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.zht-editorFoot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}',
      '.zht-controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0;}',
      '.zht-editorActions{display:inline-flex;align-items:center;gap:8px;}',
      '.zht-seg{display:inline-flex;align-items:center;gap:2px;padding:2px;',
      'border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md,8px);',
      'background:var(--dsw-alias-bg-layer-2);}',
      '.zht-segBtn{height:26px;padding:0 10px;border:0;border-radius:calc(var(--dsw-radius-md,8px) - 2px);',
      'background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;',
      'line-height:20px;white-space:nowrap;cursor:pointer;}',
      '.zht-segBtn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid ',
      'var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:1px;}',
      ".zht-segBtn[aria-pressed='true']{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);",
      'box-shadow:0 0 0 0.5px var(--dsw-alias-border-l2);}',
      '.zht-counter{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,',
      'var(--dsw-alias-label-secondary));font-variant-numeric:tabular-nums;}',
      '.zht-counter[data-over]{color:var(--dsw-alias-state-error-primary);}',
      /* Opt-in automatic translation; off by default so typing never spends tokens. */
      '.zht-toggle{height:26px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l2);',
      'border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;',
      'font-size:12px;line-height:18px;white-space:nowrap;cursor:pointer;}',
      ".zht-toggle[aria-pressed='true']{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);",
      'box-shadow:0 0 0 0.5px var(--dsw-alias-border-l2);}',
      '.zht-toggle:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid ',
      'var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:1px;}',
      '.zht-warn{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);}',
      /* Original / translation pair. */
      '.zht-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;}',
      '@media (max-width:760px){.zht-pair{grid-template-columns:minmax(0,1fr);}}',
      '.zht-pane{display:flex;flex-direction:column;min-width:0;',
      'border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);',
      'background:var(--dsw-alias-bg-layer-1);}',
      '.zht-paneHead{display:flex;align-items:center;justify-content:space-between;gap:8px;',
      'padding:6px 8px 6px 14px;border-bottom:0.5px solid var(--dsw-alias-border-l2);}',
      '.zht-lang{min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);',
      'letter-spacing:.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.zht-paneActions{display:inline-flex;flex:none;align-items:center;gap:6px;}',
      '.zht-copyBtn{height:24px;padding:0 8px;border:0;border-radius:var(--dsw-radius-sm,6px);',
      'background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;',
      'line-height:18px;cursor:pointer;}',
      '.zht-copyBtn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid ',
      'var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:1px;}',
      '@media (hover:hover){.zht-copyBtn:hover{background:var(--dsw-alias-interactive-bg-hover,',
      'var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);}}',
      '.zht-copyBtn[disabled]{opacity:.45;cursor:default;}',
      '.zht-paneBody{min-height:132px;max-height:320px;padding:12px 14px;overflow-y:auto;',
      '--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);',
      '--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);}',
      '.zht-text{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;}',
      '.zht-empty{margin:0;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.zht-note{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,',
      'var(--dsw-alias-label-secondary));}',
      '.zht-error{display:flex;flex-direction:column;align-items:flex-start;gap:10px;}',
      '.zht-errorText{margin:0;color:var(--dsw-alias-state-error-primary);}',
      '.zht-spinner{display:inline-block;width:12px;height:12px;border-radius:50%;',
      'border:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,transparent);',
      'border-top-color:var(--dsw-alias-brand-primary);animation:zht-spin 800ms linear infinite;}',
      '@keyframes zht-spin{to{transform:rotate(360deg);}}',
      '@media (prefers-reduced-motion:reduce){.zht-spinner{animation:none;}}',
      /* Saved history. */
      '.zht-history{display:flex;flex-direction:column;gap:8px;}',
      '.zht-histHead{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}',
      '.zht-histTitle{margin:0;font-size:14px;font-weight:500;line-height:22px;}',
      '.zht-histCount{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,',
      'var(--dsw-alias-label-secondary));}',
      '.zht-clear{margin-left:auto;}',
      '.zht-histList{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none;}',
      '.zht-histRow{display:grid;grid-template-columns:minmax(0,1fr);gap:2px;width:100%;box-sizing:border-box;',
      'padding:8px 10px;border:0;border-radius:var(--dsw-radius-md,8px);background:transparent;',
      'color:inherit;font:inherit;text-align:left;cursor:pointer;}',
      '.zht-histRow:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid ',
      'var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:-1px;}',
      '@media (hover:hover){.zht-histRow:hover{background:var(--dsw-alias-interactive-bg-hover,',
      'var(--dsw-alias-bg-layer-2));}}',
      '.zht-histMeta{display:flex;align-items:center;gap:8px;font-size:11.5px;line-height:16px;',
      'color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));',
      'font-variant-numeric:tabular-nums;}',
      '.zht-histDir{color:var(--dsw-alias-label-secondary);}',
      '.zht-histSource{font-size:13px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.zht-histTranslated{font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary);',
      'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.zht-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;',
      'clip-path:inset(50%);white-space:nowrap;}',
    ].join('')

    /** Read the localized name of a detected or target language. */
    function languageName(t, language) {
      const key = LANGUAGE_KEYS[language]
      return key === undefined ? language : t(key)
    }

    /** Default-language label for one direct sentence pair. */
    function directionText(t, entry) {
      return languageName(t, entry.detected) + ' → ' + languageName(t, entry.target)
    }

    /** Short local timestamp for a saved row. */
    function formatTime(at) {
      try {
        return new Date(at).toLocaleString(undefined, {
          month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        })
      } catch {
        return ''
      }
    }

    /** Parse a JSON response body without letting a non-JSON carrier reply throw. */
    async function readPayload(response) {
      try {
        return await response.json()
      } catch {
        return null
      }
    }

    /** Localized sentence for one structured failure. */
    function errorMessage(t, error, limit) {
      const code = error && error.code
      if (code === 'AUTH') return t('errorAuth')
      if (code === 'TRANSLATION_UNAVAILABLE') return t('errorUnavailable')
      if (code === 'TRANSLATION_TEXT_LIMIT') return t('errorLimit', { limit: (error && error.limit) || limit })
      if (code === 'TRANSLATION_TIMEOUT') return t('errorTimeout')
      if (code === 'TRANSLATION_HTTP_ERROR' || code === 'HTTP') return t('errorHttp')
      if (code === 'TRANSLATION_REQUEST_FAILED' || code === 'TRANSLATION_RESPONSE_LIMIT') return t('errorRequest')
      if (code === 'TRANSLATION_INVALID_RESPONSE') return t('errorResponse')
      if (code === 'NETWORK') return t('errorNetwork')
      if (code === 'EMPTY_TEXT') return t('errorEmpty')
      return t('errorGeneric', { code: code === undefined ? 'ERROR' : String(code) })
    }

    /** Map a response's failure to the page's error vocabulary. */
    function failureOf(response, payload) {
      if (payload && payload.error && typeof payload.error.code === 'string') {
        return { code: payload.error.code, limit: payload.error.limit }
      }
      if (response && (response.status === 401 || response.status === 403)) return { code: 'AUTH' }
      if (response && !response.ok) return { code: 'HTTP', status: response.status }
      return { code: 'NETWORK' }
    }

    /** One reused small glyph: the sidebar entry and the page's return action. */
    function panelGlyph(size, active) {      return h('svg', {
        width: size, height: size, viewBox: '0 0 20 20', fill: 'none',
        'aria-hidden': 'true', focusable: 'false',
      },
      h('path', {
        d: 'M2.6 5.2c0-.9.7-1.6 1.6-1.6h6.1c.9 0 1.6.7 1.6 1.6v3.5c0 .9-.7 1.6-1.6 1.6H6.8l-2.5 1.9v-1.9H4.2c-.9 0-1.6-.7-1.6-1.6Z',
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M8.3 11.4c0-.9.7-1.6 1.6-1.6h6.1c.9 0 1.6.7 1.6 1.6v3.5c0 .9-.7 1.6-1.6 1.6h-2.4l-2.5 1.9v-1.9H9.9c-.9 0-1.6-.7-1.6-1.6Z',
        fill: active ? 'currentColor' : 'none',
        fillOpacity: active ? 0.16 : undefined,
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round',
      }))
    }

    /** The sidebar's Plugins-style entry: the sidebar owns the button, label and state. */
    function PanelIcon(props) {
      return panelGlyph(typeof props.size === 'number' ? props.size : 18, props.active === true)
    }

    /** The page's back chevron. */
    function backGlyph() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': 'true', focusable: 'false',
      },
      h('path', {
        d: 'M10 3.5 5.5 8 10 12.5', stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    /**
     * The page keeps its draft while it is not visible: selecting another main
     * panel unmounts the page, not the plugin, so the last text, direction and
     * result are restored when the sidebar entry is used again.
     */
    const draft = { text: '', direction: 'auto', result: null, last: null, limit: DEFAULT_LIMIT }

    /** The translation page registered under `main`. */
    function TranslatePage(props) {
      const t = typeof props.translate === 'function' ? props.translate : key => key
      const [text, setText] = useState(draft.text)
      const [direction, setDirection] = useState(draft.direction)
      const [status, setStatus] = useState(draft.result === null ? 'idle' : 'ready')
      const [result, setResult] = useState(draft.result)
      const [error, setError] = useState(null)
      const [limit, setLimit] = useState(draft.limit)
      const [history, setHistory] = useState([])
      const [historyStatus, setHistoryStatus] = useState('loading')
      const [historyError, setHistoryError] = useState(false)
      const [copied, setCopied] = useState(null)
      const [copyFailed, setCopyFailed] = useState(null)
      const [clearArmed, setClearArmed] = useState(false)
      const [composing, setComposing] = useState(false)
      const [autoTranslate, setAutoTranslate] = useState(readAutoPreference)
      const [speakingKey, setSpeakingKey] = useState(null)

      const requestRef = useRef(0)
      const abortRef = useRef(null)
      const historyAbortRef = useRef(null)
      const historyTicketRef = useRef(0)
      const resultRef = useRef(draft.result === null ? null : draft.last)
      const copyTimerRef = useRef(null)
      const aliveRef = useRef(true)
      const speechUtteranceRef = useRef(null)

      /* Keep the draft store current; the effect runs for the last committed render. */
      useEffect(() => {
        draft.text = text
        draft.direction = direction
        draft.result = result
        draft.limit = limit
      }, [text, direction, result, limit])


      useEffect(() => {
        aliveRef.current = true
        return () => {
          aliveRef.current = false
          if (abortRef.current !== null) abortRef.current.abort()
          if (historyAbortRef.current !== null) historyAbortRef.current.abort()
          if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
          speechUtteranceRef.current = null
          if (speechSupported()) window.speechSynthesis.cancel()
        }
      }, [])

      /* Stop reading aloud as soon as the text or its translation is replaced. */
      useEffect(() => {
        if (speechUtteranceRef.current === null) return
        speechUtteranceRef.current = null
        if (speechSupported()) window.speechSynthesis.cancel()
        setSpeakingKey(null)
      }, [text, result])

      /** Show one short confirmation for a copy attempt. */
      const showCopied = useCallback((key, ok) => {
        setCopied(ok ? key : null)
        setCopyFailed(ok ? null : key)
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = window.setTimeout(() => {
          setCopied(null)
          setCopyFailed(null)
        }, CONFIRM_MS)
      }, [])

      /** Copy one pane's text through the browser clipboard. */
      const copy = useCallback((key, value) => {
        const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
        if (clipboard === undefined || typeof clipboard.writeText !== 'function' || value === '') {
          showCopied(key, false)
          return
        }
        clipboard.writeText(value).then(() => { showCopied(key, true) }, () => { showCopied(key, false) })
      }, [showCopied])

      /** Read a pane's English aloud; pressing the active button again stops it. */
      const speak = useCallback((key, value) => {
        if (!speechSupported()) return
        const spoken = englishSpeechText(value)
        if (spoken === '') return
        if (speakingKey === key) {
          speechUtteranceRef.current = null
          window.speechSynthesis.cancel()
          setSpeakingKey(null)
          return
        }
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(spoken)
        utterance.lang = 'en-US'
        utterance.rate = 0.95
        const voice = englishVoice()
        if (voice !== null) utterance.voice = voice
        const finish = () => {
          if (speechUtteranceRef.current !== utterance) return
          speechUtteranceRef.current = null
          setSpeakingKey(null)
        }
        utterance.onend = finish
        utterance.onerror = finish
        speechUtteranceRef.current = utterance
        setSpeakingKey(key)
        window.speechSynthesis.speak(utterance)
      }, [speakingKey])

      /** Run one translation; a newer call cancels the older response. */
      const runTranslate = useCallback((sourceText, requestedDirection) => {
        if (sourceText.trim() === '') return
        if (abortRef.current !== null) abortRef.current.abort()
        const controller = new AbortController()
        abortRef.current = controller
        const ticket = requestRef.current + 1
        requestRef.current = ticket
        setStatus('translating')
        setError(null)
        setResult(null)
        let request
        try {
          request = fetch(ROUTE, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'translate', text: sourceText, direction: requestedDirection }),
            signal: controller.signal,
          })
        } catch (failure) {
          setStatus('error')
          setError({ code: 'NETWORK' })
          return
        }
        request.then(async (response) => {
          const payload = await readPayload(response)
          if (!aliveRef.current || ticket !== requestRef.current) return
          if (!response.ok || payload === null || payload.ok !== true) {
            setStatus('error')
            setError(failureOf(response, payload))
            return
          }
          if (typeof payload.limit === 'number' && Number.isFinite(payload.limit)) setLimit(payload.limit)
          resultRef.current = { source: sourceText, direction: requestedDirection }
          draft.last = resultRef.current
          setResult({
            source: typeof payload.source === 'string' ? payload.source : sourceText,
            translated: typeof payload.translated === 'string' ? payload.translated : '',
            detected: payload.detected,
            target: payload.target,
            sameLanguage: payload.sameLanguage === true,
            engine: typeof payload.engine === 'string' ? payload.engine : null,
            at: payload.at,
          })
          setStatus('ready')
          const entry = payload.entry
          if (entry !== null && typeof entry === 'object' && typeof entry.id === 'string') {
            setHistory(previous => [entry, ...previous.filter(item => item.id !== entry.id)].slice(0, HISTORY_LIMIT))
          }
        }).catch((failure) => {
          if (failure && failure.name === 'AbortError') return
          if (!aliveRef.current || ticket !== requestRef.current) return
          setStatus('error')
          setError({ code: 'NETWORK' })
        })
      }, [])

      /** Read the saved history from the Host. */
      const loadHistory = useCallback(() => {
        if (historyAbortRef.current !== null) historyAbortRef.current.abort()
        const controller = new AbortController()
        historyAbortRef.current = controller
        const ticket = historyTicketRef.current + 1
        historyTicketRef.current = ticket
        setHistoryStatus('loading')
        setHistoryError(false)
        let request
        try {
          request = fetch(ROUTE, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'history' }),
            signal: controller.signal,
          })
        } catch (failure) {
          setHistoryStatus('error')
          setHistoryError(true)
          return
        }
        request.then(async (response) => {
          const payload = await readPayload(response)
          if (!aliveRef.current || controller.signal.aborted || ticket !== historyTicketRef.current) return
          if (!response.ok || payload === null || payload.ok !== true || !Array.isArray(payload.entries)) {
            setHistoryStatus('error')
            setHistoryError(true)
            return
          }
          /* Keep a translation this page saved while the read was in flight. */
          setHistory((previous) => {
            const byId = new Map()
            for (const item of [...payload.entries, ...previous]) {
              if (item !== null && typeof item === 'object' && typeof item.id === 'string' && !byId.has(item.id)) {
                byId.set(item.id, item)
              }
            }
            return [...byId.values()].sort((left, right) => right.at - left.at).slice(0, HISTORY_LIMIT)
          })
          setHistoryStatus('ready')
        }).catch((failure) => {
          if (failure && failure.name === 'AbortError') return
          if (!aliveRef.current || controller.signal.aborted || ticket !== historyTicketRef.current) return
          setHistoryStatus('error')
          setHistoryError(true)
        })
      }, [])

      /** Clear the saved history after one confirming click. */
      const clearHistory = useCallback(() => {
        if (!clearArmed) {
          setClearArmed(true)
          return
        }
        setClearArmed(false)
        let request
        try {
          request = fetch(ROUTE, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'application/json', 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'clear' }),
          })
        } catch (failure) {
          setHistoryError(true)
          return
        }
        request.then(async (response) => {
          const payload = await readPayload(response)
          if (!aliveRef.current) return
          if (!response.ok || payload === null || payload.ok !== true) {
            setHistoryError(true)
            return
          }
          historyTicketRef.current += 1
          setHistory([])
          setHistoryStatus('ready')
          setHistoryError(false)
        }).catch(() => {
          if (!aliveRef.current) return
          setHistoryError(true)
        })
      }, [clearArmed])

      useEffect(() => {
        loadHistory()
      }, [loadHistory])

      useEffect(() => {
        if (!clearArmed) return undefined
        const timer = window.setTimeout(() => setClearArmed(false), 4000)
        return () => window.clearTimeout(timer)
      }, [clearArmed])

      /* Translate automatically once the typist pauses, but only when the reader
       * switched automatic translation on: every run is one Host model call. */
      useEffect(() => {
        if (text.trim() === '') {
          if (abortRef.current !== null) abortRef.current.abort()
          requestRef.current += 1
          resultRef.current = null
          draft.last = null
          setResult(null)
          setError(null)
          setStatus('idle')
          return undefined
        }
        if (!autoTranslate || composing) return undefined
        const done = resultRef.current
        if (done !== null && done.source === text && done.direction === direction) return undefined
        const timer = window.setTimeout(() => { runTranslate(text, direction) }, AUTO_DELAY_MS)
        return () => window.clearTimeout(timer)
      }, [text, direction, composing, runTranslate, autoTranslate])

      /** Translate now, ignoring the automatic "already done" check. */
      const submit = useCallback(() => {
        resultRef.current = null
        runTranslate(text, direction)
      }, [runTranslate, text, direction])

      /** Empty both panes at once, cancelling a request that is still running. */
      const clearInput = useCallback(() => {
        if (abortRef.current !== null) {
          abortRef.current.abort()
          abortRef.current = null
        }
        requestRef.current += 1
        resultRef.current = null
        draft.last = null
        draft.text = ''
        setText('')
        setResult(null)
        setError(null)
        setStatus('idle')
      }, [])

      /** Bring one saved translation back into the pair without retranslating. */
      const restore = useCallback((entry) => {
        if (abortRef.current !== null) abortRef.current.abort()
        requestRef.current += 1
        setText(entry.source)
        setError(null)
        setStatus('ready')
        setResult({
          source: entry.source,
          translated: entry.translated,
          detected: entry.detected,
          target: entry.target,
          sameLanguage: false,
          at: entry.at,
        })
        resultRef.current = { source: entry.source, direction }
        draft.last = resultRef.current
      }, [direction])

      const languageLabel = result === null
        ? t('targetLabel')
        : languageName(t, result.detected) + ' → ' + languageName(t, result.target)
      const overLimit = text.length > limit
      const translating = status === 'translating'
      const sourceCopyState = copied === 'source' ? 'copied' : copyFailed === 'source' ? 'failed' : 'idle'
      const translatedCopyState = copied === 'translated' ? 'copied' : copyFailed === 'translated' ? 'failed' : 'idle'

      const copyButton = (key, value, state) => h('button', {
        type: 'button',
        className: 'zht-copyBtn',
        disabled: value === '',
        title: t('copy'),
        onClick: () => copy(key, value),
      }, state === 'copied' ? t('copied') : state === 'failed' ? t('copyFailed') : t('copy'))

      /** A Listen button for any pane that contains English text. */
      const speakButton = (key, value) => {
        if (!speechSupported() || englishSpeechText(value) === '') return null
        const active = speakingKey === key
        return h('button', {
          type: 'button',
          className: 'zht-copyBtn',
          title: active ? t('stopSpeak') : t('speak'),
          'aria-pressed': active ? 'true' : 'false',
          onClick: () => speak(key, value),
        }, active ? t('stopSpeak') : t('speak'))
      }

      return h('div', { className: 'zht-root', 'data-panel': PANEL_ID },
        h('style', null, CSS),
        h('div', { className: 'zht-inner' },
          h('header', { className: 'zht-head', 'data-window-drag': '' },
            h('div', { className: 'zht-heading' },
              h('h1', { className: 'zht-title' }, t('title')),
              h('p', { className: 'zht-intro' }, t('intro')),
            ),
            h('button', {
              type: 'button',
              className: 'zht-btn zht-btn-outline zht-leave',
              title: t('leave'),
              'aria-label': t('leave'),
              onClick: () => { if (typeof props.leave === 'function') props.leave() },
            }, backGlyph(), h('span', null, t('leave'))),
          ),

          h('section', { className: 'zht-editor' },
            h('textarea', {
              className: 'zht-textarea',
              value: text,
              rows: 5,
              spellCheck: false,
              placeholder: t('sourcePlaceholder'),
              'aria-label': t('sourcePlaceholder'),
              'aria-multiline': 'true',
              onChange: event => { setText(event.currentTarget.value) },
              onCompositionStart: () => setComposing(true),
              onCompositionEnd: () => setComposing(false),
              onKeyDown: (event) => {
                if (event.key !== 'Enter' || event.shiftKey) return
                /* Enter that commits an IME candidate must type, not translate. */
                if (composing || (event.nativeEvent !== undefined && event.nativeEvent.isComposing === true)) return
                event.preventDefault()
                submit()
              },
            }),
            h('div', { className: 'zht-editorFoot' },
              h('div', { className: 'zht-controls' },
                h('div', { className: 'zht-seg', role: 'group', 'aria-label': t('directionLabel') },
                  DIRECTIONS.map(option => h('button', {
                    key: option.id,
                    type: 'button',
                    className: 'zht-segBtn',
                    'aria-pressed': direction === option.id ? 'true' : 'false',
                    onClick: () => setDirection(option.id),
                  }, t(option.key))),
                ),
                h('span', {
                  className: 'zht-counter',
                  'data-over': overLimit ? '' : undefined,
                  'aria-live': 'off',
                }, t('charCount', { n: text.length, limit })),
                h('button', {
                  type: 'button',
                  className: 'zht-toggle',
                  'aria-pressed': autoTranslate ? 'true' : 'false',
                  title: t('autoTranslate'),
                  onClick: () => {
                    const next = !autoTranslate
                    setAutoTranslate(next)
                    saveAutoPreference(next)
                  },
                }, t('autoTranslate')),
              ),
              h('div', { className: 'zht-editorActions' },
                h('button', {
                  type: 'button',
                  className: 'zht-btn zht-btn-outline',
                  title: t('clearInput'),
                  disabled: text === '' && result === null && error === null,
                  onClick: clearInput,
                }, t('clearInput')),
                h('button', {
                  type: 'button',
                  className: 'zht-btn zht-btn-primary',
                  disabled: text.trim() === '' || translating,
                  onClick: submit,
                }, translating ? h('span', { className: 'zht-spinner', 'aria-hidden': 'true' }) : null,
                h('span', null, translating ? t('translating') : t('translateAction'))),
              ),
            ),
          ),
          overLimit ? h('p', { className: 'zht-warn', role: 'alert' }, t('tooLong', { limit })) : null,

          h('div', { className: 'zht-pair' },
            h('section', { className: 'zht-pane', 'aria-label': t('sourceLabel') },
              h('header', { className: 'zht-paneHead' },
                h('span', { className: 'zht-lang' }, t('sourceLabel')),
                h('div', { className: 'zht-paneActions' },
                  speakButton('source', text),
                  copyButton('source', text, sourceCopyState),
                ),
              ),
              h('div', { className: 'zht-paneBody' },
                text.trim() === ''
                  ? h('p', { className: 'zht-empty' }, t('sourcePlaceholder'))
                  : h('p', { className: 'zht-text' }, text),
              ),
            ),
            h('section', { className: 'zht-pane', 'aria-label': t('targetLabel') },
              h('header', { className: 'zht-paneHead' },
                h('span', { className: 'zht-lang' }, languageLabel),
                h('div', { className: 'zht-paneActions' },
                  translating ? h('span', { className: 'zht-spinner', 'aria-hidden': 'true' }) : null,
                  speakButton('translated', result === null ? '' : result.translated),
                  copyButton('translated', result === null ? '' : result.translated, translatedCopyState),
                ),
              ),
              h('div', { className: 'zht-paneBody' },
                translating && result === null
                  ? h('p', { className: 'zht-empty' }, t('translating'))
                  : status === 'error' && error !== null
                    ? h('div', { className: 'zht-error', role: 'alert' },
                      h('p', { className: 'zht-errorText' }, errorMessage(t, error, limit)),
                      h('button', {
                        type: 'button', className: 'zht-btn zht-btn-outline', onClick: submit,
                      }, t('retry')),
                    )
                    : result !== null
                      ? h('div', null,
                        h('p', { className: 'zht-text' }, result.translated),
                        result.sameLanguage
                          ? h('p', { className: 'zht-note' }, t('alreadyTarget', { language: languageName(t, result.target) }))
                          : result.engine === 'model'
                            ? h('p', { className: 'zht-note' }, t('engineModel'))
                            : result.engine === 'machine'
                              ? h('p', { className: 'zht-note' }, t('engineMachine'))
                              : null,
                      )
                      : h('p', { className: 'zht-empty' }, t('targetPlaceholder')),
              ),
            ),
          ),

          h('p', { className: 'zht-sr', role: 'status', 'aria-live': 'polite' },
            translating ? t('translating') : result !== null ? result.translated : ''),

          h('section', { className: 'zht-history', 'aria-labelledby': 'zht-history-title' },
            h('div', { className: 'zht-histHead' },
              h('h2', { className: 'zht-histTitle', id: 'zht-history-title' }, t('historyTitle')),
              historyStatus === 'ready'
                ? h('span', { className: 'zht-histCount' }, t('historyCount', { n: history.length }))
                : null,
              h('button', {
                type: 'button',
                className: 'zht-btn zht-btn-outline zht-clear',
                disabled: history.length === 0,
                onClick: clearHistory,
              }, clearArmed ? t('clearConfirm') : t('clear')),
            ),
            historyStatus === 'loading' ? h('p', { className: 'zht-empty' }, t('historyLoading')) : null,
            historyError ? h('p', { className: 'zht-errorText', role: 'alert' }, t('historyLoadFailed')) : null,
            historyStatus === 'ready' && history.length === 0
              ? h('p', { className: 'zht-empty' }, t('historyEmpty'))
              : null,
            h('ul', { className: 'zht-histList' },
              history.map(entry => h('li', { key: entry.id },
                h('button', {
                  type: 'button',
                  className: 'zht-histRow',
                  title: t('historyOpen'),
                  onClick: () => restore(entry),
                },
                h('span', { className: 'zht-histMeta' },
                  h('span', { className: 'zht-histDir' }, directionText(t, entry)),
                  h('time', { dateTime: new Date(entry.at).toISOString() }, formatTime(entry.at)),
                ),
                h('span', { className: 'zht-histSource' }, entry.source),
                h('span', { className: 'zht-histTranslated' }, entry.translated),
                ),
              )),
            ),
          ),
        ),
      )
    }

    /** Register the dictionaries, the sidebar entry and the page it opens. */
    function apply(ctx) {
      ctx.effect(() => {
        const english = ctx.locale.register(NS, 'en', EN)
        const chinese = ctx.locale.register(NS, 'zh', ZH)
        return () => {
          english()
          chinese()
        }
      }, 'zh-en-translate: dictionaries')

      const t = ctx.locale.bind(NS)

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 30,
        label: () => t('panel'),
        locale: NS,
      }, PanelIcon))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
        inject: () => ({
          translate: t,
          leave: () => { ctx.layout.selectPanel(null) },
        }),
      }, TranslatePage))

      /* Unload while this page is open: leave the panel only if it is ours. */
      ctx.effect(() => () => {
        try {
          // `layout.panelInfo` existed before DSH 0.3; without it the active
          // panel is unknown, so nothing is released rather than guessing.
          const panelInfo = ctx.layout.panelInfo
          if (typeof panelInfo?.getSnapshot !== 'function') return
          const info = panelInfo.getSnapshot()
          if (info.activePanelId === PANEL_ID) ctx.layout.selectPanel(null)
        } catch (failure) {
          console.error('[zh-en-translate] could not release the main panel:', failure)
        }
      }, 'zh-en-translate: release panel')
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply,
    }
  },
})
