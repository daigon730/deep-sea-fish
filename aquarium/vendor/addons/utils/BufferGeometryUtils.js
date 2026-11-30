// Minimal triangle conversion for the pinned GLTFLoader import.
export function toTrianglesDrawMode(geometry, mode) {
  const attr = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const n = index ? index.count : attr.count;
  if (mode !== 1 && mode !== 2) return geometry;
  const at = i => index ? index.getX(i) : i;
  const out = [];
  for (let i = 0; i < n-2; i++) {
    if (mode === 2) out.push(at(0), at(i+1), at(i+2));
    else if (i % 2) out.push(at(i+1), at(i), at(i+2));
    else out.push(at(i), at(i+1), at(i+2));
  }
  const result = geometry.clone();
  result.setIndex(out);
  result.clearGroups();
  return result;
}
