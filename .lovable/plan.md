

## Plan: Enhance Contact Persons with ID Document Upload

### Current State
- `contact_persons` table and `ContactPersonsTab` component already exist with full CRUD
- `kyc-documents` and `client-documents` storage buckets exist
- No field for storing an ID document per contact person

### Changes

#### 1. Database Migration
- Add `id_document_path` (text, nullable) column to `contact_persons` table
- Add RLS policy on `client-documents` bucket for authenticated users to upload/read their own files (if not already present)

#### 2. Hook Update (`src/hooks/useContactPersons.ts`)
- Add `id_document_path` to create and update mutation payloads
- Add a helper to get the public/signed URL for the ID document

#### 3. UI Update (`src/components/ContactPersonsTab.tsx`)
- Add file input in the "Add Contact" dialog for uploading an ID photo/document
- On form submit, upload the file to `client-documents` bucket under `{clientId}/contacts/{contactId}/` path, then save the path
- Display a thumbnail/link for the ID document on each contact card with a small ID card icon
- Add ability to upload/replace ID document on existing contacts (small upload button on card)
- Show image preview if it's an image file, or a document icon + filename for PDFs

#### 4. Files Changed
- **Migration**: Add `id_document_path` column
- **Edit**: `src/hooks/useContactPersons.ts` — include `id_document_path` in mutations
- **Edit**: `src/components/ContactPersonsTab.tsx` — file upload in dialog, display on cards, upload for existing contacts

