import { useEffect, useState } from 'react'

const storageKey = 'dongyue.quote.v1'
type Quantities = Record<string, number>

export function validQuantity(value: number) {
  return Number.isSafeInteger(value) && value > 0
}

function readQuote(): Quantities {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, number] =>
        typeof entry[1] === 'number' && validQuantity(entry[1])))
    }
  } catch {
    // Continue in memory when the browser blocks storage.
  }
  return {}
}

export function useQuote() {
  const [amounts, setAmounts] = useState(readQuote)
  const [saved, setSaved] = useState(true)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(amounts))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [amounts])

  function update(id: string, quantity: number) {
    if (validQuantity(quantity)) setAmounts(previous => ({ ...previous, [id]: quantity }))
  }

  function remove(id: string) {
    setAmounts(previous => {
      const next = { ...previous }
      delete next[id]
      return next
    })
  }

  function removeSubmitted(items: { productId: string; quantity: number }[]) {
    setAmounts(previous => {
      const next = { ...previous }
      for (const { productId, quantity } of items) {
        if (next[productId] === quantity) delete next[productId]
      }
      return next
    })
  }

  return { amounts, update, remove, removeSubmitted, saved }
}
