import { useEffect, useState } from 'react'
import Catalog from './catalog/Catalog'
import CatalogDialog, { type Panel } from './catalog/CatalogDialog'
import ReferencePrices from './catalog/ReferencePrices'
import { emptyFilters, useCatalog, type Product } from './catalog/products'
import { useQuote, validQuantity } from './catalog/quote'
import Company from './components/Company'
import Footer from './components/Footer'
import SiteHeader from './components/SiteHeader'
import VehicleMakes from './components/VehicleMakes'
import type { Destination } from './navigation'
import HomePage from './pages/HomePage'

export default function App() {
  const catalog = useCatalog()
  const quote = useQuote()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [filters, setFilters] = useState(emptyFilters)
  const categories = [...new Set(catalog.products.map(p => p.category))]
  const makes = [...new Set(catalog.products.flatMap(p => p.makes))].sort()
  const selected = catalog.products.filter(p => Object.hasOwn(quote.amounts, p.id))

  // The async catalog changes the vertical position of everything below it.
  useEffect(() => {
    const hash = window.location.hash
    if (catalog.status !== 'loading' && (hash === '#catalog' || hash === '#company')) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    }
  }, [catalog.status])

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
    const next = (quote.amounts[product.id] || 0) + quantity
    if (validQuantity(next)) quote.update(product.id, next)
    setPanel('quote')
  }

  return (
    <>
      <a className="skip-link sr-only" href="#main">Skip to main content</a>
      <SiteHeader onNavigate={navigate} count={selected.length} />
      <HomePage onNavigate={navigate}>
        <Catalog {...catalog} categories={categories} makes={makes} filters={filters}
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
