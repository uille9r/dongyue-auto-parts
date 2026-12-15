import { useEffect, useRef, useState } from 'react'
import type { Product } from './products'
import { validQuantity, type useQuote } from './quote'

interface InquiryFormProps {
  selected: Product[]
  quote: ReturnType<typeof useQuote>
  browse: () => void
}

export default function InquiryForm({ selected, quote, browse }: InquiryFormProps) {
  const [showPreview, setShowPreview] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const preview = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { heading.current?.focus() }, [showPreview])
  const valid = selected.length > 0 && selected.length <= 50 && selected.every(item => {
    const value = drafts[item.id] ?? String(quote.amounts[item.id])
    return /^\d+$/.test(value) && validQuantity(Number(value)) && Number(value) <= 999999
  })


  const message = ['Hello Dongyue, please quote the following parts:', ...selected.map(item =>
    [item.name, 'OE: ' + (item.references.join(' / ') || item.id), 'Quantity: ' + quote.amounts[item.id]].join(' | ')
  )].join('\n')

  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setFeedback('Inquiry copied.')
    } catch {
      preview.current?.focus()
      preview.current?.select()
      setFeedback('Select Copy from your device menu, or press Ctrl+C.')
    }
  }

  return <>
    <h2 id="panel-title" ref={heading} tabIndex={-1}>{showPreview ? 'WhatsApp inquiry preview' : 'Review Your Parts'}</h2>
    <p className="inquiry-mode">Test preview · No message will be sent.</p>
    {showPreview ? <>
      <label className="inquiry-field">Inquiry message
        <textarea ref={preview} readOnly rows={6} value={message} />
      </label>
      <button className="btn" onClick={copy}>Copy inquiry</button>
      <button className="text-action" onClick={() => { setShowPreview(false); setFeedback('') }}>Back to parts</button>
      <p role="status">{feedback}</p>
    </> : <>
          <p>{selected.length ? 'Check the parts and quantities for your inquiry.' : 'Your quote list is empty. Add a part to continue.'}</p>
          {!quote.saved && <p role="alert">Your browser could not save the list.</p>}
          {selected.length > 50 && <p role="alert">A single inquiry can include up to 50 parts.</p>}
          {selected.map(item => {
            const value = drafts[item.id] ?? String(quote.amounts[item.id])
            const valid = /^\d+$/.test(value) && validQuantity(Number(value)) && Number(value) <= 999999
            const errorId = 'quantity-error-' + item.id
            return (
              <div className="quote-line" key={item.id}>
                <div>
                  <span className="reference">{item.references.join(' / ')}</span>
                  <strong>{item.name}</strong>
                  {item.makes.join(', ')}
                </div>
                <label className="quantity">Quantity
                  <input inputMode="numeric" value={value} aria-invalid={!valid}
                    aria-describedby={valid ? undefined : errorId}
                    onChange={event => {
                      const next = event.target.value
                      setDrafts(previous => ({ ...previous, [item.id]: next }))
                      if (/^\d+$/.test(next) && Number(next) <= 999999) quote.update(item.id, Number(next))
                    }} />
                  {!valid && <small id={errorId} role="alert">Enter a whole number from 1 to 999,999.</small>}
                </label>
                <button className="text-action" onClick={() => quote.remove(item.id)}>Remove</button>
              </div>
            )
          })}

      <div className="hero__actions">
        <button className="btn" disabled={!valid} onClick={() => setShowPreview(true)}>WhatsApp inquiry</button>
      </div>
      <button className="text-action" onClick={browse}>Browse Products</button>
    </>}
  </>
}
