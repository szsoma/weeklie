import { StrictMode, Suspense, lazy, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import LoadProblem from './components/LoadProblem'
import { reloadWhenIdle, watchForUse } from './lib/app-update'
import { captureInstallPrompt } from './lib/install'
import { connectAccount, isAuthConfigured, isDemoMode } from './lib/supabase'
import './index.css'

// The demo's old address.
if (/^\/demo(\/|$)/.test(window.location.pathname)) window.history.replaceState(null, '', '/')

watchForUse()
registerSW({ immediate: true, onNeedReload: reloadWhenIdle })
captureInstallPrompt()

// The UI kit gallery, at /ui during development only. The production build drops it.
const UiGallery = import.meta.env.DEV && window.location.pathname === '/ui'
  ? lazy(() => import('./ui/gallery/Gallery'))
  : null

const root = createRoot(document.getElementById('root')!)
const render = (content: ReactNode) => root.render(
  <StrictMode>
    <ErrorBoundary>{content}</ErrorBoundary>
  </StrictMode>
)

if (UiGallery) {
  render(<Suspense><UiGallery /></Suspense>)
} else if (isDemoMode) {
  render(<App />)
} else if (!isAuthConfigured) {
  render(
    <div role="alert" className="grid min-h-[100dvh] place-items-center px-6 text-center text-muted">
      Sign-in is not set up. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
    </div>
  )
} else {
  connectAccount().then(() => render(<App />), (error) => {
    console.error('The Supabase client did not load', error)
    render(
      <div className="flex h-[100dvh]">
        <LoadProblem message="Could not connect." onRetry={() => window.location.reload()} />
      </div>
    )
  })
}
