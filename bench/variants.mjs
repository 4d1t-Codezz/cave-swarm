// Every method in the comparison. Names starting with ~ are settings tried while tuning, on practice caves only.
export const VARIANTS = {
  solo: { method: 'solo' }, nearest: { method: 'nearest' }, info: { method: 'info' }, auction: { method: 'auction' }, messenger: { method: 'messenger' },
  // Reference cases, not rival methods: what if radio always worked, and what if there were fewer drones?
  'perfect radio': { method: 'auction', radio: false }, 'one drone': { method: 'messenger', team: 1 }, 'three drones': { method: 'messenger', team: 3 },
  // Settings tried on practice caves 301 to 312. "~no ghosts" is what "auction" is now: guessing where silent teammates had been did not help and was removed.
  '~pull 8': { method: 'auction', tune: { pull: 8 } }, '~pull 24': { method: 'auction', tune: { pull: 24 } }, '~tell 14': { method: 'messenger', tune: { tell: 14, person: 25 } },
};
