import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

// Marker descriptions through MCP, end to end: MCP server (argument handling,
// preview, payload) -> renderer marker actions -> timeline store -> MCP snapshot.
const require = createRequire(import.meta.url)
const previousStorage = globalThis.localStorage
const syntheticStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.localStorage = syntheticStorage
after(() => { if (previousStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = previousStorage })
const { createComfyStudioMcpServer } = require('../electron/mcpServer.js')

const code = buildSync({ stdin: { contents: `
  export * from './src/services/mcpSnapshot';
  export { default as timeline } from './src/stores/timelineStore';
  export { default as project } from './src/stores/projectStore';`, resolveDir: fileURLToPath(new URL('../', import.meta.url)) },
  bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react', 'zustand', 'zustand/*'],
  loader: { '.glsl': 'text', '.png': 'dataurl', '.svg': 'dataurl' },
}).outputFiles[0].text
const module = { exports: {} }
Function('require', 'module', 'exports', 'localStorage', 'window', code)(require, module, module.exports,
  syntheticStorage, { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })
const { timeline, project, buildMcpSnapshot } = module.exports

// The renderer marker handlers, taken from mcpActions.js as they ship.
const renderer = fs.readFileSync(new URL('../src/services/mcpActions.js', import.meta.url), 'utf8')
const take = (name) => {
  const start = renderer.search(new RegExp(`^(function|const) ${name}\\b`, 'm'))
  assert.ok(start >= 0, name)
  if (renderer.startsWith('const', start)) return renderer.slice(start, renderer.indexOf('\n', start))
  let depth = 0
  for (let i = renderer.indexOf('{', renderer.indexOf(')', start)); i < renderer.length; i++) {
    if (renderer[i] === '{') depth++
    else if (renderer[i] === '}' && --depth === 0) return renderer.slice(start, i + 1)
  }
  throw new Error(name)
}
const handlers = vm.runInNewContext(`${['MARKER_DESCRIPTION_MAX_LENGTH', 'normalizeMarkerDescription', 'normalizeMarkerColor',
  'normalizeOptionalMarkerColor', 'roundToTimelineFrame', 'summarizeMarker', 'handleAddTimelineMarkers',
  'handleSetTimelineMarkerProperties'].map(take).join('\n')}
  ({ add_timeline_markers: handleAddTimelineMarkers, set_timeline_marker_properties: handleSetTimelineMarkerProperties })`,
{ useTimelineStore: timeline, Math, Number, String, Array, Map, Object, Error })

const sent = []
const server = createComfyStudioMcpServer({ performAction: async (request) => {
  sent.push(request)
  const result = handlers[request.action](request.payload)
  server.updateSnapshot(buildMcpSnapshot())
  return result
} })
const json = (result) => JSON.parse(result.content[0].text)
const call = async (name, args) => {
  const result = await server.callTool(name, args)
  assert.notEqual(result.isError, true, result.content?.[0]?.text)
  return json(result)
}
const markers = () => timeline.getState().markers

const initialTimeline = timeline.getState()
beforeEach(() => {
  sent.length = 0
  project.setState({ currentProjectHandle: '/synthetic/markers', currentTimelineId: 'timeline',
    currentProject: { name: 'Marker fixture', settings: { width: 1920, height: 1080, fps: 24 }, timelines: [{ id: 'timeline', name: 'Main' }] } })
  timeline.setState({ ...initialTimeline, clips: [], tracks: [], transitions: [], history: [], historyIndex: -1, duration: 60,
    markers: [{ id: 'marker-1', time: 2, label: 'Hand', color: '#f5c451' }, { id: 'marker-2', time: 5, label: 'Ton', description: 'Rauschen ab 5 s', color: '#f5c451' }],
    markerCounter: 3 })
  server.updateSnapshot(buildMcpSnapshot())
})

test('get_timeline shows a description only on markers that have one', async () => {
  const read = await call('get_timeline', {})
  const byId = Object.fromEntries(read.markers.map((marker) => [marker.id, marker]))
  assert.equal(byId['marker-2'].description, 'Rauschen ab 5 s')
  assert.equal('description' in byId['marker-1'], false)
})

test('set_timeline_marker_properties writes, keeps and removes a description, each one undo step', async () => {
  const preview = await call('set_timeline_marker_properties', { markerIds: ['marker-1'], description: '  Hand zittert\nTake 3 nehmen  ', previewOnly: true })
  assert.equal(preview.markers[0].description, 'Hand zittert\nTake 3 nehmen')
  assert.equal(sent.length, 0, 'preview must not write')
  assert.equal('description' in markers()[0], false)

  await call('set_timeline_marker_properties', { markerIds: ['marker-1'], description: '  Hand zittert\nTake 3 nehmen  ' })
  assert.equal(markers()[0].description, 'Hand zittert\nTake 3 nehmen')
  assert.equal(markers()[0].label, 'Hand', 'the label stays')
  assert.equal(timeline.getState().history.length, 1)

  await call('set_timeline_marker_properties', { markerIds: ['marker-1'], label: 'Hand zittert' })
  assert.equal(markers()[0].description, 'Hand zittert\nTake 3 nehmen', 'a call without description keeps it')
  assert.equal('description' in sent.at(-1).payload.updates[0], false)

  await call('set_timeline_marker_properties', { markerIds: ['marker-1'], description: '' })
  assert.equal('description' in markers()[0], false, 'an empty description removes it')

  timeline.getState().undo()
  assert.equal(markers()[0].description, 'Hand zittert\nTake 3 nehmen')
})

test('add_timeline_markers accepts a description per marker and as a single-marker field', async () => {
  await call('add_timeline_markers', { markers: [{ timeSeconds: 10, label: 'Review', description: 'Licht zu hart' }, { timeSeconds: 12, label: 'Ohne' }] })
  const added = markers().filter((marker) => marker.time >= 10)
  assert.equal(added[0].description, 'Licht zu hart')
  assert.equal('description' in added[1], false)
  await call('add_timeline_markers', { timeSeconds: 20, label: 'Einzeln', description: 'Oben links' })
  assert.equal(markers().at(-1).description, 'Oben links')
})

test('descriptions are limited to 4000 characters', async () => {
  await call('set_timeline_marker_properties', { markerIds: ['marker-1'], description: 'x'.repeat(5000) })
  assert.equal(markers()[0].description.length, 4000)
})
