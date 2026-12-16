const base = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
}

export const IconBlocks = () => (
  <svg {...base}><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="11" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="17" width="7" height="3" rx="1.5" /></svg>
)
export const IconMap = () => (
  <svg {...base}><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></svg>
)
export const IconWallet = () => (
  <svg {...base}><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M16 15h2" /></svg>
)
export const IconInfo = () => (
  <svg {...base}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>
)
export const IconPin = ({ size = 16 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
)
export const IconNav = ({ size = 16 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><path d="M3 11l18-8-8 18-2-8-8-2z" /></svg>
)
export const IconTarget = () => (
  <svg {...base} width={20} height={20}><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
)
export const IconClose = () => (
  <svg {...base} width={20} height={20}><path d="M6 6l12 12M18 6L6 18" /></svg>
)
export const IconFlag = ({ size = 14 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
)
