import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useI18n } from '../i18n/I18nContext'
import { buildMarkerRows } from '../utils/markerList.mjs'

// A floating list, not a modal: the timeline and its shortcuts stay usable.
export default function MarkerListPanel({ markers, selectedMarkerId, formatTime, onJump, onClose }) {
  const { t } = useI18n()
  const [search, setSearch] = useState('')
  const [namedOnly, setNamedOnly] = useState(false)
  const [position, setPosition] = useState(null)
  const panelRef = useRef(null)
  const dragRef = useRef(null)
  const selectedRowRef = useRef(null)
  const rows = buildMarkerRows(markers, { search, namedOnly })

  useEffect(() => {
    selectedRowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedMarkerId])

  const startDrag = (e) => {
    if (e.button !== 0 || e.target.closest('button')) return
    const box = panelRef.current.getBoundingClientRect()
    dragRef.current = { x: e.clientX - box.left, y: e.clientY - box.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const drag = (e) => {
    if (!dragRef.current) return
    setPosition({
      left: Math.min(window.innerWidth - 80, Math.max(0, e.clientX - dragRef.current.x)),
      top: Math.min(window.innerHeight - 40, Math.max(0, e.clientY - dragRef.current.y)),
    })
  }
  const endDrag = () => { dragRef.current = null }

  return (
    <section
      ref={panelRef}
      aria-label={t('timelineEditor.markerList.title')}
      data-marker-list="true"
      className="fixed z-[70] flex h-[420px] min-h-[160px] w-[340px] min-w-[240px] resize flex-col overflow-hidden rounded-lg border border-sf-dark-600 bg-sf-dark-800 text-xs text-sf-text-primary shadow-2xl"
      style={position || { right: 24, top: 80 }}
    >
      <header
        className="flex cursor-move select-none items-center border-b border-sf-dark-700 px-3 py-2"
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <h3 className="flex-1 text-sm font-medium">
          {t('timelineEditor.markerList.title')} ({rows.length === markers.length ? markers.length : `${rows.length}/${markers.length}`})
        </h3>
        <button type="button" onClick={onClose} aria-label={t('timelineEditor.markerList.close')} className="rounded p-1 text-sf-text-muted hover:bg-sf-dark-700 hover:text-sf-text-primary">
          <X className="h-3.5 w-3.5" />
        </button>
      </header>
      <div className="space-y-2 px-3 py-2">
        <input
          type="search"
          value={search}
          placeholder={t('timelineEditor.markerList.search')}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur() }}
          className="w-full rounded border border-sf-dark-600 bg-sf-dark-900 px-2 py-1 focus:border-sf-accent focus:outline-none"
        />
        <label className="flex w-fit items-center gap-2">
          <input
            type="checkbox"
            checked={namedOnly}
            onChange={(e) => {
              setNamedOnly(e.target.checked)
              e.target.blur() // The timeline shortcuts work again right away.
            }}
          />
          {t('timelineEditor.markerList.namedOnly')}
        </label>
      </div>
      <ol className="flex-1 overflow-auto px-1 pb-1">
        {rows.map(({ marker, name }) => {
          const isSelected = marker.id === selectedMarkerId
          return (
            <li key={marker.id} ref={isSelected ? selectedRowRef : undefined}>
              <button
                type="button"
                title={name}
                aria-current={isSelected ? 'true' : undefined}
                onClick={(e) => {
                  e.currentTarget.blur() // So that Space plays and Delete removes the marker.
                  onJump(marker)
                }}
                className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left ${isSelected ? 'bg-sf-accent text-white' : 'hover:bg-sf-dark-700'}`}
              >
                <span
                  className="h-2.5 w-2.5 flex-none rounded-full"
                  style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(marker.color || '') ? marker.color : '#06b6d4' }}
                />
                <span className="flex-none font-mono opacity-70">{formatTime(marker.time)}</span>
                <span className="truncate">{name}</span>
              </button>
            </li>
          )
        })}
        {rows.length === 0 && <li className="px-2 py-1 text-sf-text-muted">{t('timelineEditor.markerList.none')}</li>}
      </ol>
    </section>
  )
}
