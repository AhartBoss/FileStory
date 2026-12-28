import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Clock3,
  FileSearch,
  FileText,
  LayoutDashboard,
  ShieldAlert,
  X,
} from 'lucide-react';

export type NavItemId =
  | 'overview'
  | 'financial-performance'
  | 'company-timeline'
  | 'data-quality'
  | 'filing-explorer';

export interface NavItem {
  readonly id: NavItemId;
  readonly label: string;
  readonly icon: LucideIcon;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  {
    id: 'financial-performance',
    label: 'Financial Performance',
    icon: BarChart3,
  },
  { id: 'company-timeline', label: 'Company Timeline', icon: Clock3 },
  { id: 'data-quality', label: 'Data Quality', icon: ShieldAlert },
  { id: 'filing-explorer', label: 'Filing Explorer', icon: FileSearch },
];

export interface SidebarProps {
  readonly activeItem: NavItemId;
  readonly onSelectItem: (item: NavItemId) => void;
  readonly mobileOpen: boolean;
  readonly onCloseMobile: () => void;
}

/** Dark navy primary navigation sidebar with responsive mobile drawer support. */
export function Sidebar({
  activeItem,
  onSelectItem,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: NavItemId) => {
    onSelectItem(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-slate-900 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Primary navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">
                FileStory
              </p>
              <p className="text-[11px] leading-tight text-slate-400">
                Financial Intelligence
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = id === activeItem;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-5 py-4">
          <p className="text-xs font-medium text-slate-300">Sample Data Mode</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
            Deterministic analysis from bundled sample filings. Upload coming later.
          </p>
        </div>
      </aside>
    </>
  );
}
