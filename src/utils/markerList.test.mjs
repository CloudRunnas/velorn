import test from 'node:test'
import assert from 'node:assert/strict'

import { DEFAULT_EDITOR_HOTKEYS, EDITOR_HOTKEY_IDS, EDITOR_HOTKEY_PRESETS } from '../services/editorHotkeys.js'
import { buildMarkerRows } from './markerList.mjs'

const markers = [{ id: 'a', label: 'Better take', color: '#f5c451' }, { id: 'b', label: '', color: '#f5c451' },
  { id: 'c', label: 'Second take', color: '#3b82f6' }, { id: 'd', label: '  ', color: '#ef4444' }, { id: 'e' }]
const names = (options) => buildMarkerRows(markers, options).map((row) => row.name)

test('every marker is listed, unnamed ones with their timeline number', () => {
  assert.deepEqual(names(), ['Better take', 'M2', 'Second take', 'M4', 'M5'])
})

test('the named filter keeps every named marker whatever its colour', () => {
  assert.deepEqual(names({ namedOnly: true }), ['Better take', 'Second take'])
})

test('search ignores case and combines with the filter; numbers do not shift', () => {
  assert.deepEqual(names({ search: ' TAKE ' }), ['Better take', 'Second take'])
  assert.deepEqual(names({ search: 'm4' }), ['M4'])
  assert.deepEqual(names({ search: 'm4', namedOnly: true }), [])
})

test('the list shortcut is Shift+N and free in every preset', () => {
  assert.equal(DEFAULT_EDITOR_HOTKEYS[EDITOR_HOTKEY_IDS.TOGGLE_MARKER_LIST], 'Shift+N')
  for (const preset of EDITOR_HOTKEY_PRESETS) {
    assert.equal(Object.values(preset.bindings).filter((binding) => binding === 'Shift+N').length, 1, preset.id)
  }
})
