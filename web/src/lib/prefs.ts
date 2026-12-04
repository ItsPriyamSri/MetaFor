// Per-learner adaptive parameter from difficulty feedback (L2 `levelOffset`, PRD §8A.3).
// Kept on the device until profiles move to Firestore with sign-in.
const KEY = 'metafor.levelOffset';

export function getLevelOffset(): number {
  try {
    const n = Number(localStorage.getItem(KEY) ?? 0);
    return Number.isInteger(n) && n >= -2 && n <= 2 ? n : 0;
  } catch {
    return 0;
  }
}

export function setLevelOffset(value: number) {
  try {
    localStorage.setItem(KEY, String(Math.max(-2, Math.min(2, Math.round(value)))));
  } catch {
    // Storage unavailable: the adjustment applies to this session only via the response.
  }
}
