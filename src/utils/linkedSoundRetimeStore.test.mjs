import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'

const require = createRequire(import.meta.url)
const code = buildSync({ entryPoints: [fileURLToPath(new URL('../stores/timelineStore.js', import.meta.url))],
  bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react', 'zustand', 'zustand/*'],
}).outputFiles[0].text
const module = { exports: {} }
Function('require', 'module', 'exports', 'localStorage', code)(require, module, module.exports,
  { getItem: () => null, setItem() {}, removeItem() {} })
const store = module.exports.useTimelineStore, initial = store.getState()

const clip = (id, trackId, startTime, linkGroupId, patch = {}) => ({ id, trackId, type: trackId === 'v' ? 'video' : 'audio',
  assetId: 'take', name: id, startTime, duration: 4, trimStart: startTime, trimEnd: startTime + 4, sourceDuration: 20,
  sourceTimeScale: 1, sourceFps: 10, timelineFps: 10, speed: 1, reverse: false, ...(linkGroupId ? { linkGroupId } : {}), ...patch })
const reset = (clips) => store.setState({ ...initial, clips, tracks: [{ id: 'v', type: 'video' }, { id: 'a', type: 'audio' }],
  transitions: [], markers: [], timelineFps: 10, duration: 60, clipCounter: 50, history: [], historyIndex: -1 })
const get = (id) => store.getState().clips.find((candidate) => candidate.id === id)
// One take cut in two; every piece still comes from the same file.
const cutTake = () => [clip('v1', 'v', 0, 'front'), clip('a1', 'a', 0, 'front'), clip('v2', 'v', 4, 'back'), clip('a2', 'a', 4, 'back')]

test('speed and reverse of the back piece leave the sound of the front piece alone', () => {
  reset(cutTake())
  const front = structuredClone([get('v1'), get('a1')])
  store.getState().updateClipSpeed('v2', 2)
  store.getState().updateClipReverse('v2', true)
  assert.deepEqual([get('v1'), get('a1')], front)
  assert.deepEqual([get('v2').speed, get('a2').speed], [2, 2])
  assert.deepEqual([get('v2').duration, get('a2').duration], [2, 2])
  assert.deepEqual([get('v2').reverse, get('a2').reverse], [true, true])
})

test('an unlinked picture changes no sound at all', () => {
  reset([clip('v1', 'v', 0), clip('a1', 'a', 0), clip('a2', 'a', 4, 'other')])
  store.getState().updateClipSpeed('v1', 2)
  store.getState().updateClipReverse('v1', true)
  assert.equal(get('v1').speed, 2)
  assert.deepEqual([get('a1').speed, get('a2').speed, get('a1').reverse, get('a2').reverse], [1, 1, false, false])
})

test('sound linked from another file follows its picture', () => {
  reset([clip('v1', 'v', 0, 'pair'), clip('a1', 'a', 0, 'pair', { assetId: 'recorder' })])
  store.getState().updateClipSpeed('v1', 2)
  assert.equal(get('a1').speed, 2)
})

test('overwriting the middle leaves two rests with separate links, matching across tracks', () => {
  reset([clip('v1', 'v', 0, 'take', { duration: 10, trimEnd: 10 }), clip('a1', 'a', 0, 'take', { duration: 10, trimEnd: 10 })])
  for (const [track, id] of [['v', 'v-back'], ['a', 'a-back']]) {
    const { clips, addedCount } = store.getState().resolveOverlaps(track, 'new', 4, 2)
    assert.equal(addedCount, 1)
    const added = clips[clips.length - 1]
    store.setState({ clips: clips.map((candidate) => (candidate === added ? { ...candidate, id } : candidate)) })
  }
  assert.equal(get('v1').linkGroupId, 'take')
  assert.equal(get('a1').linkGroupId, 'take')
  assert.notEqual(get('v-back').linkGroupId, 'take')
  assert.equal(get('v-back').linkGroupId, get('a-back').linkGroupId)
  store.getState().updateClipSpeed('v-back', 2)
  assert.deepEqual([get('a1').speed, get('a-back').speed], [1, 2])
})
