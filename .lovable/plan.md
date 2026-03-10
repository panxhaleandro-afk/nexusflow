

# Plan: Rendre le logo NexusFlow plus visible

Le logo est actuellement petit (h-8 w-8 dans la navbar/sidebar, h-12 w-12 sur login/signup). Voici les changements pour le rendre plus visible partout :

## Modifications

### 1. Landing page (`src/pages/LandingPage.tsx`)
- **Navbar** : `h-8 w-8` → `h-10 w-10`, texte `text-lg` → `text-xl`
- **Footer** : `h-6 w-6` → `h-8 w-8`

### 2. Sidebar (`src/components/AppSidebar.tsx`)
- Logo : `h-8 w-8` → `h-10 w-10`, texte `text-sm` → `text-base`

### 3. Login / Signup / MFA (`src/pages/Login.tsx`, `src/pages/Signup.tsx`, `src/components/MfaChallenge.tsx`)
- Logo : `h-12 w-12` → `h-16 w-16`

### 4. Onboarding (`src/pages/Onboarding.tsx`)
- Logo : `h-14 w-14` → `h-18 w-18`

### 5. Pricing (`src/pages/Pricing.tsx`)
- Logo : `h-8 w-8` → `h-10 w-10`

Aucune modification backend. 7 fichiers touchés, uniquement des changements de classes Tailwind sur les balises `<img>`.

