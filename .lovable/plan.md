

# Plan: Public Landing Page

Currently, `/` is behind `ProtectedRoute` and redirects unauthenticated users to `/login`. We need a public landing page at a new route.

## Approach

1. **New route `/landing`** with a dedicated `LandingPage.tsx` component
2. **Redirect unauthenticated `/` visitors** to `/landing` instead of `/login`
3. **Redirect authenticated `/` visitors** to `/dashboard`

Actually, simpler: change the routing so `/` renders the landing page (public), and move the dashboard to `/dashboard`.

## Route Changes (App.tsx)

- `/` → `LandingPage` (public, outside ProtectedRoute)
- `/dashboard` → `Dashboard` (protected, replaces current `/`)
- Update `ProtectedRoute` redirect from `/login` to `/` (landing)
- Update post-login navigations to `/dashboard`

## LandingPage Content

Single file `src/pages/LandingPage.tsx` with these sections:

1. **Navbar** — Logo, links (Features, Pricing, Login, Sign up CTA)
2. **Hero** — Headline ("La plateforme tout-en-un pour cabinets comptables"), subtitle, two CTAs (Essai gratuit → /signup, Voir les prix → /pricing)
3. **Feature highlights** — 6 cards in a grid (Clients, Facturation, Deadlines, Time Tracking, Compliance, AI Advisor) with icons from lucide-react
4. **Testimonials** — 3 static testimonial cards with avatar fallbacks
5. **CTA banner** — Final call-to-action section
6. **Footer** — Simple footer with links

## Files to Change

- **Create** `src/pages/LandingPage.tsx`
- **Edit** `src/App.tsx` — new route structure
- **Edit** `src/components/ProtectedRoute.tsx` — redirect to `/` instead of `/login`
- **Edit** `src/pages/Login.tsx` — post-login navigate to `/dashboard`
- **Edit** `src/components/AppSidebar.tsx` — update home link if needed
- **Edit** any other navigate("/") calls → navigate("/dashboard")

