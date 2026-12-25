// Whether a session has been paid for. This is ticked off by hand in the portal;
// the money itself is handled in Stripe and nothing here reads from or writes to it.
//
// sessions.payment_status holds: 'pending' = Unpaid, 'paid' = Paid, 'waived' = Free,
// null = nobody has set it, so it falls back to the rules in paymentState().

// Sessions before this date that nobody has marked are left blank, not shown as owing.
export const PAYMENT_TRACKING_START = '2027-01-27T00:00:00+11:00'

export type PaymentPlan = 'upfront' | 'instalments' | null // null = pays per session
export type PaymentMark = 'pending' | 'paid' | 'waived'
export type PaymentState = 'paid' | 'free' | 'unpaid' | 'instalments' | 'untracked' | 'not_owing'

export const PLAN_LABELS: Record<'session' | 'upfront' | 'instalments', string> = {
  session: 'Per session',
  upfront: 'Upfront',
  instalments: 'Instalments',
}

type PayableSession = { scheduled_at: string; status: string; payment_status: string | null }

export function paymentState(s: PayableSession, plan: PaymentPlan): PaymentState {
  if (s.payment_status === 'paid' || s.payment_status === 'credited') return 'paid'
  if (s.payment_status === 'waived') return 'free'
  if (s.status === 'cancelled') return 'not_owing'
  if (s.payment_status) return 'unpaid'
  if (plan === 'instalments') return 'instalments'
  return new Date(s.scheduled_at) >= new Date(PAYMENT_TRACKING_START) ? 'unpaid' : 'untracked'
}

// Should this session be on the "who owes" list right now? Per-session parents
// only owe once the session has happened; everyone else owes from the start.
export function isOwing(s: PayableSession, plan: PaymentPlan, now: Date): boolean {
  if (paymentState(s, plan) !== 'unpaid') return false
  return plan !== null || new Date(s.scheduled_at) <= now
}
