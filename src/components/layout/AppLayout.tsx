import type { ReactNode } from 'react';
import { useState } from 'react';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Header } from './Header.tsx';
import type { NavItemId } from './navigation.ts';
import { Sidebar } from './Sidebar.tsx';

export interface AppLayoutProps {
  readonly activeItem: NavItemId;
  readonly onSelectItem: (item: NavItemId) => void;
  readonly companyName: string;
  readonly reportingPeriod: string;
  readonly statusLabel?: string;
  readonly statusVariant?: BadgeVariant;
  readonly sourceMode?: 'sample' | 'uploaded';
  readonly uploadedFileName?: string;
  readonly onUploadClick?: () => void;
  readonly children: ReactNode;
}

/** Responsive shell combining skip link, dark navy sidebar, sticky header, and main content. */
export function AppLayout({
  activeItem,
  onSelectItem,
  companyName,
  reportingPeriod,
  statusLabel,
  statusVariant,
  sourceMode,
  uploadedFileName,
  onUploadClick,
  children,
}: AppLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-blue-600"
      >
        Skip to main content
      </a>

      <Sidebar
        activeItem={activeItem}
        onSelectItem={onSelectItem}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        sourceMode={sourceMode}
        uploadedFileName={uploadedFileName}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          companyName={companyName}
          reportingPeriod={reportingPeriod}
          statusLabel={statusLabel}
          statusVariant={statusVariant}
          sourceMode={sourceMode}
          uploadedFileName={uploadedFileName}
          mobileMenuOpen={mobileOpen}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onUploadClick={onUploadClick}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
