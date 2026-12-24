import { useEffect, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { ErrorBoundary } from './components/feedback/ErrorBoundary';
import { LoadingState } from './components/feedback/LoadingState';
import { ToastContainer } from './components/feedback/Toast';
import { ROUTES } from './constants';
import { createAppRouter } from './routes';
import { initGasSync } from './utils/gasSync';

export function App() {
  const [router, setRouter] = useState<ReturnType<typeof createAppRouter> | null>(null);

  useEffect(() => {
    let mounted = true;
    let resolved = false;

    const finalizeRouter = () => {
      if (resolved || !mounted) return;
      resolved = true;
      const appRouter = createAppRouter();
      setRouter(appRouter);
    };

    const urlApi = typeof window !== 'undefined' ? window.google?.script?.url : undefined;
    if (urlApi?.getLocation) {
      const fallbackTimer = window.setTimeout(finalizeRouter, 400);
      try {
        urlApi.getLocation((loc) => {
          window.clearTimeout(fallbackTimer);
          if (loc?.hash && typeof window !== 'undefined') {
            const normalizedHash = loc.hash.startsWith('#') ? loc.hash : `#${loc.hash}`;
            if (window.location.hash !== normalizedHash) {
              window.location.hash = normalizedHash;
            }
          }
          finalizeRouter();
        });
      } catch {
        window.clearTimeout(fallbackTimer);
        finalizeRouter();
      }
    } else {
      finalizeRouter();
    }

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!router) return;
    const unsubscribe = router.subscribe((state) => {
      const pathname = state.location.pathname;
      if (pathname !== ROUTES.PUBLIC.ADMIN_AUTH_TOKEN && pathname !== ROUTES.PUBLIC.SETUP) {
        try {
          window.google?.script?.history?.replace({}, {}, '');
        } catch {
          // Non-fatal outside GAS iframe
        }
      }
    });
    return () => unsubscribe();
  }, [router]);

  useEffect(() => {
    return initGasSync();
  }, []);

  if (!router) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <LoadingState />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
      <ToastContainer />
    </ErrorBoundary>
  );
}

export default App;
