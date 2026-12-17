const { getAppSetting, setAppSetting, decryptSecret, isSecretEncryptionAvailable } = require('../../../electron/db.cjs')

const AI_PROVIDER_PRESETS = {
  local: {
    id: 'local',
    label: 'Built-in Offline GGUF',
    requiresKey: false,
    requiresEndpoint: false,
    defaultEndpoint: '',
    defaultModel: '',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (Local Server)',
    requiresKey: false,
    requiresEndpoint: true,
    defaultEndpoint: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
  },
  lmstudio: {
    id: 'lmstudio',
    label: 'LM Studio (Local Server)',
    requiresKey: false,
    requiresEndpoint: true,
    defaultEndpoint: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini (Free / Paid API)',
    requiresKey: true,
    requiresEndpoint: false,
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI API',
    requiresKey: true,
    requiresEndpoint: false,
    defaultEndpoint: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude API',
    requiresKey: true,
    requiresEndpoint: false,
    defaultEndpoint: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-sonnet-latest',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter (Free & Frontier Models)',
    requiresKey: true,
    requiresEndpoint: false,
    defaultEndpoint: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
  },
  custom: {
    id: 'custom',
    label: 'Custom OpenAI-Compatible API',
    requiresKey: false,
    requiresEndpoint: true,
    defaultEndpoint: 'http://localhost:8000/v1',
    defaultModel: 'default',
  },
}

function trimTrailingSlash(url) {
  return String(url || '').trim().replace(/\/+$/, '')
}

function parseIpv4Octets(hostname) {
  const m = String(hostname || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return null
  const octets = m.slice(1).map((n) => Number(n))
  if (octets.some((n) => n < 0 || n > 255)) return null
  return octets
}

function isLocalOrPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
  if (!h) return false
  if (h === 'localhost' || h === '::1') return true
  if (h.endsWith('.local') || h.endsWith('.ts.net')) return true
  if (h.includes(':') && (h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd'))) return true

  const octets = parseIpv4Octets(h)
  if (!octets) return false
  const [a, b] = octets
  if (a === 127) return true // Loopback 127.0.0.0/8
  if (a === 10) return true // Private LAN 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true // Private LAN 172.16.0.0/12
  if (a === 192 && b === 168) return true // Private LAN 192.168.0.0/16
  if (a === 169 && b === 254) return true // Link-local 169.254.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true // Tailscale / CGNAT 100.64.0.0/10
  return false
}

function validateProviderEndpoint(rawUrl) {
  const clean = trimTrailingSlash(rawUrl)
  if (!clean) throw new Error('Server Base URL is required.')
  let parsed
  try {
    parsed = new URL(clean)
  } catch {
    throw new Error('Enter a valid URL starting with https:// or http://localhost.')
  }
  if (parsed.protocol === 'https:') {
    return clean
  }
  if (parsed.protocol === 'http:' && isLocalOrPrivateHost(parsed.hostname)) {
    return clean
  }
  throw new Error('Public remote AI endpoints must use HTTPS (plain HTTP is allowed only for localhost, private LAN IPs, or Tailscale).')
}

function sanitizeErrorMessage(msg) {
  return String(msg || 'Request failed')
    .replace(/([?&]key=)[^&\s]+/gi, '$1***')
    .replace(/(Bearer\s+)[^\s]+/gi, '$1***')
}

function getAiProviderConfig(db, options = {}) {
  const includeSecret = Boolean(options?.includeSecret)
  const osEncryptionAvailable = isSecretEncryptionAvailable()
  if (!db) {
    return { provider: 'local', endpoint: '', model: '', hasApiKey: false, osEncryptionAvailable }
  }
  const providerRaw = String(getAppSetting(db, 'ai_provider', 'local') || 'local').toLowerCase()
  const provider = AI_PROVIDER_PRESETS[providerRaw] ? providerRaw : 'local'
  const preset = AI_PROVIDER_PRESETS[provider]
  const endpoint = getAppSetting(db, 'ai_endpoint', preset.defaultEndpoint) || preset.defaultEndpoint
  const model = getAppSetting(db, 'ai_model', preset.defaultModel) || preset.defaultModel
  const rawKey = getAppSetting(db, 'ai_api_key', '')
  const apiKey = rawKey ? decryptSecret(db, 'ai_api_key', rawKey) : ''
  const result = {
    provider,
    endpoint,
    model,
    hasApiKey: Boolean(apiKey),
    osEncryptionAvailable,
  }
  if (includeSecret) {
    result.apiKey = apiKey
  }
  return result
}

function saveAiProviderConfig(db, cfg = {}) {
  if (!db) return getAiProviderConfig(null)
  const provider = AI_PROVIDER_PRESETS[cfg.provider] ? cfg.provider : 'local'
  const preset = AI_PROVIDER_PRESETS[provider]
  const nextEndpointRaw = String(cfg.endpoint ?? preset.defaultEndpoint).trim()
  const nextEndpoint = provider === 'local'
    ? ''
    : (nextEndpointRaw ? validateProviderEndpoint(nextEndpointRaw) : preset.defaultEndpoint)

  setAppSetting(db, 'ai_provider', provider, false)
  setAppSetting(db, 'ai_endpoint', nextEndpoint, false)
  setAppSetting(db, 'ai_model', String(cfg.model ?? preset.defaultModel).trim(), false)
  if (typeof cfg.apiKey === 'string') {
    setAppSetting(db, 'ai_api_key', cfg.apiKey.trim(), true)
  }
  return getAiProviderConfig(db, { includeSecret: false })
}

async function listLocalServerModels(provider, endpointOverride = '', options = {}) {
  const preset = AI_PROVIDER_PRESETS[provider] || AI_PROVIDER_PRESETS.ollama
  let base
  try {
    base = validateProviderEndpoint(endpointOverride || preset.defaultEndpoint)
  } catch (err) {
    return { success: false, models: [], error: err.message }
  }
  const stored = options?.db ? getAiProviderConfig(options.db, { includeSecret: true }) : null
  const apiKey = String(options?.apiKey || '').trim() || stored?.apiKey || ''
  const headers = {}
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`
  try {
    const res = await fetch(`${base}/models`, {
      headers,
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) {
      const hint = res.status === 404 && !/\/v1$/i.test(base)
        ? ' (Check that Server Base URL ends with /v1 or /inference/v1 for Magnitude)'
        : ''
      return { success: false, models: [], error: `Server returned HTTP ${res.status}${hint}` }
    }
    const json = await res.json()
    const list = Array.isArray(json?.data)
      ? json.data.map((m) => m.id).filter(Boolean)
      : Array.isArray(json?.models)
        ? json.models.map((m) => m.name || m.id).filter(Boolean)
        : []
    return { success: true, models: list }
  } catch (err) {
    return { success: false, models: [], error: sanitizeErrorMessage(err?.message || 'Could not reach local AI server.') }
  }
}

function stripThinkBlocks(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
    .trim()
}

async function callExternalAiChat({
  provider,
  endpoint,
  apiKey,
  model,
  systemPrompt = '',
  userPrompt = '',
  maxTokens = 320,
  temperature = 0.3,
  onToken = null,
}) {
  const preset = AI_PROVIDER_PRESETS[provider]
  if (!preset || provider === 'local') {
    throw new Error('External AI provider is not selected.')
  }
  if (preset.requiresKey && !apiKey) {
    throw new Error(`Missing API key for ${preset.label}. Add it in Settings -> AI & Voice.`)
  }
  const activeModel = String(model || preset.defaultModel).trim()
  const base = validateProviderEndpoint(endpoint || preset.defaultEndpoint)
  const isLocalServer = provider === 'ollama' || provider === 'lmstudio'
  const effectiveMaxTokens = isLocalServer ? Math.max(Number(maxTokens) || 320, 450) : Math.max(Number(maxTokens) || 320, 750)
  let rawText = ''

  if (provider === 'gemini') {
    const url = `${base}/models/${encodeURIComponent(activeModel)}:generateContent`
    const body = {
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { maxOutputTokens: effectiveMaxTokens, temperature },
    }
    if (systemPrompt) {
      body.systemInstruction = { parts: [{ text: systemPrompt }] }
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(40000),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(sanitizeErrorMessage(json?.error?.message || `Gemini API error (${res.status})`))
    }
    rawText = (json?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')
  } else if (provider === 'anthropic') {
    const res = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: activeModel,
        max_tokens: effectiveMaxTokens,
        temperature,
        system: systemPrompt || undefined,
        messages: [{ role: 'user', content: userPrompt }],
      }),
      signal: AbortSignal.timeout(40000),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(sanitizeErrorMessage(json?.error?.message || `Anthropic API error (${res.status})`))
    }
    rawText = (json?.content || []).filter((c) => c.type === 'text').map((c) => c.text || '').join('')
  } else {
    // OpenAI-compatible (Ollama, LM Studio, OpenAI, OpenRouter, Custom / NVIDIA NIM)
    const headers = { 'Content-Type': 'application/json' }
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`
    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://logpile.in'
      headers['X-Title'] = 'Logpile'
    }
    const messages = []
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt })
    messages.push({ role: 'user', content: userPrompt })

    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: activeModel,
        messages,
        max_tokens: effectiveMaxTokens,
        temperature,
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      const hint = res.status === 404 && !/\/v1$/i.test(base)
        ? ' (Check that Server Base URL ends with /v1 or /inference/v1 for Magnitude)'
        : ''
      throw new Error(sanitizeErrorMessage((json?.error?.message || `${preset.label} error (${res.status})`) + hint))
    }
    const choiceMsg = json?.choices?.[0]?.message || {}
    rawText = choiceMsg.content || choiceMsg.reasoning_content || ''
  }

  rawText = stripThinkBlocks(rawText)

  if (typeof onToken === 'function' && rawText) {
    try {
      onToken({ chunk: rawText, tokenCount: Math.max(1, Math.round(rawText.length / 4)), tokPerSec: '0.0', done: false })
      onToken({ chunk: '', tokenCount: Math.max(1, Math.round(rawText.length / 4)), tokPerSec: '0.0', done: true })
    } catch {}
  }

  return rawText
}

async function testAiProviderConnection(cfg = {}, db = null) {
  const stored = db ? getAiProviderConfig(db, { includeSecret: true }) : null
  const apiKey = String(cfg?.apiKey || '').trim() || stored?.apiKey || ''
  const reply = await callExternalAiChat({
    provider: cfg.provider,
    endpoint: cfg.endpoint,
    apiKey,
    model: cfg.model,
    systemPrompt: 'Reply in 3 words or fewer.',
    userPrompt: 'Ping',
    maxTokens: 20,
  })
  return { success: true, reply: String(reply || 'OK').trim() }
}

module.exports = {
  AI_PROVIDER_PRESETS,
  validateProviderEndpoint,
  getAiProviderConfig,
  saveAiProviderConfig,
  listLocalServerModels,
  callExternalAiChat,
  testAiProviderConnection,
}
