import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, ChevronDown, Check, Search, type LucideIcon } from 'lucide-react'
import { compareCosts, money, type Figures } from './model'

export function CostResult({ figures, period = false }: { figures: Figures; period?: boolean }) {
  const { amount, status } = compareCosts(figures)
  const tone = amount < 0 ? 'negative' : amount > 0 ? 'positive' : 'neutral'
  return (
    <span className={'cost-result ' + tone}>
      <span>
        {status}
        {period && ' no período'}
      </span>
      <b>{money(amount)}</b>
    </span>
  )
}

export function useMenu() {
  const [open, set] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') set(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return { ref, open, set }
}
export function Dropdown({
  name,
  icon: Icon,
  value,
  options,
  onChange,
  search = false,
}: {
  name: string
  icon: LucideIcon
  value: string
  options: [string, string][]
  onChange: (s: string) => void
  search?: boolean
}) {
  const { open, ref, set } = useMenu()
  const [query, setQuery] = useState('')
  const norm = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const list = options.filter(([, text]) => norm(text).includes(norm(query)))
  const selected = options.find(([key]) => key === value)?.[1]
  function choose(key: string) {
    onChange(key)
    set(false)
    ref.current?.querySelector('button')?.focus()
  }
  return (
    <div
      className="drop"
      ref={ref}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) set(false)
      }}
    >
      <button
        className="select"
        aria-label={name + ': ' + selected}
        aria-expanded={open}
        onClick={() => {
          setQuery('')
          set(!open)
        }}
      >
        <Icon size={18} />
        <span>{selected}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="menu" aria-label={name}>
          {search && (
            <label className="search">
              <Search size={16} />
              <input
                autoFocus
                placeholder="Buscar unidade"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && list.length) choose(list[0][0])
                }}
              />
            </label>
          )}
          <div className="options">
            {list.map(([key, text]) => (
              <button key={key} className={value === key ? 'selected' : ''} onClick={() => choose(key)}>
                {text}
                {key === value && <Check size={16} />}
              </button>
            ))}
            {!list.length && <p>Nenhuma unidade encontrada</p>}
          </div>
        </div>
      )}
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="panel-head">
          <h2>{title}</h2>
          <button className="icon" aria-label="Fechar" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/gec.svg" alt="" width="34" height="34" />
      Painel GEC
    </div>
  )
}
