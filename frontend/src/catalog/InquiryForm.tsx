import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import Icon from '../components/Icon'
import { emptyContact, inquiryBody, inquiryConfigured, InquiryError, submitInquiry, type Contact } from './inquiry'
import type { Product } from './products'
import { validQuantity, type useQuote } from './quote'

interface InquiryFormProps {
  selected: Product[]
  quote: ReturnType<typeof useQuote>
  busy: boolean
  setBusy: (busy: boolean) => void
  browse: () => void
}

const fields = [
  { key: 'email', label: 'Email', limit: 254, autocomplete: 'email' },
  { key: 'name', label: 'Name', limit: 120, autocomplete: 'name' },
  { key: 'company', label: 'Company', limit: 180, autocomplete: 'organization' },
  { key: 'country', label: 'Destination Country', limit: 120, autocomplete: 'country-name' },
  { key: 'message', label: 'Message', limit: 3800, autocomplete: 'off' },
] as const

type FieldErrors = Partial<Record<keyof Contact, string>>

export default function InquiryForm({ selected, quote, busy, setBusy, browse }: InquiryFormProps) {
  const [contact, setContact] = useState(emptyContact)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [step, setStep] = useState<'parts' | 'contact' | 'done'>('parts')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [feedback, setFeedback] = useState('')
  const [receipt, setReceipt] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const focusError = useRef(false)
  const pending = useRef(false)
  const requests = useRef(new Map<string, string>())
  const items = selected.map(product => ({ productId: product.id, quantity: quote.amounts[product.id] }))
  const valid = selected.length > 0 && selected.length <= 50 && selected.every(item => {
    const value = drafts[item.id] ?? String(quote.amounts[item.id])
    return /^\d+$/.test(value) && validQuantity(Number(value)) && Number(value) <= 999999
  })

  useEffect(() => {
    heading.current?.focus()
  }, [step])

  useEffect(() => {
    if (busy || !focusError.current) return
    focusError.current = false
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors, busy])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || !valid) return
    const problems: FieldErrors = {}
    if (!/^[^\s@<>(),:;\\"]+@[^\s@<>(),:;\\"]+\.[^\s@<>(),:;\\"]+$/.test(contact.email.trim())) {
      problems.email = 'Enter a valid email address.'
    }
    if (inquiryConfigured && !contact.name.trim()) problems.name = 'Enter your name.'
    if (inquiryConfigured && !contact.company.trim()) problems.company = 'Enter your company name.'
    focusError.current = Boolean(Object.keys(problems).length)
    setErrors(problems)
    setFeedback('')
    if (Object.keys(problems).length) return

    const body = inquiryBody(contact, items)
    let key = requests.current.get(body)
    if (!key) {
      key = crypto.randomUUID()
      requests.current.set(body, key)
    }
    pending.current = true
    setBusy(true)
    try {
      const result = await submitInquiry(body, key)
      if (result.kind === 'preview') {
        setFeedback('Test submission complete. No email was sent. Your parts are still in the list.')
      } else if (result.kind === 'disabled') {
        setFeedback('Saved in backend test mode. No email was sent. Reference: ' + result.id)
      } else {
        quote.removeSubmitted(items)
        setReceipt(result.id)
        setContact(emptyContact)
        setStep('done')
      }
    } catch (error) {
      if (error instanceof InquiryError && error.field) {
        focusError.current = true
        setErrors({ [error.field]: error.message })
      } else {
        setFeedback(error instanceof InquiryError ? error.message : 'Please try sending your inquiry again.')
      }
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  if (step === 'done') return <>
    <h2 id="panel-title" ref={heading} tabIndex={-1}>Your inquiry has been received.</h2>
    <p>Inquiry reference: <strong>{receipt}</strong></p>
    <button className="btn" onClick={browse}>Browse Products <Icon name="arrow" /></button>
  </>

  return (
    <>
      <p className="inquiry-step">Request a Quote · Step {step === 'parts' ? 1 : 2} of 2</p>
      <h2 id="panel-title" ref={heading} tabIndex={-1}>
        {step === 'parts' ? 'Review Your Parts' : 'Your Contact Details'}
      </h2>
      {!inquiryConfigured && <p className="inquiry-mode">Test mode · No email will be sent.</p>}
      {step === 'parts' ? (
        <>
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
          <button className="btn" disabled={!valid} onClick={() => setStep('contact')}>Continue <Icon name="arrow" /></button>
          <button className="text-action" onClick={browse}>Browse Products</button>
        </>
      ) : (
        <>
          <ul className="inquiry-summary" aria-label="Parts in this inquiry">
            {selected.map(item => (
              <li key={item.id}>
                <span><strong>{item.name}</strong> · {item.references.join(' / ')} · {item.makes.join(', ')}</span>
                <span>× {quote.amounts[item.id]}</span>
              </li>
            ))}
          </ul>
          <form className="inquiry-form" ref={form} noValidate onSubmit={send} aria-busy={busy}>
            <fieldset disabled={busy}>
              {fields.map(({ key, label, limit, autocomplete }) => {
                if (key === 'name' && !inquiryConfigured) return null
                const required = key === 'email' || (inquiryConfigured && (key === 'name' || key === 'company'))
                const props = {
                  id: 'inquiry-' + key,
                  name: key,
                  value: contact[key],
                  maxLength: limit,
                  required,
                  autoComplete: autocomplete,
                  'aria-invalid': Boolean(errors[key]),
                  'aria-describedby': errors[key] ? 'inquiry-error-' + key : undefined,
                  onChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
                    setContact(previous => ({ ...previous, [key]: event.target.value }))
                    setErrors(previous => ({ ...previous, [key]: undefined }))
                  },
                }
                return <div className="inquiry-field" key={key}>
                  <label htmlFor={props.id}>{label} <span>({required ? 'required' : 'optional'})</span></label>
                  {key === 'message' ? <textarea rows={3} {...props} /> :
                    <input type={key === 'email' ? 'email' : 'text'} {...props} />}
                  {errors[key] && <small id={'inquiry-error-' + key} role="alert">{errors[key]}</small>}
                </div>
              })}
            </fieldset>
            <div className="inquiry-feedback" role="status">{busy ? 'Sending inquiry…' : feedback}</div>
            <button className="btn" type="submit" disabled={busy || !valid}>
              {busy ? 'Sending…' : 'Send Inquiry'} <Icon name="arrow" />
            </button>
            <button className="text-action" type="button" disabled={busy} onClick={() => setStep('parts')}>Back to Your Parts</button>
          </form>
        </>
      )}
    </>
  )
}
