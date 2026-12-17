import React, { useEffect, useState } from 'react'
import { Bot, Check, RefreshCw, KeyRound, Server } from 'lucide-react'

export default function SettingsAiProviderCard() {
  const api = window.api
  const [presets, setPresets] = useState({})
  const [provider, setProvider] = useState('local')
  const [endpoint, setEndpoint] = useState('')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [hasSavedKey, setHasSavedKey] = useState(false)
  const [osEncryptionAvailable, setOsEncryptionAvailable] = useState(true)
  const [serverModels, setServerModels] = useState([])
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    let active = true
    api?.ai?.getProviderConfig?.()
      .then((res) => {
        if (!active || !res) return
        if (res.presets) setPresets(res.presets)
        if (res.config) {
          setProvider(res.config.provider || 'local')
          setEndpoint(res.config.endpoint || '')
          setModel(res.config.model || '')
          setHasSavedKey(Boolean(res.config.hasApiKey))
          setOsEncryptionAvailable(res.config.osEncryptionAvailable !== false)
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [api])

  const activePreset = presets[provider] || {}

  const handleProviderSelect = (nextId) => {
    setProvider(nextId)
    setStatusMsg('')
    setServerModels([])
    const p = presets[nextId]
    if (p) {
      setEndpoint(p.defaultEndpoint || '')
      setModel(p.defaultModel || '')
    }
  }

  const handleSave = async () => {
    setBusy(true)
    setStatusMsg('')
    try {
      const payload = { provider, endpoint, model }
      if (apiKey.trim()) payload.apiKey = apiKey.trim()
      const saved = await api?.ai?.saveProviderConfig?.(payload)
      setHasSavedKey(Boolean(saved?.hasApiKey))
      setApiKey('')
      setStatusMsg('AI provider settings saved.')
    } catch (err) {
      setStatusMsg(err?.message || 'Failed to save provider settings.')
    } finally {
      setBusy(false)
    }
  }

  const handleFetchModels = async () => {
    setBusy(true)
    setStatusMsg('')
    try {
      const res = await api?.ai?.listServerModels?.(provider, endpoint, apiKey)
      if (res?.success && Array.isArray(res.models) && res.models.length > 0) {
        setServerModels(res.models)
        if (!model || !res.models.includes(model)) setModel(res.models[0])
        setStatusMsg(`Found ${res.models.length} model(s) on server.`)
      } else {
        setStatusMsg(res?.error || 'No models found. Check that your server is running, Base URL ends with /v1 (or /inference/v1 for Magnitude), and API key is valid.')
      }
    } catch (err) {
      setStatusMsg(err?.message || 'Could not reach local server.')
    } finally {
      setBusy(false)
    }
  }

  const handleTest = async () => {
    setBusy(true)
    setStatusMsg('Testing connection...')
    try {
      const payload = { provider, endpoint, model }
      if (apiKey.trim()) payload.apiKey = apiKey.trim()
      const saved = await api?.ai?.saveProviderConfig?.(payload)
      setHasSavedKey(Boolean(saved?.hasApiKey))
      setOsEncryptionAvailable(saved?.osEncryptionAvailable !== false)
      setApiKey('')
      const res = await api?.ai?.testProvider?.({
        provider,
        endpoint,
        model,
      })
      setStatusMsg(res?.success ? `Connected! Reply: "${res.reply}"` : 'Test failed.')
    } catch (err) {
      setStatusMsg(err?.message || 'Connection test failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="settings-card">
      <div className="settings-card-header">
        <div>
          <strong className="settings-card-title">AI Model Provider (Offline GGUF, Local Server, or Cloud API)</strong>
          <small className="settings-card-subtitle">
            Use built-in offline GGUF, connect Ollama / LM Studio (saves disk space), or bring your own API key
          </small>
        </div>
        <span className="settings-card-badge">
          {provider === 'local' ? 'Offline GGUF' : activePreset.label || provider}
        </span>
      </div>

      <div className="settings-field-group" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <label className="settings-label">Provider</label>
          <select
            className="settings-input"
            value={provider}
            onChange={(e) => handleProviderSelect(e.target.value)}
            style={{ width: '100%' }}
          >
            {Object.values(presets).length > 0 ? (
              Object.values(presets).map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))
            ) : (
              <>
                <option value="local">Built-in Offline GGUF</option>
                <option value="ollama">Ollama (Local Server)</option>
                <option value="lmstudio">LM Studio (Local Server)</option>
                <option value="gemini">Google Gemini (Free / Paid API)</option>
                <option value="openai">OpenAI API</option>
                <option value="anthropic">Anthropic Claude API</option>
                <option value="openrouter">OpenRouter (Free & Frontier Models)</option>
                <option value="custom">Custom OpenAI-Compatible API</option>
              </>
            )}
          </select>
        </div>

        {provider !== 'local' && (
          <>
            {(activePreset.requiresEndpoint || provider === 'ollama' || provider === 'lmstudio' || provider === 'custom') && (
              <div>
                <label className="settings-label">Server Base URL</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    className="settings-input"
                    type="text"
                    value={endpoint}
                    onChange={(e) => setEndpoint(e.target.value)}
                    placeholder={provider === 'custom'
                      ? 'http://localhost:8000/v1 or http://192.168.x.x:10100/inference/v1'
                      : (activePreset.defaultEndpoint || 'http://localhost:11434/v1')}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    className="outline-button small-button"
                    disabled={busy}
                    onClick={handleFetchModels}
                  >
                    <Server size={13} />
                    <span>Fetch Models</span>
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="settings-label">Model Name</label>
              {serverModels.length > 0 ? (
                <select
                  className="settings-input"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  style={{ width: '100%' }}
                >
                  {serverModels.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="settings-input"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={activePreset.defaultModel || 'Model ID'}
                  style={{ width: '100%' }}
                />
              )}
            </div>

            {(activePreset.requiresKey || provider === 'custom') && (
              <div>
                <label className="settings-label">
                  API Key {hasSavedKey
                    ? '(Encrypted & Saved — enter new key to replace)'
                    : osEncryptionAvailable
                      ? '(Encrypted locally via OS Keyring / DPAPI)'
                      : '(OS keyring unavailable — encrypted with local vault)'}
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <KeyRound size={14} style={{ opacity: 0.7 }} />
                  <input
                    className="settings-input"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={hasSavedKey ? '••••••••••••••••' : 'Paste API key...'}
                    style={{ flex: 1 }}
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="primary-button small-button"
                disabled={busy}
                onClick={handleSave}
              >
                <Check size={13} />
                <span>Save Provider</span>
              </button>
              <button
                type="button"
                className="outline-button small-button"
                disabled={busy}
                onClick={handleTest}
              >
                <RefreshCw size={13} />
                <span>Test Connection</span>
              </button>
            </div>
          </>
        )}

        {provider === 'local' && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="outline-button small-button"
              disabled={busy}
              onClick={handleSave}
            >
              <Bot size={13} />
              <span>Use Built-in Offline GGUF</span>
            </button>
          </div>
        )}

        {statusMsg && (
          <small style={{ color: 'var(--accent)', fontSize: '12px' }}>{statusMsg}</small>
        )}
      </div>
    </div>
  )
}
