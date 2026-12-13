import type { PropsWithChildren } from 'react'
import HeroCarousel from '../components/HeroCarousel'
import QuickLinks from '../components/QuickLinks'
import type { NavigationProps } from '../navigation'

export default function HomePage({ onNavigate, children }: PropsWithChildren<NavigationProps>) {
  return (
    <main id="main">
      <HeroCarousel onNavigate={onNavigate} />
      <QuickLinks onNavigate={onNavigate} />
      {children}
    </main>
  )
}
