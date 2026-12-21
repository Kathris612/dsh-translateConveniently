/**
 * 中英互译 — host half.
 *
 * The page itself lives in the Client bundle (`./client`). This Host half does
 * the work the browser cannot:
 *
 *   - translate with the installation's own model first (the default route of
 *     `agentDefaultModel`, streamed through the `llm` service), falling back to
 *     the Host's `translator` service (the anonymous Bing route), so the browser
 *     never talks to a third-party origin directly;
 *   - keep the translation history in a JSON file under the DSH home
 *     (`$DSH_HOME/data/<package>/history.json`), which survives browser and
 *     Host restarts;
 *   - answer the page over one exact Fetch route on the Connection carrier
 *     (`/api/<package>/translate`). The carrier already applies the browser
 *     Cookie, Host/Origin checks and owner admission before this handler runs,
 *     so the handler does not repeat admission.
 *
 * The route path is the only public surface. There is no tool, no session
 * event, no additional data source and no background work.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const PACKAGE = 'dsh-translateconveniently'
/** `/api` segment and local-data folder for this package. */
const SLUG = 'dsh-translateconveniently'
const ROUTE = `/api/${SLUG}/translate`
/** Newest-first cap for the local history file. */
const HISTORY_LIMIT = 200
/** Longest source or translation kept per history entry, in UTF-16 code units. */
const STORED_TEXT_LIMIT = 8000
/** Fallback provider limit when the translator service exposes none. */
const DEFAULT_TEXT_LIMIT = 4000
/** Longest text one model request accepts; also the limit the page reports for it. */
const MODEL_TEXT_LIMIT = 4000
/** Output cap for one model translation, in tokens. */
const MODEL_MAX_TOKENS = 8192
/** Anonymous route used for translation; paid routes need a durable Session. */
const PROVIDER = 'bing'
const LOG = '[zh-en-translate] '
/** Instruction that keeps the model translating instead of answering. */
const MODEL_RULES = [
  'You are a professional Chinese-English translator.',
  'Output only the translation: no preamble, no explanation, no comment on the text.',
  'For a sentence or longer, give exactly one natural translation, with no alternatives.',
  'For one word or a short phrase with several distinct common meanings, list the two to four main senses one per line, numbered "1. 2. 3.", each with the target-language equivalent and, only when it disambiguates, a few words of cue in the target language (register, field, or usual collocation).',
  'Preserve paragraph breaks, line breaks, digits, proper nouns and punctuation style.',
  'Keep the register and tone of the source; add nothing and omit nothing.',
  'When a term has several accepted equivalents, prefer the one the context implies.',
].join('\n')

/** Absolute history file path, resolved per call so a test or launch can move the home. */
function historyFile() {
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME.trim()
    : join(homedir(), '.dsh')
  return join(home, 'data', SLUG, 'history.json')
}

/** JSON response that no cache may reuse. */
function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  })
}

/** Structured failure the page maps to localized copy. */
function failure(code, message, extra) {
  return { ok: false, error: { code, message, ...extra } }
}

/** Whether a stored value is a complete history entry this plugin wrote. */
function isEntry(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.id === 'string'
    && typeof value.at === 'number'
    && typeof value.source === 'string'
    && typeof value.translated === 'string'
    && (value.detected === 'zh' || value.detected === 'en')
    && (value.target === 'zh' || value.target === 'en')
}

/** One unguessable-enough identity for a history row. */
function entryId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

/**
 * Detect whether the text is Chinese or English from Han and Latin letter
 * counts. Digits and punctuation do not vote, so a mixed sentence follows the
 * script that dominates it; text with no Han character reads as English.
 */
function detectLanguage(text) {
  let han = 0
  let latin = 0
  for (const character of text) {
    const code = character.codePointAt(0)
    if ((code >= 0x3400 && code <= 0x4dbf)
      || (code >= 0x4e00 && code <= 0x9fff)
      || (code >= 0xf900 && code <= 0xfaff)) han += 1
    else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) latin += 1
  }
  if (han === 0) return 'en'
  if (latin === 0) return 'zh'
  return han / (han + latin) >= 0.3 ? 'zh' : 'en'
}

/**
 * Target language for one request. `auto` always answers in the language the
 * text is not; an explicit direction pins the target and lets detection pick
 * the source.
 */
function resolveTarget(direction, detected) {
  if (direction === 'zh-en') return 'en'
  if (direction === 'en-zh') return 'zh'
  return detected === 'zh' ? 'en' : 'zh'
}

/** Normalize the requested direction to the three accepted values. */
function normalizeDirection(direction) {
  return direction === 'zh-en' || direction === 'en-zh' ? direction : 'auto'
}

/** Read the history file; a missing or unreadable file reads as empty. */
async function readHistory() {
  let text
  try {
    text = await readFile(historyFile(), 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return []
    throw error
  }
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    console.warn(LOG + 'history file is not valid JSON; starting with an empty list')
    return []
  }
  if (parsed === null || typeof parsed !== 'object' || !Array.isArray(parsed.entries)) return []
  return parsed.entries.filter(isEntry).slice(0, HISTORY_LIMIT)
}

/** Write the list atomically (temp file + rename) so a crash cannot truncate it. */
async function writeHistory(entries) {
  const file = historyFile()
  await mkdir(dirname(file), { recursive: true })
  const temporary = file + '.tmp'
  await writeFile(temporary, JSON.stringify({ version: 1, entries }, null, 2), 'utf8')
  await rename(temporary, file)
}

/** Serialize read-modify-write cycles so two page turns cannot drop a record. */
let historyChain = Promise.resolve()
function serialize(task) {
  const run = historyChain.then(task, task)
  historyChain = run.then(() => undefined, () => undefined)
  return run
}

/**
 * Prepend one successful translation, skipping a repeat of the newest entry so
 * the page's auto-translate never duplicates a record.
 */
function addEntry(entry) {
  return serialize(async () => {
    const current = await readHistory()
    const newest = current[0]
    if (newest !== undefined
      && newest.source === entry.source
      && newest.translated === entry.translated
      && newest.target === entry.target) {
      return { entry: newest, saved: false }
    }
    const next = [entry, ...current].slice(0, HISTORY_LIMIT)
    await writeHistory(next)
    return { entry, saved: true }
  })
}

/** Clear every saved translation. */
function clearHistory() {
  return serialize(async () => {
    await writeHistory([])
  })
}

/** Read the translator service, or undefined when the profile mounts none. */
function translatorOf(ctx) {
  try {
    return typeof ctx.get === 'function' ? ctx.get('translator') : undefined
  } catch {
    return undefined
  }
}

/** Longest text the translator service accepts in one request. */
function textLimitOf(translator) {
  const limit = translator && translator.maxTextChars
  return typeof limit === 'number' && Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_TEXT_LIMIT
}

/** Read the Host model service, or undefined when the profile mounts none. */
function llmOf(ctx) {
  try {
    return typeof ctx.get === 'function' ? ctx.get('llm') : undefined
  } catch {
    return undefined
  }
}

/** The model route this installation already treats as its default. */
function defaultRouteOf(ctx) {
  try {
    const service = typeof ctx.get === 'function' ? ctx.get('agentDefaultModel') : undefined
    const selection = service && typeof service.currentSelection === 'function' ? service.currentSelection() : undefined
    if (selection !== null
      && typeof selection === 'object'
      && typeof selection.provider === 'string'
      && typeof selection.model === 'string') {
      return {
        provider: selection.provider,
        model: selection.model,
        reasoningEffort: selection.reasoningEffort,
      }
    }
  } catch {
    /* A profile without the default-model service simply has no preference. */
  }
  return undefined
}

/** A concrete provider/model route: the default when known, else the first advertised one. */
async function modelRouteOf(ctx, llm) {
  const preferred = defaultRouteOf(ctx)
  if (preferred) return preferred
  if (typeof llm.listProviders !== 'function' || typeof llm.listModels !== 'function') return undefined
  const providers = await llm.listProviders()
  for (const provider of Array.isArray(providers) ? providers : []) {
    if (provider === null || typeof provider !== 'object' || typeof provider.id !== 'string') continue
    const models = await llm.listModels(provider.id)
    if (Array.isArray(models) && models.length > 0 && typeof models[0].id === 'string') {
      return { provider: provider.id, model: models[0].id }
    }
  }
  return undefined
}

/** Human language name for the model instruction. */
function languageName(id) {
  return id === 'en' ? 'English' : 'Simplified Chinese'
}

/** Turn one terminal model failure into an error the page's error vocabulary knows. */
function modelFailure(failure) {
  const detail = failure !== null && typeof failure === 'object' ? failure : {}
  const error = new Error(String(detail.message || 'The model could not translate this text'))
  error.code = detail.status === 401 || detail.code === 'AUTH' ? 'AUTH' : 'TRANSLATION_REQUEST_FAILED'
  if (typeof detail.status === 'number') error.status = detail.status
  return error
}

/**
 * Translate with the Host's own model, the same route the conversation uses.
 * Returns undefined when no model route exists at all, so the caller can fall
 * back to the translator service.
 */
async function translateWithModel(ctx, text, detected, target, signal) {
  const llm = llmOf(ctx)
  if (llm === undefined || typeof llm.stream !== 'function') return undefined
  let route
  try {
    route = await modelRouteOf(ctx, llm)
  } catch (error) {
    console.warn(LOG + 'could not resolve a model route:', (error && error.message) || error)
    return undefined
  }
  if (route === undefined) return undefined
  const messages = [{ role: 'user', content: [{ type: 'text', text }] }]
  const system = MODEL_RULES + '\nTranslate from ' + languageName(detected) + ' into ' + languageName(target) + '.'
  /* Pick the model's cheapest reasoning effort: a translation gains nothing
   * from thinking, and the conversation's saved effort is often high. */
  /* No temperature: some routes reject sampling controls, and translation does
   * not need them. */
  let stream
  let callConfig = { provider: route.provider, model: route.model, maxTokens: MODEL_MAX_TOKENS }
  if (typeof llm.prepareCall === 'function') {
    let call
    try {
      call = await llm.prepareCall(callConfig, signal, (controls, model) => {
        const efforts = model !== null && typeof model === 'object' && model.reasoning !== undefined
          ? model.reasoning.efforts
          : undefined
        const first = Array.isArray(efforts) ? efforts[0] : undefined
        const effort = first !== null && typeof first === 'object' && typeof first.id === 'string' ? first.id : undefined
        return effort === undefined ? { ...controls } : { ...controls, reasoningEffort: effort }
      })
    } catch (error) {
      if (signal !== undefined && signal.aborted) {
        const aborted = new Error('The request was cancelled')
        aborted.code = 'TRANSLATION_CANCELLED'
        throw aborted
      }
      throw modelFailure(error)
    }
    callConfig = call.config
    stream = options => call.stream(options)
  } else {
    stream = options => llm.stream(options)
  }
  const options = { ...callConfig, system, messages, signal }
  let output = ''
  for await (const chunk of stream(options)) {
    if (chunk === null || typeof chunk !== 'object') continue
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
      output += chunk.text
    } else if (chunk.type === 'finish') {
      const reason = chunk.reason !== null && typeof chunk.reason === 'object' ? chunk.reason : {}
      if (reason.kind === 'aborted') {
        const error = new Error('The request was cancelled')
        error.code = 'TRANSLATION_CANCELLED'
        throw error
      }
      if (reason.kind === 'error') throw modelFailure(reason.failure)
    }
  }
  const trimmed = output.trim()
  if (trimmed === '') {
    const error = new Error('The model returned no translation')
    error.code = 'TRANSLATION_INVALID_RESPONSE'
    throw error
  }
  return trimmed
}

/** Translate one request and, when a real translation happened, retain it. */
async function translate(ctx, body, signal) {
  const text = typeof body.text === 'string' ? body.text : ''
  if (text.trim() === '') return jsonResponse(failure('EMPTY_TEXT', 'No text to translate'))
  const translator = translatorOf(ctx)
  const hasTranslator = Boolean(translator)
    && typeof translator.resolve === 'function'
    && typeof translator.translate === 'function'
  const llm = llmOf(ctx)
  const hasModel = llm !== undefined && typeof llm.stream === 'function'
  /* The model is the primary engine; the translator service is the fallback. */
  const limit = hasModel ? MODEL_TEXT_LIMIT : hasTranslator ? textLimitOf(translator) : DEFAULT_TEXT_LIMIT
  if (text.length > limit) {
    return jsonResponse(failure('TRANSLATION_TEXT_LIMIT', `Text exceeds ${limit} UTF-16 code units`, { limit }))
  }
  const detected = detectLanguage(text)
  const direction = normalizeDirection(body.direction)
  const target = resolveTarget(direction, detected)
  if (detected === target) {
    return jsonResponse({
      ok: true,
      source: text,
      translated: text,
      detected,
      target,
      sameLanguage: true,
      engine: null,
      limit,
      entry: null,
      at: Date.now(),
    })
  }
  /** Which engine produced the translation: 'model', 'machine', or none. */
  let engine
  let translated
  let modelError
  try {
    translated = await translateWithModel(ctx, text, detected, target, signal)
    if (translated !== undefined) engine = 'model'
  } catch (error) {
    if (signal !== undefined && signal.aborted) {
      return jsonResponse(failure('TRANSLATION_CANCELLED', 'The request was cancelled'), 499)
    }
    modelError = error
    console.warn(LOG + 'model translation failed:', (error && error.code) || '', (error && error.message) || '')
  }
  if (engine === undefined && hasTranslator) {
    let spec
    try {
      spec = translator.resolve({ text, targetLanguage: target, sourceLanguage: detected, provider: PROVIDER })
    } catch (error) {
      return jsonResponse(failure(error && error.code ? error.code : 'TRANSLATION_REQUEST_FAILED',
        String((error && error.message) || 'The translation request could not be prepared')))
    }
    try {
      translated = await translator.translate(spec, signal)
      engine = 'machine'
    } catch (error) {
      if (signal !== undefined && signal.aborted) {
        return jsonResponse(failure('TRANSLATION_CANCELLED', 'The request was cancelled'), 499)
      }
      const code = error && typeof error.code === 'string' ? error.code : 'TRANSLATION_REQUEST_FAILED'
      console.warn(LOG + 'machine translation failed:', code, (error && error.message) || '')
      return jsonResponse(failure(code, String((error && error.message) || 'The translation failed')))
    }
  }
  if (engine === undefined) {
    if (modelError !== undefined) {
      const code = typeof modelError.code === 'string' ? modelError.code : 'TRANSLATION_REQUEST_FAILED'
      return jsonResponse(failure(code, String((modelError && modelError.message) || 'The translation failed')))
    }
    return jsonResponse(failure('TRANSLATION_UNAVAILABLE', 'Neither a Host model nor a translation service is available'))
  }
  const entry = {
    id: entryId(),
    at: Date.now(),
    source: text.slice(0, STORED_TEXT_LIMIT),
    translated: String(translated).slice(0, STORED_TEXT_LIMIT),
    detected,
    target,
    direction,
  }
  let stored = null
  try {
    const result = await addEntry(entry)
    stored = result.saved ? result.entry : null
  } catch (error) {
    console.warn(LOG + 'could not save translation history:', error)
  }
  return jsonResponse({
    ok: true,
    source: text,
    translated: String(translated),
    detected,
    target,
    sameLanguage: false,
    engine,
    limit,
    entry: stored,
    at: entry.at,
  })
}

/** Serve one page action. */
async function handle(ctx, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse(failure('BAD_REQUEST', 'The request body must be JSON'), 400)
  }
  if (body === null || typeof body !== 'object') {
    return jsonResponse(failure('BAD_REQUEST', 'The request body must be a JSON object'), 400)
  }
  try {
    switch (body.action) {
      case 'translate':
        return await translate(ctx, body, request.signal)
      case 'history':
        return jsonResponse({ ok: true, entries: await readHistory() })
      case 'clear':
        await clearHistory()
        return jsonResponse({ ok: true, entries: [] })
      default:
        return jsonResponse(failure('BAD_ACTION', 'Unknown action'), 400)
    }
  } catch (error) {
    console.error(LOG + 'request failed:', error)
    return jsonResponse(failure('HISTORY_FAILED', String((error && error.message) || 'The local history could not be read or written')))
  }
}

/** Host entry: mount the one Fetch route while a Connection carrier exists. */
export function apply(ctx) {
  ctx.inject(['connection'], (connectionCtx) => {
    const register = connectionCtx.connection?.fetch?.register
    if (typeof register !== 'function') {
      console.warn(LOG + 'connection.fetch.register is unavailable; the translation route was not mounted')
      return
    }
    connectionCtx.effect(
      () => register({
        path: ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: request => handle(ctx, request),
      }),
      PACKAGE + ': translation route',
    )
  })
}
