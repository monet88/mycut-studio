import type { ReactNode, SVGProps } from 'react'

type IconProps = Pick<SVGProps<SVGSVGElement>, 'className'>

const CATCUT_MARK_PATH =
  'M 417,610 L 407,610 L 403,624 L 386,641 L 380,656 L 369,668 L 355,675 L 347,691 L 358,702 L 373,711 L 400,720 L 407,719 L 418,695 L 434,673 L 449,658 L 473,641 L 456,624 L 438,615 L 418,610 Z M 232,699 L 212,681 L 199,661 L 192,636 L 192,609 L 201,578 L 220,549 L 251,523 L 287,510 L 274,481 L 266,452 L 263,432 L 263,397 L 267,371 L 276,340 L 290,309 L 311,277 L 298,183 L 297,90 L 302,47 L 308,25 L 315,12 L 332,1 L 347,1 L 370,8 L 400,24 L 432,47 L 482,95 L 506,126 L 527,160 L 568,144 L 630,134 L 665,134 L 706,139 L 763,157 L 797,113 L 842,67 L 895,26 L 928,8 L 950,1 L 970,2 L 984,13 L 992,32 L 997,63 L 998,143 L 993,202 L 979,276 L 993,298 L 1006,326 L 1020,371 L 1026,413 L 1023,460 L 1010,505 L 981,556 L 934,604 L 878,641 L 909,661 L 1117,609 L 1201,592 L 1250,601 L 1261,607 L 1262,613 L 1246,625 L 1184,655 L 864,792 L 1011,857 L 1196,945 L 1261,980 L 1268,985 L 1269,991 L 1259,997 L 1237,1003 L 1198,1006 L 1070,971 L 909,922 L 899,1001 L 918,1030 L 927,1061 L 946,1082 L 953,1105 L 953,1117 L 948,1134 L 928,1152 L 893,1159 L 816,1159 L 794,1157 L 776,1152 L 764,1145 L 752,1131 L 736,1095 L 715,1062 L 573,1063 L 550,1061 L 529,1092 L 522,1118 L 515,1132 L 506,1142 L 490,1152 L 451,1159 L 390,1160 L 351,1156 L 334,1148 L 323,1135 L 319,1125 L 318,1102 L 330,1073 L 287,1075 L 267,1071 L 251,1064 L 233,1052 L 221,1040 L 211,1026 L 200,1001 L 153,986 L 125,972 L 96,953 L 63,924 L 39,895 L 23,869 L 7,829 L 1,796 L 1,757 L 7,726 L 22,693 L 46,664 L 69,647 L 105,633 L 132,634 L 149,641 L 163,653 L 171,668 L 173,684 L 164,707 L 131,736 L 121,754 L 119,786 L 126,814 L 140,840 L 168,871 L 198,892 L 222,903 L 238,906 L 261,873 L 287,850 L 309,836 L 347,819 L 374,811 L 400,807 L 404,798 L 404,788 L 360,780 L 314,762 L 281,739 L 255,708 L 233,699 Z'

function iconClass(className?: string): string {
  return className ? `cd-icon ${className}` : 'cd-icon'
}

function StrokeIcon({
  children,
  className,
  viewBox = '0 0 24 24',
}: IconProps & { children: ReactNode; viewBox?: string }) {
  return (
    <svg
      className={iconClass(className)}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function CatCutMark({ className }: IconProps) {
  return (
    <svg className={iconClass(className)} viewBox="0 0 1271 1161" fill="currentColor" aria-hidden="true">
      <path d={CATCUT_MARK_PATH} fillRule="evenodd" />
    </svg>
  )
}

export function PlusIcon({ className }: IconProps) {
  return (
    <svg
      className={iconClass(className)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.7"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function HomeIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M3.5 10 12 3.2 20.5 10v9.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V10Z" />
      <path d="M12 21v-4.5" />
    </StrokeIcon>
  )
}

export function TextToSpeechIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M4 6h7M4 10h5M4 14h4" />
      <path d="M13 9.5h2.2L19 6v12l-3.8-3.5H13v-5Z" />
    </StrokeIcon>
  )
}

export function VoiceCloneIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M4 10v4M8 7v10M12 4.5v15M16 7v10M20 10v4" />
    </StrokeIcon>
  )
}

export function FootageIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <rect x="3.5" y="5" width="17" height="14.5" rx="2" />
      <path d="m4 9 16-3M8 4.7l2.5 3.8M13 3.8l2.5 3.8" />
    </StrokeIcon>
  )
}

export function SearchIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 4.2 4.2" />
    </StrokeIcon>
  )
}

export function CloseIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </StrokeIcon>
  )
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="m6 9 6 6 6-6" />
    </StrokeIcon>
  )
}

export function CheckIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="m5 12.5 4.3 4.3L19 7" strokeWidth="2.5" />
    </StrokeIcon>
  )
}

export function GridIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <rect x="14" y="14" width="6" height="6" rx="1" />
    </StrokeIcon>
  )
}

export function ListIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4.2 6h.1M4.2 12h.1M4.2 18h.1" strokeWidth="2.6" />
    </StrokeIcon>
  )
}

export function MoreIcon({ className }: IconProps) {
  return (
    <svg className={iconClass(className)} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="19" cy="12" r="1.7" />
    </svg>
  )
}

export function ArrowRightIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </StrokeIcon>
  )
}

export function TrashIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M4.5 7h15M9 7V4.8h6V7M6.5 7l.8 12.2h9.4L17.5 7M10 11v4.5M14 11v4.5" />
    </StrokeIcon>
  )
}

export function SettingsIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M19.8 16.3V7.7a1.8 1.8 0 0 0-.9-1.56l-6-3.44a1.8 1.8 0 0 0-1.8 0l-6 3.44a1.8 1.8 0 0 0-.9 1.56v8.6a1.8 1.8 0 0 0 .9 1.56l6 3.44a1.8 1.8 0 0 0 1.8 0l6-3.44a1.8 1.8 0 0 0 .9-1.56Z" />
      <circle cx="12" cy="12" r="2.4" />
    </StrokeIcon>
  )
}

export function BellIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M18.2 9.8a6.2 6.2 0 0 0-12.4 0c0 5.1-2 6.9-2 6.9h16.4s-2-1.8-2-6.9Z" />
      <path d="M10.2 19.6a2 2 0 0 0 3.6 0" />
    </StrokeIcon>
  )
}

export function CommunityIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M16 20.5v-2.1a3.6 3.6 0 0 0-3.6-3.6H7.6A3.6 3.6 0 0 0 4 18.4v2.1" />
      <circle cx="10" cy="7.2" r="3.6" />
      <path d="M20.2 20.5v-2.1a3.6 3.6 0 0 0-2.6-3.46M15.3 3.7a3.6 3.6 0 0 1 0 7" />
    </StrokeIcon>
  )
}

export function FeedbackIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M4.6 3.6h14.8a2 2 0 0 1 2 2v10.2a2 2 0 0 1-2 2h-4.8L12 20.6l-2.6-2.8H4.6a2 2 0 0 1-2-2V5.6a2 2 0 0 1 2-2Z" />
      <path d="M12 7.4v3.8" />
      <circle cx="12" cy="14.1" r="0.95" fill="currentColor" stroke="none" />
    </StrokeIcon>
  )
}

export function MinusIcon({ className }: IconProps) {
  return (
    <svg className={iconClass(className)} viewBox="0 0 12 12" aria-hidden="true">
      <rect x="1.5" y="5.3" width="9" height="1.4" rx="0.7" fill="currentColor" />
    </svg>
  )
}

export function SquareIcon({ className }: IconProps) {
  return (
    <svg className={iconClass(className)} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="8" height="8" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

export function SunIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <circle cx="12" cy="12" r="3.8" />
      <path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5l1.5 1.5M17 17l1.5 1.5M18.5 5.5 17 7M7 17l-1.5 1.5" />
    </StrokeIcon>
  )
}

export function MoonIcon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M20.2 14.2A8.4 8.4 0 0 1 9.8 3.8a8.5 8.5 0 1 0 10.4 10.4Z" />
    </StrokeIcon>
  )
}
