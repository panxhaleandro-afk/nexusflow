

## Rebrand to NexusFlow Theme

The logo uses a navy-to-teal/cyan gradient palette. I'll extract these colors and apply them across the entire app for a clean, professional "flow" feel.

### Color Palette (from logo)
- **Navy**: `hsl(210, 70%, 15%)` — primary dark
- **Teal**: `hsl(170, 60%, 45%)` — accent/gradient start  
- **Cyan/Blue**: `hsl(195, 80%, 50%)` — gradient end
- **Light teal**: `hsl(170, 40%, 95%)` — subtle backgrounds

### Changes

1. **Copy logo** to `src/assets/nexusflow-logo.png`

2. **Update `src/index.css`** — Rework CSS variables:
   - Primary: navy blue (`210 70% 15%`)
   - Accent: teal-cyan gradient feel (`170 60% 45%`)
   - Sidebar: navy background with teal accents
   - Ring/focus: teal
   - Dark mode: inverted with teal as primary accent on dark navy base

3. **Update `src/components/AppSidebar.tsx`**:
   - Replace `Building2` icon + "TaxPractice" with the NexusFlow logo image + "NexusFlow" text
   - Apply a subtle gradient to the sidebar header

4. **Update `src/pages/Login.tsx`** and **`src/pages/Signup.tsx`**:
   - Replace `Building2` icon with the NexusFlow logo
   - Update text from "practice management" to "NexusFlow"
   - Add a subtle gradient background accent

5. **Update `src/pages/Dashboard.tsx`**:
   - Update heading from "Dashboard" / "your practice" to NexusFlow branding

6. **Update `index.html`** — Change page title to "NexusFlow"

### Files to modify
- `src/assets/nexusflow-logo.png` (copy from upload)
- `src/index.css` (theme colors)
- `src/components/AppSidebar.tsx` (logo + brand name)
- `src/pages/Login.tsx` (logo + copy)
- `src/pages/Signup.tsx` (logo + copy)
- `src/pages/Dashboard.tsx` (brand copy)
- `index.html` (title)

