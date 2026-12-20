import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { captureInstallPrompt } from './lib/install'
import { isAuthConfigured, isDemoMode } from './lib/supabase'
import './index.css'

// The demo's old address.
if (/^\/demo(\/|$)/.test(window.location.pathname)) window.history.replaceState(null, '', '/')

registerSW({ immediate: true })
captureInstallPrompt()

// The UI kit gallery, at /ui during development only. The production build drops it.
const UiGallery = import.meta.env.DEV && window.location.pathname === '/ui'
  ? lazy(() => import('./ui/gallery/Gallery'))
  : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {UiGallery ? <Suspense><UiGallery /></Suspense> : isDemoMode || isAuthConfigured ? <App /> : (
        <div role="alert" className="grid min-h-[100dvh] place-items-center px-6 text-center text-muted">
          Sign-in is not set up. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
        </div>
      )}
    </ErrorBoundary>
  </StrictMode>
)
