// Every method in the comparison. Names starting with ~ are settings tried while tuning, on practice caves only.
export const VARIANTS = {
  solo: { method: 'solo' }, nearest: { method: 'nearest' }, info: { method: 'info' }, auction: { method: 'auction' }, messenger: { method: 'messenger' }, trained: { method: 'trained' },
  // Reference cases, not rival methods: what if radio always worked, and what if there were fewer drones?
  'perfect radio': { method: 'auction', radio: false }, 'one drone': { method: 'messenger', team: 1 }, 'three drones': { method: 'messenger', team: 3 },
  // Settings tried on practice caves 301 to 312. "~no ghosts" is what "auction" is now: guessing where silent teammates had been did not help and was removed.
  '~pull 8': { method: 'auction', tune: { pull: 8 } }, '~pull 24': { method: 'auction', tune: { pull: 24 } }, '~tell 14': { method: 'messenger', tune: { tell: 14, person: 25 } },
  // Tried and dropped: sending drones further apart, and making a messenger stick to its trip ("commit", since removed). Neither beat the original settings.
  '~spread 130': { method: 'messenger', tune: { spread: 130 } }, '~near 35': { method: 'messenger', tune: { near: 35 } }, '~wide': { method: 'messenger', tune: { spread: 130, near: 35 } }, '~wide + pull 10': { method: 'messenger', tune: { spread: 130, near: 35, pull: 10 } },
};
