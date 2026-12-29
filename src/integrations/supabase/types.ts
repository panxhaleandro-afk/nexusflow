export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      adminpulse_import_records: {
        Row: {
          client_id: string
          created_at: string
          id: string
          kind: string
          original_data: NonNullable<Json>
          source_id: string | null
          source_key: string
          target_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          kind: string
          original_data: NonNullable<Json>
          source_id?: string | null
          source_key: string
          target_id: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          kind?: string
          original_data?: NonNullable<Json>
          source_id?: string | null
          source_key?: string
          target_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "adminpulse_import_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      adminpulse_import_runs: {
        Row: {
          created_at: string
          file_name: string
          id: string
          kind: string
          report: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          kind: string
          report: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          kind?: string
          report?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          calls: number
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calls?: number
          day: string
          user_id: string
        }
        Update: {
          calls?: number
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      aml_assessments: {
        Row: {
          answers: NonNullable<Json>
          approved_at: string | null
          approved_by: string | null
          assessment_date: string
          assessor_notes: string | null
          business_activity: string | null
          cash_intensive: boolean | null
          client_id: string
          complex_structure: boolean | null
          created_at: string
          created_by: string
          high_risk_country: boolean | null
          id: string
          next_review_date: string | null
          overall_risk: string
          pep_status: boolean | null
          renewed: boolean
          score: number | null
          source_of_funds: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          approved_at?: string | null
          approved_by?: string | null
          assessment_date?: string
          assessor_notes?: string | null
          business_activity?: string | null
          cash_intensive?: boolean | null
          client_id: string
          complex_structure?: boolean | null
          created_at?: string
          created_by: string
          high_risk_country?: boolean | null
          id?: string
          next_review_date?: string | null
          overall_risk?: string
          pep_status?: boolean | null
          renewed?: boolean
          score?: number | null
          source_of_funds?: string | null
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          approved_at?: string | null
          approved_by?: string | null
          assessment_date?: string
          assessor_notes?: string | null
          business_activity?: string | null
          cash_intensive?: boolean | null
          client_id?: string
          complex_structure?: boolean | null
          created_at?: string
          created_by?: string
          high_risk_country?: boolean | null
          id?: string
          next_review_date?: string | null
          overall_risk?: string
          pep_status?: boolean | null
          renewed?: boolean
          score?: number | null
          source_of_funds?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aml_assessments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          record_id: string | null
          table_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          record_id?: string | null
          table_name?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          record_id?: string | null
          table_name?: string | null
          user_id?: string
        }
        Relationships: []
      }
      client_acceptance: {
        Row: {
          client_id: string
          conditions: string | null
          created_at: string
          created_by: string
          id: string
          rejection_reason: string | null
          review_date: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          conditions?: string | null
          created_at?: string
          created_by: string
          id?: string
          rejection_reason?: string | null
          review_date?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          conditions?: string | null
          created_at?: string
          created_by?: string
          id?: string
          rejection_reason?: string | null
          review_date?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_acceptance_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_compliance: {
        Row: {
          aml_risk: Database["public"]["Enums"]["aml_risk"]
          client_id: string
          created_at: string
          created_by: string
          data_retention_reviewed: boolean | null
          gdpr_consent: boolean | null
          gdpr_consent_date: string | null
          id: string
          is_test_data: boolean
          kyc_status: Database["public"]["Enums"]["kyc_status"]
          kyc_verified_date: string | null
          next_review_date: string | null
          notes: string | null
          pep_status: boolean | null
          privacy_notice_date: string | null
          privacy_notice_sent: boolean | null
          retention_expiry_date: string | null
          source_of_funds: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aml_risk?: Database["public"]["Enums"]["aml_risk"]
          client_id: string
          created_at?: string
          created_by: string
          data_retention_reviewed?: boolean | null
          gdpr_consent?: boolean | null
          gdpr_consent_date?: string | null
          id?: string
          is_test_data?: boolean
          kyc_status?: Database["public"]["Enums"]["kyc_status"]
          kyc_verified_date?: string | null
          next_review_date?: string | null
          notes?: string | null
          pep_status?: boolean | null
          privacy_notice_date?: string | null
          privacy_notice_sent?: boolean | null
          retention_expiry_date?: string | null
          source_of_funds?: string | null
          updated_at?: string
        }
        Update: {
          aml_risk?: Database["public"]["Enums"]["aml_risk"]
          client_id?: string
          created_at?: string
          created_by?: string
          data_retention_reviewed?: boolean | null
          gdpr_consent?: boolean | null
          gdpr_consent_date?: string | null
          id?: string
          is_test_data?: boolean
          kyc_status?: Database["public"]["Enums"]["kyc_status"]
          kyc_verified_date?: string | null
          next_review_date?: string | null
          notes?: string | null
          pep_status?: boolean | null
          privacy_notice_date?: string | null
          privacy_notice_sent?: boolean | null
          retention_expiry_date?: string | null
          source_of_funds?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_compliance_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_correspondence: {
        Row: {
          body: string
          client_id: string
          created_by: string
          deadline_id: string | null
          document_id: string | null
          document_request_id: string | null
          error: string | null
          id: string
          provider_id: string | null
          recipient_email: string | null
          request_id: string | null
          sent_at: string
          status: string
          status_month: string | null
          subject: string
          template_id: string | null
          vat_submission_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          client_id: string
          created_by: string
          deadline_id?: string | null
          document_id?: string | null
          document_request_id?: string | null
          error?: string | null
          id?: string
          provider_id?: string | null
          recipient_email?: string | null
          request_id?: string | null
          sent_at?: string
          status?: string
          status_month?: string | null
          subject: string
          template_id?: string | null
          vat_submission_id?: string | null
        }
        Update: {
          body?: string
          client_id?: string
          created_by?: string
          deadline_id?: string | null
          document_id?: string | null
          document_request_id?: string | null
          error?: string | null
          id?: string
          provider_id?: string | null
          recipient_email?: string | null
          request_id?: string | null
          sent_at?: string
          status?: string
          status_month?: string | null
          subject?: string
          template_id?: string | null
          vat_submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_correspondence_document_request_id_fkey"
            columns: ["document_request_id"]
            isOneToOne: false
            referencedRelation: "document_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_correspondence_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_correspondence_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_correspondence_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_correspondence_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "email_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_correspondence_vat_submission_id_fkey"
            columns: ["vat_submission_id"]
            isOneToOne: false
            referencedRelation: "vat_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      client_flat_fees: {
        Row: {
          active: boolean
          amount: number
          client_id: string
          created_at: string
          created_by: string
          end_date: string | null
          frequency: string
          id: string
          label: string
          last_billed_period: string | null
          start_date: string
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount?: number
          client_id: string
          created_at?: string
          created_by: string
          end_date?: string | null
          frequency?: string
          id?: string
          label: string
          last_billed_period?: string | null
          start_date?: string
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          active?: boolean
          amount?: number
          client_id?: string
          created_at?: string
          created_by?: string
          end_date?: string | null
          frequency?: string
          id?: string
          label?: string
          last_billed_period?: string | null
          start_date?: string
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_flat_fees_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_mandates: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          end_date: string | null
          id: string
          mandate_type: Database["public"]["Enums"]["mandate_type"]
          notes: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["mandate_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          end_date?: string | null
          id?: string
          mandate_type: Database["public"]["Enums"]["mandate_type"]
          notes?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["mandate_status"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          end_date?: string | null
          id?: string
          mandate_type?: Database["public"]["Enums"]["mandate_type"]
          notes?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["mandate_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_mandates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_notes: {
        Row: {
          client_id: string
          content: string
          created_at: string
          created_by: string
          id: string
          is_test_data: boolean
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content: string
          created_at?: string
          created_by: string
          id?: string
          is_test_data?: boolean
        }
        Update: {
          client_id?: string
          content?: string
          created_at?: string
          created_by?: string
          id?: string
          is_test_data?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "client_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_payments: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          created_by: string
          id: string
          invoice_id: string | null
          notes: string | null
          payment_date: string
          payment_method: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id: string
          created_at?: string
          created_by: string
          id?: string
          invoice_id?: string | null
          notes?: string | null
          payment_date?: string
          payment_method?: string
          reference?: string | null
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          created_by?: string
          id?: string
          invoice_id?: string | null
          notes?: string | null
          payment_date?: string
          payment_method?: string
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      client_tags: {
        Row: {
          client_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          tag_id: string
        }
        Update: {
          client_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_tags_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      client_updates: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          month: string
          state: string
        }
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          month: string
          state: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          month?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_updates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          ago_month: string | null
          billing_client_id: string | null
          city: string | null
          client_type: string
          company_name: string
          company_number: string | null
          contact_person: string | null
          country: string | null
          created_at: string
          created_by: string
          date_of_birth: string | null
          email: string | null
          id: string
          intervat_access: string | null
          is_test_data: boolean
          legal_form: string | null
          linked_client_id: string | null
          myminfin_access: string | null
          nace_codes: string[] | null
          odoo_partner_id: number | null
          payment_delay_days: number | null
          peppol_capable: boolean | null
          peppol_document_types: string[] | null
          peppol_endpoint_id: string | null
          peppol_lookup_at: string | null
          peppol_lookup_error: string | null
          peppol_participant_id: string | null
          peppol_smp_url: string | null
          phone: string | null
          postal_code: string | null
          preferred_language: string
          start_date: string | null
          status: string
          tax_regime: string | null
          updated_at: string
          va_payment_reference: string | null
          vat_frequency: string | null
          vat_number: string | null
          vat_payment_reference: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          ago_month?: string | null
          billing_client_id?: string | null
          city?: string | null
          client_type?: string
          company_name: string
          company_number?: string | null
          contact_person?: string | null
          country?: string | null
          created_at?: string
          created_by: string
          date_of_birth?: string | null
          email?: string | null
          id?: string
          intervat_access?: string | null
          is_test_data?: boolean
          legal_form?: string | null
          linked_client_id?: string | null
          myminfin_access?: string | null
          nace_codes?: string[] | null
          odoo_partner_id?: number | null
          payment_delay_days?: number | null
          peppol_capable?: boolean | null
          peppol_document_types?: string[] | null
          peppol_endpoint_id?: string | null
          peppol_lookup_at?: string | null
          peppol_lookup_error?: string | null
          peppol_participant_id?: string | null
          peppol_smp_url?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_language?: string
          start_date?: string | null
          status?: string
          tax_regime?: string | null
          updated_at?: string
          va_payment_reference?: string | null
          vat_frequency?: string | null
          vat_number?: string | null
          vat_payment_reference?: string | null
        }
        Update: {
          address?: string | null
          ago_month?: string | null
          billing_client_id?: string | null
          city?: string | null
          client_type?: string
          company_name?: string
          company_number?: string | null
          contact_person?: string | null
          country?: string | null
          created_at?: string
          created_by?: string
          date_of_birth?: string | null
          email?: string | null
          id?: string
          intervat_access?: string | null
          is_test_data?: boolean
          legal_form?: string | null
          linked_client_id?: string | null
          myminfin_access?: string | null
          nace_codes?: string[] | null
          odoo_partner_id?: number | null
          payment_delay_days?: number | null
          peppol_capable?: boolean | null
          peppol_document_types?: string[] | null
          peppol_endpoint_id?: string | null
          peppol_lookup_at?: string | null
          peppol_lookup_error?: string | null
          peppol_participant_id?: string | null
          peppol_smp_url?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_language?: string
          start_date?: string | null
          status?: string
          tax_regime?: string | null
          updated_at?: string
          va_payment_reference?: string | null
          vat_frequency?: string | null
          vat_number?: string | null
          vat_payment_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_billing_client_id_fkey"
            columns: ["billing_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_linked_client_id_fkey"
            columns: ["linked_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      collaborator_cost_rates: {
        Row: {
          collaborator_name: string
          collaborator_user_id: string | null
          created_at: string
          created_by: string
          hourly_cost: number
          id: string
          valid_from: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          collaborator_name: string
          collaborator_user_id?: string | null
          created_at?: string
          created_by: string
          hourly_cost: number
          id?: string
          valid_from?: string
          valid_to?: string | null
        }
        Update: {
          collaborator_name?: string
          collaborator_user_id?: string | null
          created_at?: string
          created_by?: string
          hourly_cost?: number
          id?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: []
      }
      company_profiles: {
        Row: {
          accent_color: string | null
          address: string | null
          ago_deadline_days_before: number
          bic: string | null
          city: string | null
          company_name: string | null
          country: string | null
          created_at: string
          default_vat_rate: number | null
          email: string | null
          footer_text: string | null
          iban: string | null
          id: string
          late_penalty_text: string | null
          legal_mentions: string | null
          logo_url: string | null
          payment_terms: string | null
          peppol_api_key: string | null
          peppol_endpoint_url: string | null
          peppol_provider: string
          peppol_sender_id: string | null
          peppol_test_mode: boolean
          phone: string | null
          postal_code: string | null
          secondary_color: string | null
          spf_va_bic: string | null
          spf_va_iban: string | null
          spf_vat_bic: string | null
          spf_vat_iban: string | null
          updated_at: string
          user_id: string
          vat_number: string | null
          vat_registration_date: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          address?: string | null
          ago_deadline_days_before?: number
          bic?: string | null
          city?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string
          default_vat_rate?: number | null
          email?: string | null
          footer_text?: string | null
          iban?: string | null
          id?: string
          late_penalty_text?: string | null
          legal_mentions?: string | null
          logo_url?: string | null
          payment_terms?: string | null
          peppol_api_key?: string | null
          peppol_endpoint_url?: string | null
          peppol_provider?: string
          peppol_sender_id?: string | null
          peppol_test_mode?: boolean
          phone?: string | null
          postal_code?: string | null
          secondary_color?: string | null
          spf_va_bic?: string | null
          spf_va_iban?: string | null
          spf_vat_bic?: string | null
          spf_vat_iban?: string | null
          updated_at?: string
          user_id: string
          vat_number?: string | null
          vat_registration_date?: string | null
        }
        Update: {
          accent_color?: string | null
          address?: string | null
          ago_deadline_days_before?: number
          bic?: string | null
          city?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string
          default_vat_rate?: number | null
          email?: string | null
          footer_text?: string | null
          iban?: string | null
          id?: string
          late_penalty_text?: string | null
          legal_mentions?: string | null
          logo_url?: string | null
          payment_terms?: string | null
          peppol_api_key?: string | null
          peppol_endpoint_url?: string | null
          peppol_provider?: string
          peppol_sender_id?: string | null
          peppol_test_mode?: boolean
          phone?: string | null
          postal_code?: string | null
          secondary_color?: string | null
          spf_va_bic?: string | null
          spf_va_iban?: string | null
          spf_vat_bic?: string | null
          spf_vat_iban?: string | null
          updated_at?: string
          user_id?: string
          vat_number?: string | null
          vat_registration_date?: string | null
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
        }
        Relationships: []
      }
      contact_persons: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          email: string | null
          full_name: string
          id: string
          id_document_path: string | null
          is_primary: boolean
          is_test_data: boolean
          notes: string | null
          phone: string | null
          role: Database["public"]["Enums"]["contact_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          email?: string | null
          full_name: string
          id?: string
          id_document_path?: string | null
          is_primary?: boolean
          is_test_data?: boolean
          notes?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["contact_role"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          email?: string | null
          full_name?: string
          id?: string
          id_document_path?: string | null
          is_primary?: boolean
          is_test_data?: boolean
          notes?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["contact_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_persons_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_note_lines: {
        Row: {
          created_at: string
          credit_note_id: string
          description: string
          id: string
          line_total: number
          quantity: number
          unit_price: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_note_id: string
          description: string
          id?: string
          line_total?: number
          quantity?: number
          unit_price?: number
          vat_rate?: number
        }
        Update: {
          created_at?: string
          credit_note_id?: string
          description?: string
          id?: string
          line_total?: number
          quantity?: number
          unit_price?: number
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "credit_note_lines_credit_note_id_fkey"
            columns: ["credit_note_id"]
            isOneToOne: false
            referencedRelation: "credit_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_notes: {
        Row: {
          created_at: string
          created_by: string
          credit_note_number: string
          id: string
          invoice_id: string
          issue_date: string
          reason: string | null
          status: string
          subtotal: number
          total: number
          updated_at: string
          vat_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          credit_note_number: string
          id?: string
          invoice_id: string
          issue_date?: string
          reason?: string | null
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          vat_amount?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          credit_note_number?: string
          id?: string
          invoice_id?: string
          issue_date?: string
          reason?: string | null
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          vat_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "credit_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      deadlines: {
        Row: {
          assigned_to: string | null
          category: Database["public"]["Enums"]["deadline_category"]
          client_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string
          file_path: string | null
          filing_date: string | null
          filing_reference: string | null
          id: string
          is_test_data: boolean
          next_created_at: string | null
          obligation_type_id: string | null
          occurrence_key: string | null
          priority: Database["public"]["Enums"]["deadline_priority"]
          recurrence_day: number | null
          recurrence_interval: string | null
          recurring: boolean | null
          status: Database["public"]["Enums"]["deadline_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["deadline_category"]
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date: string
          file_path?: string | null
          filing_date?: string | null
          filing_reference?: string | null
          id?: string
          is_test_data?: boolean
          next_created_at?: string | null
          obligation_type_id?: string | null
          occurrence_key?: string | null
          priority?: Database["public"]["Enums"]["deadline_priority"]
          recurrence_day?: number | null
          recurrence_interval?: string | null
          recurring?: boolean | null
          status?: Database["public"]["Enums"]["deadline_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["deadline_category"]
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string
          file_path?: string | null
          filing_date?: string | null
          filing_reference?: string | null
          id?: string
          is_test_data?: boolean
          next_created_at?: string | null
          obligation_type_id?: string | null
          occurrence_key?: string | null
          priority?: Database["public"]["Enums"]["deadline_priority"]
          recurrence_day?: number | null
          recurrence_interval?: string | null
          recurring?: boolean | null
          status?: Database["public"]["Enums"]["deadline_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deadlines_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadlines_obligation_type_id_fkey"
            columns: ["obligation_type_id"]
            isOneToOne: false
            referencedRelation: "obligation_types"
            referencedColumns: ["id"]
          },
        ]
      }
      document_request_items: {
        Row: {
          client_note: string | null
          id: string
          label: string
          note: string | null
          position: number
          request_id: string
          status: string
        }
        Insert: {
          client_note?: string | null
          id?: string
          label: string
          note?: string | null
          position: number
          request_id: string
          status?: string
        }
        Update: {
          client_note?: string | null
          id?: string
          label?: string
          note?: string | null
          position?: number
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_request_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "document_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      document_request_links: {
        Row: {
          expires_on: string
          request_id: string
          token: string
        }
        Insert: {
          expires_on: string
          request_id: string
          token: string
        }
        Update: {
          expires_on?: string
          request_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_request_links_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "document_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      document_requests: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          deadline_id: string | null
          due_date: string
          id: string
          language: string
          last_contact_on: string | null
          mails_sent: number
          reminder_error: string | null
          reminders: boolean
          sent_at: string | null
          status: string
        }
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          deadline_id?: string | null
          due_date: string
          id?: string
          language?: string
          last_contact_on?: string | null
          mails_sent?: number
          reminder_error?: string | null
          reminders?: boolean
          sent_at?: string | null
          status?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          deadline_id?: string | null
          due_date?: string
          id?: string
          language?: string
          last_contact_on?: string | null
          mails_sent?: number
          reminder_error?: string | null
          reminders?: boolean
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_requests_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          ai_suggestion: Json | null
          client_id: string | null
          created_at: string
          created_by: string
          deadline_id: string | null
          document_type: string
          file_name: string
          file_path: string
          id: string
          notes: string | null
          request_item_id: string | null
          status: string
          tags: string[] | null
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_suggestion?: Json | null
          client_id?: string | null
          created_at?: string
          created_by: string
          deadline_id?: string | null
          document_type?: string
          file_name: string
          file_path: string
          id?: string
          notes?: string | null
          request_item_id?: string | null
          status?: string
          tags?: string[] | null
          task_id?: string | null
        }
        Update: {
          ai_suggestion?: Json | null
          client_id?: string | null
          created_at?: string
          created_by?: string
          deadline_id?: string | null
          document_type?: string
          file_name?: string
          file_path?: string
          id?: string
          notes?: string | null
          request_item_id?: string | null
          status?: string
          tags?: string[] | null
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_request_item_id_fkey"
            columns: ["request_item_id"]
            isOneToOne: false
            referencedRelation: "document_request_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
        ]
      }
      email_senders: {
        Row: {
          checked_at: string | null
          created_at: string
          domain: string
          from_email: string
          owner_id: string
          provider_id: string | null
          records: Json
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          created_at?: string
          domain: string
          from_email: string
          owner_id: string
          provider_id?: string | null
          records?: Json
          status?: string
        }
        Update: {
          checked_at?: string | null
          created_at?: string
          domain?: string
          from_email?: string
          owner_id?: string
          provider_id?: string | null
          records?: Json
          status?: string
        }
        Relationships: []
      }
      email_templates: {
        Row: {
          body_template: string
          category: string
          created_at: string
          created_by: string
          id: string
          is_system: boolean
          language: string
          name: string
          subject_template: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_template: string
          category?: string
          created_at?: string
          created_by: string
          id?: string
          is_system?: boolean
          language?: string
          name: string
          subject_template: string
          updated_at?: string
        }
        Update: {
          body_template?: string
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          is_system?: boolean
          language?: string
          name?: string
          subject_template?: string
          updated_at?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string
          client_id: string | null
          created_at: string
          created_by: string
          description: string | null
          document_name: string | null
          document_path: string | null
          expense_date: string
          id: string
          invoice_id: string | null
          invoiced: boolean
          is_test_data: boolean
          markup_percent: number
          rebillable: boolean
          updated_at: string
          vat_amount: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category?: string
          client_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          document_name?: string | null
          document_path?: string | null
          expense_date?: string
          id?: string
          invoice_id?: string | null
          invoiced?: boolean
          is_test_data?: boolean
          markup_percent?: number
          rebillable?: boolean
          updated_at?: string
          vat_amount?: number | null
        }
        Update: {
          amount?: number
          category?: string
          client_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          document_name?: string | null
          document_path?: string | null
          expense_date?: string
          id?: string
          invoice_id?: string | null
          invoiced?: boolean
          is_test_data?: boolean
          markup_percent?: number
          rebillable?: boolean
          updated_at?: string
          vat_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      firm_members: {
        Row: {
          created_at: string
          email: string
          firm_id: string
          id: string
          role: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          firm_id: string
          id?: string
          role?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          firm_id?: string
          id?: string
          role?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_members_firm_id_fkey"
            columns: ["firm_id"]
            isOneToOne: false
            referencedRelation: "firms"
            referencedColumns: ["id"]
          },
        ]
      }
      firms: {
        Row: {
          created_at: string
          id: string
          name: string | null
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string | null
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string | null
          owner_id?: string
        }
        Relationships: []
      }
      gdpr_data_requests: {
        Row: {
          client_id: string
          completion_date: string | null
          created_at: string
          created_by: string
          id: string
          notes: string | null
          request_date: string
          request_type: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          completion_date?: string | null
          created_at?: string
          created_by: string
          id?: string
          notes?: string | null
          request_date?: string
          request_type: string
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          completion_date?: string | null
          created_at?: string
          created_by?: string
          id?: string
          notes?: string | null
          request_date?: string
          request_type?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gdpr_data_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          advance_origin_id: string | null
          billing_period: string | null
          created_at: string
          description: string
          expense_id: string | null
          flat_fee_id: string | null
          id: string
          invoice_id: string
          is_advance_deduction: boolean
          is_test_data: boolean
          line_total: number
          quantity: number
          time_entry_id: string | null
          unit_price: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          advance_origin_id?: string | null
          billing_period?: string | null
          created_at?: string
          description: string
          expense_id?: string | null
          flat_fee_id?: string | null
          id?: string
          invoice_id: string
          is_advance_deduction?: boolean
          is_test_data?: boolean
          line_total?: number
          quantity?: number
          time_entry_id?: string | null
          unit_price?: number
          vat_rate?: number
        }
        Update: {
          advance_origin_id?: string | null
          billing_period?: string | null
          created_at?: string
          description?: string
          expense_id?: string | null
          flat_fee_id?: string | null
          id?: string
          invoice_id?: string
          is_advance_deduction?: boolean
          is_test_data?: boolean
          line_total?: number
          quantity?: number
          time_entry_id?: string | null
          unit_price?: number
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_advance_origin_id_fkey"
            columns: ["advance_origin_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_flat_fee_id_fkey"
            columns: ["flat_fee_id"]
            isOneToOne: false
            referencedRelation: "client_flat_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_time_entry_id_fkey"
            columns: ["time_entry_id"]
            isOneToOne: false
            referencedRelation: "time_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_reminders: {
        Row: {
          id: string
          invoice_id: string
          recipient_email: string
          reminder_type: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          invoice_id: string
          recipient_email: string
          reminder_type?: string
          sent_at?: string
        }
        Update: {
          id?: string
          invoice_id?: string
          recipient_email?: string
          reminder_type?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_reminders_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          due_date: string | null
          einvoice_status: Database["public"]["Enums"]["einvoice_status"] | null
          id: string
          invoice_kind: string
          invoice_number: string
          is_test_data: boolean
          issue_date: string
          notes: string | null
          odoo_error: string | null
          odoo_move_id: number | null
          odoo_name: string | null
          odoo_payment_state: string | null
          odoo_sent_at: string | null
          odoo_state: string | null
          odoo_synced_at: string | null
          odoo_transfer_started_at: string | null
          peppol_delivered_at: string | null
          peppol_error: string | null
          peppol_id: string | null
          peppol_message_id: string | null
          peppol_sent_at: string | null
          reminder_error: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          total: number
          updated_at: string
          vat_amount: number
          zero_vat_reason: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          due_date?: string | null
          einvoice_status?:
            | Database["public"]["Enums"]["einvoice_status"]
            | null
          id?: string
          invoice_kind?: string
          invoice_number: string
          is_test_data?: boolean
          issue_date?: string
          notes?: string | null
          odoo_error?: string | null
          odoo_move_id?: number | null
          odoo_name?: string | null
          odoo_payment_state?: string | null
          odoo_sent_at?: string | null
          odoo_state?: string | null
          odoo_synced_at?: string | null
          odoo_transfer_started_at?: string | null
          peppol_delivered_at?: string | null
          peppol_error?: string | null
          peppol_id?: string | null
          peppol_message_id?: string | null
          peppol_sent_at?: string | null
          reminder_error?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          vat_amount?: number
          zero_vat_reason?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          due_date?: string | null
          einvoice_status?:
            | Database["public"]["Enums"]["einvoice_status"]
            | null
          id?: string
          invoice_kind?: string
          invoice_number?: string
          is_test_data?: boolean
          issue_date?: string
          notes?: string | null
          odoo_error?: string | null
          odoo_move_id?: number | null
          odoo_name?: string | null
          odoo_payment_state?: string | null
          odoo_sent_at?: string | null
          odoo_state?: string | null
          odoo_synced_at?: string | null
          odoo_transfer_started_at?: string | null
          peppol_delivered_at?: string | null
          peppol_error?: string | null
          peppol_id?: string | null
          peppol_message_id?: string | null
          peppol_sent_at?: string | null
          reminder_error?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          vat_amount?: number
          zero_vat_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      kyc_documents: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          document_type: string
          expiry_date: string | null
          file_path: string | null
          id: string
          notes: string | null
          reference: string | null
          updated_at: string
          upload_date: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          document_type: string
          expiry_date?: string | null
          file_path?: string | null
          id?: string
          notes?: string | null
          reference?: string | null
          updated_at?: string
          upload_date?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          document_type?: string
          expiry_date?: string | null
          file_path?: string | null
          id?: string
          notes?: string | null
          reference?: string | null
          updated_at?: string
          upload_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kyc_documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_closings: {
        Row: {
          closed_at: string
          created_by: string
          id: string
          period: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          created_by: string
          id?: string
          period: string
          snapshot: NonNullable<Json>
        }
        Update: {
          closed_at?: string
          created_by?: string
          id?: string
          period?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: []
      }
      monthly_invoice_runs: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          error: string | null
          id: string
          invoices_created: number
          period: string
          trigger: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          error?: string | null
          id?: string
          invoices_created?: number
          period: string
          trigger?: string
          user_id: string
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          error?: string | null
          id?: string
          invoices_created?: number
          period?: string
          trigger?: string
          user_id?: string
        }
        Relationships: []
      }
      obligation_types: {
        Row: {
          applies_to: string
          category: Database["public"]["Enums"]["deadline_category"]
          created_at: string
          created_by: string | null
          description: string | null
          due_day_offset: number
          frequency: string
          id: string
          is_system: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string
          category?: Database["public"]["Enums"]["deadline_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_day_offset?: number
          frequency?: string
          id?: string
          is_system?: boolean
          name: string
        }
        Update: {
          applies_to?: string
          category?: Database["public"]["Enums"]["deadline_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_day_offset?: number
          frequency?: string
          id?: string
          is_system?: boolean
          name?: string
        }
        Relationships: []
      }
      odoo_settings: {
        Row: {
          api_key: string | null
          created_at: string
          database: string | null
          enabled: boolean
          journal_code: string | null
          last_test_at: string | null
          last_test_message: string | null
          last_test_ok: boolean | null
          monthly_auto_transfer: boolean
          sales_account_code: string | null
          tax_map: NonNullable<Json>
          updated_at: string
          url: string | null
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          created_at?: string
          database?: string | null
          enabled?: boolean
          journal_code?: string | null
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          monthly_auto_transfer?: boolean
          sales_account_code?: string | null
          tax_map?: NonNullable<Json>
          updated_at?: string
          url?: string | null
          user_id: string
          username?: string | null
        }
        Update: {
          api_key?: string | null
          created_at?: string
          database?: string | null
          enabled?: boolean
          journal_code?: string | null
          last_test_at?: string | null
          last_test_message?: string | null
          last_test_ok?: boolean | null
          monthly_auto_transfer?: boolean
          sales_account_code?: string | null
          tax_map?: NonNullable<Json>
          updated_at?: string
          url?: string | null
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      odoo_sync_log: {
        Row: {
          action: string
          created_at: string
          id: string
          invoice_id: string | null
          message: string | null
          ok: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          invoice_id?: string | null
          message?: string | null
          ok: boolean
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          invoice_id?: string | null
          message?: string | null
          ok?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "odoo_sync_log_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_parse_jobs: {
        Row: {
          created_at: string
          created_by: string
          deadline_id: string
          error: string | null
          id: string
          result: Json | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          deadline_id: string
          error?: string | null
          id?: string
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          deadline_id?: string
          error?: string | null
          id?: string
          result?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_parse_jobs_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
        ]
      }
      peppol_lookup_history: {
        Row: {
          capable: boolean
          client_id: string
          created_at: string
          created_by: string
          document_types: string[] | null
          error: string | null
          id: string
          participant_id: string | null
          smp_url: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          capable: boolean
          client_id: string
          created_at?: string
          created_by: string
          document_types?: string[] | null
          error?: string | null
          id?: string
          participant_id?: string | null
          smp_url?: string | null
          source?: string
        }
        Update: {
          capable?: boolean
          client_id?: string
          created_at?: string
          created_by?: string
          document_types?: string[] | null
          error?: string | null
          id?: string
          participant_id?: string | null
          smp_url?: string | null
          source?: string
        }
        Relationships: []
      }
      peppol_transmissions: {
        Row: {
          attempt_number: number
          created_at: string
          created_by: string
          direction: string
          document_type: string | null
          error: string | null
          id: string
          invoice_id: string
          message_id: string | null
          mlr_received_at: string | null
          participant_id_receiver: string | null
          participant_id_sender: string | null
          provider: string
          request_payload: string | null
          response_body: Json | null
          response_status: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempt_number: number
          created_at?: string
          created_by: string
          direction?: string
          document_type?: string | null
          error?: string | null
          id?: string
          invoice_id: string
          message_id?: string | null
          mlr_received_at?: string | null
          participant_id_receiver?: string | null
          participant_id_sender?: string | null
          provider: string
          request_payload?: string | null
          response_body?: Json | null
          response_status?: number | null
          status?: string
        }
        Update: {
          attempt_number?: number
          created_at?: string
          created_by?: string
          direction?: string
          document_type?: string | null
          error?: string | null
          id?: string
          invoice_id?: string
          message_id?: string | null
          mlr_received_at?: string | null
          participant_id_receiver?: string | null
          participant_id_sender?: string | null
          provider?: string
          request_payload?: string | null
          response_body?: Json | null
          response_status?: number | null
          status?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          is_test_data: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          is_test_data?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          is_test_data?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      purchase_order_lines: {
        Row: {
          created_at: string
          description: string
          id: string
          line_total: number
          purchase_order_id: string
          quantity: number
          unit_price: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          line_total?: number
          purchase_order_id: string
          quantity?: number
          unit_price?: number
          vat_rate?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          line_total?: number
          purchase_order_id?: string
          quantity?: number
          unit_price?: number
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          client_id: string | null
          created_at: string
          created_by: string
          id: string
          issue_date: string
          notes: string | null
          po_number: string
          status: string
          subtotal: number
          supplier_id: string | null
          total: number
          updated_at: string
          validity_date: string | null
          vat_amount: number
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by: string
          id?: string
          issue_date?: string
          notes?: string | null
          po_number: string
          status?: string
          subtotal?: number
          supplier_id?: string | null
          total?: number
          updated_at?: string
          validity_date?: string | null
          vat_amount?: number
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          issue_date?: string
          notes?: string | null
          po_number?: string
          status?: string
          subtotal?: number
          supplier_id?: string | null
          total?: number
          updated_at?: string
          validity_date?: string | null
          vat_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_period: string
          created_at: string
          id: string
          is_test_data: boolean
          plan: string
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          billing_period?: string
          created_at?: string
          id?: string
          is_test_data?: boolean
          plan?: string
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_period?: string
          created_at?: string
          id?: string
          is_test_data?: boolean
          plan?: string
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          address: string | null
          city: string | null
          company_name: string
          contact_person: string | null
          country: string | null
          created_at: string
          created_by: string
          email: string | null
          id: string
          notes: string | null
          phone: string | null
          postal_code: string | null
          updated_at: string
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          company_name: string
          contact_person?: string | null
          country?: string | null
          created_at?: string
          created_by: string
          email?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          company_name?: string
          contact_person?: string | null
          country?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Relationships: []
      }
      tags: {
        Row: {
          color: string | null
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          created_by: string
          id?: string
          name: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_to: string | null
          client_id: string | null
          created_at: string
          created_by: string
          deadline_id: string | null
          description: string | null
          due_date: string | null
          id: string
          is_test_data: boolean
          sort_order: number
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          created_by: string
          deadline_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_test_data?: boolean
          sort_order?: number
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string
          deadline_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          is_test_data?: boolean
          sort_order?: number
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          billable: boolean
          client_id: string | null
          created_at: string
          created_by: string
          date: string
          deadline_id: string | null
          description: string | null
          duration_minutes: number
          end_time: string | null
          hourly_rate: number | null
          id: string
          invoice_id: string | null
          invoiced: boolean
          invoiced_at: string | null
          is_test_data: boolean
          mandate_id: string | null
          start_time: string | null
          task_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          billable?: boolean
          client_id?: string | null
          created_at?: string
          created_by: string
          date?: string
          deadline_id?: string | null
          description?: string | null
          duration_minutes?: number
          end_time?: string | null
          hourly_rate?: number | null
          id?: string
          invoice_id?: string | null
          invoiced?: boolean
          invoiced_at?: string | null
          is_test_data?: boolean
          mandate_id?: string | null
          start_time?: string | null
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          billable?: boolean
          client_id?: string | null
          created_at?: string
          created_by?: string
          date?: string
          deadline_id?: string | null
          description?: string | null
          duration_minutes?: number
          end_time?: string | null
          hourly_rate?: number | null
          id?: string
          invoice_id?: string | null
          invoiced?: boolean
          invoiced_at?: string | null
          is_test_data?: boolean
          mandate_id?: string | null
          start_time?: string | null
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_mandate_id_fkey"
            columns: ["mandate_id"]
            isOneToOne: false
            referencedRelation: "client_mandates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      ubo_records: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          date_of_birth: string | null
          full_name: string
          id: string
          nationality: string | null
          notes: string | null
          ownership_percentage: number | null
          updated_at: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          date_of_birth?: string | null
          full_name: string
          id?: string
          nationality?: string | null
          notes?: string | null
          ownership_percentage?: number | null
          updated_at?: string
          verification_status?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          date_of_birth?: string | null
          full_name?: string
          id?: string
          nationality?: string | null
          notes?: string | null
          ownership_percentage?: number | null
          updated_at?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ubo_records_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          user_id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          user_id: string
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          user_id?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          is_test_data: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_test_data?: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          is_test_data?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vat_submissions: {
        Row: {
          amount_due: number | null
          case_71: number
          case_72: number
          client_id: string
          created_at: string
          created_by: string
          deadline_id: string | null
          email_sent_at: string | null
          email_subject: string | null
          id: string
          kind: string
          language: string
          ogm: string | null
          payment_due_date: string | null
          period: string | null
          source_document_id: string | null
          source_format: string
          spf_bic: string | null
          spf_iban: string | null
        }
        ComputedFields: never
        Insert: {
          amount_due?: number | null
          case_71?: number
          case_72?: number
          client_id: string
          created_at?: string
          created_by: string
          deadline_id?: string | null
          email_sent_at?: string | null
          email_subject?: string | null
          id?: string
          kind?: string
          language?: string
          ogm?: string | null
          payment_due_date?: string | null
          period?: string | null
          source_document_id?: string | null
          source_format?: string
          spf_bic?: string | null
          spf_iban?: string | null
        }
        Update: {
          amount_due?: number | null
          case_71?: number
          case_72?: number
          client_id?: string
          created_at?: string
          created_by?: string
          deadline_id?: string | null
          email_sent_at?: string | null
          email_subject?: string | null
          id?: string
          kind?: string
          language?: string
          ogm?: string | null
          payment_due_date?: string | null
          period?: string | null
          source_document_id?: string | null
          source_format?: string
          spf_bic?: string | null
          spf_iban?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vat_submissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vat_submissions_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vat_submissions_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assign_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _target: string
        }
        Returns: undefined
      }
      client_payment_overview: { Args: { _client_id?: string }; Returns: Json }
      consume_ai_quota: {
        Args: { _limit: number; _user: string }
        Returns: boolean
      }
      count_test_data: { Args: Record<PropertyKey, never>; Returns: Json }
      create_invoice: {
        Args: {
          _expense_ids?: string[]
          _invoice: Json
          _lines: Json
          _time_ids?: string[]
        }
        Returns: Json
      }
      deadline_minutes: {
        Args: { _ids: string[] }
        Returns: {
          deadline_id: string
          minutes: number
        }[]
      }
      firm_managed_user_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      firm_peer_user_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_adminpulse: {
        Args: {
          _file_name: string
          _kind: string
          _rows: Json
          _update_existing?: boolean
        }
        Returns: Json
      }
      is_collaborator: { Args: { _user_id: string }; Returns: boolean }
      is_firm_approver: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          id: string
        }[]
      }
      mfa_satisfied: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_firm_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          firm_name: string
          id: string
          invited_by: string
          role: string
        }[]
      }
      next_credit_note_number: { Args: { _user_id: string }; Returns: string }
      next_invoice_number: { Args: { _user_id: string }; Returns: string }
      next_po_number: { Args: { _user_id: string }; Returns: string }
      odoo_api_key_is_set: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      peppol_api_key_is_set: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      prepare_monthly_invoice: {
        Args: {
          _client: string
          _expense_ids: string[]
          _fee_ids: string[]
          _period: string
          _time_ids: string[]
          _user: string
        }
        Returns: Json
      }
      purge_test_data: {
        Args: Record<PropertyKey, never>
        Returns: {
          deleted_user_ids: string[]
        }[]
      }
      respond_firm_invitation: {
        Args: { _accept: boolean; _id: string }
        Returns: undefined
      }
      user_firm_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      aml_risk: "low" | "medium" | "high"
      app_role: "admin" | "user" | "partner" | "manager" | "collaborator"
      contact_role: "director" | "ubo" | "finance" | "admin" | "other"
      deadline_category:
        | "vat_return"
        | "income_tax"
        | "corporate_tax"
        | "annual_accounts"
        | "payroll"
        | "social_contributions"
        | "advance_payment"
        | "other"
      deadline_priority: "low" | "medium" | "high" | "urgent"
      deadline_status:
        | "pending"
        | "in_progress"
        | "completed"
        | "overdue"
        | "documents_requested"
        | "documents_received"
        | "prepared"
        | "under_review"
        | "filed"
      einvoice_status: "not_sent" | "queued" | "sent" | "delivered" | "rejected"
      invoice_status: "draft" | "sent" | "paid" | "cancelled"
      kyc_status: "not_started" | "in_progress" | "verified" | "expired"
      mandate_status: "active" | "inactive" | "pending"
      mandate_type:
        | "vat_returns"
        | "income_tax"
        | "corporate_tax"
        | "annual_accounts"
        | "payroll"
        | "bookkeeping"
        | "advisory"
        | "other"
      task_status: "todo" | "in_progress" | "done" | "blocked"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      aml_risk: ["low", "medium", "high"],
      app_role: ["admin", "user", "partner", "manager", "collaborator"],
      contact_role: ["director", "ubo", "finance", "admin", "other"],
      deadline_category: [
        "vat_return",
        "income_tax",
        "corporate_tax",
        "annual_accounts",
        "payroll",
        "social_contributions",
        "advance_payment",
        "other",
      ],
      deadline_priority: ["low", "medium", "high", "urgent"],
      deadline_status: [
        "pending",
        "in_progress",
        "completed",
        "overdue",
        "documents_requested",
        "documents_received",
        "prepared",
        "under_review",
        "filed",
      ],
      einvoice_status: ["not_sent", "queued", "sent", "delivered", "rejected"],
      invoice_status: ["draft", "sent", "paid", "cancelled"],
      kyc_status: ["not_started", "in_progress", "verified", "expired"],
      mandate_status: ["active", "inactive", "pending"],
      mandate_type: [
        "vat_returns",
        "income_tax",
        "corporate_tax",
        "annual_accounts",
        "payroll",
        "bookkeeping",
        "advisory",
        "other",
      ],
      task_status: ["todo", "in_progress", "done", "blocked"],
    },
  },
} as const
