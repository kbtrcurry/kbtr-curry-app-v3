import type { GuestBadge } from '../lib/guests'

/** 特典なしの帯(フリーのお客さん・早期取り置き特典が付いていない取り置き)。調理場のカードの上に、横いっぱいに大きく出す */
export function NoBonusBanner({ small }: { small?: boolean }) {
  return (
    <p
      className={`rounded-lg text-center font-extrabold tracking-wide ${small ? 'text-lg py-1 mt-1' : 'text-3xl py-2 mb-2'}`}
      style={{ background: '#1d4ed8', color: '#ffffff', boxShadow: 'inset 0 0 0 2px #ffffff' }}
    >
      特典なし
    </p>
  )
}


// 「新」または「◯回目」(リピート)の小さなラベル。調理場・レジの伝票に出す
export function GuestChip({ g, big }: { g: GuestBadge | null; big?: boolean }) {
  if (!g) return null
  const size = big ? 'text-sm px-2 py-0.5' : 'text-[11px] px-1.5 py-[1px]'
  return g.isNew ? (
    <span className={`inline-flex items-center rounded font-bold bg-sky-200 border border-sky-500 text-sky-950 whitespace-nowrap ${size}`}>新</span>
  ) : (
    <span className={`inline-flex items-center rounded font-bold bg-amber-100 text-amber-900 border border-amber-400 whitespace-nowrap ${size}`}>{g.nth}回目</span>
  )
}
