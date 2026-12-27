import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nContext'

export const MARKER_NAME_MAX_LENGTH = 200
export const MARKER_DESCRIPTION_MAX_LENGTH = 4000

export default function MarkerRenameDialog({ initialName = '', initialDescription = '', onSubmit, onClose }) {
  const { t } = useI18n()
  const [name, setName] = useState(initialName)
  const [description, setDescription] = useState(initialDescription)
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const submit = () => onSubmit(name, description)

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onClose()
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={t('timelineEditor.markerRename.title')}
        className="w-full max-w-md space-y-3 rounded-lg border border-sf-dark-600 bg-sf-dark-800 px-4 py-3 shadow-2xl"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="text-sm font-medium text-sf-text-primary">{t('timelineEditor.markerRename.title')}</div>
        <label className="block text-xs text-sf-text-secondary">
          {t('timelineEditor.markerRename.name')}
          <input
            ref={inputRef}
            type="text"
            maxLength={MARKER_NAME_MAX_LENGTH}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded border border-sf-dark-600 bg-sf-dark-900 px-2 py-1.5 text-sm text-sf-text-primary focus:border-sf-accent focus:outline-none"
          />
        </label>
        <label className="block text-xs text-sf-text-secondary">
          {t('timelineEditor.markerRename.description')}
          <textarea
            rows={5}
            maxLength={MARKER_DESCRIPTION_MAX_LENGTH}
            value={description}
            placeholder={t('timelineEditor.markerRename.descriptionPlaceholder')}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => {
              // Enter makes a new line here; Ctrl+Enter (Cmd+Enter on macOS) saves.
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                submit()
              }
            }}
            className="mt-1 w-full resize-y rounded border border-sf-dark-600 bg-sf-dark-900 px-2 py-1.5 text-sm text-sf-text-primary focus:border-sf-accent focus:outline-none"
          />
          <span className="mt-1 block text-[10px] text-sf-text-muted">{t('timelineEditor.markerRename.descriptionHint')}</span>
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded bg-sf-dark-700 px-3 py-1.5 text-xs text-sf-text-primary hover:bg-sf-dark-600">
            {t('timelineEditor.markerRename.cancel')}
          </button>
          <button type="submit" className="rounded bg-sf-accent px-3 py-1.5 text-xs text-white hover:bg-sf-accent-hover">
            {t('timelineEditor.markerRename.save')}
          </button>
        </div>
      </form>
    </div>
  )
}
