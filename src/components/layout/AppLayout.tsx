import type { ReactNode } from 'react';
import { useState } from 'react';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Header } from './Header.tsx';
import type { NavItemId } from './Sidebar.tsx';
import { Sidebar } from './Sidebar.tsx';

export interface AppLayoutProps {
  readonly activeItem: NavItemId;
  readonly onSelectItem: (item: NavItemId) => void;
  readonly companyName: string;
  readonly reportingPeriod: string;
  readonly statusLabel?: string;
  readonly statusVariant?: BadgeVariant;
  readonly onUploadClick?: () => void;
  readonly children: ReactNode;
}

/** Responsive shell combining the dark navy sidebar, sticky header, and main content area. */
export function AppLayout({
  activeItem,
  onSelectItem,
  companyName,
  reportingPeriod,
  statusLabel,
  statusVariant,
  onUploadClick,
  children,
}: AppLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeItem={activeItem}
        onSelectItem={onSelectItem}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          companyName={companyName}
          reportingPeriod={reportingPeriod}
          statusLabel={statusLabel}
          statusVariant={statusVariant}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onUploadClick={onUploadClick}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
