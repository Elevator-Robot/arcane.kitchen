import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppRouteAware } from './App.tsx';
import './styles/fonts.css';
import './index.css';
import { Amplify } from 'aws-amplify';
import '@aws-amplify/ui-react/styles.css';
import './styles/guild.css';
import './styles/admin.css';
import { setCloudFrontDomain } from './amplifyConfig';
import { isMockPreview } from './preview/config';
import { initializePreviewClient } from './dataClient';
import AppErrorBoundary, {
  AppErrorFallback,
} from './components/AppErrorBoundary';
import StartupLoading from './components/StartupLoading';

const loadAmplifyOutputs = async () => {
  try {
    const response = await fetch('/amplify_outputs.json', {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) return null;

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      console.warn('Amplify outputs are not available yet.');
      return null;
    }

    return await response.json();
  } catch (error) {
    console.warn('Amplify outputs are not available yet.', error);
    return null;
  }
};

// Register Service Worker for PWA (production only). During dev the SW would
// cache Vite's unhashed module graph (`/node_modules/.vite/deps/*`) and serve
// stale chunks across optimize passes, causing duplicate module instances
// (e.g. "Invalid hook call: dispatcher is null").
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          console.log('SW registered: ', registration);
        })
        .catch((registrationError) => {
          console.log('SW registration failed: ', registrationError);
        });
    });
  } else {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations.map((registration) => {
            const worker =
              registration.active ||
              registration.waiting ||
              registration.installing;
            if (worker?.scriptURL === new URL('/sw.js', location.origin).href)
              return registration.unregister();
            return false;
          })
        )
      )
      .catch((error) =>
        console.error(
          'Could not unregister the development service worker:',
          error
        )
      );
    // Purge caches left behind by a previously-registered dev SW. They can hold
    // stale/mangled copies of Vite's unhashed modules (e.g. the pre-router
    // RecipeBuilder.tsx) that break the running app even after unregistration.
    if ('caches' in window) {
      caches
        .keys()
        .then((names) =>
          Promise.all(
            names
              .filter((name) => name.startsWith('arcane-kitchen-'))
              .map((name) => caches.delete(name))
          )
        )
        .catch((error) =>
          console.error('Could not clear development caches:', error)
        );
    }
  }
}

const rootElement = document.getElementById('root')!;
const root = ReactDOM.createRoot(rootElement);
root.render(<StartupLoading />);

const bootstrap = async () => {
  if (isMockPreview) await initializePreviewClient();
  const outputs = isMockPreview ? null : await loadAmplifyOutputs();

  let configurationFailed = !isMockPreview && !outputs;
  try {
    if (outputs) {
      Amplify.configure(outputs);
      setCloudFrontDomain(outputs?.custom?.CloudFrontDomain);
    }
  } catch (error) {
    console.error('Application configuration failed:', error);
    configurationFailed = true;
  }

  root.render(
    <React.StrictMode>
      <AppErrorBoundary>
        {configurationFailed ? (
          <AppErrorFallback />
        ) : (
          <BrowserRouter>
            <div className="min-h-screen overflow-x-hidden">
              <AppRouteAware />
            </div>
          </BrowserRouter>
        )}
      </AppErrorBoundary>
    </React.StrictMode>
  );
  rootElement.dataset.ready = 'true';
};

void bootstrap().catch((error) => {
  console.error('Application startup failed:', error);
  root.render(<AppErrorFallback />);
  rootElement.dataset.ready = 'true';
});
