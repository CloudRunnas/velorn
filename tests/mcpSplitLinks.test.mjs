import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

import { buildRightPieceLinkLookup } from '../src/utils/clipSplit.mjs'

const require = createRequire(import.meta.url)
const storage = { getItem: () => null, setItem() {}, removeItem() {} }
const code = buildSync({ stdin: { contents: `
  export { runMcpAction } from './src/services/mcpActions';
  export { default as timeline } from './src/stores/timelineStore';
  export { default as assets } from './src/stores/assetsStore';`, resolveDir: fileURLToPath(new URL('../', import.meta.url)) },
  bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react', 'zustand', 'zustand/*'],
  define: { 'import.meta.env.BASE_URL': '"/"' }, logOverride: { 'empty-import-meta': 'silent' },
  loader: { '.glsl': 'text', '.png': 'dataurl', '.svg': 'dataurl' },
}).outputFiles[0].text
const module = { exports: {} }
globalThis.localStorage = storage
Function('require', 'module', 'exports', 'localStorage', 'window', 'fetch', code)(require, module, module.exports, storage,
  { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} }, async () => { throw new Error('No network in tests.') })
const { runMcpAction, timeline, assets } = module.exports
const initial = timeline.getState()

const clip = (id, trackId, linkGroupId) => ({ id, name: id, assetId: 'take', type: trackId === 'v' ? 'video' : 'audio', trackId,
  startTime: 0, duration: 10, trimStart: 0, trimEnd: 10, sourceDuration: 10, sourceTimeScale: 1, sourceFps: 10, timelineFps: 10,
  speed: 1, reverse: false, url: 'memory:take', ...(linkGroupId ? { linkGroupId } : {}) })
const reset = (clips) => {
  assets.setState({ assets: [{ id: 'take', name: 'Take', type: 'video', duration: 10, url: 'memory:take', hasAudio: true, settings: { fps: 10 } }], folders: [] })
  timeline.setState({ ...initial, clips, tracks: [{ id: 'v', name: 'V', type: 'video', visible: true }, { id: 'a', name: 'A', type: 'audio', visible: true }],
    transitions: [], markers: [], timelineFps: 10, duration: 60, clipCounter: 20, history: [], historyIndex: -1 })
}
const byId = (id) => timeline.getState().clips.find((candidate) => candidate.id === id)
const rightPieces = async (payload) => (await runMcpAction('split_clip', { previewOnly: false, timeSeconds: 4, ...payload })).splits.map((split) => byId(split.rightClipId))

test('split_clip keeps picture and sound linked on both sides, under different links', async () => {
  reset([clip('v1', 'v', 'pair'), clip('a1', 'a', 'pair')])
  const [picture, sound] = await rightPieces()
  assert.equal(picture.type, 'video')
  assert.ok(picture.linkGroupId)
  assert.equal(picture.linkGroupId, sound.linkGroupId)
  assert.notEqual(picture.linkGroupId, 'pair')
  assert.deepEqual([byId('v1').linkGroupId, byId('a1').linkGroupId], ['pair', 'pair'])
  assert.equal(timeline.getState().history.length, 1)
})

test('split_clip on one side only, or on unlinked clips, links nothing', async () => {
  reset([clip('v1', 'v', 'pair'), clip('a1', 'a', 'pair')])
  assert.equal((await rightPieces({ clipId: 'v1' }))[0].linkGroupId, undefined)
  reset([clip('v1', 'v'), clip('a1', 'a')])
  assert.deepEqual((await rightPieces()).map((piece) => piece.linkGroupId), [undefined, undefined])
})

test('extract_range leaves the piece behind the range linked', async () => {
  reset([clip('v1', 'v', 'pair'), clip('a1', 'a', 'pair')])
  await runMcpAction('extract_range', { startSeconds: 3, endSeconds: 5, previewOnly: false })
  const { clips } = timeline.getState()
  assert.equal(clips.length, 4)
  const back = clips.filter((candidate) => candidate.linkGroupId !== 'pair')
  assert.deepEqual(back.map((candidate) => candidate.trackId).sort(), ['a', 'v'])
  assert.ok(back[0].linkGroupId)
  assert.equal(back[0].linkGroupId, back[1].linkGroupId)
  assert.deepEqual(back.map((candidate) => candidate.startTime), [3, 3])
})

test('several links cut together stay apart', () => {
  const clips = ['one', 'one', 'two', 'two', 'alone', undefined].map((linkGroupId, index) => ({ id: index, linkGroupId }))
  const linkFor = buildRightPieceLinkLookup(clips, 'seed'), links = clips.map(linkFor)
  assert.equal(links[0], links[1])
  assert.equal(links[2], links[3])
  assert.notEqual(links[0], links[2])
  assert.deepEqual(links.slice(4), [null, null])
})
