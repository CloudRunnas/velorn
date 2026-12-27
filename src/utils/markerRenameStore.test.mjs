import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'

import { DEFAULT_EDITOR_HOTKEYS, EDITOR_HOTKEY_IDS, EDITOR_HOTKEY_PRESETS, getEditorHotkeyPresetMatch,
  mergeEditorHotkeys } from '../services/editorHotkeys.js'

const require = createRequire(import.meta.url)
const code = buildSync({ entryPoints: [fileURLToPath(new URL('../stores/timelineStore.js', import.meta.url))],
  bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react', 'zustand', 'zustand/*'],
}).outputFiles[0].text
const module = { exports: {} }
Function('require', 'module', 'exports', 'localStorage', code)(require, module, module.exports,
  { getItem: () => null, setItem() {}, removeItem() {} })
const store = module.exports.useTimelineStore, initial = store.getState()
const reset = () => store.setState({ ...initial, clips: [], markers: [{ id: 'm1', time: 1, label: '', color: '#3b82f6' },
  { id: 'm2', time: 2, label: 'Keep', color: '#f5c451' }], history: [], historyIndex: -1 })

test('renaming trims the name, keeps everything else and is one undo step', () => {
  reset()
  assert.equal(store.getState().renameMarker('m1', '  Better take  '), true)
  assert.deepEqual(store.getState().markers, [{ id: 'm1', time: 1, label: 'Better take', color: '#3b82f6' },
    { id: 'm2', time: 2, label: 'Keep', color: '#f5c451' }])
  assert.equal(store.getState().history.length, 1)
  store.getState().undo()
  assert.equal(store.getState().markers[0].label, '')
})

test('an unchanged name or an unknown marker writes nothing', () => {
  reset()
  const before = store.getState()
  assert.equal(store.getState().renameMarker('m2', ' Keep '), false)
  assert.equal(store.getState().renameMarker('gone', 'x'), false)
  assert.equal(store.getState(), before)
})

test('an empty name clears the label', () => {
  reset()
  assert.equal(store.getState().renameMarker('m2', '  '), true)
  assert.equal(store.getState().markers[1].label, '')
})

test('a description is stored trimmed, kept when left out and removed when emptied', () => {
  reset()
  assert.equal(store.getState().renameMarker('m2', 'Keep', '  Hand zittert, Take 3 nehmen\nZweite Zeile  '), true)
  assert.equal(store.getState().markers[1].description, 'Hand zittert, Take 3 nehmen\nZweite Zeile')
  assert.equal(store.getState().markers[1].label, 'Keep')
  assert.equal(store.getState().history.length, 1)

  assert.equal(store.getState().renameMarker('m2', 'Neu'), true)
  assert.equal(store.getState().markers[1].description, 'Hand zittert, Take 3 nehmen\nZweite Zeile')

  assert.equal(store.getState().renameMarker('m2', 'Neu', '   '), true)
  assert.equal('description' in store.getState().markers[1], false)
  store.getState().undo()
  assert.equal(store.getState().markers[1].description, 'Hand zittert, Take 3 nehmen\nZweite Zeile')
})

test('an unchanged name and description write nothing', () => {
  reset()
  store.getState().renameMarker('m1', 'A', 'B')
  const before = store.getState()
  assert.equal(store.getState().renameMarker('m1', ' A ', ' B '), false)
  assert.equal(store.getState(), before)
})

test('the rename shortcut has a free key in every preset and never takes a stored one', () => {
  assert.equal(DEFAULT_EDITOR_HOTKEYS[EDITOR_HOTKEY_IDS.RENAME_MARKER], 'N')
  for (const preset of EDITOR_HOTKEY_PRESETS) {
    const key = preset.bindings[EDITOR_HOTKEY_IDS.RENAME_MARKER]
    assert.equal(Object.values(preset.bindings).filter((binding) => binding === key).length, 1, preset.id)
    assert.equal(getEditorHotkeyPresetMatch(preset.bindings), preset.id)
  }
  const stored = mergeEditorHotkeys({ [EDITOR_HOTKEY_IDS.TOGGLE_SNAPPING]: 'N' })
  assert.equal(stored[EDITOR_HOTKEY_IDS.TOGGLE_SNAPPING], 'N')
  assert.equal(stored[EDITOR_HOTKEY_IDS.RENAME_MARKER], '')
})
