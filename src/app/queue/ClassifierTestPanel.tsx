'use client'

// ════════════════════════════════════════════════════════════
// ⚠️ DODANE WYŁĄCZNIE DO TESTÓW (DEV) ⚠️
//
// Ten plik to ręczny tester endpointu POST /api/classify — zastępuje
// wywołania curl z terminala. Pozwala wpisać wiadomość + firmę, wysłać
// żądanie i zobaczyć status HTTP oraz pełną odpowiedź modelu w UI.
// Nie jest częścią właściwego produktu — można go bezpiecznie usunąć:
//   1. skasuj ten plik,
//   2. usuń blok „TEST-ONLY" w queue/page.tsx.
// ════════════════════════════════════════════════════════════

import { useState } from 'react'
import type { ClassifyResponse, QueueItem } from '@/types'

// Gotowe scenariusze do szybkiego klikania (te same, które testowaliśmy curlem).
const PRESETS: { label: string; message: string; company: string }[] = [
  {
    label: 'Reklamacja',
    message: 'Stół przyszedł uszkodzony, żądam zwrotu!',
    company: 'Sklep meblowy Premium',
  },
  {
    label: 'Zamówienie',
    message: 'Chciałbym zamówić 10 krzeseł, czy są dostępne?',
    company: 'Sklep meblowy Premium',
  },
  {
    label: 'Pytanie',
    message: 'Jakie są godziny otwarcia w weekend?',
    company: 'Sklep meblowy Premium',
  },
  {
    label: 'Puste (oczek. 400)',
    message: '',
    company: '',
  },
]

interface Props {
  // Pozwala wrzucić sklasyfikowaną wiadomość do żywej kolejki — wygodne przy ręcznym teście.
  onAddToQueue: (item: QueueItem) => void
}

export default function ClassifierTestPanel({ onAddToQueue }: Props) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState(PRESETS[0].message)
  const [company, setCompany] = useState(PRESETS[0].company)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<number | null>(null)
  const [result, setResult] = useState<ClassifyResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tookMs, setTookMs] = useState<number | null>(null)

  async function runClassify() {
    setLoading(true)
    setError(null)
    setResult(null)
    setStatus(null)
    const t0 = performance.now()
    try {
      const res = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, company }),
      })
      setStatus(res.status)
      setTookMs(Math.round(performance.now() - t0))
      const data = await res.json()
      if (res.ok) {
        setResult(data as ClassifyResponse)
      } else {
        setError(data?.error ?? 'Błąd żądania.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Błąd sieci.')
    } finally {
      setLoading(false)
    }
  }

  function addToQueue() {
    if (!result) return
    onAddToQueue({
      ...result,
      id: `test-${Date.now()}`,
      message,
      company,
      status: 'pending',
      created_at: new Date().toISOString(),
    })
    setOpen(false)
  }

  return (
    <>
      {/* Pływający przycisk otwierający tester */}
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 px-4 py-2.5 rounded-full text-sm font-medium bg-amber-400 text-black shadow-lg hover:bg-amber-300 transition-colors"
      >
        🧪 Test klasyfikatora
      </button>

      {!open ? null : (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-6 max-h-[90vh] overflow-y-auto"
            style={{ background: 'var(--card)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Nagłówek */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-amber-400 mb-1">DEV · tylko testy</p>
                <h2 className="text-lg font-bold text-zinc-100">Tester POST /api/classify</h2>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="text-zinc-500 hover:text-zinc-200 text-xl leading-none"
                aria-label="Zamknij"
              >
                ✕
              </button>
            </div>

            {/* Presety */}
            <div className="flex gap-2 flex-wrap mb-4">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => {
                    setMessage(p.message)
                    setCompany(p.company)
                  }}
                  className="px-2.5 py-1 rounded-full text-xs font-medium bg-zinc-800 text-zinc-400 hover:bg-zinc-700 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Pola wejściowe */}
            <label className="block text-xs text-zinc-500 uppercase tracking-wider mb-1">company</label>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full mb-3 p-2 rounded-md bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-zinc-500"
              placeholder="Nazwa firmy"
            />
            <label className="block text-xs text-zinc-500 uppercase tracking-wider mb-1">message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              className="w-full mb-4 p-2 rounded-md bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-zinc-500 resize-y"
              placeholder="Wiadomość klienta"
            />

            <button
              onClick={runClassify}
              disabled={loading}
              className="w-full px-4 py-2.5 rounded-lg text-sm font-medium bg-white text-black hover:bg-zinc-200 transition-colors disabled:opacity-50"
            >
              {loading ? 'Klasyfikuję…' : '▶ Klasyfikuj'}
            </button>

            {/* Wynik */}
            {(status !== null || error) && (
              <div className="mt-4 p-3 rounded-lg bg-zinc-900/60 border border-zinc-800">
                <div className="flex items-center gap-2 mb-2 text-xs">
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${
                      status && status < 400
                        ? 'bg-emerald-900/40 text-emerald-400'
                        : 'bg-red-900/40 text-red-400'
                    }`}
                  >
                    HTTP {status ?? '—'}
                  </span>
                  {tookMs !== null && <span className="text-zinc-600">{tookMs} ms</span>}
                </div>

                {error && <p className="text-sm text-red-400">{error}</p>}

                {result && (
                  <>
                    <div className="flex gap-3 text-xs text-zinc-400 mb-2">
                      <span>kategoria: <b className="text-zinc-100">{result.category}</b></span>
                      <span>priorytet: <b className="text-zinc-100">{result.priority}</b></span>
                      <span>pewność: <b className="text-zinc-100">{Math.round(result.confidence * 100)}%</b></span>
                    </div>
                    <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">draft_reply</p>
                    <p className="text-sm text-zinc-300 whitespace-pre-wrap">{result.draft_reply}</p>
                    <button
                      onClick={addToQueue}
                      className="mt-3 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-900/40 text-emerald-400 border border-emerald-700/40 hover:bg-emerald-800/50 transition-colors"
                    >
                      ➕ Dodaj do kolejki
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
