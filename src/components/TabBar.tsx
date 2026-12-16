import { IconBlocks, IconInfo, IconMap, IconWallet } from './Icons'

export type Tab = 'schedule' | 'map' | 'prep' | 'info'

const TABS: { id: Tab; label: string; Icon: () => React.JSX.Element }[] = [
  { id: 'schedule', label: '일정', Icon: IconBlocks },
  { id: 'map', label: '지도', Icon: IconMap },
  { id: 'prep', label: '준비', Icon: IconWallet },
  { id: 'info', label: '정보', Icon: IconInfo },
]

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="하단 메뉴">
      {TABS.map(({ id, label, Icon }) => (
        <button key={id} className={tab === id ? 'on' : ''} onClick={() => onChange(id)} aria-current={tab === id ? 'page' : undefined}>
          <Icon />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
