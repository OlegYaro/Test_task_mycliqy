import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import type {
  ClassifyRequest,
  ClassifyResponse,
  MessageCategory,
  MessagePriority,
} from '@/types'

// Model i limit tokenów są zablokowane — nie zmieniaj tych stałych.
const MODEL = 'gpt-4o-mini' as const
const MAX_TOKENS = 300

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

const CATEGORIES: MessageCategory[] = ['zamówienie', 'pytanie', 'reklamacja', 'spam']
const PRIORITIES: MessagePriority[] = ['high', 'medium', 'low']

// ────────────────────────────────────────────────────────────
// POST /api/classify
//
// Wejście (body JSON):
//   { message: string, company: string }
//
// Wyjście (JSON):
//   {
//     category:    "zamówienie" | "pytanie" | "reklamacja" | "spam"
//     priority:    "high" | "medium" | "low"
//     draft_reply: string  — gotowy szkic odpowiedzi po polsku
//     confidence:  number  — 0–1, pewność klasyfikacji
//   }
// ────────────────────────────────────────────────────────────

function buildSystemPrompt(company: string): string {
  return [
    `Jesteś asystentem działu obsługi klienta firmy "${company}".`,
    'Otrzymasz pojedynczą wiadomość od klienta. Twoje zadanie:',
    '1. Sklasyfikuj ją do jednej z kategorii: zamówienie, pytanie, reklamacja, spam.',
    '   - zamówienie: klient wyraża chęć zakupu lub zamówienia produktu — także gdy',
    '     przy okazji pyta o dostępność, cenę czy rabat (intencja zakupu ma pierwszeństwo).',
    '   - pytanie: ogólne zapytanie BEZ intencji zakupu (np. godziny otwarcia, dostawa).',
    '   - reklamacja: skarga, uszkodzony/wadliwy produkt, opóźnienie, żądanie zwrotu.',
    '   - spam: treść niezwiązana z obsługą, oszustwa, podejrzane linki.',
    '2. Ustal priorytet: high, medium lub low (reklamacje i pilne sprawy to zwykle high).',
    '3. Napisz gotowy szkic odpowiedzi (draft_reply) PO POLSKU — uprzejmy, konkretny,',
    '   w tonie pasującym do firmy i kategorii. Dla spamu krótka, neutralna notka.',
    '4. Oceń swoją pewność klasyfikacji jako confidence: liczba od 0 do 1.',
    '',
    'Odpowiedz WYŁĄCZNIE obiektem JSON o polach:',
    '{ "category": ..., "priority": ..., "draft_reply": ..., "confidence": ... }',
    'Bez komentarzy, bez bloków markdown.',
  ].join('\n')
}

// Modele potrafią owinąć JSON w ```json … ``` — zdejmujemy płot przed parsowaniem.
function stripCodeFence(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('```')) return trimmed
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
}

function clampConfidence(value: unknown): number {
  const n = typeof value === 'string' ? parseFloat(value) : Number(value)
  if (!Number.isFinite(n)) return 0.5
  return Math.min(1, Math.max(0, n))
}

function normalizeCategory(value: unknown): MessageCategory {
  const v = String(value ?? '').toLowerCase().trim()
  return CATEGORIES.find((c) => c === v) ?? 'pytanie'
}

function normalizePriority(value: unknown): MessagePriority {
  const v = String(value ?? '').toLowerCase().trim()
  return PRIORITIES.find((p) => p === v) ?? 'medium'
}

export async function POST(
  req: Request,
): Promise<NextResponse<ClassifyResponse | { error: string }>> {
  let body: Partial<ClassifyRequest>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Nieprawidłowy JSON w body.' }, { status: 400 })
  }

  const message = body.message?.trim()
  const company = body.company?.trim()

  if (!message || !company) {
    return NextResponse.json(
      { error: 'Pola "message" i "company" są wymagane.' },
      { status: 400 },
    )
  }

  let completion
  try {
    completion = await openai.chat.completions.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: buildSystemPrompt(company) },
        { role: 'user', content: message },
      ],
    })
  } catch (err) {
    console.error('OpenAI request failed:', err)
    return NextResponse.json(
      { error: 'Błąd komunikacji z modelem AI.' },
      { status: 500 },
    )
  }

  const raw = completion.choices[0]?.message?.content
  if (!raw) {
    return NextResponse.json({ error: 'Pusta odpowiedź modelu.' }, { status: 500 })
  }

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(stripCodeFence(raw))
  } catch {
    console.error('Nie udało się sparsować odpowiedzi modelu:', raw)
    return NextResponse.json(
      { error: 'Nieprawidłowy format odpowiedzi modelu.' },
      { status: 500 },
    )
  }

  const result: ClassifyResponse = {
    category: normalizeCategory(parsed.category),
    priority: normalizePriority(parsed.priority),
    draft_reply: String(parsed.draft_reply ?? '').trim(),
    confidence: clampConfidence(parsed.confidence),
  }

  return NextResponse.json(result)
}
