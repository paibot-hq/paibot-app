// Icons for the app list. The list itself (routes, categories, status) is
// plain data in app-catalog.ts so Node scripts can read it too;
// src/components/apps.tsx only renders from `apps` below. To add an app, add
// it to APP_CATALOG and give it an icon in APP_ICONS (TypeScript requires
// one per slug), plus its messages. See CLAUDE.md's "Adding a tool".
import type { ComponentType, SVGProps } from "react";
import { APP_CATALOG, type AppData, type AppSlug } from "./app-catalog";

export { APP_TAGS, type AppTag } from "./app-catalog";

// use-intl types `t()` against ja.json's literal key paths (see
// src/i18n/types.d.ts), but tag and app keys are only known at runtime
// — cast `t` to
// this once at each call site instead of losing type-checking everywhere.
export type DynamicT = (key: string, values?: Record<string, string | number>) => string;

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
export type AppEntry = AppData & { icon: Icon };

function LlmMemoryIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="7" width="18" height="10" rx="1.5" />
      <path d="M7 17v3M12 17v3M17 17v3M7 11v2M12 11v2M17 11v2" />
    </svg>
  );
}

function BrowserAiIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="4" width="18" height="14" rx="2" />
      <path d="M3 8h18M8 13h.01M12 13h.01M16 13h.01M9 18l-1 3M15 18l1 3" />
    </svg>
  );
}

function CidrIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="9" y="3" width="6" height="5" rx="1" />
      <rect x="3" y="16" width="6" height="5" rx="1" />
      <rect x="15" y="16" width="6" height="5" rx="1" />
      <path d="M12 8v4M6 16v-4h12v4" />
    </svg>
  );
}

function IpIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M8 15.5a6 6 0 0 1 8 0" />
      <path d="M4.5 12a11 11 0 0 1 15 0" />
      <path d="M12 19h.01" />
    </svg>
  );
}

function DomainIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18" />
    </svg>
  );
}

function PulseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M3 12h4l2-5 4 10 2-5h6" />
    </svg>
  );
}

function BallsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="9" cy="10" r="2.6" />
      <circle cx="15.5" cy="14.5" r="1.9" />
      <circle cx="15" cy="8" r="1.2" />
    </svg>
  );
}

function KaleidoscopeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6L6 18" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function GlitchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="4.5" width="18" height="14" rx="2" />
      <path d="M3 9h7M13 9h8M3 13.5h4M10 13.5h11M8 21h8" />
    </svg>
  );
}

function NoiseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M3.5 14c2.5-3 4-3 6 0s3.5 3 5.5 0 3.5-3 5.5 0" />
      <path d="M7 7.5h.01M11 6.5h.01M15.5 8h.01M18 6h.01" />
    </svg>
  );
}

function RandomVideoIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="5" width="18" height="13" rx="3" />
      <path d="M10 9v5l4.5-2.5z" />
      <path d="M7 21h10" />
    </svg>
  );
}

function IqTestIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
      <circle cx="6" cy="6" r="1" />
      <path d="M11 11h2v2h-2z" />
    </svg>
  );
}


function PersonalityIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c.8-3.6 3.8-6 7.5-6s6.7 2.4 7.5 6" />
      <path d="M17 4.5l1.5-1.5M19.5 7.5h2" />
    </svg>
  );
}


function GoldfishIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M5 7.5h14M6.2 7.5a8 8 0 1 0 11.6 0" />
      <path d="M8.5 14c1.6-1.8 3.8-1.8 5.4 0-1.6 1.8-3.8 1.8-5.4 0zM13.9 14l2-1.4v2.8z" />
    </svg>
  );
}

// A scoop's ring and handle over a small fish.
function GoldfishEscapeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="9" cy="8" r="5" />
      <path d="M12.5 4.5L17 1M7.5 18c1.4-1.6 3.4-1.6 4.8 0-1.4 1.6-3.4 1.6-4.8 0zM12.3 18l1.8-1.3v2.6z" />
    </svg>
  );
}

// A cat's head with its whiskers.
function CatWalkIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M5 11V4l4.2 3.1a10 10 0 0 1 5.6 0L19 4v7a7 7 0 0 1-14 0z" />
      <path d="M9.4 11.2v.9M14.6 11.2v.9M11.2 14.4h1.6L12 15.3zM2 12.6l3 .5M2.4 16l3-.8M22 12.6l-3 .5M21.6 16l-3-.8" />
    </svg>
  );
}

function CodeDrawIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M7 5L3 9l4 4M11 5l4 4-4 4" />
      <path d="M13 20l3.5-6 3.5 6z" />
    </svg>
  );
}

function TypingIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
    </svg>
  );
}

function NumberMergeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="8" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
      <rect x="13" y="13" width="8" height="8" rx="2" />
      <path d="M7 7h.01M17 7h.01M7 17h.01M16 17h2" />
    </svg>
  );
}

function HeartRateIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
      <path d="M3 12h4l1.5-3 3 6 1.5-3H21" />
    </svg>
  );
}

function LifeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="4" y="4" width="4" height="4" />
      <rect x="10" y="10" width="4" height="4" />
      <rect x="16" y="4" width="4" height="4" />
      <rect x="4" y="16" width="4" height="4" />
      <rect x="16" y="16" width="4" height="4" />
    </svg>
  );
}

function PendulumIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 3v6" />
      <circle cx="12" cy="11" r="2" />
      <path d="M12 13l5 6" />
      <circle cx="17.5" cy="20" r="2" />
    </svg>
  );
}

function FourierIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="9" cy="12" r="6" />
      <circle cx="17.5" cy="7" r="2.5" />
      <path d="M9 12l8.5-5" />
    </svg>
  );
}

function SeriesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M18 5H7l6 7-6 7h11" />
    </svg>
  );
}

function StocksIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M4 4v16h16" />
      <path d="M7 15l4-5 3 3 5-7" />
    </svg>
  );
}

function QuakeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M3 12h4l2-6 3 12 2-8 2 4h5" />
    </svg>
  );
}

function WarningsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 3l10 18H2L12 3z" />
      <path d="M12 10v5M12 18v.5" />
    </svg>
  );
}

function ApproxIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M3 18C7 18 8 6 12 6s5 12 9 12" />
      <path d="M3 12h18" strokeDasharray="2 2" />
    </svg>
  );
}

function CollectorIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" strokeDasharray="2 2" />
      <path d="M5 6.5l1.5 1.5L9 5M16 6.5l1.5 1.5L20 5M5 17.5l1.5 1.5L9 16" />
    </svg>
  );
}

function GovFaqIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M4 5h16v11H9l-4 3v-3H4z" />
      <path d="M10.5 8.5a1.7 1.7 0 113 .8c-.6.6-1.5.9-1.5 1.8M12 13.2v.1" />
    </svg>
  );
}

function MetadataIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M3 17l5-4 4 3 3-2 6 4" />
    </svg>
  );
}

function GrapherIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M3.5 20.5h17M3.5 3.5v17" />
      <path d="M5.5 17c3-9 5-9 7-4s4 5 6-6" />
    </svg>
  );
}

function TransformerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="4.5" y="9.5" width="15" height="5.5" rx="1.8" />
      <path d="M7.5 20.5V15M12 20.5V15M16.5 20.5V15" />
      <path d="M12 9.5v-5M9.8 6.7 12 4.5l2.2 2.2" />
    </svg>
  );
}

function PolyhedraIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 2.5l8.5 5v9L12 21.5l-8.5-5v-9z" />
      <path d="M12 21.5v-9M12 12.5l8.5-5M12 12.5l-8.5-5" />
    </svg>
  );
}

function TaxIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M6 18L18 6" />
      <circle cx="7.5" cy="7.5" r="2" />
      <circle cx="16.5" cy="16.5" r="2" />
    </svg>
  );
}

function SplitIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4v16M4 12h16" />
    </svg>
  );
}

function UnitConverterIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M4 9h13M13 5l4 4-4 4" />
      <path d="M20 15H7M11 11l-4 4 4 4" />
    </svg>
  );
}

function DateCalcIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8 3v4M16 3v4M12 13v4M10 15h4" />
    </svg>
  );
}

function StringsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M3 17L17 3l4 4L7 21z" />
      <path d="M7 13l4 4M10 10l4 4M13 7l4 4" />
      <circle cx="5.5" cy="18.5" r="1" />
    </svg>
  );
}

function MetronomeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M9 3h6l3.5 18h-13L9 3z" />
      <path d="M12 17.5L15.5 6.5" />
      <circle cx="14.2" cy="10.2" r="1.2" />
    </svg>
  );
}

function PomodoroIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="13.5" r="7" />
      <path d="M12 6.5C12 4.5 13.5 3.5 15 3.5M9 5.5c1 .5 2 1 3 1s2-.5 3-1" />
      <path d="M12 10v4l2.5 1.5" />
    </svg>
  );
}

function RouletteIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 13V5M12 13l6 4M12 13l-6 4" />
      <path d="M12 2.5l-1.6 2h3.2z" />
    </svg>
  );
}

function FireworksIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 21v-6" />
      <path d="M12 12V4M12 12L6.5 6.5M12 12l5.5-5.5M12 12H5M12 12h7" />
      <circle cx="12" cy="12" r="1" />
    </svg>
  );
}

function PinballIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="7" r="2.5" />
      <path d="M4 18l5 2M20 18l-5 2" />
      <circle cx="12" cy="14" r="1.2" />
    </svg>
  );
}

function CardIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M6.5 10h6M6.5 13h4M15 12.5h3v3h-3z" />
    </svg>
  );
}

function ResignationIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="4.5" y="3" width="15" height="18" rx="2" />
      <path d="M15.5 6.5v11M12 7.5v9M8.5 8.5v5" />
    </svg>
  );
}

function WcIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  );
}

function QuizIcon(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4M12 17h.01" />
  </svg>;
}

function ArithIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8" />
      <path d="M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" />
    </svg>
  );
}

function BreachesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
      <path d="M12 8v5M12 16v.1" />
    </svg>
  );
}

function PuchiIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="8" cy="8" r="4.5" />
      <circle cx="16.5" cy="9.5" r="3.5" />
      <circle cx="11" cy="17" r="4" />
      <path d="M6 6.2a2.4 2.4 0 011.6-1M15.2 8a1.6 1.6 0 011-.6M9.4 15.2a2 2 0 011.2-.8" />
    </svg>
  );
}

function CircleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M19.5 9.5A8 8 0 1 0 20 12.6" />
      <path d="M18 7.2l1.6 2.4 2.2-1.6" />
    </svg>
  );
}

function CraneGameIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M3 3h18M12 3v5" />
      <path d="M12 8l-3.5 3.5L9.5 15M12 8l3.5 3.5L14.5 15" />
      <circle cx="7" cy="19" r="2.5" />
      <circle cx="12.5" cy="19.5" r="2" />
      <circle cx="17.5" cy="18.5" r="3" />
    </svg>
  );
}

function FruitMergeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M3.5 7v12.5A1.5 1.5 0 005 21h14a1.5 1.5 0 001.5-1.5V7" />
      <circle cx="8.5" cy="16" r="3.5" />
      <circle cx="16" cy="17" r="2.5" />
      <circle cx="14.5" cy="10.5" r="2" />
      <path d="M14.5 8.5c.2-1.2.9-2 2-2.5" />
    </svg>
  );
}

function KomaIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 3v3M5 9h14M6 9c0 5 3 9 6 12 3-3 6-7 6-12" />
      <path d="M8.5 13h7" />
    </svg>
  );
}

function BirthdayFortuneIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M12 3.5l1.6 4.4 4.4 1.6-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6z" />
      <path d="M18 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM6 15l.6 1.6 1.6.6-1.6.6L6 19.4l-.6-1.6-1.6-.6 1.6-.6z" />
    </svg>
  );
}

function OmikujiIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M8 9h8l-1 11H9z" />
      <path d="M10 9V6M12.5 9V4M15 9V6.5" />
      <path d="M9.4 14h5.2" />
    </svg>
  );
}

function AgeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 9h16M8 3v4M16 3v4" />
    </svg>
  );
}

function CalendarIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 9h16M8 3v4M16 3v4M8 13h3v3H8z" />
    </svg>
  );
}

function MosaicIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
      <rect x="9" y="9" width="6" height="6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function PasswordIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function Base64Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M4 7h13l-3-3" />
      <path d="M20 17H7l3 3" />
    </svg>
  );
}

// The code runner: a terminal's prompt; SQL: a database.
function CodeRunnerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
      <path d="M6.5 9.5l3 2.5-3 2.5M12 15h5" />
    </svg>
  );
}

function SqlIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" />
      <path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5" />
    </svg>
  );
}

function JsonIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M8 3c-2 0-3 1-3 3v3c0 1-.5 2-2 2 1.5 0 2 1 2 2v3c0 2 1 3 3 3" />
      <path d="M16 3c2 0 3 1 3 3v3c0 1 .5 2 2 2-1.5 0-2 1-2 2v3c0 2-1 3-3 3" />
    </svg>
  );
}

function UrlencodeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="7" cy="7" r="2.2" />
      <circle cx="17" cy="17" r="2.2" />
      <path d="M17 7 7 17" />
    </svg>
  );
}

function DiceIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" />
    </svg>
  );
}

function ReactionIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M13 3 4 14h6l-1 7 9-11h-6l1-7Z" />
    </svg>
  );
}

function TimingIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l3 2" />
      <path d="M9 3h6" />
    </svg>
  );
}

function StopwatchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="12" cy="14" r="8" />
      <path d="M12 14V9" />
      <path d="M9 3h6" />
      <path d="M19 7l1.4-1.4" />
    </svg>
  );
}

function MathIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M4 20 20 20" />
      <path d="M4 20 4 4" />
      <path d="M5 18 Q12 5 19 18" />
    </svg>
  );
}

function ColorTrickIcon(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" {...props}><circle cx="9" cy="9" r="5" /><circle cx="15" cy="9" r="5" /><circle cx="12" cy="15" r="5" /></svg>;
}

function BackpropIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M6.5 12 15 6.5 M6.5 12 15 17.5 M15 6.5 19.5 12 M15 17.5 19.5 12" />
      <circle cx="4.5" cy="12" r="2.5" />
      <circle cx="15" cy="6.5" r="2.5" />
      <circle cx="15" cy="17.5" r="2.5" />
      <circle cx="21" cy="12" r="2" />
    </svg>
  );
}

function AiDsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M4 20h16 M7 20v-5 M11 20v-9 M15 20v-6 M19 20V7" />
      <circle cx="7" cy="9" r="1.5" />
      <circle cx="12" cy="5" r="1.5" />
      <circle cx="17" cy="8" r="1.5" />
      <path d="M8.2 8.1 10.8 5.9 M13.3 5.8 15.8 7.3" />
    </svg>
  );
}

function AttentionIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <circle cx="5" cy="5" r="2" />
      <circle cx="5" cy="12" r="2" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="12" r="2.5" />
      <path d="M7 5.8 16.6 11M7 12h9.5M7 18.2 16.6 13" />
    </svg>
  );
}

function RainSoundsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path d="M6.5 15a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 16.8 6.5a3.5 3.5 0 0 1 .7 6.93" />
      <path d="M8 17.5v3M12 18.5v3M16 17.5v3" />
    </svg>
  );
}

const APP_ICONS: Record<AppSlug, Icon> = {
  "color-trick": ColorTrickIcon,
  "gradient-descent": GrapherIcon,
  backprop: BackpropIcon,
  transformer: TransformerIcon,
  attention: AttentionIcon,
  math: MathIcon, "ai-ds": AiDsIcon, quiz: QuizIcon, arith: ArithIcon,
  linux: CodeRunnerIcon, json: JsonIcon, base64: Base64Icon, urlencode: UrlencodeIcon, "llm-memory": LlmMemoryIcon, "code-runner": CodeRunnerIcon, sql: SqlIcon, "browser-ai": BrowserAiIcon,
  wc: WcIcon, password: PasswordIcon, "mosaic": MosaicIcon, stopwatch: StopwatchIcon, "business-card": CardIcon, resignation: ResignationIcon,
  ip: IpIcon, domain: DomainIcon, cidr: CidrIcon, "site-check": PulseIcon,
  dice: DiceIcon, reaction: ReactionIcon, "iq-test": IqTestIcon, personality: PersonalityIcon, timing: TimingIcon, pinball: PinballIcon, koma: KomaIcon, polyhedra: PolyhedraIcon, grapher: GrapherIcon, "metadata": MetadataIcon, govfaq: GovFaqIcon, "approx": ApproxIcon, collector: CollectorIcon, "warnings": WarningsIcon, "quake": QuakeIcon, "stocks": StocksIcon, "series": SeriesIcon, "fourier": FourierIcon, "pendulum": PendulumIcon, "life": LifeIcon, balls: BallsIcon, kaleidoscope: KaleidoscopeIcon, glitch: GlitchIcon, "random-video": RandomVideoIcon, noise: NoiseIcon, fireworks: FireworksIcon, puchi: PuchiIcon, circle: CircleIcon, "crane-game": CraneGameIcon, "fruit-merge": FruitMergeIcon, goldfish: GoldfishIcon, "goldfish-escape": GoldfishEscapeIcon, "cat-walk": CatWalkIcon, "code-draw": CodeDrawIcon, typing: TypingIcon, "number-merge": NumberMergeIcon,
  tax: TaxIcon, split: SplitIcon, "unit-converter": UnitConverterIcon, "date-calc": DateCalcIcon, pomodoro: PomodoroIcon, roulette: RouletteIcon, strings: StringsIcon,
  calendar: CalendarIcon, "life-calendar": AgeIcon, clock: TimingIcon, "heart-rate": HeartRateIcon, diary: WcIcon, age: AgeIcon, breaches: BreachesIcon, omikuji: OmikujiIcon, "birthday-fortune": BirthdayFortuneIcon, metronome: MetronomeIcon, "rain-sounds": RainSoundsIcon,
};

export const apps: AppEntry[] = APP_CATALOG.map(app => ({ ...app, icon: APP_ICONS[app.slug] }));
