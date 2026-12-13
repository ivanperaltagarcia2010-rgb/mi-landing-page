import type { SVGProps } from 'react';

// Minimal 1.5px-stroke icon set, drawn for this app.
type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const IconHome = (p: P) => <Svg {...p}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></Svg>;
export const IconPlay = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="m10.2 8.8 5 3.2-5 3.2z" /></Svg>;
export const IconList = (p: P) => <Svg {...p}><path d="M8 6.5h12M8 12h12M8 17.5h12" /><circle cx="4.2" cy="6.5" r=".6" /><circle cx="4.2" cy="12" r=".6" /><circle cx="4.2" cy="17.5" r=".6" /></Svg>;
export const IconChart = (p: P) => <Svg {...p}><path d="M4 19.5h16" /><path d="M6.5 16v-4M11 16V7.5M15.5 16v-6M20 16V4.5" /></Svg>;
export const IconCoach = (p: P) => <Svg {...p}><path d="M12 3.5c2.5 2.2 2.5 5.3 0 7.5-2.5-2.2-2.5-5.3 0-7.5Z" /><path d="M5 20.5c.8-4.2 3.6-6.5 7-6.5s6.2 2.3 7 6.5" /></Svg>;
export const IconCalendar = (p: P) => <Svg {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /></Svg>;
export const IconUser = (p: P) => <Svg {...p}><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20.5c1-3.8 4-5.8 7.5-5.8s6.5 2 7.5 5.8" /></Svg>;
export const IconMoon = (p: P) => <Svg {...p}><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" /></Svg>;
export const IconLeaf = (p: P) => <Svg {...p}><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z" /><path d="M5 19 13 11" /></Svg>;
export const IconTarget = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r=".8" /></Svg>;
export const IconPlus = (p: P) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const IconX = (p: P) => <Svg {...p}><path d="m6 6 12 12M18 6 6 18" /></Svg>;
export const IconCheck = (p: P) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
export const IconPause = (p: P) => <Svg {...p}><path d="M9 6v12M15 6v12" /></Svg>;
export const IconStop = (p: P) => <Svg {...p}><rect x="6.5" y="6.5" width="11" height="11" rx="2" /></Svg>;
export const IconEdit = (p: P) => <Svg {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></Svg>;
export const IconTrash = (p: P) => <Svg {...p}><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></Svg>;
export const IconChevronLeft = (p: P) => <Svg {...p}><path d="m14.5 5.5-6.5 6.5 6.5 6.5" /></Svg>;
export const IconChevronRight = (p: P) => <Svg {...p}><path d="m9.5 5.5 6.5 6.5-6.5 6.5" /></Svg>;
export const IconDots = (p: P) => <Svg {...p}><circle cx="5.5" cy="12" r=".9" /><circle cx="12" cy="12" r=".9" /><circle cx="18.5" cy="12" r=".9" /></Svg>;
export const IconUpload = (p: P) => <Svg {...p}><path d="M12 15V4.5M7.5 9 12 4.5 16.5 9M4.5 15v4.5h15V15" /></Svg>;
export const IconDownload = (p: P) => <Svg {...p}><path d="M12 4.5V15M7.5 10.5 12 15l4.5-4.5M4.5 15v4.5h15V15" /></Svg>;
export const IconPin = (p: P) => <Svg {...p}><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></Svg>;
export const IconMountain = (p: P) => <Svg {...p}><path d="m2.5 19.5 6.5-11 4 6.5 2.5-3.5 6 8z" /></Svg>;
export const IconClock = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>;
export const IconRoute = (p: P) => <Svg {...p}><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16" /></Svg>;
export const IconSpark = (p: P) => <Svg {...p}><path d="M12 3.5 13.8 10l6.7 2-6.7 2L12 20.5 10.2 14l-6.7-2 6.7-2z" /></Svg>;
export const IconHeart = (p: P) => <Svg {...p}><path d="M12 19.5s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10Z" /></Svg>;
export const IconAlert = (p: P) => <Svg {...p}><path d="M12 4 21 19.5H3z" /><path d="M12 10v4.5M12 17.2v.1" /></Svg>;
export const IconInfo = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.8v.1" /></Svg>;
export const IconSettings = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" /></Svg>;
export const IconFlame = (p: P) => <Svg {...p}><path d="M12 20.5a6 6 0 0 0 6-6c0-4-3.5-6-4-10-2.5 2-3.5 4.5-3.5 6.5-1-1-1.5-2-1.5-3-2 1.5-3 4-3 6.5a6 6 0 0 0 6 6Z" /></Svg>;
export const IconAward = (p: P) => <Svg {...p}><circle cx="12" cy="9" r="5.5" /><path d="m8.5 13.3-1.5 7.2 5-2.5 5 2.5-1.5-7.2" /></Svg>;
export const IconLock = (p: P) => <Svg {...p}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></Svg>;
export const IconRefresh = (p: P) => <Svg {...p}><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9" /><path d="M19.5 4.5V9H15" /></Svg>;
export const IconLocate = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /></Svg>;
export const IconWalk = (p: P) => <Svg {...p}><circle cx="13" cy="4.5" r="1.7" /><path d="m10 21 2-6.5 2.5 2.5V21M9 11.5l2-3.5h3l2 4 2.5 1M11 8l-3 2.5-.5 3" /></Svg>;
export const IconRun = (p: P) => <Svg {...p}><circle cx="15" cy="4.5" r="1.7" /><path d="m6 20.5 3.5-4.5 2.5 1.5 1.5-4.5-3-2-2.5 2.5M11 11l2.5-3.5 3 2.5 3 .5M13.5 13l3 3-1 4.5" /></Svg>;
