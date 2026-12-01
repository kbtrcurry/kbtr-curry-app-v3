import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, History } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { Spinner } from '../components/Spinner'
import { currentYearMonth } from '../lib/accounting'
import { useStoredState } from '../lib/persistState'
import { useAnalysisData } from '../lib/useAnalysisData'
import {
  entriesOfMonth,
  foodCostView,
  lastMonths,
  monthLabel,
  monthlyProfitSeries,
  pnlFromEntries,
  shiftMonth,
  type FoodChoice,
} from '../lib/analysis'
import { sessionStats, summarizeSessions, weekdayStats, segmentSessionStats } from '../lib/sessionStats'
import { usePersistedState } from '../lib/persistState'
import { menuStats, adDaily, adEffect } from '../lib/menuStats'
import { adLift, foodGapSeries } from '../lib/planning'
import { expenseTotal, suggestOneOff, useOneOff } from '../lib/journalTags'
import { useMetaAds } from '../lib/ads'
import { OTHER_BUSINESS_CODES, eventSummaries } from '../lib/events'
import { useJournalEntries } from '../lib/accounting'
import PnlTab from './analysis/PnlTab'
import OverviewTab from './analysis/OverviewTab'
import RunsTab from './analysis/RunsTab'
import MenusTab from './analysis/MenusTab'
import AdsTab from './analysis/AdsTab'
import SessionsTab from './analysis/SessionsTab'

type AnalysisTab = 'runs' | 'overview' | 'pnl' | 'sessions' | 'menus' | 'ads'
const TABS: { key: AnalysisTab; label: string }[] = [
  { key: 'runs', label: '営業ごと' },
  { key: 'overview', label: '概要' },
  { key: 'pnl', label: '損益' },
  { key: 'sessions', label: '月の営業' },
  { key: 'menus', label: 'メニュー' },
  { key: 'ads', label: '広告' },
]

// 分析: 営業の合間にスマホで見る前提。月の切替 + 要点カードの縦スクロール。
export default function AnalysisPage() {
  const { session: authSession, loading: authLoading, loginWithGoogle } = useAuth()
  const thisMonth = currentYearMonth()
  const [month, setMonth] = useStoredState('kbtr_v3_analysis_month', thisMonth)
  const [choice, setChoice] = useStoredState<FoodChoice>('kbtr_v3_food_basis', 'auto')
  const [tab, setTab] = usePersistedState<AnalysisTab>('kbtr_v3_analysis_tab3', 'runs')
  const data = useAnalysisData(month)
  // イベントは、後日入金(入金予定)で記帳するとレジの営業にならないので、会計の記録から出す
  const allJournal = useJournalEntries({ from: '2000-01-01', to: '2999-12-31' })
  const events = useMemo(() => eventSummaries(allJournal.data ?? []).filter((e) => e.sales > 0), [allJournal.data])
  const activeTab: AnalysisTab = TABS.some((t) => t.key === tab) ? tab : 'runs'
  const metaAds = useMetaAds()
  const oneOff = useOneOff()
  const [includeOneOff, setIncludeOneOff] = useStoredState('kbtr_v3_include_one_off', false)

  const view = useMemo(() => {
    const prev = shiftMonth(month, -1)
    // 分析は間借りとイベントの営業。note・YouTube・Amazonは別の事業なので含めない
    const kento = data.entries.filter((e) => !OTHER_BUSINESS_CODES.includes(e.segments.code))
    // 「一時的な出費」の印が付いた仕訳は、既定では「いつもの営業の利益」から外す
    const base = includeOneOff ? kento : kento.filter((e) => !oneOff.ids.has(e.id))
    const monthEntries = entriesOfMonth(kento, month)
    const oneOffItems = monthEntries
      .filter((e) => oneOff.ids.has(e.id))
      .map((e) => ({ id: e.id, date: e.entry_date, label: e.description || e.journal_lines.find((l) => l.side === 'debit')?.accounts.name || '', amount: expenseTotal(e) }))
    const pnl = pnlFromEntries(entriesOfMonth(base, month))
    const prevPnl = pnlFromEntries(entriesOfMonth(base, prev))
    const everything = sessionStats(data.sessions, data.salesMap, data.foodBySession, data.reservedCostPerServing)
    // 平均・曜日・広告の効果は普段の営業（間借り）だけで見る。イベント・ケータリングは別枠で並べる
    const all = everything.filter((x) => !x.isEvent)
    const inMonthAll = everything.filter((x) => x.date.startsWith(month))
    const inMonth = all.filter((x) => x.date.startsWith(month))
    const prevStats = all.filter((x) => x.date.startsWith(prev))
    const sum = (st: typeof inMonth) => st.reduce((a, x) => a + x.sales, 0)
    const ppl = (st: typeof inMonth) => st.reduce((a, x) => a + x.people, 0)
    const ads = metaAds.data ?? []
    const spendOf = (m: string) => ads.filter((x) => x.date.startsWith(m)).reduce((a, x) => a + x.spend, 0)
    return {
      runs: { stats: everything, lines: data.lines },
      gap: foodGapSeries(kento, lastMonths(month, 6), data.theoreticalByMonth),
      // 概要タブは自分でイベントを分けるので、イベント込みで渡す
      overview: { stats: inMonthAll, prevStats: everything.filter((x) => x.date.startsWith(prev)) },
      overviewMenus: menuStats(data.lines, new Set(inMonth.map((x) => x.id)), data.costByMenuId, []),
      menus: menuStats(data.lines, new Set(inMonthAll.map((x) => x.id)), data.costByMenuId, data.allMenus),
      ads: {
        metaSpend: spendOf(month),
        booked: pnl.adSpend,
        effect: adEffect(spendOf(month), sum(inMonth), ppl(inMonth)),
        prevEffect: ads.some((x) => x.date.startsWith(prev)) ? adEffect(spendOf(prev), sum(prevStats), ppl(prevStats)) : null,
        days: adDaily(ads, all.map((x) => ({ date: x.date, sales: x.sales })), month),
        lift: adLift(ads, all.map((x) => ({ date: x.date, sales: x.sales, people: x.people }))),
      },
      sessions: {
        stats: inMonth,
        events: inMonthAll.filter((x) => x.isEvent),
        prevSummary: prevStats.length > 0 ? summarizeSessions(prevStats) : null,
        weekday: weekdayStats(inMonth),
        segments: segmentSessionStats(inMonthAll),
      },
      oneOff: {
        items: oneOffItems,
        total: oneOffItems.reduce((a, x) => a + x.amount, 0),
        suggestions: suggestOneOff(monthEntries, oneOff.ids).map((e) => ({ id: e.id, date: e.entry_date, label: e.description || e.journal_lines.find((l) => l.side === 'debit')?.accounts.name || '', amount: expenseTotal(e) })),
      },
      pnl,
      prevPnl,
      food: foodCostView(pnl, data.theoreticalByMonth.get(month) ?? 0, choice),
      prevFood: foodCostView(prevPnl, data.theoreticalByMonth.get(prev) ?? 0, choice),
      series: monthlyProfitSeries(base, lastMonths(month, 6), data.theoreticalByMonth, choice),
    }
  }, [oneOff.ids, includeOneOff, data.entries, data.theoreticalByMonth, data.sessions, data.salesMap, data.foodBySession, data.reservedCostPerServing, data.lines, data.costByMenuId, data.allMenus, metaAds.data, month, choice])

  if (authLoading) return <Spinner />
  if (!authSession) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-[70svh] gap-6">
        <BarChart3 className="w-16 h-16 text-amber-700" strokeWidth={1.5} />
        <h1 className="text-xl font-bold text-amber-800">分析</h1>
        <button
          onClick={() => void loginWithGoogle()}
          className="bg-amber-700 text-[#faf9f5] px-6 py-3 rounded-xl font-semibold shadow active:scale-95 transition-transform"
        >
          Googleでログイン
        </button>
      </div>
    )
  }

  return (
    <div className="p-4 pb-24 max-w-2xl mx-auto space-y-3">
      {activeTab !== 'runs' && (
        <>
      <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-[var(--page-bg)] flex items-center gap-2">
        <button
          onClick={() => setMonth(shiftMonth(month, -1))}
          className="p-2 rounded-lg bg-stone-100 text-stone-600 active:scale-95"
          aria-label="前の月"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="flex-1 text-center text-lg font-bold text-amber-800">{monthLabel(month)}</h1>
        <button
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={month >= thisMonth}
          className="p-2 rounded-lg bg-stone-100 text-stone-600 active:scale-95 disabled:opacity-30"
          aria-label="次の月"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {month !== thisMonth && (
        <button onClick={() => setMonth(thisMonth)} className="text-xs text-amber-700 font-semibold underline">
          今月に戻る
        </button>
      )}

        </>
      )}

      {data.loading && <Spinner />}
      {data.error && <p className="text-sm text-red-600">読み込みに失敗しました: {data.error.message}</p>}

      <div className="flex gap-1.5" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={activeTab === t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap ${
              activeTab === t.key ? 'bg-amber-700 text-[#faf9f5]' : 'bg-stone-100 text-stone-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!data.loading && activeTab === 'runs' && <RunsTab stats={view.runs.stats} lines={view.runs.lines} events={events} />}
      {!data.loading && activeTab === 'overview' && (
        <OverviewTab month={month} events={events.filter((e) => e.date.startsWith(month))} stats={view.overview.stats} prevStats={view.overview.prevStats} menus={view.overviewMenus} oneOffTotal={view.oneOff.total} oneOffIncluded={includeOneOff} />
      )}
      {!data.loading && activeTab === 'pnl' && (
        <PnlTab month={month} choice={choice} onChoice={setChoice} pnl={view.pnl} prevPnl={view.prevPnl} food={view.food} prevFood={view.prevFood} series={view.series} gap={view.gap} oneOff={view.oneOff} includeOneOff={includeOneOff} onIncludeOneOff={setIncludeOneOff} onMarkOneOff={(id, on) => void oneOff.set(id, on)} />
      )}
      {!data.loading && activeTab === 'sessions' && <SessionsTab {...view.sessions} />}
      {!data.loading && activeTab === 'menus' && <MenusTab menus={view.menus} />}
      {!data.loading && activeTab === 'ads' && <AdsTab {...view.ads} />}

      <Link
        to="/events"
        className="flex items-center justify-center gap-1.5 py-3 rounded-xl border border-stone-300 text-sm text-stone-600 font-semibold bg-white"
      >
        <CalendarDays className="w-4 h-4" /> イベントの収支を見る
      </Link>

      <Link to="/tax" className="flex items-center justify-center gap-1.5 py-3 rounded-xl border border-stone-300 text-sm text-stone-600 font-semibold bg-white">
        月・年の売上と利益（確定申告用）
      </Link>

      {activeTab === 'pnl' && (
        <Link
          to="/history"
          className="flex items-center justify-center gap-1.5 py-3 rounded-xl border border-stone-300 text-sm text-stone-600 font-semibold bg-white"
        >
          <History className="w-4 h-4" /> 営業履歴を見る・直す
        </Link>
      )}
    </div>
  )
}
