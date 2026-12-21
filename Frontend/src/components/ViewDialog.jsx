import ExportMenu from './ExportMenu'
import { useEffect, useRef } from 'react'
import { FiX } from 'react-icons/fi'
import './ViewDialog.css'

let openViewDialogs = 0
let previousBodyOverflow = ''

export default function ViewDialog({
  title,
  subtitle,
  icon: Icon,
  onClose,
  children,
  exportFilename,
  recordSections,
  footerActions,
  maxWidth = '720px',
  hideFooter = false,
  showExport = true,
  busy = false,
  closeOnBackdrop = true,
  className = '',
  bodyRef,
  footerContent,
  role,
  descriptionId,
  initialFocusRef,
}) {
  const dialog = useRef(null)
  // Mutation dialogs share the compact College-form shell.  Individual screens
  // can still add a class for their field grids or stepper content.
  const isFormDialog = typeof title === 'string' && /^(add|create|edit|configure|register|invite|publish|new)\b/i.test(title)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const previousFocus = document.activeElement
    if (openViewDialogs === 0) {
      previousBodyOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    openViewDialogs += 1
    if (!element.open) {
      element.showModal()
    }
    initialFocusRef?.current?.focus({ preventScroll: true })
    return () => {
      element.close()
      openViewDialogs -= 1
      if (openViewDialogs === 0) document.body.style.overflow = previousBodyOverflow
      previousFocus?.focus()
    }
  }, [initialFocusRef])

  return (
    <dialog
      ref={dialog}
      className={`shared-view-dialog${isFormDialog ? ' shared-view-dialog--form' : ''} ${className}`.trim()}
      data-export-record
      role={role}
      aria-label={title}
      aria-describedby={descriptionId}
      style={{ maxWidth, width: maxWidth ? `min(${maxWidth}, calc(100vw - 32px))` : undefined }}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose?.()
      }}
      onKeyDown={role === 'alertdialog' ? event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        event.stopPropagation()
        if (!busy) onClose?.()
      } : undefined}
      onClick={(event) => {
        if (closeOnBackdrop && !busy && event.target === dialog.current) onClose?.()
      }}
    >
      <header className="shared-view-dialog__header">
        <div className="shared-view-dialog__heading">
          {Icon && (
            <div className="shared-view-dialog__icon-badge">
              <Icon />
            </div>
          )}
          <div>
            <h2 className="shared-view-dialog__title">{title}</h2>
            {subtitle && <p className="shared-view-dialog__subtitle">{subtitle}</p>}
          </div>
        </div>
        <div className="shared-view-dialog__actions">
          {showExport && <ExportMenu
            mode="single"
            title={title}
            filename={exportFilename || title}
            recordSections={recordSections}
          />}
          <button
            type="button"
            className="shared-view-dialog__close-btn"
            aria-label="Close details"
            title="Close"
            onClick={onClose}
            disabled={busy}
          >
            <FiX size={18} />
          </button>
        </div>
      </header>

      <div ref={bodyRef} className="shared-view-dialog__body">
        {children}
      </div>

      {!hideFooter && (
        <footer className="shared-view-dialog__footer">
          {footerContent ?? <>
          <button
            type="button"
            className="erp-btn erp-btn--secondary"
            onClick={onClose}
          >
            Close
          </button>
          {footerActions && (
            <div className="shared-view-dialog__footer-actions">
              {footerActions}
            </div>
          )}
          </>}
        </footer>
      )}
    </dialog>
  )
}
