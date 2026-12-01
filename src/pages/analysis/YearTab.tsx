import { useMemo } from 'react'
import { Download } from 'lucide-react'
import { Card, HBarList } from '../../components/charts'
import { Spinner } from '../../components/Spinner'
import { useJournalEntries } from '../../lib/accounting'
import { pnlFromEntries } from '../../lib/analysis'
import { monthlyTotals, yearCsv, yearTable, yearlyTotals, type PeriodTotal } from '../../lib/planning'
import { yen } from '../../lib/format'

const ALL = { from: '2000-01-01', to: '2999-12-31' }
const tone = (n: number) => (n >= 0 ? 'text-green-700' : 'text-red-600')

function Table({ head, rows, total }: { head: string; rows: (PeriodTotal & { label: string })[]; total?: PeriodTotal }) {
  const cell = 'px-1.5 py-1.5 text-right whitespace-nowrap tabular-nums'
  const line = (label: string, r: PeriodTotal, bold = false) => (
    <tr key={label} className={`border-t border-stone-100 ${bold ? 'font-bold bg-stone-50' : ''}`}>
      <td className="px-1.5 py-1.5 text-left whitespace-nowrap text-stone-700">{label}</td>
      <td className={`${cell} text-stone-900`}>{yen(r.revenue)}</td>
      <td className={`${cell} text-stone-600`}>{yen(r.expense)}</td>
      <td className={`${cell} font-semibold ${tone(r.profit)}`}>{yen(r.profit)}</td>
    </tr>
  )
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-xs sm:text-sm">
        <thead className="text-stone-500">
          <tr>
            <th className="px-1.5 py-1 text-left font-medium">{head}</th>
            <th className="px-1.5 py-1 text-right font-medium">売上</th>
            <th className="px-1.5 py-1 text-right font-medium">経費</th>
            <th className="px-1.5 py-1 text-right font-medium">利益</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => line(r.label, r))}
          {total && line('合計', total, true)}
        </tbody>
      </table>
    </div>
  )
}

// 月と年の収支(申告用): 会計に記録した、すべての事業の 売上・実際の経費・利益。CSVで税理士に渡せる。（申告ページの最初のタブ）
export default function YearTab({ year }: { year: string }) {
  const entries = useJournalEntries(ALL)
  const view = useMemo(() => {
    const all = entries.data ?? []
    const months = monthlyTotals(all, year)
    const total = months.reduce(
      (a, m) => ({ key: year, revenue: a.revenue + m.revenue, expense: a.expense + m.expense, profit: a.profit + m.profit }),
      { key: year, revenue: 0, expense: 0, profit: 0 },
    )
    const segments = pnlFromEntries(all.filter((e) => e.entry_date.startsWith(year))).bySegment
    return { months, total, years: yearlyTotals(all), table: yearTable(all, year), segments }
  }, [entries.data, year])
  const { months, total, years, table: t, segments } = view
  const download = () => {
    const url = URL.createObjectURL(new Blob([yearCsv(t)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `kbtr_${year}_summary.csv`
    a.click()
    URL.revokeObjectURL(url)
  }
  if (entries.isLoading) return <Spinner />
  if (entries.error) return <p className="text-sm text-red-600">読み込みに失敗しました: {(entries.error as Error).message}</p>
  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-stone-200 bg-gradient-to-b from-stone-50 to-white p-5">
        <p className="text-xs text-stone-500">{year}年（1/1〜12/31）の利益（売上 − 経費）</p>
        <p className={`text-4xl font-extrabold leading-tight mt-0.5 ${tone(total.profit)}`}>{yen(total.profit)}</p>
        <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-stone-200">
          <div>
            <p className="text-[11px] text-stone-500">売上（収益）</p>
            <p className="text-xl font-extrabold text-stone-900">{yen(total.revenue)}</p>
          </div>
          <div>
            <p className="text-[11px] text-stone-500">実際の経費</p>
            <p className="text-xl font-extrabold text-stone-900">{yen(total.expense)}</p>
          </div>
        </div>
        <p className="text-xs text-stone-400 mt-2">
          会計に記録した、すべての事業（間借り・イベント・note・YouTubeなど）の合計です。売上は発生した日（入金が後でも営業日）、経費は使った日で数えます。場所代やロイヤリティは経費に入ります。記録していない仕入と、年末の在庫は反映されません。
        </p>
      </section>

      <Card title="月ごと">
        <Table head="月" rows={months.map((m) => ({ ...m, label: `${Number(m.key.slice(5))}月` }))} total={total} />
      </Card>

      <Card title="年ごと">
        <Table head="年" rows={years.map((y) => ({ ...y, label: `${y.key}年` }))} />
      </Card>

      {segments.length > 0 && (
        <Card title={`事業ごと（${year}年）`}>
          <Table head="事業" rows={segments.map((s) => ({ key: s.code, label: s.name, revenue: s.revenue, expense: s.expense, profit: s.profit }))} />
        </Card>
      )}

      <Card title="売上（科目別）">
        <HBarList items={t.revenue.map((r) => ({ label: r.name, value: r.total }))} color="#4d7c0f" />
      </Card>
      <Card title="経費（科目別）">
        <HBarList items={[...t.expense].sort((a, b) => b.total - a.total).map((r) => ({ label: r.name, value: r.total }))} />
      </Card>
      <button onClick={download} className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl bg-amber-700 text-[#faf9f5] font-semibold">
        <Download className="w-4 h-4" /> 科目×月の表をCSVで保存
      </button>
    </div>
  )
}
