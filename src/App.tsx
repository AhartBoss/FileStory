import { useCallback, useMemo, useRef, useState } from 'react';
import { DashboardPage } from './components/dashboard/DashboardPage.tsx';
import { DatasetStatusBanner } from './components/dashboard/DatasetStatusBanner.tsx';
import { UploadFilingsModal } from './components/dashboard/UploadFilingsModal.tsx';
import { AppLayout } from './components/layout/AppLayout.tsx';
import type { NavItemId } from './components/layout/navigation.ts';
import { loadSampleDashboardData } from './data/dashboardData.ts';
import {
  applyUploadResult,
  beginFileUpload,
  clearUploadError,
  createInitialDashboardState,
  dismissSuccessBanner,
  markProcessingUpload,
  processUploadedFile,
  resetToSampleDataset,
} from './data/uploadParser.ts';
import { getPreferredScrollBehavior } from './utils/focusTrap.ts';

function App() {
  const [activeSection, setActiveSection] = useState<NavItemId>('overview');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [datasetRevision, setDatasetRevision] = useState(0);
  const sampleResult = useMemo(() => loadSampleDashboardData(), []);
  const [session, setSession] = useState(() => createInitialDashboardState(sampleResult));
  const uploadRequestRef = useRef(0);

  const handleSelectSection = useCallback((section: NavItemId) => {
    setActiveSection(section);

    if (typeof window !== 'undefined') {
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      window.scrollTo({ top: 0, behavior: getPreferredScrollBehavior(reducedMotion) });
    }

    // Move keyboard focus safely to main region after section switch.
    window.setTimeout(() => {
      const main = document.getElementById('main-content');
      if (main instanceof HTMLElement) {
        main.focus({ preventScroll: true });
      }
    }, 0);
  }, []);

  const openUploadModal = useCallback(() => {
    setSession((prev) => clearUploadError(prev));
    setIsUploadModalOpen(true);
  }, []);

  const closeUploadModal = useCallback(() => {
    setIsUploadModalOpen(false);
  }, []);

  const handleFileSelected = useCallback(async (file: File) => {
    const requestId = uploadRequestRef.current + 1;
    uploadRequestRef.current = requestId;

    setSession((prev) => beginFileUpload(prev, file.name));

    // Yield to paint the loading state before synchronous JSON parsing and pipeline execution.
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 0);
    });

    if (uploadRequestRef.current !== requestId) {
      return;
    }

    setSession((prev) => markProcessingUpload(prev));
    const result = await processUploadedFile(file);

    if (uploadRequestRef.current !== requestId) {
      return;
    }

    setSession((prev) => applyUploadResult(prev, result));
    if (result.ok) {
      setDatasetRevision((prev) => prev + 1);
      setIsUploadModalOpen(false);
    }
  }, []);

  const handleResetToSample = useCallback(() => {
    uploadRequestRef.current += 1;
    setSession(resetToSampleDataset(sampleResult));
    setDatasetRevision((prev) => prev + 1);
    setIsUploadModalOpen(false);
  }, [sampleResult]);

  const handleDismissSuccess = useCallback(() => {
    setSession((prev) => dismissSuccessBanner(prev));
  }, []);

  const { activeResult, activeSource } = session;

  const companyName = activeResult.ok
    ? activeResult.data.normalized.company.trim()
    : 'Dataset Load Error';
  const reportingPeriod = activeResult.ok
    ? (activeResult.data.story.periodRange ?? 'Reporting period unavailable')
    : 'Validation failed';
  const statusLabel = !activeResult.ok
    ? 'Error'
    : activeSource.kind === 'uploaded'
      ? 'Uploaded JSON'
      : 'Sample Dataset';
  const statusVariant = !activeResult.ok
    ? 'negative'
    : activeSource.kind === 'uploaded'
      ? 'positive'
      : 'primary';

  return (
    <>
      <AppLayout
        activeItem={activeSection}
        onSelectItem={handleSelectSection}
        companyName={companyName}
        reportingPeriod={reportingPeriod}
        statusLabel={statusLabel}
        statusVariant={statusVariant}
        sourceMode={activeSource.kind}
        uploadedFileName={
          activeSource.kind === 'uploaded' ? activeSource.fileName : undefined
        }
        onUploadClick={openUploadModal}
      >
        <DatasetStatusBanner
          activeSource={activeSource}
          showSuccessBanner={session.showSuccessBanner}
          successMessage={session.successMessage}
          onUploadAnother={openUploadModal}
          onResetToSample={handleResetToSample}
          onDismissSuccess={handleDismissSuccess}
        />

        <DashboardPage
          activeSection={activeSection}
          dashboardResult={activeResult}
          activeSource={activeSource}
          datasetRevision={datasetRevision}
        />
      </AppLayout>

      <UploadFilingsModal
        open={isUploadModalOpen}
        onClose={closeUploadModal}
        onFileSelected={handleFileSelected}
        onResetToSample={handleResetToSample}
        uploadStatus={session.uploadStatus}
        selectedFileName={session.selectedFileName}
        lastError={session.lastError}
        activeSource={activeSource}
      />
    </>
  );
}

export default App;
