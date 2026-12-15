import Icon from './Icon'
import type { NavigationProps } from '../navigation'
import './Footer.css'

const facebookPage = import.meta.env.VITE_FACEBOOK_PAGE_URL?.trim()

export default function Footer({ onNavigate }: NavigationProps) {
  return (
    <footer className="site-footer">
      <div className="container site-footer__content">
        <div>
          <p className="site-footer__name">Hefei Dongyue Auto Parts Co., Ltd.</p>
          <p className="site-footer__location">Hefei, China</p>
        </div>
        <nav className="site-footer__links" aria-label="Footer">
          <a href="#catalog" onClick={event => {
            event.preventDefault()
            onNavigate('catalog')
          }}>Products</a>
          <a href="#company" onClick={event => {
            event.preventDefault()
            onNavigate('company')
          }}>About Us</a>
          <button type="button" onClick={() => onNavigate('quote')}>Request a Quote</button>
          {facebookPage ? (
            <a href={facebookPage} target="_blank" rel="noopener noreferrer">Facebook</a>
          ) : (
            <button type="button" disabled title="Company Facebook page coming soon">Facebook</button>
          )}
          <a href="#top">Back to Top <span className="site-footer__up"><Icon name="down" /></span></a>
        </nav>
      </div>
    </footer>
  )
}
