import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { HandoffForm } from './HandoffForm'
import { useChat } from './useChat'

type Props = { widgetKey: string; defaultOpen?: boolean; className?: string }

export function ChatWidget({ widgetKey, defaultOpen = false, className = 'right-4 bottom-4' }: Props) {
  const chat = useChat(widgetKey)
  const [open, setOpen] = useState(defaultOpen)
  const [draft, setDraft] = useState('')
  const [handoffDone, setHandoffDone] = useState(false)
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView?.({ block: 'end' })
  }, [chat.messages.length])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const text = draft
    setDraft('')
    await chat.send(text)
  }

  const style = { '--w-primary': chat.config?.primary_color ?? '#3F6212' } as CSSProperties
  const title = chat.config?.business_name ?? 'Chat'

  return (
    <div className={`bd-widget fixed z-50 ${className} flex flex-col items-end gap-3`} style={style}>
      {open && (
        <section aria-label={`Chat met ${title}`} className="flex h-[min(560px,80vh)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[var(--w-line)] bg-[var(--w-paper)] text-[var(--w-text)] shadow-2xl">
          <header className="flex items-center justify-between bg-[var(--w-primary)] px-4 py-3 text-white">
            <div>
              <p className="font-semibold">{title}</p>
              {/* Required by the EU AI Act, art. 50(1): keep this in every version of the widget. */}
              <p className="text-xs opacity-90">Je praat met een AI-assistent. Lastige vragen gaan naar een collega.</p>
            </div>
            <button type="button" aria-label="Chat sluiten" onClick={() => setOpen(false)} className="rounded p-1 hover:bg-[var(--w-card)]/15">✕</button>
          </header>

          <ol ref={listRef} className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
            {chat.messages.map((m) => (
              <li key={m.id} className={m.role === 'visitor' ? 'flex justify-end' : 'flex justify-start'}>
                <p className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${m.role === 'visitor' ? 'bg-[var(--w-primary)] text-white' : m.role === 'owner' ? 'border border-[var(--w-primary)] bg-[var(--w-card)]' : 'bg-[var(--w-sand)]'}`}>
                  {m.role === 'owner' && <span className="mb-0.5 block text-[11px] font-medium text-[var(--w-muted)]">Medewerker</span>}
                  {m.text}
                </p>
              </li>
            ))}
            {chat.sending && <li className="text-xs text-[var(--w-muted)]">Aan het typen…</li>}
          </ol>

          {chat.showHandoffForm && (
            <HandoffForm
              onSubmit={async (name, email, consent) => {
                await chat.submitHandoff(name, email, consent)
                setHandoffDone(true)
              }}
            />
          )}
          {handoffDone && !chat.showHandoffForm && chat.status === 'handoff' && (
            <p className="mx-3 mb-2 text-xs text-[var(--w-muted)]">Bedankt! Je krijgt antwoord in deze chat en per mail.</p>
          )}
          {chat.error && <p role="alert" className="mx-3 mb-2 text-xs text-danger">{chat.error}</p>}

          <form onSubmit={submit} className="flex gap-2 border-t border-[var(--w-line)] p-3">
            <label className="sr-only" htmlFor="bd-chat-input">Bericht</label>
            <input id="bd-chat-input" className="w-input flex-1" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="Stel je vraag…" autoComplete="off" />
            <button type="submit" className="w-button" disabled={draft.trim() === '' || chat.sending}>Verstuur</button>
          </form>
        </section>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-button rounded-full px-5 py-3 shadow-lg">
        {open ? 'Sluiten' : 'Chat met ons'}
      </button>
    </div>
  )
}
