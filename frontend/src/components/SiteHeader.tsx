import { useEffect, useRef, useState } from 'react'
import mark from '../assets/mark.svg?no-inline'
import type { Destination, NavigationProps } from '../navigation'
import Icon from './Icon'
import './SiteHeader.css'

export default function SiteHeader({ onNavigate, count }: NavigationProps & { count: number }) {
  const [open, setOpen] = useState(false)
  const header = useRef<HTMLElement>(null)
  const menu = useRef<HTMLButtonElement>(null)
  const navigation = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    navigation.current?.querySelector('button')?.focus({ preventScroll: true })

    const desktop = window.matchMedia('(min-width: 930px)')
    function close() {
      setOpen(false)
    }

    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) close()
    }

    desktop.addEventListener('change', close)
    document.addEventListener('pointerdown', closeOutside)
    return () => {
      desktop.removeEventListener('change', close)
      document.removeEventListener('pointerdown', closeOutside)
    }
  }, [open])

  function closeMenu() {
    setOpen(false)
    menu.current?.focus({ preventScroll: true })
  }

  function select(destination: Destination) {
    if (open) closeMenu()
    onNavigate(destination)
  }

  return (
    <header
      ref={header}
      className="site-header"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') closeMenu()
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <div className="container site-header__inner">
        <a className="logo" href="#top" aria-label="Dongyue Auto Parts home" onClick={() => setOpen(false)}>
          <svg viewBox="0 0 56 36" aria-hidden="true">
            <use href={mark + '#mark'} />
          </svg>
          <span>Dongyue<small>AUTO PARTS</small></span>
        </a>
        <nav id="main-nav" ref={navigation} aria-label="Main" className={open ? 'is-open' : ''}>
          <button type="button" onClick={() => select('catalog')}>Products</button>
          <button type="button" onClick={() => select('makes')}>Vehicle Makes</button>
          <button type="button" onClick={() => select('company')}>About Us</button>
        </nav>
        <button type="button" className="search-button" onClick={() => select('search')} aria-label="Search by part number">
          <Icon name="search" />
        </button>
        <button type="button" className="btn request" onClick={() => select('quote')}
          aria-label={count ? 'Request a Quote, ' + count + ' selected' : 'Request a Quote'}>
          <span className="request__full">Request a Quote</span>
          <span className="request__compact">Quote</span>
          {count > 0 && <span className="quote-count">{count}</span>}
          <Icon name="diagonal" />
        </button>
        <button
          ref={menu}
          type="button"
          className="menu-toggle"
          aria-label={open ? 'Close menu' : 'Menu'}
          aria-controls="main-nav"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? 'close' : 'menu'} />
        </button>
      </div>
    </header>
  )
}
