// First on purpose: in the phone app an empty hash becomes #/app before the
// router reads it. A no-op on the website (no native bridge, no native code).
import '@/native/startPath'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { SiteChrome } from '@/components/SiteChrome'
import { PageFlipProvider } from '@/components/ui/page-flip'
import { installClickSound } from '@/lib/clickSound'
import { installGradientCursor } from '@/lib/gradientCursor'
import { AuthProvider } from '@/lib/AuthContext'

// One delegated listener for the whole site rather than a prop on every button.
// Controls opt out with `data-click-silent`; see lib/clickSound.
installClickSound()

// Same shape and the same reason: one delegated listener for every
// `.gradient-button` on the page, rather than a handler per button.
installGradientCursor()

// Tapping the blueberry makes it react, on every page. Beside the first screen, not in it.
void import('@/lib/bloomTap').then((tap) => tap.installBloomTap())

// First-party analytics: one delegated click listener for every `data-track`
// control, plus screen views and visible time. Sends nothing until the visitor
// says yes to usage stats, and never under Do Not Track; see lib/analytics.
// A dynamic import, so its 2 KB load beside the first screen instead of in it.
void import('@/lib/analytics').then((analytics) => analytics.installAnalytics())

// Keeps the site's hashed files on the device, so a second visit opens without asking for them again (public/sw.js).
// After the page has loaded, so it never competes with the first open. The phone app already has its files.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !('Capacitor' in window)) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}))
}

// The liquid-glass logo reveal (lib/glassSplash) is no longer mounted here: since
// 9 Nov the counting loader in index.html covers every cold load, and a second
// full-screen moment straight after it was one loader too many. The module is
// kept, so mounting it again is one import.

// Outside App on purpose. The turning sheet has to survive the route change it
// is covering, and anything inside App unmounts with the page it belongs to.
//
// The focus timer is out here for the same reason and a stronger one: it is
// timing you reading a deck, so it has to keep counting while you move between
// pages. Mounted inside a route it would reset on every navigation, which is
// the one thing a timer must never do.
// "Still you?" after a month away (owner, 17 Dec 2026), over the site and the app
// alike. Lazy, so the check and its glass card stay out of the first download; it
// arrives a moment after the page and asks nothing of anyone in regular use.
const StillYouCheck = lazy(() => import('@/components/StillYouCheck'))

const tree = (
  <PageFlipProvider>
    {/* The header, the phone bar and the footer around every site page, and the
        timer, search and assistant beside them. SiteChrome wraps the router so
        the header comes before the page and the footer after it; it stands down
        on "#/app", where the game draws its own frame. See components/SiteChrome. */}
    <SiteChrome>
      <App />
    </SiteChrome>
  </PageFlipProvider>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* One auth provider, subscribing once for the whole app.

        One provider, subscribing once. Roles come from `profiles` and the JWT
        is the credential the database checks itself, so there is no second
        system that can disagree about who you are.

        No `supabaseConfigured` branch: `AuthProvider` handles a missing client
        and renders its children either way. */}
    <AuthProvider>
      {tree}
      <Suspense fallback={null}>
        <StillYouCheck />
      </Suspense>
    </AuthProvider>
  </StrictMode>,
)
