import { useEffect } from 'react'

export default function InteractionLayer() {
  useEffect(() => {
    document.body.classList.remove(
      'gi-pointer-mode',
      'gi-pointer-pressed'
    )

    delete document.body.dataset.giCursor

    return () => {
      document.body.classList.remove(
        'gi-pointer-mode',
        'gi-pointer-pressed'
      )

      delete document.body.dataset.giCursor
    }
  }, [])

  return null
}
