import { describe, expect, it } from 'vitest'
import { monthlyTotals, yearlyTotals } from './planning'
import { assumePastDue } from './cardPayable'
import type { JournalEntry } from './accounting'

const E = (date: string, type: 'revenue' | 'expense', amount: number) =>
  ({
    id: date + type,
    entry_date: date,
    journal_lines: [{ side: type === 'revenue' ? 'credit' : 'debit', amount, accounts: { code: type === 'revenue' ? '401' : '501', name: '', type } }],
  }) as unknown as JournalEntry

describe('月と年の収支', () => {
  const entries = [E('2026-09-15', 'revenue', 1000), E('2026-09-17', 'expense', 400), E('2025-12-31', 'revenue', 50)]
  it('月ごと(記録のない月は0)', () => {
    const m = monthlyTotals(entries, '2026')
    expect(m).toHaveLength(12)
    expect(m[8]).toMatchObject({ revenue: 1000, expense: 400, profit: 600 })
    expect(m[0].profit).toBe(0)
  })
  it('年ごと(新しい順)', () => {
    expect(yearlyTotals(entries).map((y) => [y.key, y.profit])).toEqual([['2026', 600], ['2025', 50]])
  })
})

describe('カードの引き落とし', () => {
  const item = { entryId: 'a', date: '2026-10-01', amount: 100, description: '', due: '2026-11-10', settled: false }
  it('予定日を過ぎたら引き落とし済み。当日はまだ待ち', () => {
    expect(assumePastDue([item], '2026-11-11')[0]).toMatchObject({ settled: true, assumed: true })
    expect(assumePastDue([item], '2026-11-10')[0].settled).toBe(false)
  })
})
