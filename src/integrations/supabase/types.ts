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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
          metadata: Json
          organization_id: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: number
          metadata?: Json
          organization_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: number
          metadata?: Json
          organization_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      charges: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string | null
          due_date: string | null
          frequency: string
          id: string
          name: string
          organization_id: string
          property_id: string | null
          status: string
          unit_id: string | null
        }
        Insert: {
          amount: number
          category?: string
          created_at?: string
          description?: string | null
          due_date?: string | null
          frequency?: string
          id?: string
          name: string
          organization_id?: string
          property_id?: string | null
          status?: string
          unit_id?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          due_date?: string | null
          frequency?: string
          id?: string
          name?: string
          organization_id?: string
          property_id?: string | null
          status?: string
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "charges_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charges_organization_id_property_id_fkey"
            columns: ["organization_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "charges_organization_id_property_id_unit_id_fkey"
            columns: ["organization_id", "property_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["organization_id", "property_id", "id"]
          },
        ]
      }
      documents: {
        Row: {
          created_at: string
          document_type: string | null
          document_url: string
          id: string
          organization_id: string
          property_id: string | null
          tenant_id: string | null
          title: string
          unit_id: string | null
        }
        Insert: {
          created_at?: string
          document_type?: string | null
          document_url: string
          id?: string
          organization_id?: string
          property_id?: string | null
          tenant_id?: string | null
          title: string
          unit_id?: string | null
        }
        Update: {
          created_at?: string
          document_type?: string | null
          document_url?: string
          id?: string
          organization_id?: string
          property_id?: string | null
          tenant_id?: string | null
          title?: string
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_organization_id_property_id_fkey"
            columns: ["organization_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "documents_organization_id_property_id_unit_id_fkey"
            columns: ["organization_id", "property_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["organization_id", "property_id", "id"]
          },
          {
            foreignKeyName: "documents_organization_id_tenant_id_fkey"
            columns: ["organization_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string | null
          expense_date: string
          id: string
          organization_id: string
          payment_method: string | null
          property_id: string | null
          unit_id: string | null
        }
        Insert: {
          amount: number
          category: string
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          organization_id?: string
          payment_method?: string | null
          property_id?: string | null
          unit_id?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          organization_id?: string
          payment_method?: string | null
          property_id?: string | null
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_organization_id_property_id_fkey"
            columns: ["organization_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "expenses_organization_id_property_id_unit_id_fkey"
            columns: ["organization_id", "property_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["organization_id", "property_id", "id"]
          },
        ]
      }
      lease_documents: {
        Row: {
          created_at: string
          document_name: string
          document_type: string | null
          document_url: string
          id: string
          lease_id: string
          organization_id: string
        }
        Insert: {
          created_at?: string
          document_name: string
          document_type?: string | null
          document_url: string
          id?: string
          lease_id: string
          organization_id?: string
        }
        Update: {
          created_at?: string
          document_name?: string
          document_type?: string | null
          document_url?: string
          id?: string
          lease_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lease_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lease_documents_organization_id_lease_id_fkey"
            columns: ["organization_id", "lease_id"]
            isOneToOne: false
            referencedRelation: "leases"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      leases: {
        Row: {
          created_at: string
          deposit_amount: number
          end_date: string | null
          id: string
          monthly_rent: number
          notes: string | null
          organization_id: string
          payment_due_day: number
          payment_frequency: string
          start_date: string
          status: string
          tenant_id: string
          unit_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deposit_amount?: number
          end_date?: string | null
          id?: string
          monthly_rent: number
          notes?: string | null
          organization_id?: string
          payment_due_day?: number
          payment_frequency?: string
          start_date: string
          status?: string
          tenant_id: string
          unit_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deposit_amount?: number
          end_date?: string | null
          id?: string
          monthly_rent?: number
          notes?: string | null
          organization_id?: string
          payment_due_day?: number
          payment_frequency?: string
          start_date?: string
          status?: string
          tenant_id?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leases_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leases_organization_id_tenant_id_fkey"
            columns: ["organization_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "leases_organization_id_unit_id_fkey"
            columns: ["organization_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      maintenance_expenses: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          expense_date: string
          id: string
          maintenance_request_id: string
          organization_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          maintenance_request_id: string
          organization_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          maintenance_request_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_expenses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_expenses_organization_id_maintenance_request_i_fkey"
            columns: ["organization_id", "maintenance_request_id"]
            isOneToOne: false
            referencedRelation: "maintenance_requests"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      maintenance_requests: {
        Row: {
          created_at: string
          description: string | null
          id: string
          organization_id: string
          priority: string
          property_id: string
          reported_at: string
          resolved_at: string | null
          status: string
          title: string
          unit_id: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          organization_id?: string
          priority?: string
          property_id: string
          reported_at?: string
          resolved_at?: string | null
          status?: string
          title: string
          unit_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          organization_id?: string
          priority?: string
          property_id?: string
          reported_at?: string
          resolved_at?: string | null
          status?: string
          title?: string
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_requests_organization_id_property_id_fkey"
            columns: ["organization_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "maintenance_requests_organization_id_property_id_unit_id_fkey"
            columns: ["organization_id", "property_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["organization_id", "property_id", "id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          dedupe_key: string | null
          id: string
          is_read: boolean
          message: string | null
          notification_type: string
          organization_id: string
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          notification_type?: string
          organization_id: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          notification_type?: string
          organization_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          id: string
          logo_url: string | null
          name: string
          owner_id: string
          phone: string | null
          settings: Json
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          logo_url?: string | null
          name: string
          owner_id: string
          phone?: string | null
          settings?: Json
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          owner_id?: string
          phone?: string | null
          settings?: Json
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          address: string | null
          city: string | null
          country: string
          created_at: string
          description: string | null
          id: string
          name: string
          neighborhood: string | null
          organization_id: string
          property_type: string
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          country?: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          neighborhood?: string | null
          organization_id?: string
          property_type?: string
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          neighborhood?: string | null
          organization_id?: string
          property_type?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "properties_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      property_images: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          image_url: string
          is_primary: boolean
          organization_id: string
          property_id: string
          unit_id: string | null
        }
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url: string
          is_primary?: boolean
          organization_id?: string
          property_id: string
          unit_id?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          image_url?: string
          is_primary?: boolean
          organization_id?: string
          property_id?: string
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_images_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_organization_id_property_id_fkey"
            columns: ["organization_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "property_images_organization_id_property_id_unit_id_fkey"
            columns: ["organization_id", "property_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["organization_id", "property_id", "id"]
          },
        ]
      }
      receipt_counters: {
        Row: {
          last_number: number
          organization_id: string
        }
        Insert: {
          last_number?: number
          organization_id: string
        }
        Update: {
          last_number?: number
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipt_counters_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      receipts: {
        Row: {
          document_url: string | null
          id: string
          issued_at: string
          organization_id: string
          receipt_number: string
          rent_payment_id: string
        }
        Insert: {
          document_url?: string | null
          id?: string
          issued_at?: string
          organization_id: string
          receipt_number: string
          rent_payment_id: string
        }
        Update: {
          document_url?: string | null
          id?: string
          issued_at?: string
          organization_id?: string
          receipt_number?: string
          rent_payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_organization_id_rent_payment_id_fkey"
            columns: ["organization_id", "rent_payment_id"]
            isOneToOne: false
            referencedRelation: "rent_payments"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      rent_invoices: {
        Row: {
          amount_due: number
          amount_paid: number
          billing_period: string
          created_at: string
          due_date: string
          id: string
          lease_id: string
          organization_id: string
          status: string
          tenant_id: string
          unit_id: string
          updated_at: string
        }
        Insert: {
          amount_due: number
          amount_paid?: number
          billing_period: string
          created_at?: string
          due_date: string
          id?: string
          lease_id: string
          organization_id?: string
          status?: string
          tenant_id?: string
          unit_id?: string
          updated_at?: string
        }
        Update: {
          amount_due?: number
          amount_paid?: number
          billing_period?: string
          created_at?: string
          due_date?: string
          id?: string
          lease_id?: string
          organization_id?: string
          status?: string
          tenant_id?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rent_invoices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rent_invoices_organization_id_lease_id_fkey"
            columns: ["organization_id", "lease_id"]
            isOneToOne: false
            referencedRelation: "leases"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "rent_invoices_organization_id_tenant_id_fkey"
            columns: ["organization_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "rent_invoices_organization_id_unit_id_fkey"
            columns: ["organization_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      rent_payments: {
        Row: {
          amount: number
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          id: string
          lease_id: string
          notes: string | null
          organization_id: string
          payment_date: string
          payment_method: string
          recorded_by: string | null
          rent_invoice_id: string
          status: string
          tenant_id: string
          transaction_reference: string | null
        }
        Insert: {
          amount: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          id?: string
          lease_id?: string
          notes?: string | null
          organization_id?: string
          payment_date?: string
          payment_method?: string
          recorded_by?: string | null
          rent_invoice_id: string
          status?: string
          tenant_id?: string
          transaction_reference?: string | null
        }
        Update: {
          amount?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          id?: string
          lease_id?: string
          notes?: string | null
          organization_id?: string
          payment_date?: string
          payment_method?: string
          recorded_by?: string | null
          rent_invoice_id?: string
          status?: string
          tenant_id?: string
          transaction_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rent_payments_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rent_payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rent_payments_organization_id_lease_id_fkey"
            columns: ["organization_id", "lease_id"]
            isOneToOne: false
            referencedRelation: "leases"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "rent_payments_organization_id_rent_invoice_id_fkey"
            columns: ["organization_id", "rent_invoice_id"]
            isOneToOne: false
            referencedRelation: "rent_invoices"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "rent_payments_organization_id_tenant_id_fkey"
            columns: ["organization_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "rent_payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          months_granted: number | null
          organization_id: string
          paid_at: string
          payment_method: string
          rejection_reason: string | null
          status: string
          subscription_id: string
          transaction_reference: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          months_granted?: number | null
          organization_id: string
          paid_at?: string
          payment_method: string
          rejection_reason?: string | null
          status?: string
          subscription_id: string
          transaction_reference: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          months_granted?: number | null
          organization_id?: string
          paid_at?: string
          payment_method?: string
          rejection_reason?: string | null
          status?: string
          subscription_id?: string
          transaction_reference?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_organization_id_subscription_id_fkey"
            columns: ["organization_id", "subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "subscription_payments_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          amount: number
          billing_interval: string
          created_at: string
          currency: string
          expires_at: string | null
          grace_days: number
          id: string
          organization_id: string
          plan_name: string
          starts_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          billing_interval?: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          grace_days?: number
          id?: string
          organization_id: string
          plan_name?: string
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          billing_interval?: string
          created_at?: string
          currency?: string
          expires_at?: string | null
          grace_days?: number
          id?: string
          organization_id?: string
          plan_name?: string
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      super_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "super_admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          emergency_contact: string | null
          full_name: string
          id: string
          identification_number: string | null
          identification_type: string | null
          notes: string | null
          organization_id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          emergency_contact?: string | null
          full_name: string
          id?: string
          identification_number?: string | null
          identification_type?: string | null
          notes?: string | null
          organization_id?: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          emergency_contact?: string | null
          full_name?: string
          id?: string
          identification_number?: string | null
          identification_type?: string | null
          notes?: string | null
          organization_id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenants_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      units: {
        Row: {
          bathrooms: number | null
          bedrooms: number | null
          created_at: string
          description: string | null
          id: string
          monthly_rent: number
          organization_id: string
          property_id: string
          status: string
          surface_area: number | null
          unit_number: string
          unit_type: string
          updated_at: string
        }
        Insert: {
          bathrooms?: number | null
          bedrooms?: number | null
          created_at?: string
          description?: string | null
          id?: string
          monthly_rent?: number
          organization_id?: string
          property_id: string
          status?: string
          surface_area?: number | null
          unit_number: string
          unit_type?: string
          updated_at?: string
        }
        Update: {
          bathrooms?: number | null
          bedrooms?: number | null
          created_at?: string
          description?: string | null
          id?: string
          monthly_rent?: number
          organization_id?: string
          property_id?: string
          status?: string
          surface_area?: number | null
          unit_number?: string
          unit_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "units_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "units_organization_id_property_id_fkey"
            columns: ["organization_id", "property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
    }
    Views: {
      rent_invoices_view: {
        Row: {
          amount_due: number | null
          amount_paid: number | null
          balance: number | null
          billing_period: string | null
          created_at: string | null
          due_date: string | null
          id: string | null
          is_overdue: boolean | null
          lease_id: string | null
          organization_id: string | null
          status: string | null
          tenant_id: string | null
          unit_id: string | null
          updated_at: string | null
        }
        Relationships: []
      }
      units_view: {
        Row: {
          active_lease_id: string | null
          active_tenant_id: string | null
          bathrooms: number | null
          bedrooms: number | null
          created_at: string | null
          description: string | null
          id: string | null
          is_occupied: boolean | null
          monthly_rent: number | null
          organization_id: string | null
          property_id: string | null
          status: string | null
          surface_area: number | null
          unit_number: string | null
          unit_type: string | null
          updated_at: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_list_organizations: { Args: never; Returns: { id: string; name: string; owner_name: string; owner_email: string; phone: string; status: string; subscription_status: string; subscription_state: string; expires_at: string; created_at: string }[] }
      admin_list_subscription_payments: { Args: { p_limit?: number; p_status?: string }; Returns: { id: string; organization_id: string; organization_name: string; amount: number; currency: string; payment_method: string; transaction_reference: string; status: string; paid_at: string; verified_at: string; rejection_reason: string; months_granted: number; created_at: string }[] }
      admin_platform_stats: { Args: never; Returns: Json }
      admin_reactivate_subscription: { Args: { p_org: string }; Returns: undefined }
      admin_recent_activity: { Args: { p_limit?: number }; Returns: { created_at: string; organization_name: string; action: string; entity_type: string }[] }
      admin_recent_registrations: { Args: { p_limit?: number }; Returns: { id: string; name: string; owner_email: string; created_at: string }[] }
      admin_set_organization_status: { Args: { p_org: string; p_status: string }; Returns: undefined }
      admin_suspend_subscription: { Args: { p_org: string }; Returns: undefined }
      admin_verify_subscription_payment: { Args: { p_approve: boolean; p_payment: string; p_reason?: string }; Returns: undefined }
      can_write: { Args: { org: string }; Returns: boolean }
      cancel_rent_payment: { Args: { p_payment: string; p_reason: string }; Returns: undefined }
      create_organization: { Args: { p_address?: string; p_email?: string; p_name: string; p_phone?: string }; Returns: string }
      dashboard_summary: { Args: never; Returns: Json }
      default_organization_id: { Args: never; Returns: string }
      generate_due_invoices: { Args: { p_month?: string }; Returns: number }
      generate_rent_invoice: { Args: { p_lease: string; p_period: string }; Returns: string }
      is_owner: { Args: { org: string }; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      my_organizations: { Args: never; Returns: string[] }
      my_subscription: { Args: never; Returns: { organization_id: string; plan_name: string; amount: number; currency: string; status: string; state: string; starts_at: string; expires_at: string; grace_days: number; grace_ends_at: string; days_left: number }[] }
      refresh_lease_statuses: { Args: never; Returns: number }
      refresh_my_notifications: { Args: never; Returns: number }
      report_financial: { Args: { p_from: string; p_to: string }; Returns: Json }
      role_in: { Args: { org: string }; Returns: Database["public"]["Enums"]["org_role"] }
      submit_subscription_payment: { Args: { p_amount?: number; p_method: string; p_paid_at?: string; p_reference: string }; Returns: string }
      subscription_state: { Args: { org: string }; Returns: string }
      try_uuid: { Args: { t: string }; Returns: string }
    }
    Enums: {
      org_role: "owner"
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
      org_role: ["owner"],
    },
  },
} as const
