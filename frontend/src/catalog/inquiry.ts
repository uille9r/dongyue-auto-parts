const url: string | undefined = import.meta.env.VITE_INQUIRY_URL?.trim()
export const inquiryConfigured = Boolean(url)

export interface Contact {
  name: string
  email: string
  company: string
  country: string
  message: string
}

export interface InquiryItem {
  productId: string
  quantity: number
}

export const emptyContact: Contact = { name: '', email: '', company: '', country: '', message: '' }

export function inquiryBody(contact: Contact, items: InquiryItem[]) {
  const country = contact.country.trim()
  return JSON.stringify({
    contact: {
      name: contact.name.trim(),
      company: contact.company.trim(),
      email: contact.email.trim(),
      message: [country && 'Destination country: ' + country, contact.message.trim()].filter(Boolean).join('\n\n'),
    },
    items,
  })
}

type Receipt =
  | { kind: 'preview' }
  | { kind: 'disabled' | 'received'; id: string }

export class InquiryError extends Error {
  constructor(message: string, readonly field?: keyof Contact) {
    super(message)
  }
}

export async function submitInquiry(body: string, key: string): Promise<Receipt> {
  if (!url) {
    await new Promise(resolve => setTimeout(resolve, 450))
    return { kind: 'preview' }
  }

  const timeout = AbortSignal.timeout(12000)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body,
      signal: timeout,
    })
    const result = await response.json().catch(() => null)
    if (timeout.aborted) throw timeout.reason
    if (!response.ok) {
      switch (result?.error?.code) {
        case 'invalid_email': throw new InquiryError('Enter a valid email address.', 'email')
        case 'invalid_name': throw new InquiryError('Enter your name.', 'name')
        case 'invalid_company': throw new InquiryError('Enter your company name.', 'company')
        case 'invalid_message': throw new InquiryError('Check the message length and try again.', 'message')
        case 'product_not_found': throw new InquiryError('One or more parts are unavailable. Review your parts before retrying.')
        case 'invalid_items':
        case 'invalid_quantity': throw new InquiryError('Review your parts and quantities before retrying.')
        default: throw new InquiryError('We could not send your inquiry. Please try again.')
      }
    }
    if (![200, 202].includes(response.status) ||
        typeof result?.inquiryId !== 'string' || !result.inquiryId.trim() ||
        !['queued', 'sending', 'sent', 'failed', 'disabled'].includes(result.notification)) {
      throw new InquiryError('We could not confirm receipt. Please try again.')
    }
    if (result.notification === 'failed') {
      throw new InquiryError('The service saved your inquiry, but the email notification failed. Please try again later. Reference: ' + result.inquiryId)
    }
    return { kind: result.notification === 'disabled' ? 'disabled' : 'received', id: result.inquiryId }
  } catch (error) {
    if (error instanceof InquiryError) throw error
    throw new InquiryError(timeout.aborted
      ? 'The request timed out. Please try again.'
      : 'We could not reach the inquiry service. Please try again.')
  }
}
