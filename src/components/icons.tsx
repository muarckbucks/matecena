const line = {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
  strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
} as const

export const HEART = 'M12 21C5 15.500 2 12 2 8a5.200 5.200 0 0 1 10-2 5.200 5.200 0 0 1 10 2c0 4-3 7.500-10 13z'

export const Heart = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true"><path d={HEART} /></svg>
)
export const TestIcon = () => (
  <svg {...line}><path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M8.500 9l1.200 1.200L12 8M14.500 9.200h1.500M8.500 15l1.200 1.200L12 14M14.500 15.200h1.500" /></svg>
)
export const RankingIcon = () => (
  <svg {...line}><path d="M3 20.500h18M4 20v-6h5v6M9 20V8h6v12M15 20v-8h5v8M12 5V3.500" /></svg>
)
export const ProfileIcon = () => (
  <svg {...line}><circle cx="12" cy="8" r="4" /><path d="M4.500 20.500c.8-4 3.700-6 7.500-6s6.700 2 7.500 6" /></svg>
)
export const LockIcon = () => (
  <svg {...line}><rect x="5" y="11" width="14" height="9.500" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2" /></svg>
)
export const GiftIcon = () => (
  <svg {...line}><path d="M4 12v8.500h16V12M3 8h18v4H3zM12 8v12.500M12 8C9 8 7 6.800 7 5s3.500-2.500 5 3c1.500-5.500 5-4.800 5-3s-2 3-5 3z" /></svg>
)
export const ClueIcon = () => (
  <svg {...line}><circle cx="10.500" cy="10.500" r="6.500" /><path d="M15.500 15.500L21 21M8.700 8.800a1.900 1.900 0 1 1 2.600 1.800c-.6.200-.8.600-.8 1.200M10.500 13.800v.1" /></svg>
)
/** Pasa a valenciano. */
export const Bat = () => (
  <svg viewBox="0 0 48 32" fill="currentColor" aria-hidden="true">
    <path d="M20 5l2 4h4l2-4 1.500 7C34 11 38 8 40 4c4 3 7 9 7 16-3-2-6-2-8 1-2-2-5-2-7 1-2 0-5 2-8 7-3-5-6-7-8-7-2-3-5-3-7-1-2-3-5-3-8-1C1 13 4 7 8 4c2 4 6 7 10.500 8z" />
  </svg>
)
/** Pasa a castellano. */
export const Pig = () => (
  <svg viewBox="0 0 36 32" aria-hidden="true">
    <path fill="currentColor" d="M6 3c3 0 6 1 8 3a16 16 0 0 1 8 0c2-2 5-3 8-3 1 4 0 7-2 10 1 2 2 4 2 6 0 6-5 11-12 11S6 25 6 19c0-2 1-4 2-6C6 10 5 7 6 3z" />
    <g fill="var(--bg)"><circle cx="13" cy="14.500" r="1.500" /><circle cx="23" cy="14.500" r="1.500" /><path d="M18 17c4 0 6 1.800 6 4.200S22 25.500 18 25.500s-6-1.900-6-4.300S14 17 18 17z" /></g>
    <g fill="currentColor"><ellipse cx="15.800" cy="21.200" rx="1.100" ry="1.700" /><ellipse cx="20.200" cy="21.200" rx="1.100" ry="1.700" /></g>
  </svg>
)
