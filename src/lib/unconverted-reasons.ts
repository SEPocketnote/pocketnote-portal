export const UNCONVERTED_REASONS = ['Price', 'Booked elsewhere', 'No tutor available', 'Took too long', 'Low quality lead', 'Unable to contact', 'Needs not met', 'Other']

// The most picked reason(s). More than one comes back when they tie.
// "Other" is saved as whatever was typed, so anything off the list counts as Other.
export function topUnconvertedReasons(reasons: (string | null)[]) {
  const given = reasons.filter((r): r is string => !!r?.trim())
  const counts = new Map<string, number>()
  for (const r of given) {
    const reason = UNCONVERTED_REASONS.includes(r) ? r : 'Other'
    counts.set(reason, (counts.get(reason) ?? 0) + 1)
  }
  const count = Math.max(0, ...counts.values())
  return {
    top: UNCONVERTED_REASONS.filter(r => count > 0 && counts.get(r) === count),
    count,
    total: given.length,
  }
}
