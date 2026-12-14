import { useEffect, useState } from 'react'
import Catalog from './catalog/Catalog'
import CatalogDialog, { type Panel } from './catalog/CatalogDialog'
import ReferencePrices from './catalog/ReferencePrices'
import { emptyFilters, getQuoteProduct, useCatalog, type Product } from './catalog/products'
import { useQuote, validQuantity } from './catalog/quote'
import Company from './components/Company'
import Footer from './components/Footer'
import SiteHeader from './components/SiteHeader'
import VehicleMakes from './components/VehicleMakes'
import type { Destination } from './navigation'
import HomePage from './pages/HomePage'

export default function App() {
  const quote = useQuote()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [filters, applyFilters] = useState(emptyFilters)
  const [page, setPage] = useState(1)
  const catalog = useCatalog(filters, page)
  const { categories, makes } = catalog
  const [remembered, remember] = useState<Record<string, Product>>({})
  const selected = Object.keys(quote.amounts).map(id => remembered[id] ??
    (catalog.local?.find(p => p.id === id)) ?? catalog.products.find(p => p.id === id) ??
    { id, name: id, category: '', references: [], makes: [], image: null })

  // Older saved quotes contain IDs and quantities only. Resolve their details independently of the page.
  useEffect(() => {
    const controller = new AbortController()
    for (const id of Object.keys(quote.amounts)) {
      if (Object.hasOwn(remembered, id)) continue
      getQuoteProduct(id, controller.signal).then(product => {
        if (product && !controller.signal.aborted) remember(previous => ({ ...previous, [id]: product }))
      }).catch(() => { /* Keep the saved ID and quantity available if details are offline. */ })
    }
    return () => controller.abort()
  }, [quote.amounts]) // New selections are remembered immediately by add().

  function setFilters(next: typeof emptyFilters) {
    applyFilters(next)
    setPage(1)
  }

  // The async catalog changes the vertical position of everything below it.
  const [initialScroll, setInitialScroll] = useState(true)
  useEffect(() => {
    if (!initialScroll || catalog.status === 'loading') return
    setInitialScroll(false)
    const hash = window.location.hash
    if ((hash === '#catalog' || hash === '#company')) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    }
  }, [catalog.status, initialScroll])

  function navigate(destination: Destination) {
    if (destination === 'catalog' || destination === 'search' || destination === 'company') {
      const hash = destination === 'company' ? '#company' : '#catalog'
      if (window.location.hash !== hash) window.history.pushState(null, '', hash)
      const target = document.getElementById(destination === 'search' ? 'part-search' : destination)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: destination === 'search' ? 'center' : 'start' })
    } else {
      setPanel(destination)
    }
  }

  function browseMake(make: string) {
    setFilters({ ...emptyFilters, make })
    requestAnimationFrame(() => navigate('catalog'))
  }

  function choose(value: string) {
    if (panel === 'makes') return browseMake(value)
    if (panel === 'categories') setFilters({ ...emptyFilters, category: value })
    requestAnimationFrame(() => navigate('catalog'))
  }

  function add(product: Product, quantity: number) {
    remember(previous => ({ ...previous, [product.id]: product }))
    const next = (quote.amounts[product.id] || 0) + quantity
    if (validQuantity(next)) quote.update(product.id, next)
    setPanel('quote')
  }

  return (
    <>
      <a className="skip-link sr-only" href="#main">Skip to main content</a>
      <SiteHeader onNavigate={navigate} count={selected.length} />
      <HomePage onNavigate={navigate}>
        <Catalog {...catalog} page={page} setPage={setPage} filters={filters}
          setFilters={setFilters} onDetails={setPanel} onAdd={add} />
        <ReferencePrices />
        <Company />
        <VehicleMakes makes={makes} products={catalog.products} onChoose={browseMake} />
      </HomePage>
      <Footer onNavigate={navigate} />
      {panel && (
        <CatalogDialog panel={panel} quote={quote} selected={selected} add={add}
          options={panel === 'makes' ? makes : categories} choose={choose} close={() => setPanel(null)} />
      )}
    </>
  )
}
