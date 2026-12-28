import { useMemo, useState } from 'react';
import { DashboardPage } from './components/dashboard/DashboardPage.tsx';
import { AppLayout } from './components/layout/AppLayout.tsx';
import type { NavItemId } from './components/layout/Sidebar.tsx';
import { loadSampleDashboardData } from './data/dashboardData.ts';

function App() {
  const [activeSection, setActiveSection] = useState<NavItemId>('overview');
  const dashboardResult = useMemo(() => loadSampleDashboardData(), []);

  const companyName = dashboardResult.ok
    ? dashboardResult.data.normalized.company
    : 'Dataset Load Error';
  const reportingPeriod = dashboardResult.ok
    ? (dashboardResult.data.story.periodRange ?? 'Reporting period unavailable')
    : 'Validation failed';
  const statusLabel = dashboardResult.ok ? 'Sample Dataset' : 'Error';
  const statusVariant = dashboardResult.ok ? 'primary' : 'negative';

  return (
    <AppLayout
      activeItem={activeSection}
      onSelectItem={setActiveSection}
      companyName={companyName}
      reportingPeriod={reportingPeriod}
      statusLabel={statusLabel}
      statusVariant={statusVariant}
    >
      <DashboardPage
        activeSection={activeSection}
        dashboardResult={dashboardResult}
      />
    </AppLayout>
  );
}

export default App;
