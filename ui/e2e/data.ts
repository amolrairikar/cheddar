/** Names from the seed data (`seed.py`), so tests do not repeat string literals. */
export const API_URL = 'http://127.0.0.1:8100'

/** Seeded transactions the tests lean on. */
export const TX = {
  /** Unreviewed, Groceries, Chase Sapphire, Dec 19, -54.20 */
  groceries: 'Whole Foods',
  /** Unreviewed, Transport, tag work, Dec 19, -18.23 */
  uber: 'Uber',
  /** Unreviewed; merchant edited from "UBER * EATS PENDING"; Dining, Dec 18 */
  uberEats: 'Uber Eats',
  uberEatsOriginal: 'UBER * EATS PENDING',
  /** Reviewed income, Dec 19, +2,500.00 */
  paycheck: 'Paycheck',
  /** Reviewed; note "Birthday dinner" */
  oliveGarden: 'Olive Garden',
  /** Unreviewed; tag birthday */
  partyCity: 'Party City',
  /** Stored -18.23 with type Income */
  refund: 'Amazon Refund',
  /** Reviewed; tag work */
  lyft: 'Lyft',
  /** Unreviewed, no category, no transaction type, -7.77 */
  mystery: 'Mystery Charge',
  /** Unreviewed; tags trip, work, flights; note "Conference trip" */
  delta: 'Delta Airlines',
  cashDeposit: 'Cash Deposit',
  /** Reviewed; on the first day of the default range (Nov 20) */
  edgeStart: 'Edge Start Cafe',
  /** Reviewed; one day before the default range (Nov 19) */
  beforeRange: 'Before Range Store',
  deleted: 'Deleted Store',
} as const

export const ACCOUNTS = {
  sapphire: 'Chase Sapphire ****1234',
  sapphireFriendly: 'Sapphire',
  capitalOne: 'Capital One ****9876',
  checking: 'Chase Checking ****5555',
} as const

export const INVESTMENT_ACCOUNTS = {
  brokerage: 'Fidelity Brokerage 1111',
  roth: 'Fidelity Roth IRA 2222',
} as const

/** Counts implied by the seed: active rows in the default range, and all active rows. */
export const IN_RANGE = 41
export const ALL_ACTIVE = 44
export const DEFAULT_RANGE_LABEL = 'Nov 20 – Dec 19, 2026'
