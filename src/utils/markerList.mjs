// Rows of the marker list. A marker without a name shows its number on the
// timeline, so the number is taken before anything is filtered out.
export const isNamedMarker = (marker) => Boolean(marker?.label?.trim())

export function buildMarkerRows(markers = [], { search = '', namedOnly = false } = {}) {
  const wanted = search.trim().toLowerCase()
  return markers
    .map((marker, index) => ({ marker, name: marker.label?.trim() || `M${index + 1}` }))
    .filter(({ marker, name }) => (!namedOnly || isNamedMarker(marker)) && name.toLowerCase().includes(wanted))
}
