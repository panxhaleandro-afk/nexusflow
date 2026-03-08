

## Plan: Security & Access Control Hardening

### Current State
- **Auth**: Email/password only, no MFA
- **Roles**: `user_roles` table and `has_role()` function exist but are unused beyond auto-assigning `'user'` on signup — no admin UI, no role-based visibility
- **Audit log**: Table and hooks exist but `useLogAuditEntry()` is never called anywhere in the app
- **RLS**: All tables use `created_by = auth.uid()` — solid per-user isolation
- **No session timeout**, no inactivity lock

### What we'll implement

**1. TOTP-based MFA (Multi-Factor Authentication)**
- Add MFA enrollment flow in Settings: QR code generation via `supabase.auth.mfa.enroll()`, verify with 6-digit TOTP code using the existing `InputOTP` component
- Add MFA challenge step after login: if user has MFA enrolled, show OTP verification before navigating to dashboard
- Add ability to unenroll MFA from Settings
- Update `AuthContext` to expose MFA status and handle the `mfa_challenge` auth flow

**2. Role-Based Access Control UI**
- Create an "Admin Panel" page (`/admin`) with a user list showing email + current role, with a dropdown to assign roles (`admin`, `moderator`, `user`)
- Gate the admin page behind `has_role(auth.uid(), 'admin')` — add an RLS policy on `user_roles` allowing admins to manage all roles
- Add a DB function `assign_role(_target_user uuid, _role app_role)` as `SECURITY DEFINER` that checks the caller is admin before inserting/updating
- Add `/admin` nav item visible only to admin users (fetch role in AuthContext)
- Add sidebar route to Admin for admin users only

**3. Comprehensive Audit Logging**
- Wire `useLogAuditEntry()` into key mutation hooks: client CRUD, compliance changes, AML assessments, invoice creation, document uploads, deadline status changes
- Add a wrapper/utility that auto-logs on mutation success
- Enhance audit log display in Settings with filters (by table, date range, action type)

**4. Session Security**
- Add inactivity timeout (configurable, default 30 min) that auto-signs out the user — implemented as a React hook `useInactivityTimeout` tracking mouse/keyboard events
- Show a warning dialog 2 minutes before timeout

**5. Portal Credential Safety Notice**
- Add a visible info banner in the FiscalPortalsCard reminding users that eID PINs and itsme credentials are never stored — portal links open official auth flows in new tabs
- This is already the case architecturally (we only store smart links), but making it explicit for compliance documentation

### Database changes (migration)
```sql
-- Allow admins to manage all user roles
CREATE POLICY "Admins can manage all roles"
ON public.user_roles FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Security definer function for role assignment
CREATE OR REPLACE FUNCTION public.assign_role(_target uuid, _role app_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can assign roles';
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (_target, _role)
  ON CONFLICT (user_id, role) DO NOTHING;
END; $$;

-- Function to list all users (admin only, reads from auth.users via security definer)
CREATE OR REPLACE FUNCTION public.list_users()
RETURNS TABLE(id uuid, email text, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can list users';
  END IF;
  RETURN QUERY SELECT u.id, u.email::text, u.created_at FROM auth.users u ORDER BY u.created_at;
END; $$;
```

### Files created/modified

| File | Action |
|------|--------|
| `src/pages/Login.tsx` | Add MFA challenge step after password login |
| `src/contexts/AuthContext.tsx` | Expose user role + MFA status |
| `src/pages/SettingsPage.tsx` | Add MFA enrollment/unenrollment section |
| `src/components/MfaEnroll.tsx` | Create — QR code + TOTP verification UI |
| `src/components/MfaChallenge.tsx` | Create — OTP input shown during login |
| `src/pages/AdminPage.tsx` | Create — user list + role management |
| `src/hooks/useUserRole.ts` | Create — fetch current user's role |
| `src/hooks/useAdminUsers.ts` | Create — list users + assign roles (calls RPC) |
| `src/hooks/useInactivityTimeout.ts` | Create — auto-logout on idle |
| `src/components/InactivityWarning.tsx` | Create — warning dialog before timeout |
| `src/components/AppSidebar.tsx` | Add Admin nav item (conditional on role) |
| `src/components/AppLayout.tsx` | Add inactivity timeout hook |
| `src/components/FiscalPortalsCard.tsx` | Add security info banner |
| `src/App.tsx` | Add `/admin` route |
| Multiple hooks (useClients, useInvoices, etc.) | Wire in audit log calls on mutations |
| Migration SQL | Roles policies, `assign_role`, `list_users` functions |

### Implementation order
1. MFA enrollment + challenge (highest security value)
2. Role-based access + admin page
3. Audit log wiring across all mutations
4. Inactivity timeout
5. Portal security notice

