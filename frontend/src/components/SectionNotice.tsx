import { useEffect, useRef } from 'react'
import { destinations, type Destination } from '../navigation'
import Icon from './Icon'
import './SectionNotice.css'

type SectionNoticeProps = {
  destination: Destination
  onClose: () => void
}

export default function SectionNotice({ destination, onClose }: SectionNoticeProps) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="section-notice"
      aria-labelledby="section-title"
      aria-describedby="section-description"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close()
      }}
    >
      <div>
        <button type="button" aria-label="Close dialog" onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
        <h2 id="section-title">{destinations[destination]}</h2>
        <p id="section-description">This section is not available in the current preview.</p>
      </div>
    </dialog>
  )
}
