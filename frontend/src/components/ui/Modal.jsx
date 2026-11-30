import { useEffect, useRef } from 'react'

export default function Modal({ open, onClose, label, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => {
      element?.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [open])
  if (!open) return null
  const dismissBackdrop = (event) => {
    if (event.target !== event.currentTarget) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      onClose()
  }
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      className="app-dialog"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={dismissBackdrop}
    >
      <div className="modal-sheet">{children}</div>
    </dialog>
  )
}
