import { useEffect, useRef } from 'react'

export default function InteractionLayer() {
  const ringRef = useRef<HTMLDivElement>(null)
  const dotRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const finePointer = window.matchMedia(
      '(pointer: fine) and (hover: hover)'
    )

    if (!finePointer.matches) return

    document.body.classList.add('gi-pointer-mode')

    let frame = 0

    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return

      const x = event.clientX
      const y = event.clientY

      if (frame) cancelAnimationFrame(frame)

      frame = requestAnimationFrame(() => {
        if (ringRef.current) {
          ringRef.current.style.transform =
            `translate3d(${x}px, ${y}px, 0)`
        }

        if (dotRef.current) {
          dotRef.current.style.transform =
            `translate3d(${x}px, ${y}px, 0)`
        }
      })
    }

    const updateTarget = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return

      const interactive = target.closest(
        'a, button, [role="button"], [data-cursor="interactive"]'
      )

      const draggable = target.closest(
        '[draggable="true"], [data-cursor="drag"]'
      )

      const text = target.closest(
        'input, textarea, [contenteditable="true"]'
      )

      const state = text
        ? 'text'
        : draggable
          ? 'drag'
          : interactive
            ? 'interactive'
            : 'default'

      document.body.dataset.giCursor = state
    }

    const press = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return

      if (!target.closest('button, a, [role="button"]')) return

      // Physical haptics are only attempted for non-mouse pointers.
      if (
        event.pointerType !== 'mouse' &&
        typeof navigator.vibrate === 'function'
      ) {
        navigator.vibrate(8)
      }

      // Visual press feedback works on desktop and touch devices.
      document.body.classList.add('gi-pointer-pressed')

      window.setTimeout(() => {
        document.body.classList.remove('gi-pointer-pressed')
      }, 120)
    }

    const leave = () => {
      document.body.dataset.giCursor = 'default'
    }

    const exit = () => {
      document.body.dataset.giCursor = 'default'
      document.body.classList.remove('gi-pointer-pressed')
    }

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', updateTarget, { passive: true })
    window.addEventListener('pointerdown', press, { passive: true })
    window.addEventListener('pointerleave', leave)
    window.addEventListener('blur', exit)

    return () => {
      if (frame) cancelAnimationFrame(frame)

      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', updateTarget)
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerleave', leave)
      window.removeEventListener('blur', exit)

      document.body.classList.remove(
        'gi-pointer-mode',
        'gi-pointer-pressed'
      )
      delete document.body.dataset.giCursor
    }
  }, [])

  return (
    <>
      <div
        ref={ringRef}
        className="gi-cursor-ring"
        aria-hidden="true"
      />
      <div
        ref={dotRef}
        className="gi-cursor-dot"
        aria-hidden="true"
      />
    </>
  )
}
