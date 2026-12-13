import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'
import InquiryForm from './InquiryForm'
import { destinations, type Destination } from '../navigation'
import type { Product } from './products'
import { validQuantity, type useQuote } from './quote'
import './dialog.css'

export type Panel = Exclude<Destination, 'catalog' | 'search' | 'company'> | Product

type DialogProps = {
  panel: Panel
  quote: ReturnType<typeof useQuote>
  selected: Product[]
  options: string[]
  choose: (value: string) => void
  add: (product: Product, amount: number) => void
  close: () => void
}

function Quantity({ initial, onChange }: {
  initial: number
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState(String(initial))
  const valid = /^\d+$/.test(draft) && validQuantity(Number(draft))
  return (
    <label className="quantity">
      Quantity
      <input inputMode="numeric" value={draft} aria-invalid={!valid}
        onChange={event => {
          const text = event.target.value
          setDraft(text)
          onChange(/^\d+$/.test(text) ? Number(text) : 0)
        }} />
      {!valid && <small role="alert">Enter a positive whole number.</small>}
    </label>
  )
}

export default function CatalogDialog({ panel, quote, selected, options, choose, add, close }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(false)
  const product = typeof panel === 'object' ? panel : null
  const total = product ? (quote.amounts[product.id] || 0) + quantity : 0
  useEffect(() => {
    dialog.current?.showModal()
    dialog.current?.querySelector('h2')?.focus({ preventScroll: true })
    dialog.current?.scrollTo(0, 0)
  }, [panel])

  return (
    <dialog ref={dialog} className={product ? 'catalog-dialog details' : 'catalog-dialog'}
      aria-labelledby="panel-title" onClose={close}
      onCancel={event => { if (busy) event.preventDefault() }}
      onClick={event => { if (!busy && event.target === event.currentTarget) dialog.current?.close() }}>
      <div className="panel">
        <button className="close-panel" aria-label="Close dialog" disabled={busy} onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
        {product?.image && <img className="detail-photo" src={product.image} alt={product.name} />}
        <div>
          {panel !== 'quote' && <h2 tabIndex={-1} id="panel-title">{typeof panel === 'string' ? destinations[panel] : panel.name}</h2>}
          {product && <>
            <dl>
              <dt>OE Reference</dt><dd className="reference">{product.references.join(' / ')}</dd>
              <dt>Vehicle Make</dt><dd>{product.makes.join(', ')}</dd>
              <dt>Product Category</dt><dd>{product.category}</dd>
            </dl>
            <Quantity initial={1} onChange={setQuantity} />
            {validQuantity(quantity) && !validQuantity(total) && <p role="alert">Quantity is too large.</p>}
            <button className="btn" disabled={!validQuantity(quantity) || !validQuantity(total)}
              onClick={() => add(product, quantity)}>Add to Quote <Icon name="arrow" /></button>
          </>}
          {(panel === 'categories' || panel === 'makes') && (
            <div className="choices">
              {options.map(option => (
                <button key={option} onClick={() => { dialog.current?.close(); choose(option) }}>
                  {option}<Icon name="arrow" />
                </button>
              ))}
              {!options.length && <p>No options available.</p>}
            </div>
          )}
          {panel === 'quote' && <InquiryForm selected={selected} quote={quote} busy={busy} setBusy={setBusy}
            browse={() => { dialog.current?.close(); choose('') }} />}
        </div>
      </div>
    </dialog>
  )
}
