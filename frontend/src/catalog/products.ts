import { useEffect, useState } from 'react'

export interface Product {
  id: string
  name: string
  references: string[]
  makes: string[]
  category: string
  image: string | null
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<Product>
  return typeof row.id === 'string' && !!row.id &&
    typeof row.name === 'string' && typeof row.category === 'string' &&
    strings(row.references) && strings(row.makes) &&
    (row.image === null || typeof row.image === 'string')
}

function parseProducts(rows: unknown, responseUrl: string): Product[] {
  if (!Array.isArray(rows) || !rows.every(isProduct)) throw new Error('Invalid catalog')
  return rows.map(product => {
    if (!product.image) return product
    const image = new URL(product.image, responseUrl)
    return { ...product, image: ['https:', 'http:'].includes(image.protocol) ? image.href : null }
  })
}

export const emptyFilters = { query: '', category: '', make: '' }
export type Filters = typeof emptyFilters
export const pageSize = 24
const configuredUrl = import.meta.env.VITE_CATALOG_URL
const endpoint = configuredUrl ? new URL(configuredUrl, window.location.href) : null
const remote = endpoint && !endpoint.pathname.endsWith('.json') ? endpoint : null

function childUrl(path: string) {
  const url = new URL(remote!.href)
  url.pathname = url.pathname.replace(/\/$/, '') + '/' + path
  return url
}

async function request(url: URL, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Catalog unavailable')
  return { data: await response.json(), url: response.url }
}

export async function getQuoteProduct(id: string, signal: AbortSignal) {
  if (!remote) return null
  const result = await request(childUrl(encodeURIComponent(id)), signal)
  const [product] = parseProducts([result.data.product], result.url)
  return product.id === id ? product : null
}

type Category = { id: string; label: string }
export interface BrandCard { make: string; images: string[] }

export function buildBrandCards(makes: string[], products: Product[]): BrandCard[] {
  return makes.map(make => ({
    make,
    images: [...new Set(products.filter(p => p.image && p.makes.includes(make)).map(p => p.image!))],
  }))
}

async function loadBrandImages(url: URL, signal: AbortSignal) {
  const response = await request(new URL('/api/brands', url), signal)
  const images = new Map<string, string[]>()
  for (const brand of response.data.brands) {
    if (typeof brand?.name !== 'string' || typeof brand.image !== 'string' || !brand.image) continue
    const image = new URL(brand.image, response.url)
    if (['https:', 'http:'].includes(image.protocol)) images.set(brand.name, [image.href])
  }
  return images
}

type Source = { brandCards: BrandCard[]; categories: Category[]; makes: string[]; local: Product[] }

async function loadSource(signal: AbortSignal): Promise<Source> {
  if (remote) {
    const [{ data }, images] = await Promise.all([
      request(childUrl('filters'), signal),
      loadBrandImages(remote, signal).catch(() => new Map<string, string[]>()),
    ])
    if (!strings(data.makes) || !Array.isArray(data.categories) ||
        !data.categories.every((c: Category) => c && typeof c.id === 'string' && typeof c.label === 'string')) {
      throw new Error('Invalid catalog filters')
    }
    const brandCards = data.makes.map((make: string) => ({ make, images: images.get(make) ?? [] }))
    return { categories: data.categories, makes: data.makes, local: [], brandCards }
  }
  const result = endpoint && await request(endpoint, signal)
  const local = result ? parseProducts(result.data, result.url) : []
  const makes = [...new Set(local.flatMap(p => p.makes))].sort()
  return {
    local, makes, brandCards: buildBrandCards(makes, local),
    categories: [...new Set(local.map(p => p.category))].map(label => ({ id: label, label })),
  }
}

async function loadPage(source: Source, filters: Filters, page: number, signal: AbortSignal) {
  if (remote) {
    const url = new URL(remote.href)
    const category = source.categories.find(c => c.label === filters.category)?.id
    for (const [key, value] of Object.entries({ q: filters.query.trim(), make: filters.make,
      category, page: String(page), pageSize: String(pageSize) })) {
      if (value) url.searchParams.set(key, value)
      else url.searchParams.delete(key)
    }
    const result = await request(url, signal)
    const { total, products, page: returnedPage } = result.data
    if (returnedPage !== page || !Number.isSafeInteger(total) || total < 0) throw new Error('Invalid page')
    return { total: total as number, products: parseProducts(products, result.url) }
  }
  const compact = (s: string) => s.toLowerCase().replace(/[\s-]/g, '')
  const terms = filters.query.trim().toLowerCase().split(/\s+/)
  const matches = source.local.filter(p => {
    const fields = [p.name, p.category, ...p.references, ...p.makes].map(compact)
    return (!filters.category || p.category === filters.category) &&
      (!filters.make || p.makes.includes(filters.make)) &&
      (terms.every(term => fields.some(field => field.includes(compact(term)))) ||
        p.references.some(ref => compact(ref).includes(compact(filters.query))))
  })
  return { total: matches.length, products: matches.slice((page - 1) * pageSize, page * pageSize) }
}

export function useCatalog(filters: Filters, page: number) {
  const [source, setSource] = useState<Source | null>(null)
  const [result, setResult] = useState<{ total: number; products: Product[] }>({ total: 0, products: [] })
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loadSource(controller.signal).then(value => {
      if (!controller.signal.aborted) setSource(value)
    }).catch(() => { if (!controller.signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!source) return
    const controller = new AbortController()
    setStatus('loading')
    loadPage(source, filters, page, controller.signal).then(value => {
      if (!controller.signal.aborted) {
        setResult(value)
        setStatus('ready')
      }
    }).catch(() => { if (!controller.signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [source, filters, page])

  return { ...result, status, local: source?.local, brandCards: source?.brandCards ?? [], categories: source?.categories.map(c => c.label) ?? [],
    makes: source?.makes ?? [], retry() { setSource(null); setStatus('loading'); setAttempt(n => n + 1) } }
}
