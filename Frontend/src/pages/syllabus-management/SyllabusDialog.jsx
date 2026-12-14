import { useLayoutEffect, useRef } from 'react'

export default function SyllabusDialog({ className, busy, closeOnBackdrop = false, onClose, children, ...props }) {
  const ref = useRef(null)

  useLayoutEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
      previous?.focus()
    }
  }, [])

  return <dialog {...props} ref={ref} className={className} aria-modal="true"
    onClick={event => {
      if (!closeOnBackdrop || busy || event.target !== event.currentTarget) return
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
      if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) onClose()
    }}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    onKeyDown={event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (!busy) onClose()
    }}
  >{children}</dialog>
}
