

## Add PDF Attachment & Mark Done to Deadlines

### Changes Required

**1. Database: Add `file_path` column to `deadlines` table**
- Migration: `ALTER TABLE deadlines ADD COLUMN file_path text;`
- This stores the storage path of the uploaded PDF.

**2. Storage: Create `deadline-documents` bucket**
- Migration: Create bucket + RLS policies allowing authenticated users to upload/read their own files.

**3. `src/hooks/useDeadlines.ts`**
- No changes needed (update mutation already accepts partial fields, `file_path` will be available after migration).

**4. `src/pages/Deadlines.tsx` — UI changes**

- **List view — each deadline card**: 
  - Add a PDF upload button (paperclip/upload icon) that uploads to `deadline-documents` bucket and saves the path via `useUpdateDeadline`.
  - If a PDF is attached, show a small link/icon to view/download it.
  - Add a "Mark done" button (or keep the existing status icon click) that sets `status = 'completed'` and `completed_at` — this already works via `handleToggleComplete`, so just ensure it's clearly labeled.

- **Add Deadline dialog**: Add an optional file input for PDF upload during creation.

### Files to modify
- New migration: add `file_path` column + create storage bucket with RLS
- `src/pages/Deadlines.tsx`: PDF upload/download UI + ensure mark-done is clear

