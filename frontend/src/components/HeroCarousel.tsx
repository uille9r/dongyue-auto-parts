import { useRef, useState, type TouchEvent } from 'react'
import type { NavigationProps } from '../navigation'
import Icon from './Icon'
import './HeroCarousel.css'

// Leave this unset for public builds until the photos are cleared for publication.
const imageBase: string | undefined = import.meta.env.VITE_HOME_IMAGE_BASE
const slides = ['Workshop equipment', 'Air intake hose'] as const

function HeroCopy({ onNavigate }: NavigationProps) {
  return (
    <div className="hero__copy">
      <div className="hero__label">Hefei Dongyue Auto Parts Co., Ltd.</div>
      <h1>Automotive<br /><em>Rubber Parts</em><span>.</span></h1>
      <p>Find hoses, bushings and bump&nbsp;stops by OE&nbsp;number or vehicle&nbsp;make.</p>
      <div className="hero__actions">
        <button className="btn hero__find" type="button" onClick={() => onNavigate('search')}>
          Find a Part <Icon name="down" />
        </button>
        <button className="btn hero__inside" type="button" onClick={() => onNavigate('company')}>
          Inside Dongyue <Icon name="arrow" />
        </button>
      </div>
    </div>
  )
}

export default function HeroCarousel({ onNavigate }: NavigationProps) {
  const [index, setIndex] = useState(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const product = index === 1

  if (!imageBase) {
    return (
      <section className="hero hero--static">
        <div className="container hero__inner">
          <HeroCopy onNavigate={onNavigate} />
        </div>
      </section>
    )
  }

  function move(direction: 1 | -1) {
    setIndex((current) => (current + direction + slides.length) % slides.length)
  }

  function startSwipe(event: TouchEvent<HTMLElement>) {
    const touch = event.touches[0]
    touchStart.current = event.touches.length === 1
      ? { x: touch.clientX, y: touch.clientY }
      : null
  }

  function finishSwipe(event: TouchEvent<HTMLElement>) {
    const start = touchStart.current
    touchStart.current = null
    if (!start || event.touches.length) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (event.cancelable) event.preventDefault()
    move(dx < 0 ? 1 : -1)
  }

  return (
    <section
      aria-label="Featured photos"
      aria-roledescription="carousel"
      className={product ? 'hero hero--product' : 'hero'}
      onTouchStart={startSwipe}
      onTouchEnd={finishSwipe}
      onTouchCancel={() => { touchStart.current = null }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'ArrowLeft') move(-1)
        if (event.key === 'ArrowRight') move(1)
      }}
    >
      <div className="hero__factory" aria-hidden={product}>
        <picture>
          <img src={imageBase + '/workshop-8cb2e8d6.png'} alt="Workshop equipment with blue reels" fetchPriority="high" />
        </picture>
      </div>
      <div className="hero__product" aria-hidden={!product}>
        <div className="container">
          <img src={imageBase + '/air-intake-hose.png'} alt="Automotive air intake hose with clamps" />
        </div>
      </div>

      <div className="container hero__inner">
        <HeroCopy onNavigate={onNavigate} />

        <div className="hero__switch">
          <div className="hero__page" aria-hidden="true">
            <span>0{index + 1}</span>
            <span className="hero__track" />
            <span>0{slides.length}</span>
          </div>
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {index + 1} of {slides.length}. {slides[index]}
          </span>
          <div className="hero__arrows">
            <button type="button" aria-label="Previous photo" onClick={() => move(-1)}>
              <Icon name="arrow" />
            </button>
            <button type="button" aria-label="Next photo" onClick={() => move(1)}>
              <Icon name="arrow" />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
