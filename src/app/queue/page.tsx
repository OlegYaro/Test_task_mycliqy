'use client'

import { useEffect, useState } from 'react'
import type { QueueItem, MessageStatus, MessageCategory } from '@/types'
// TEST-ONLY: ręczny tester endpointu /api/classify (zamiast curl w terminalu).
import ClassifierTestPanel from './ClassifierTestPanel'

// ────────────────────────────────────────────────────────────
// Dane przykładowe — pozwalają zobaczyć jak wygląda gotowy UI.
// created_at jest dobrane tak, by jedna reklamacja była już po SLA.
// ────────────────────────────────────────────────────────────
const SEED_ITEMS: QueueItem[] = [
  {
    id: '1',
    message: 'Dzień dobry, chciałbym zamówić 50 sztuk produktu X. Czy możliwy jest rabat przy takiej ilości?',
    company: 'Sklep meblowy Premium',
    category: 'zamówienie',
    priority: 'high',
    draft_reply:
      'Dzień dobry! Dziękujemy za zainteresowanie naszą ofertą. Przy zamówieniu 50 sztuk produktu X przysługuje rabat 15%. Czy mogę poprosić o dane do wyceny?',
    confidence: 0.94,
    status: 'pending',
    created_at: new Date(Date.now() - 3 * 60_000).toISOString(),
  },
  {
    id: '2',
    message: 'Kiedy przyjedzie moja paczka? Zamówiłam tydzień temu i nic.',
    company: 'Sklep meblowy Premium',
    category: 'reklamacja',
    priority: 'high',
    draft_reply:
      'Przepraszamy za niedogodności. Proszę o numer zamówienia — sprawdzimy status wysyłki i wrócimy do Pani w ciągu 2 godzin.',
    confidence: 0.91,
    status: 'pending',
    created_at: new Date(Date.now() - 22 * 60_000).toISOString(),
  },
  {
    id: '3',
    message: 'Jakie są godziny otwarcia w weekend?',
    company: 'Sklep meblowy Premium',
    category: 'pytanie',
    priority: 'low',
    draft_reply: 'Jesteśmy otwarci w soboty w godz. 10:00–18:00. W niedziele sklep jest nieczynny.',
    confidence: 0.98,
    status: 'pending',
    created_at: new Date(Date.now() - 6 * 60_000).toISOString(),
  },
]

// ────────────────────────────────────────────────────────────
// Style etykiet
// ────────────────────────────────────────────────────────────
const CATEGORY_STYLES: Record<MessageCategory, string> = {
  zamówienie: 'bg-emerald-900/40 text-emerald-400 border border-emerald-700/40',
  pytanie: 'bg-blue-900/40 text-blue-400 border border-blue-700/40',
  reklamacja: 'bg-red-900/40 text-red-400 border border-red-700/40',
  spam: 'bg-zinc-800 text-zinc-500 border border-zinc-700',
}

const PRIORITY_DOT: Record<string, string> = {
  high: 'bg-red-400',
  medium: 'bg-amber-400',
  low: 'bg-zinc-500',
}

// ────────────────────────────────────────────────────────────
// Krok 3 — inteligentna priorytetyzacja
//
// SLA: reklamacja / priorytet high czekające dłużej niż próg
// trafiają na czerwono i na górę kolejki. Triaż wskazuje, które
// elementy realnie wymagają człowieka, a które AI obsłużył pewnie.
// ────────────────────────────────────────────────────────────
const SLA_THRESHOLD_MIN = 15
const CONFIDENCE_THRESHOLD = 0.85

function waitMinutes(item: QueueItem, now: number): number {
  return Math.max(0, Math.floor((now - new Date(item.created_at).getTime()) / 60_000))
}

function needsReview(item: QueueItem): boolean {
  return (
    item.confidence < CONFIDENCE_THRESHOLD ||
    item.category === 'reklamacja' ||
    item.priority === 'high'
  )
}

function isOverdue(item: QueueItem, now: number): boolean {
  if (item.status !== 'pending') return false
  const urgent = item.priority === 'high' || item.category === 'reklamacja'
  return urgent && waitMinutes(item, now) >= SLA_THRESHOLD_MIN
}

// Pending na górze (przeterminowane → wymagające uwagi → reszta, w obrębie grupy
// dłużej czekające wyżej); zatwierdzone/odrzucone spadają na dół.
function triageScore(item: QueueItem, now: number): number {
  if (item.status !== 'pending') return -1
  if (isOverdue(item, now)) return 3
  if (needsReview(item)) return 2
  return 1
}

export default function QueuePage() {
  const [items, setItems] = useState<QueueItem[]>(SEED_ITEMS)
  const [filter, setFilter] = useState<MessageCategory | 'all'>('all')
  const [onlyNeedsReview, setOnlyNeedsReview] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [now, setNow] = useState(() => Date.now())

  // Licznik SLA — odświeżamy „czeka X min" co 30 s.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  function handleAction(id: string, status: MessageStatus) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)))
    if (editingId === id) setEditingId(null)
  }

  function startEditing(item: QueueItem) {
    setEditingId(item.id)
    setEditText(item.draft_reply)
  }

  function handleEditReply(id: string, newReply: string) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, draft_reply: newReply } : i)))
    setEditingId(null)
  }

  const byCategory = filter === 'all' ? items : items.filter((i) => i.category === filter)
  const filtered = onlyNeedsReview
    ? byCategory.filter((i) => i.status === 'pending' && needsReview(i))
    : byCategory

  const visible = [...filtered].sort((a, b) => {
    const diff = triageScore(b, now) - triageScore(a, now)
    if (diff !== 0) return diff
    return waitMinutes(b, now) - waitMinutes(a, now)
  })

  const pending = items.filter((i) => i.status === 'pending').length
  const reviewCount = items.filter((i) => i.status === 'pending' && needsReview(i)).length

  return (
    <main className="min-h-screen p-8 max-w-4xl mx-auto">
      {/* ── Header ─────────────────────────── */}
      <div className="mb-8">
        <p className="text-xs uppercase tracking-widest text-zinc-500 mb-1">MyCliqy Studio</p>
        <h1 className="text-2xl font-bold text-zinc-100">Panel weryfikacji</h1>
        <p className="text-zinc-400 mt-1 text-sm">
          {pending} oczekujących · {reviewCount} wymaga uwagi · {items.length} łącznie
        </p>
      </div>

      {/* ── Filtr kategorii ────────────────── */}
      <div className="flex gap-2 mb-3 flex-wrap">
        {(['all', 'zamówienie', 'pytanie', 'reklamacja', 'spam'] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              filter === cat
                ? 'bg-white text-black'
                : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
            }`}
          >
            {cat === 'all' ? 'Wszystkie' : cat}
          </button>
        ))}
      </div>

      {/* ── Triaż: tylko wymagające uwagi ──── */}
      <div className="mb-6">
        <button
          onClick={() => setOnlyNeedsReview((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
            onlyNeedsReview
              ? 'bg-amber-400 text-black'
              : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
          }`}
        >
          {onlyNeedsReview ? '★ Tylko wymagające uwagi' : '☆ Tylko wymagające uwagi'}
        </button>
      </div>

      {/* ── Lista elementów ────────────────── */}
      <div className="flex flex-col gap-4">
        {visible.length === 0 && (
          <p className="text-zinc-500 text-sm py-12 text-center">Brak elementów w tej kategorii.</p>
        )}

        {visible.map((item) => {
          const mins = waitMinutes(item, now)
          const overdue = isOverdue(item, now)
          const safe = item.status === 'pending' && !needsReview(item)

          return (
            <article
              key={item.id}
              className={`rounded-xl border p-5 transition-opacity ${
                item.status !== 'pending' ? 'opacity-50' : ''
              } ${overdue ? 'border-red-600/60 ring-1 ring-red-600/30' : ''}`}
              style={{ background: 'var(--card)', borderColor: overdue ? undefined : 'var(--border)' }}
            >
              {/* Nagłówek karty */}
              <div className="flex items-start justify-between gap-4 mb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${CATEGORY_STYLES[item.category]}`}>
                    {item.category}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-zinc-500">
                    <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_DOT[item.priority]}`} />
                    {item.priority}
                  </span>
                  {safe && (
                    <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-emerald-900/30 text-emerald-500 border border-emerald-800/40">
                      AI pewny
                    </span>
                  )}
                  <span className="text-xs text-zinc-600">{item.company}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.status === 'pending' && (
                    <span
                      className={`text-xs ${
                        overdue ? 'text-red-400 font-medium' : 'text-zinc-600'
                      }`}
                    >
                      {overdue ? `po SLA · czeka ${mins} min` : `czeka ${mins} min`}
                    </span>
                  )}
                </div>
              </div>

              {/* Wiadomość klienta */}
              <div className="mb-3">
                <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">Wiadomość</p>
                <p className="text-sm text-zinc-200">{item.message}</p>
              </div>

              {/* Draft AI */}
              <div className="mb-4 p-3 rounded-lg bg-zinc-900/60 border border-zinc-800">
                <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">
                  Draft AI · {Math.round(item.confidence * 100)}% pewności
                </p>
                {editingId === item.id ? (
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={4}
                    autoFocus
                    className="w-full mt-1 p-2 rounded-md bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-zinc-500 resize-y"
                  />
                ) : (
                  <p className="text-sm text-zinc-300">{item.draft_reply}</p>
                )}
              </div>

              {/* Akcje */}
              {item.status === 'pending' && (
                <div className="flex gap-2">
                  {editingId === item.id ? (
                    <>
                      <button
                        onClick={() => handleEditReply(item.id, editText)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-900/40 text-emerald-400 border border-emerald-700/40 hover:bg-emerald-800/50 transition-colors"
                      >
                        💾 Zapisz
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-300 border border-zinc-700 hover:bg-zinc-700 transition-colors"
                      >
                        Anuluj
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => handleAction(item.id, 'approved')}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-900/40 text-emerald-400 border border-emerald-700/40 hover:bg-emerald-800/50 transition-colors"
                      >
                        ✅ Zatwierdź
                      </button>
                      <button
                        onClick={() => startEditing(item)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-300 border border-zinc-700 hover:bg-zinc-700 transition-colors"
                      >
                        ✏️ Edytuj
                      </button>
                      <button
                        onClick={() => handleAction(item.id, 'rejected')}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-900/40 text-red-400 border border-red-700/40 hover:bg-red-800/50 transition-colors"
                      >
                        ❌ Odrzuć
                      </button>
                    </>
                  )}
                </div>
              )}

              {item.status !== 'pending' && (
                <p className="text-xs text-zinc-600 italic">
                  {item.status === 'approved' ? '✅ Zatwierdzone' : '❌ Odrzucone'}
                </p>
              )}
            </article>
          )
        })}
      </div>

      {/* ── TEST-ONLY: pływający tester klasyfikatora (DEV) ──────
          Dodane wyłącznie do ręcznego testowania POST /api/classify.
          Usunięcie: skasuj ten blok + plik ClassifierTestPanel.tsx. */}
      <ClassifierTestPanel
        onAddToQueue={(item) => setItems((prev) => [item, ...prev])}
      />
    </main>
  )
}
