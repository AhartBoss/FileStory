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
import { useRef } from 'react';
import { useModalFocusTrap } from '../ui/useModalFocusTrap.ts';
import type { NavItemId } from './navigation.ts';
import { NAV_ITEM_CONFIGS } from './navigation.ts';

const NAV_ICONS: Record<NavItemId, LucideIcon> = {
  overview: LayoutDashboard,
  'financial-performance': BarChart3,
  'company-timeline': Clock3,
  'data-quality': ShieldAlert,
  'filing-explorer': FileSearch,
};

export interface SidebarProps {
  readonly activeItem: NavItemId;
  readonly onSelectItem: (item: NavItemId) => void;
  readonly mobileOpen: boolean;
  readonly onCloseMobile: () => void;
  readonly sourceMode?: 'sample' | 'uploaded';
  readonly uploadedFileName?: string;
}

/** Dark navy primary navigation sidebar with accessible mobile drawer focus management. */
export function Sidebar({
  activeItem,
  onSelectItem,
  mobileOpen,
  onCloseMobile,
  sourceMode = 'sample',
  uploadedFileName,
}: SidebarProps) {
  const sidebarRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useModalFocusTrap({
    open: mobileOpen,
    containerRef: sidebarRef,
    initialFocusRef: closeButtonRef,
    onEscape: onCloseMobile,
  });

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
        ref={sidebarRef}
        id="primary-navigation-drawer"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 max-w-[85vw] shrink-0 flex-col bg-slate-900 text-slate-100 transition-transform duration-200 motion-reduce:transition-none lg:visible lg:static lg:max-w-none lg:translate-x-0 ${
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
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
              <p className="text-[11px] leading-tight text-slate-300">
                Financial Intelligence
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Dashboard sections">
          {NAV_ITEM_CONFIGS.map(({ id, label }) => {
            const Icon = NAV_ICONS[id];
            const isActive = id === activeItem;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white'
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
          <p className="text-xs font-medium text-slate-200">
            {sourceMode === 'uploaded' ? 'Uploaded File Mode' : 'Sample Data Mode'}
          </p>
          <p
            className="mt-0.5 truncate text-[11px] leading-relaxed text-slate-300"
            title={uploadedFileName}
          >
            {sourceMode === 'uploaded' && uploadedFileName
              ? `Local file: ${uploadedFileName}`
              : 'Processed locally in your browser.'}
          </p>
        </div>
      </aside>
    </>
  );
}
