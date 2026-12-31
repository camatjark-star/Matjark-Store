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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          country: string
          created_at: string
          id: string
          is_default: boolean
          label: string
          latitude: number | null
          line1: string
          line2: string | null
          longitude: number | null
          phone: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city: string
          country?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label: string
          latitude?: number | null
          line1: string
          line2?: string | null
          longitude?: number | null
          phone?: string | null
          user_id: string
        }
        Update: {
          city?: string
          country?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          latitude?: number | null
          line1?: string
          line2?: string | null
          longitude?: number | null
          phone?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "addresses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_store_creation_requests: {
        Row: {
          actor_id: string
          created_at: string
          request_id: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          request_id: string
          vendor_id?: string | null
        }
        Update: {
          actor_id?: string
          created_at?: string
          request_id?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_store_creation_requests_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_store_creation_requests_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: true
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      banners: {
        Row: {
          created_at: string
          created_by: string | null
          display_duration_seconds: number
          ends_at: string | null
          id: string
          image_desktop: string
          image_mobile: string | null
          is_active: boolean
          sort_order: number
          starts_at: string | null
          target_url: string | null
          title: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_duration_seconds?: number
          ends_at?: string | null
          id?: string
          image_desktop: string
          image_mobile?: string | null
          is_active?: boolean
          sort_order?: number
          starts_at?: string | null
          target_url?: string | null
          title?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_duration_seconds?: number
          ends_at?: string | null
          id?: string
          image_desktop?: string
          image_mobile?: string | null
          is_active?: boolean
          sort_order?: number
          starts_at?: string | null
          target_url?: string | null
          title?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "banners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_items: {
        Row: {
          cart_id: string
          id: string
          notes: string | null
          product_id: string
          quantity: number
          unit_price: number
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          id?: string
          notes?: string | null
          product_id: string
          quantity: number
          unit_price: number
          variant_id?: string | null
        }
        Update: {
          cart_id?: string
          id?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          unit_price?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          coupon_id: string | null
          created_at: string
          id: string
          notes: string | null
          tip_amount: number
          updated_at: string
          user_id: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          coupon_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          tip_amount?: number
          updated_at?: string
          user_id: string
          vendor_id?: string | null
        }
        Update: {
          coupon_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          tip_amount?: number
          updated_at?: string
          user_id?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "carts_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "carts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "carts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          default_inventory_mode: string
          description: NonNullable<Json>
          id: string
          image_url: string | null
          is_active: boolean
          name: NonNullable<Json>
          parent_id: string | null
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_inventory_mode?: string
          description?: NonNullable<Json>
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: NonNullable<Json>
          parent_id?: string | null
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          default_inventory_mode?: string
          description?: NonNullable<Json>
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: NonNullable<Json>
          parent_id?: string | null
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      codpartner_connections: {
        Row: {
          access_token_ciphertext: string | null
          access_token_expires_at: string | null
          created_at: string
          created_by: string | null
          currency: string | null
          customer_country: string | null
          enabled: boolean
          id: number
          last_error_code: string | null
          last_sync_at: string | null
          last_tested_at: string | null
          refresh_token_ciphertext: string | null
          shipping_areas_synced_at: string | null
          status: string
          updated_at: string
          updated_by: string | null
          webhook_registered_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_token_ciphertext?: string | null
          access_token_expires_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_country?: string | null
          enabled?: boolean
          id?: number
          last_error_code?: string | null
          last_sync_at?: string | null
          last_tested_at?: string | null
          refresh_token_ciphertext?: string | null
          shipping_areas_synced_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          webhook_registered_at?: string | null
        }
        Update: {
          access_token_ciphertext?: string | null
          access_token_expires_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_country?: string | null
          enabled?: boolean
          id?: number
          last_error_code?: string | null
          last_sync_at?: string | null
          last_tested_at?: string | null
          refresh_token_ciphertext?: string | null
          shipping_areas_synced_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          webhook_registered_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "codpartner_connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "codpartner_connections_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      codpartner_orders: {
        Row: {
          attempt_count: number
          created_at: string
          created_by: string | null
          delivered_at: string | null
          external_id: number | null
          external_reference: string | null
          fulfilled_at: string | null
          id: string
          kind: string
          last_attempt_at: string | null
          last_error_code: string | null
          order_id: string
          order_status: string | null
          sent_at: string | null
          shipment_status: string | null
          shipped_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          external_id?: number | null
          external_reference?: string | null
          fulfilled_at?: string | null
          id?: string
          kind: string
          last_attempt_at?: string | null
          last_error_code?: string | null
          order_id: string
          order_status?: string | null
          sent_at?: string | null
          shipment_status?: string | null
          shipped_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          external_id?: number | null
          external_reference?: string | null
          fulfilled_at?: string | null
          id?: string
          kind?: string
          last_attempt_at?: string | null
          last_error_code?: string | null
          order_id?: string
          order_status?: string | null
          sent_at?: string | null
          shipment_status?: string | null
          shipped_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "codpartner_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "codpartner_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      codpartner_shipping_areas: {
        Row: {
          city_name: string
          country_name: string
          fetched_at: string
          zones: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          city_name: string
          country_name: string
          fetched_at?: string
          zones?: NonNullable<Json>
        }
        Update: {
          city_name?: string
          country_name?: string
          fetched_at?: string
          zones?: NonNullable<Json>
        }
        Relationships: []
      }
      codpartner_shipping_mappings: {
        Row: {
          internal_city: string
          internal_country: string
          partner_city: string
          partner_country: string
          partner_zone: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          internal_city: string
          internal_country: string
          partner_city: string
          partner_country: string
          partner_zone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          internal_city?: string
          internal_country?: string
          partner_city?: string
          partner_country?: string
          partner_zone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "codpartner_shipping_mappings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      codpartner_sync_logs: {
        Row: {
          created_at: string
          created_by: string | null
          error_code: string | null
          id: string
          operation: string
          order_id: string | null
          outcome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          error_code?: string | null
          id?: string
          operation: string
          order_id?: string | null
          outcome: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error_code?: string | null
          id?: string
          operation?: string
          order_id?: string | null
          outcome?: string
        }
        Relationships: [
          {
            foreignKeyName: "codpartner_sync_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "codpartner_sync_logs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      codpartner_webhook_events: {
        Row: {
          delivered_at: string | null
          event_hash: string
          external_reference: string
          fulfilled_at: string | null
          id: string
          order_status: string
          payload: NonNullable<Json>
          processed_at: string | null
          processing_error: string | null
          received_at: string
          shipment_status: string
          shipped_at: string | null
        }
        ComputedFields: never
        Insert: {
          delivered_at?: string | null
          event_hash: string
          external_reference: string
          fulfilled_at?: string | null
          id?: string
          order_status: string
          payload: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
          shipment_status: string
          shipped_at?: string | null
        }
        Update: {
          delivered_at?: string | null
          event_hash?: string
          external_reference?: string
          fulfilled_at?: string | null
          id?: string
          order_status?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
          shipment_status?: string
          shipped_at?: string | null
        }
        Relationships: []
      }
      commission_rules: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          ends_at: string | null
          fixed_fee: number
          id: string
          is_active: boolean
          rate_percent: number
          starts_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          fixed_fee?: number
          id?: string
          is_active?: boolean
          rate_percent: number
          starts_at?: string
          vendor_id?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          fixed_fee?: number
          id?: string
          is_active?: boolean
          rate_percent?: number
          starts_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commission_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_rules_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      coupon_usages: {
        Row: {
          coupon_id: string
          created_at: string
          discount_amount: number
          id: string
          parent_order_id: string
          user_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          coupon_id: string
          created_at?: string
          discount_amount: number
          id?: string
          parent_order_id: string
          user_id: string
          vendor_id: string
        }
        Update: {
          coupon_id?: string
          created_at?: string
          discount_amount?: number
          id?: string
          parent_order_id?: string
          user_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_usages_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_usages_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "parent_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_usages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_usages_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          category_id: string | null
          code: string
          created_at: string
          currency: string
          discount_type: string
          discount_value: number
          ends_at: string | null
          id: string
          is_active: boolean
          max_discount_amount: number | null
          min_order_amount: number
          per_customer_limit: number | null
          product_id: string | null
          starts_at: string
          usage_limit: number | null
          used_count: number
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          code: string
          created_at?: string
          currency?: string
          discount_type: string
          discount_value: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          per_customer_limit?: number | null
          product_id?: string | null
          starts_at?: string
          usage_limit?: number | null
          used_count?: number
          vendor_id?: string | null
        }
        Update: {
          category_id?: string | null
          code?: string
          created_at?: string
          currency?: string
          discount_type?: string
          discount_value?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          per_customer_limit?: number | null
          product_id?: string | null
          starts_at?: string
          usage_limit?: number | null
          used_count?: number
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupons_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupons_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "coupons_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupons_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      currencies: {
        Row: {
          code: string
          created_at: string
          decimal_places: number
          is_active: boolean
          is_base: boolean
          is_default: boolean
          name_ar: string
          name_en: string
          rate_to_base: number | null
          symbol: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          decimal_places?: number
          is_active?: boolean
          is_base?: boolean
          is_default?: boolean
          name_ar: string
          name_en: string
          rate_to_base?: number | null
          symbol: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          decimal_places?: number
          is_active?: boolean
          is_base?: boolean
          is_default?: boolean
          name_ar?: string
          name_en?: string
          rate_to_base?: number | null
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      currency_rate_history: {
        Row: {
          changed_by: string | null
          created_at: string
          currency_code: string
          id: string
          note: string
          previous_rate_to_base: number | null
          rate_to_base: number
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          currency_code: string
          id?: string
          note?: string
          previous_rate_to_base?: number | null
          rate_to_base: number
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          currency_code?: string
          id?: string
          note?: string
          previous_rate_to_base?: number | null
          rate_to_base?: number
        }
        Relationships: [
          {
            foreignKeyName: "currency_rate_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "currency_rate_history_currency_code_fkey"
            columns: ["currency_code"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
        ]
      }
      delivery_assignment_events: {
        Row: {
          actor_id: string | null
          created_at: string
          delivery_driver_type: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          order_id: string
          platform_driver_id: string | null
          store_driver_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          delivery_driver_type: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          order_id: string
          platform_driver_id?: string | null
          store_driver_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          delivery_driver_type?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          order_id?: string
          platform_driver_id?: string | null
          store_driver_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_assignment_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_assignment_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_assignment_events_platform_driver_id_fkey"
            columns: ["platform_driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_assignment_events_store_driver_id_fkey"
            columns: ["store_driver_id"]
            isOneToOne: false
            referencedRelation: "store_drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_tracking: {
        Row: {
          created_at: string
          driver_id: string
          heading: number | null
          id: string
          latitude: number
          longitude: number
          order_id: string
          speed: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          driver_id: string
          heading?: number | null
          id?: string
          latitude: number
          longitude: number
          order_id: string
          speed?: number | null
        }
        Update: {
          created_at?: string
          driver_id?: string
          heading?: number | null
          id?: string
          latitude?: number
          longitude?: number
          order_id?: string
          speed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_tracking_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_tracking_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_zones: {
        Row: {
          currency: string
          eta_days_max: number | null
          eta_days_min: number | null
          fee: number
          free_shipping_minimum: number | null
          id: string
          is_active: boolean
          max_orders_per_day: number | null
          min_order_amount: number
          name: string
          polygon: NonNullable<Json>
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          currency?: string
          eta_days_max?: number | null
          eta_days_min?: number | null
          fee?: number
          free_shipping_minimum?: number | null
          id?: string
          is_active?: boolean
          max_orders_per_day?: number | null
          min_order_amount?: number
          name: string
          polygon: NonNullable<Json>
          vendor_id?: string | null
        }
        Update: {
          currency?: string
          eta_days_max?: number | null
          eta_days_min?: number | null
          fee?: number
          free_shipping_minimum?: number | null
          id?: string
          is_active?: boolean
          max_orders_per_day?: number | null
          min_order_amount?: number
          name?: string
          polygon?: NonNullable<Json>
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_zones_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "delivery_zones_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_applications: {
        Row: {
          applicant_id: string
          created_at: string
          district: string
          email: string
          full_name: string
          governorate: string
          home_address: string
          id: string
          phone: string
          phone_normalized: string | null
          plate_number: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submission_version: number
          terms_accepted_at: string
          terms_version: string
          updated_at: string
          vehicle_model: string
          vehicle_type: string
          work_areas: string[]
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          created_at?: string
          district: string
          email: string
          full_name: string
          governorate: string
          home_address: string
          id?: string
          phone: string
          phone_normalized?: never
          plate_number: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submission_version?: number
          terms_accepted_at: string
          terms_version: string
          updated_at?: string
          vehicle_model: string
          vehicle_type: string
          work_areas?: string[]
        }
        Update: {
          applicant_id?: string
          created_at?: string
          district?: string
          email?: string
          full_name?: string
          governorate?: string
          home_address?: string
          id?: string
          phone?: string
          phone_normalized?: never
          plate_number?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submission_version?: number
          terms_accepted_at?: string
          terms_version?: string
          updated_at?: string
          vehicle_model?: string
          vehicle_type?: string
          work_areas?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "driver_applications_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_applications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_assignment_history: {
        Row: {
          actor_id: string | null
          assignment_version: number
          created_at: string
          id: string
          new_driver_id: string | null
          order_id: string
          previous_driver_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          assignment_version: number
          created_at?: string
          id?: string
          new_driver_id?: string | null
          order_id: string
          previous_driver_id?: string | null
        }
        Update: {
          actor_id?: string | null
          assignment_version?: number
          created_at?: string
          id?: string
          new_driver_id?: string | null
          order_id?: string
          previous_driver_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "driver_assignment_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_assignment_history_new_driver_id_fkey"
            columns: ["new_driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_assignment_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_assignment_history_previous_driver_id_fkey"
            columns: ["previous_driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_delivery_offers: {
        Row: {
          driver_id: string
          expires_at: string
          id: string
          offer_number: number
          offered_at: string
          order_id: string
          responded_at: string | null
          response_note: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          driver_id: string
          expires_at: string
          id?: string
          offer_number: number
          offered_at?: string
          order_id: string
          responded_at?: string | null
          response_note?: string | null
          status?: string
        }
        Update: {
          driver_id?: string
          expires_at?: string
          id?: string
          offer_number?: number
          offered_at?: string
          order_id?: string
          responded_at?: string | null
          response_note?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_delivery_offers_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_delivery_offers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_delivery_stage_events: {
        Row: {
          driver_id: string
          id: string
          occurred_at: string
          order_id: string
          stage: string
        }
        ComputedFields: never
        Insert: {
          driver_id: string
          id?: string
          occurred_at?: string
          order_id: string
          stage: string
        }
        Update: {
          driver_id?: string
          id?: string
          occurred_at?: string
          order_id?: string
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_delivery_stage_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_documents: {
        Row: {
          applicant_id: string
          application_id: string
          content_type: string
          document_type: string
          file_size_bytes: number
          id: string
          storage_path: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          application_id: string
          content_type: string
          document_type: string
          file_size_bytes: number
          id?: string
          storage_path: string
          uploaded_at?: string
        }
        Update: {
          applicant_id?: string
          application_id?: string
          content_type?: string
          document_type?: string
          file_size_bytes?: number
          id?: string
          storage_path?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_documents_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "driver_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_earnings: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          created_by: string
          currency: string
          driver_id: string
          id: string
          order_id: string
          paid_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          created_at?: string
          created_by: string
          currency?: string
          driver_id: string
          id?: string
          order_id: string
          paid_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          created_by?: string
          currency?: string
          driver_id?: string
          id?: string
          order_id?: string
          paid_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_earnings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_earnings_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_earnings_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_profiles: {
        Row: {
          application_id: string
          availability_status: string
          created_at: string
          district: string
          driver_type: string
          governorate: string
          home_address: string
          last_latitude: number | null
          last_longitude: number | null
          last_seen_at: string | null
          phone: string
          plate_number: string
          updated_at: string
          user_id: string
          vehicle_model: string
          vehicle_type: string
          work_areas: string[]
        }
        ComputedFields: never
        Insert: {
          application_id: string
          availability_status?: string
          created_at?: string
          district: string
          driver_type?: string
          governorate: string
          home_address: string
          last_latitude?: number | null
          last_longitude?: number | null
          last_seen_at?: string | null
          phone: string
          plate_number: string
          updated_at?: string
          user_id: string
          vehicle_model: string
          vehicle_type: string
          work_areas?: string[]
        }
        Update: {
          application_id?: string
          availability_status?: string
          created_at?: string
          district?: string
          driver_type?: string
          governorate?: string
          home_address?: string
          last_latitude?: number | null
          last_longitude?: number | null
          last_seen_at?: string | null
          phone?: string
          plate_number?: string
          updated_at?: string
          user_id?: string
          vehicle_model?: string
          vehicle_type?: string
          work_areas?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "driver_profiles_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "driver_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_ratings: {
        Row: {
          comment: string | null
          created_at: string
          customer_id: string
          driver_id: string
          id: string
          order_id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          customer_id: string
          driver_id: string
          id?: string
          order_id: string
          rating: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          customer_id?: string
          driver_id?: string
          id?: string
          order_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "driver_ratings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_ratings_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_ratings_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          product_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      global_background_jobs: {
        Row: {
          attempts: number
          created_at: string
          id: string
          idempotency_key: string
          job_type: string
          last_error_at: string | null
          last_error_code: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          payload: NonNullable<Json>
          provider_id: string | null
          run_after: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          idempotency_key: string
          job_type: string
          last_error_at?: string | null
          last_error_code?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: NonNullable<Json>
          provider_id?: string | null
          run_after?: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          idempotency_key?: string
          job_type?: string
          last_error_at?: string | null
          last_error_code?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: NonNullable<Json>
          provider_id?: string | null
          run_after?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_background_jobs_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_category_stores: {
        Row: {
          category_id: string
          created_at: string
          description: NonNullable<Json>
          id: string
          image_url: string | null
          name: NonNullable<Json>
          status: string
          store_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          description?: NonNullable<Json>
          id?: string
          image_url?: string | null
          name?: NonNullable<Json>
          status?: string
          store_slug: string
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: NonNullable<Json>
          id?: string
          image_url?: string | null
          name?: NonNullable<Json>
          status?: string
          store_slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_category_stores_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: true
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      global_dropship_providers: {
        Row: {
          approved_permissions: string[]
          capabilities: NonNullable<Json>
          created_at: string
          display_name: string
          health_result: NonNullable<Json>
          health_status: string | null
          id: string
          integration_status: string
          last_error_code: string | null
          last_health_check_at: string | null
          last_verified_at: string | null
          public_status_message: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_permissions?: string[]
          capabilities?: NonNullable<Json>
          created_at?: string
          display_name: string
          health_result?: NonNullable<Json>
          health_status?: string | null
          id: string
          integration_status?: string
          last_error_code?: string | null
          last_health_check_at?: string | null
          last_verified_at?: string | null
          public_status_message?: string
          updated_at?: string
        }
        Update: {
          approved_permissions?: string[]
          capabilities?: NonNullable<Json>
          created_at?: string
          display_name?: string
          health_result?: NonNullable<Json>
          health_status?: string | null
          id?: string
          integration_status?: string
          last_error_code?: string | null
          last_health_check_at?: string | null
          last_verified_at?: string | null
          public_status_message?: string
          updated_at?: string
        }
        Relationships: []
      }
      global_dropship_suppliers: {
        Row: {
          created_at: string
          created_by: string | null
          display_name: string
          external_supplier_id: string | null
          id: string
          notes: string
          provider_id: string
          public_profile_url: string | null
          source_country: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_name: string
          external_supplier_id?: string | null
          id?: string
          notes?: string
          provider_id: string
          public_profile_url?: string | null
          source_country?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_name?: string
          external_supplier_id?: string | null
          id?: string
          notes?: string
          provider_id?: string
          public_profile_url?: string | null
          source_country?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_dropship_suppliers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_dropship_suppliers_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_financial_entries: {
        Row: {
          actor_id: string | null
          amount: number
          base_amount: number
          created_at: string
          currency: string
          entry_state: string
          entry_type: string
          fulfillment_id: string
          fx_rate: number
          id: string
          idempotency_key: string
          notes: string
          order_id: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount: number
          base_amount: number
          created_at?: string
          currency: string
          entry_state?: string
          entry_type: string
          fulfillment_id: string
          fx_rate: number
          id?: string
          idempotency_key: string
          notes?: string
          order_id: string
          reference?: string | null
        }
        Update: {
          actor_id?: string | null
          amount?: number
          base_amount?: number
          created_at?: string
          currency?: string
          entry_state?: string
          entry_type?: string
          fulfillment_id?: string
          fx_rate?: number
          id?: string
          idempotency_key?: string
          notes?: string
          order_id?: string
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_financial_entries_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_financial_entries_fulfillment_id_fkey"
            columns: ["fulfillment_id"]
            isOneToOne: false
            referencedRelation: "global_fulfillments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_financial_entries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      global_fulfillment_items: {
        Row: {
          created_at: string
          currency_snapshot: string
          external_product_id: string | null
          external_variant_id: string | null
          fulfillment_id: string
          fx_rate_snapshot: number
          id: string
          product_id: string | null
          quantity: number
          sale_price_snapshot: number
          supplier_cost_snapshot: number
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency_snapshot: string
          external_product_id?: string | null
          external_variant_id?: string | null
          fulfillment_id: string
          fx_rate_snapshot: number
          id?: string
          product_id?: string | null
          quantity: number
          sale_price_snapshot: number
          supplier_cost_snapshot: number
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          currency_snapshot?: string
          external_product_id?: string | null
          external_variant_id?: string | null
          fulfillment_id?: string
          fx_rate_snapshot?: number
          id?: string
          product_id?: string | null
          quantity?: number
          sale_price_snapshot?: number
          supplier_cost_snapshot?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_fulfillment_items_fulfillment_id_fkey"
            columns: ["fulfillment_id"]
            isOneToOne: false
            referencedRelation: "global_fulfillments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_fulfillment_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_fulfillment_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "global_product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      global_fulfillments: {
        Row: {
          actual_product_cost: number | null
          actual_product_currency: string | null
          carrier_name: string | null
          cash_collected_snapshot_egp: number
          cash_on_delivery_amount_snapshot_egp: number
          created_at: string
          currency_snapshot: string
          customer_shipping_fee_snapshot_egp: number
          customer_subtotal_snapshot_egp: number
          customer_tax_snapshot_egp: number
          customer_total_snapshot_egp: number
          delivered_at: string | null
          destination_country: string | null
          estimated_delivery_at: string | null
          expected_delivery_from: string | null
          expected_delivery_to: string | null
          external_purchase_reference: string | null
          fx_rate_snapshot: number
          id: string
          idempotency_key: string
          items_snapshot: NonNullable<Json>
          manual_purchase_document_path: string | null
          manual_purchase_note: string
          order_id: string
          origin_country: string | null
          origin_country_snapshot: string | null
          product_cost_snapshot: number
          provider_id: string
          provider_order_reference: string | null
          purchase_approved_at: string | null
          purchase_approved_by: string | null
          purchased_at: string | null
          remaining_balance_snapshot_egp: number
          shipping_cost_snapshot: number
          shipping_deposit_amount_snapshot_egp: number
          shipping_deposit_rate_snapshot_percent: number
          status: string
          supplier_id: string
          tracking_number: string | null
          tracking_url: string | null
          transfer_collected_snapshot_egp: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_product_cost?: number | null
          actual_product_currency?: string | null
          carrier_name?: string | null
          cash_collected_snapshot_egp?: number
          cash_on_delivery_amount_snapshot_egp?: number
          created_at?: string
          currency_snapshot: string
          customer_shipping_fee_snapshot_egp?: number
          customer_subtotal_snapshot_egp?: number
          customer_tax_snapshot_egp?: number
          customer_total_snapshot_egp?: number
          delivered_at?: string | null
          destination_country?: string | null
          estimated_delivery_at?: string | null
          expected_delivery_from?: string | null
          expected_delivery_to?: string | null
          external_purchase_reference?: string | null
          fx_rate_snapshot: number
          id?: string
          idempotency_key: string
          items_snapshot: NonNullable<Json>
          manual_purchase_document_path?: string | null
          manual_purchase_note?: string
          order_id: string
          origin_country?: string | null
          origin_country_snapshot?: string | null
          product_cost_snapshot: number
          provider_id: string
          provider_order_reference?: string | null
          purchase_approved_at?: string | null
          purchase_approved_by?: string | null
          purchased_at?: string | null
          remaining_balance_snapshot_egp?: number
          shipping_cost_snapshot: number
          shipping_deposit_amount_snapshot_egp?: number
          shipping_deposit_rate_snapshot_percent?: number
          status?: string
          supplier_id: string
          tracking_number?: string | null
          tracking_url?: string | null
          transfer_collected_snapshot_egp?: number
          updated_at?: string
        }
        Update: {
          actual_product_cost?: number | null
          actual_product_currency?: string | null
          carrier_name?: string | null
          cash_collected_snapshot_egp?: number
          cash_on_delivery_amount_snapshot_egp?: number
          created_at?: string
          currency_snapshot?: string
          customer_shipping_fee_snapshot_egp?: number
          customer_subtotal_snapshot_egp?: number
          customer_tax_snapshot_egp?: number
          customer_total_snapshot_egp?: number
          delivered_at?: string | null
          destination_country?: string | null
          estimated_delivery_at?: string | null
          expected_delivery_from?: string | null
          expected_delivery_to?: string | null
          external_purchase_reference?: string | null
          fx_rate_snapshot?: number
          id?: string
          idempotency_key?: string
          items_snapshot?: NonNullable<Json>
          manual_purchase_document_path?: string | null
          manual_purchase_note?: string
          order_id?: string
          origin_country?: string | null
          origin_country_snapshot?: string | null
          product_cost_snapshot?: number
          provider_id?: string
          provider_order_reference?: string | null
          purchase_approved_at?: string | null
          purchase_approved_by?: string | null
          purchased_at?: string | null
          remaining_balance_snapshot_egp?: number
          shipping_cost_snapshot?: number
          shipping_deposit_amount_snapshot_egp?: number
          shipping_deposit_rate_snapshot_percent?: number
          status?: string
          supplier_id?: string
          tracking_number?: string | null
          tracking_url?: string | null
          transfer_collected_snapshot_egp?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_fulfillments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_fulfillments_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_fulfillments_purchase_approved_by_fkey"
            columns: ["purchase_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_fulfillments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_import_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          duplicate_count: number
          error_count: number
          error_summary: NonNullable<Json>
          id: string
          idempotency_key: string
          imported_count: number
          input_count: number
          provider_id: string
          requested_by: string | null
          source_type: string
          started_at: string | null
          status: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          duplicate_count?: number
          error_count?: number
          error_summary?: NonNullable<Json>
          id?: string
          idempotency_key: string
          imported_count?: number
          input_count?: number
          provider_id: string
          requested_by?: string | null
          source_type: string
          started_at?: string | null
          status?: string
          supplier_id?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duplicate_count?: number
          error_count?: number
          error_summary?: NonNullable<Json>
          id?: string
          idempotency_key?: string
          imported_count?: number
          input_count?: number
          provider_id?: string
          requested_by?: string | null
          source_type?: string
          started_at?: string | null
          status?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_import_jobs_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_import_jobs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_import_jobs_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_import_list_products: {
        Row: {
          added_at: string
          added_by: string | null
          list_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          list_id: string
          product_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          list_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_import_list_products_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_import_list_products_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "global_import_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_import_list_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      global_import_lists: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_import_lists_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      global_international_shipments: {
        Row: {
          carrier_name: string | null
          created_at: string
          currency: string
          current_status: string
          destination_country: string | null
          estimated_delivery_at: string | null
          fulfillment_id: string
          id: string
          last_update_at: string
          origin_country: string | null
          shipping_cost: number
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier_name?: string | null
          created_at?: string
          currency?: string
          current_status?: string
          destination_country?: string | null
          estimated_delivery_at?: string | null
          fulfillment_id: string
          id?: string
          last_update_at?: string
          origin_country?: string | null
          shipping_cost?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
        }
        Update: {
          carrier_name?: string | null
          created_at?: string
          currency?: string
          current_status?: string
          destination_country?: string | null
          estimated_delivery_at?: string | null
          fulfillment_id?: string
          id?: string
          last_update_at?: string
          origin_country?: string | null
          shipping_cost?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_international_shipments_fulfillment_id_fkey"
            columns: ["fulfillment_id"]
            isOneToOne: true
            referencedRelation: "global_fulfillments"
            referencedColumns: ["id"]
          },
        ]
      }
      global_moq_rules: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          minimum_order_value_egp: number | null
          minimum_quantity: number | null
          name: string
          product_id: string | null
          provider_id: string | null
          scope: string
          supplier_id: string | null
          updated_at: string
          updated_by: string | null
          variant_id: string | null
          warehouse_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          minimum_order_value_egp?: number | null
          minimum_quantity?: number | null
          name: string
          product_id?: string | null
          provider_id?: string | null
          scope: string
          supplier_id?: string | null
          updated_at?: string
          updated_by?: string | null
          variant_id?: string | null
          warehouse_id?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          minimum_order_value_egp?: number | null
          minimum_quantity?: number | null
          name?: string
          product_id?: string | null
          provider_id?: string | null
          scope?: string
          supplier_id?: string | null
          updated_at?: string
          updated_by?: string | null
          variant_id?: string | null
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_moq_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_moq_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_moq_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_moq_rules_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_moq_rules_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_moq_rules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_moq_rules_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_moq_rules_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      global_order_shipping_groups: {
        Row: {
          charge_rate_percent: number
          created_at: string
          customer_shipping_fee_egp: number
          origin_country: string
          parent_order_id: string
          supplier_shipping_egp: number
        }
        ComputedFields: never
        Insert: {
          charge_rate_percent: number
          created_at?: string
          customer_shipping_fee_egp: number
          origin_country: string
          parent_order_id: string
          supplier_shipping_egp: number
        }
        Update: {
          charge_rate_percent?: number
          created_at?: string
          customer_shipping_fee_egp?: number
          origin_country?: string
          parent_order_id?: string
          supplier_shipping_egp?: number
        }
        Relationships: [
          {
            foreignKeyName: "global_order_shipping_groups_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "parent_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      global_price_rules: {
        Row: {
          allow_loss: boolean
          category_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          method: string
          priority: number
          product_id: string | null
          provider_id: string | null
          scope: string
          supplier_id: string | null
          updated_at: string
          value: number
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          allow_loss?: boolean
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          method: string
          priority?: number
          product_id?: string | null
          provider_id?: string | null
          scope: string
          supplier_id?: string | null
          updated_at?: string
          value?: number
          variant_id?: string | null
        }
        Update: {
          allow_loss?: boolean
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          method?: string
          priority?: number
          product_id?: string | null
          provider_id?: string | null
          scope?: string
          supplier_id?: string | null
          updated_at?: string
          value?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_price_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_price_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_price_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_price_rules_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_price_rules_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_price_rules_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_price_rules_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      global_product_images: {
        Row: {
          created_at: string
          deleted_at: string | null
          external_image_id: string | null
          id: string
          is_primary: boolean
          product_id: string
          sort_order: number
          source_url: string
          stored_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          external_image_id?: string | null
          id?: string
          is_primary?: boolean
          product_id: string
          sort_order?: number
          source_url: string
          stored_url?: string | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          external_image_id?: string | null
          id?: string
          is_primary?: boolean
          product_id?: string
          sort_order?: number
          source_url?: string
          stored_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      global_product_import_attempts: {
        Row: {
          created_at: string
          created_by: string | null
          error_code: string | null
          external_product_id: string
          id: string
          list_id: string | null
          product_id: string | null
          provider_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          error_code?: string | null
          external_product_id: string
          id?: string
          list_id?: string | null
          product_id?: string | null
          provider_id: string
          status: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error_code?: string | null
          external_product_id?: string
          id?: string
          list_id?: string | null
          product_id?: string | null
          provider_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_product_import_attempts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_import_attempts_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "global_import_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_import_attempts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_import_attempts_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_product_prices: {
        Row: {
          captured_at: string
          currency: string
          fx_rate: number
          id: string
          landed_cost_egp: number
          margin_percent: number
          pricing_snapshot: NonNullable<Json>
          product_id: string
          sale_price_egp: number
          shipping_cost: number
          supplier_cost: number
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          currency: string
          fx_rate: number
          id?: string
          landed_cost_egp: number
          margin_percent?: number
          pricing_snapshot?: NonNullable<Json>
          product_id: string
          sale_price_egp: number
          shipping_cost?: number
          supplier_cost: number
          variant_id?: string | null
        }
        Update: {
          captured_at?: string
          currency?: string
          fx_rate?: number
          id?: string
          landed_cost_egp?: number
          margin_percent?: number
          pricing_snapshot?: NonNullable<Json>
          product_id?: string
          sale_price_egp?: number
          shipping_cost?: number
          supplier_cost?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_prices_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "global_product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      global_product_sources: {
        Row: {
          allow_loss: boolean
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          external_product_id: string
          fx_rate: number
          international_shipping_cost: number
          known_fees: number
          landed_cost_snapshot: number
          last_synced_at: string | null
          localized_payload: NonNullable<Json>
          margin_percent: number
          original_description: NonNullable<Json>
          original_name: NonNullable<Json>
          original_payload: NonNullable<Json>
          pricing_rule_snapshot: NonNullable<Json>
          product_id: string
          provider_id: string
          sale_price_snapshot: number
          source_status: string
          source_url: string | null
          source_variants: NonNullable<Json>
          supplier_cost: number
          supplier_currency: string
          supplier_id: string
          synced_stock: number
          translation_error_code: string | null
          translation_status: string
          translation_updated_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_loss?: boolean
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          external_product_id: string
          fx_rate: number
          international_shipping_cost?: number
          known_fees?: number
          landed_cost_snapshot: number
          last_synced_at?: string | null
          localized_payload?: NonNullable<Json>
          margin_percent?: number
          original_description?: NonNullable<Json>
          original_name?: NonNullable<Json>
          original_payload?: NonNullable<Json>
          pricing_rule_snapshot?: NonNullable<Json>
          product_id: string
          provider_id: string
          sale_price_snapshot: number
          source_status?: string
          source_url?: string | null
          source_variants?: NonNullable<Json>
          supplier_cost: number
          supplier_currency: string
          supplier_id: string
          synced_stock?: number
          translation_error_code?: string | null
          translation_status?: string
          translation_updated_at?: string | null
          updated_at?: string
        }
        Update: {
          allow_loss?: boolean
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          external_product_id?: string
          fx_rate?: number
          international_shipping_cost?: number
          known_fees?: number
          landed_cost_snapshot?: number
          last_synced_at?: string | null
          localized_payload?: NonNullable<Json>
          margin_percent?: number
          original_description?: NonNullable<Json>
          original_name?: NonNullable<Json>
          original_payload?: NonNullable<Json>
          pricing_rule_snapshot?: NonNullable<Json>
          product_id?: string
          provider_id?: string
          sale_price_snapshot?: number
          source_status?: string
          source_url?: string | null
          source_variants?: NonNullable<Json>
          supplier_cost?: number
          supplier_currency?: string
          supplier_id?: string
          synced_stock?: number
          translation_error_code?: string | null
          translation_status?: string
          translation_updated_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_product_sources_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_sources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_sources_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_sources_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_sources_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_product_sync_logs: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          error_code: string | null
          external_product_id: string | null
          id: string
          idempotency_key: string | null
          product_id: string | null
          provider_id: string
          response_metadata: NonNullable<Json>
          started_at: string
          status: string
          sync_type: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          error_code?: string | null
          external_product_id?: string | null
          id?: string
          idempotency_key?: string | null
          product_id?: string | null
          provider_id: string
          response_metadata?: NonNullable<Json>
          started_at?: string
          status: string
          sync_type: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          error_code?: string | null
          external_product_id?: string | null
          id?: string
          idempotency_key?: string | null
          product_id?: string | null
          provider_id?: string
          response_metadata?: NonNullable<Json>
          started_at?: string
          status?: string
          sync_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_product_sync_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_sync_logs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_product_sync_logs_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_product_variants: {
        Row: {
          created_at: string
          deleted_at: string | null
          external_variant_id: string
          id: string
          is_available: boolean
          name: NonNullable<Json>
          original_payload: NonNullable<Json>
          product_id: string
          sku: string | null
          stock_quantity: number
          supplier_currency: string
          supplier_price: number
          supplier_shipping: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          external_variant_id: string
          id?: string
          is_available?: boolean
          name?: NonNullable<Json>
          original_payload?: NonNullable<Json>
          product_id: string
          sku?: string | null
          stock_quantity?: number
          supplier_currency: string
          supplier_price: number
          supplier_shipping?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          external_variant_id?: string
          id?: string
          is_available?: boolean
          name?: NonNullable<Json>
          original_payload?: NonNullable<Json>
          product_id?: string
          sku?: string | null
          stock_quantity?: number
          supplier_currency?: string
          supplier_price?: number
          supplier_shipping?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      global_provider_credentials: {
        Row: {
          ciphertext: string
          key_version: string
          provider_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ciphertext: string
          key_version?: string
          provider_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ciphertext?: string
          key_version?: string
          provider_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_provider_credentials_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: true
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_provider_credentials_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      global_provider_health_checks: {
        Row: {
          actor_id: string | null
          api_request: string
          authentication: string
          created_at: string
          id: string
          provider_id: string
          response_metadata: NonNullable<Json>
          response_time_ms: number | null
          safe_message: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          api_request?: string
          authentication?: string
          created_at?: string
          id?: string
          provider_id: string
          response_metadata?: NonNullable<Json>
          response_time_ms?: number | null
          safe_message?: string
          status: string
        }
        Update: {
          actor_id?: string | null
          api_request?: string
          authentication?: string
          created_at?: string
          id?: string
          provider_id?: string
          response_metadata?: NonNullable<Json>
          response_time_ms?: number | null
          safe_message?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_provider_health_checks_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_provider_health_checks_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_shipment_events: {
        Row: {
          description: string
          event_key: string
          fulfillment_id: string
          id: string
          location: NonNullable<Json>
          occurred_at: string
          received_at: string
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          description?: string
          event_key: string
          fulfillment_id: string
          id?: string
          location?: NonNullable<Json>
          occurred_at: string
          received_at?: string
          source: string
          status: string
        }
        Update: {
          description?: string
          event_key?: string
          fulfillment_id?: string
          id?: string
          location?: NonNullable<Json>
          occurred_at?: string
          received_at?: string
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_shipment_events_fulfillment_id_fkey"
            columns: ["fulfillment_id"]
            isOneToOne: false
            referencedRelation: "global_fulfillments"
            referencedColumns: ["id"]
          },
        ]
      }
      global_shipping_tracking: {
        Row: {
          carrier_name: string | null
          created_at: string
          estimated_delivery_from: string | null
          estimated_delivery_to: string | null
          fulfillment_id: string
          id: string
          last_update_at: string | null
          provider_payload: NonNullable<Json>
          shipped_at: string | null
          status: string | null
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier_name?: string | null
          created_at?: string
          estimated_delivery_from?: string | null
          estimated_delivery_to?: string | null
          fulfillment_id: string
          id?: string
          last_update_at?: string | null
          provider_payload?: NonNullable<Json>
          shipped_at?: string | null
          status?: string | null
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
        }
        Update: {
          carrier_name?: string | null
          created_at?: string
          estimated_delivery_from?: string | null
          estimated_delivery_to?: string | null
          fulfillment_id?: string
          id?: string
          last_update_at?: string | null
          provider_payload?: NonNullable<Json>
          shipped_at?: string | null
          status?: string | null
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_shipping_tracking_fulfillment_id_fkey"
            columns: ["fulfillment_id"]
            isOneToOne: false
            referencedRelation: "global_fulfillments"
            referencedColumns: ["id"]
          },
        ]
      }
      global_supplier_accounts: {
        Row: {
          account_label: string
          ciphertext: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          expires_at: string | null
          external_account_id: string | null
          id: string
          key_version: string
          metadata: NonNullable<Json>
          provider_id: string
          refresh_expires_at: string | null
          scopes: string[]
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_label?: string
          ciphertext?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          expires_at?: string | null
          external_account_id?: string | null
          id?: string
          key_version?: string
          metadata?: NonNullable<Json>
          provider_id: string
          refresh_expires_at?: string | null
          scopes?: string[]
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_label?: string
          ciphertext?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          expires_at?: string | null
          external_account_id?: string | null
          id?: string
          key_version?: string
          metadata?: NonNullable<Json>
          provider_id?: string
          refresh_expires_at?: string | null
          scopes?: string[]
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_supplier_accounts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_supplier_accounts_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_supplier_accounts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      global_supplier_integration_audit: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          outcome: string
          provider_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          outcome: string
          provider_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          outcome?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_supplier_integration_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_supplier_integration_audit_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_supplier_oauth_states: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          initiated_by: string
          nonce_hash: string
          provider_id: string
          redirect_target: string
          state_hash: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          initiated_by: string
          nonce_hash: string
          provider_id: string
          redirect_target?: string
          state_hash: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          initiated_by?: string
          nonce_hash?: string
          provider_id?: string
          redirect_target?: string
          state_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_supplier_oauth_states_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_supplier_oauth_states_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_supplier_webhooks: {
        Row: {
          account_id: string | null
          event_type: string
          external_event_id: string | null
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          processing_error: string | null
          provider_id: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          event_type: string
          external_event_id?: string | null
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          provider_id: string
          received_at?: string
        }
        Update: {
          account_id?: string | null
          event_type?: string
          external_event_id?: string | null
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          provider_id?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_supplier_webhooks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "global_supplier_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_supplier_webhooks_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "global_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      global_translation_settings: {
        Row: {
          ciphertext: string
          endpoint: string
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ciphertext: string
          endpoint: string
          id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ciphertext?: string
          endpoint?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_translation_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          product_id: string | null
          quantity_after: number
          quantity_before: number
          quantity_delta: number | null
          reason: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          product_id?: string | null
          quantity_after: number
          quantity_before: number
          quantity_delta?: never
          reason?: string
          vendor_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          product_id?: string | null
          quantity_after?: number
          quantity_before?: number
          quantity_delta?: never
          reason?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          archived_at: string | null
          created_at: string
          currency: string
          exchange_rate_to_base: number
          id: string
          invoice_number: string
          order_id: string
          pdf_sha256: string | null
          pdf_storage_path: string | null
          pdf_url: string | null
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          currency?: string
          exchange_rate_to_base?: number
          id?: string
          invoice_number?: string
          order_id: string
          pdf_sha256?: string | null
          pdf_storage_path?: string | null
          pdf_url?: string | null
          total_amount: number
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          currency?: string
          exchange_rate_to_base?: number
          id?: string
          invoice_number?: string
          order_id?: string
          pdf_sha256?: string | null
          pdf_storage_path?: string | null
          pdf_url?: string | null
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      local_category_stores: {
        Row: {
          category_id: string
          created_at: string
          description: NonNullable<Json>
          id: string
          image_url: string | null
          name: NonNullable<Json>
          status: string
          store_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          description?: NonNullable<Json>
          id?: string
          image_url?: string | null
          name?: NonNullable<Json>
          status?: string
          store_slug: string
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: NonNullable<Json>
          id?: string
          image_url?: string | null
          name?: NonNullable<Json>
          status?: string
          store_slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_category_stores_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: true
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_credentials: {
        Row: {
          api_key_ciphertext: string | null
          key_version: string
          provider_id: string
          updated_at: string
          updated_by: string | null
          webhook_token_ciphertext: string | null
        }
        ComputedFields: never
        Insert: {
          api_key_ciphertext?: string | null
          key_version?: string
          provider_id: string
          updated_at?: string
          updated_by?: string | null
          webhook_token_ciphertext?: string | null
        }
        Update: {
          api_key_ciphertext?: string | null
          key_version?: string
          provider_id?: string
          updated_at?: string
          updated_by?: string | null
          webhook_token_ciphertext?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_credentials_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: true
            referencedRelation: "local_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_credentials_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_order_events: {
        Row: {
          created_at: string
          event_type: string
          external_event_id: string | null
          id: string
          metadata: NonNullable<Json>
          next_status: string | null
          previous_status: string | null
          supplier_order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          external_event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          next_status?: string | null
          previous_status?: string | null
          supplier_order_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          external_event_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          next_status?: string | null
          previous_status?: string | null
          supplier_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_order_events_supplier_order_id_fkey"
            columns: ["supplier_order_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_order_items: {
        Row: {
          created_at: string
          customer_unit_price: number
          external_product_id: string
          external_variant_id: string | null
          id: string
          order_item_id: string
          quantity: number
          source_product_id: string
          supplier_order_id: string
          supplier_unit_cost: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_unit_price: number
          external_product_id: string
          external_variant_id?: string | null
          id?: string
          order_item_id: string
          quantity: number
          source_product_id: string
          supplier_order_id: string
          supplier_unit_cost: number
        }
        Update: {
          created_at?: string
          customer_unit_price?: number
          external_product_id?: string
          external_variant_id?: string | null
          id?: string
          order_item_id?: string
          quantity?: number
          source_product_id?: string
          supplier_order_id?: string
          supplier_unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_order_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_order_items_source_product_id_fkey"
            columns: ["source_product_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_order_items_supplier_order_id_fkey"
            columns: ["supplier_order_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_orders: {
        Row: {
          accepted_at: string | null
          attempt_count: number
          created_at: string
          customer_sales_total: number
          external_order_id: string | null
          external_serial_number: string | null
          id: string
          idempotency_key: string
          last_error_code: string | null
          order_id: string
          platform_commission: number | null
          provider_commission: number | null
          provider_id: string
          provider_total: number | null
          response_metadata: NonNullable<Json>
          shipping_city_id: string | null
          shipping_governorate_id: string | null
          status: string
          supplier_cost_total: number
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          attempt_count?: number
          created_at?: string
          customer_sales_total?: number
          external_order_id?: string | null
          external_serial_number?: string | null
          id?: string
          idempotency_key: string
          last_error_code?: string | null
          order_id: string
          platform_commission?: number | null
          provider_commission?: number | null
          provider_id: string
          provider_total?: number | null
          response_metadata?: NonNullable<Json>
          shipping_city_id?: string | null
          shipping_governorate_id?: string | null
          status?: string
          supplier_cost_total?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          vendor_id: string
        }
        Update: {
          accepted_at?: string | null
          attempt_count?: number
          created_at?: string
          customer_sales_total?: number
          external_order_id?: string | null
          external_serial_number?: string | null
          id?: string
          idempotency_key?: string
          last_error_code?: string | null
          order_id?: string
          platform_commission?: number | null
          provider_commission?: number | null
          provider_id?: string
          provider_total?: number | null
          response_metadata?: NonNullable<Json>
          shipping_city_id?: string | null
          shipping_governorate_id?: string | null
          status?: string
          supplier_cost_total?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_orders_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_platform_store_products: {
        Row: {
          created_at: string
          id: string
          product_id: string
          sale_price_snapshot: number
          source_product_id: string
          source_status: string
          supplier_cost_snapshot: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          sale_price_snapshot: number
          source_product_id: string
          source_status?: string
          supplier_cost_snapshot: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          sale_price_snapshot?: number
          source_product_id?: string
          source_status?: string
          supplier_cost_snapshot?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_platform_store_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_platform_store_products_source_product_id_fkey"
            columns: ["source_product_id"]
            isOneToOne: true
            referencedRelation: "local_dropship_products"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_platform_store_variants: {
        Row: {
          created_at: string
          external_variant_id: string
          id: string
          product_variant_id: string
          provider_available: boolean
          sale_price_snapshot: number
          source_product_id: string
          supplier_cost_snapshot: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_variant_id: string
          id?: string
          product_variant_id: string
          provider_available?: boolean
          sale_price_snapshot: number
          source_product_id: string
          supplier_cost_snapshot: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          external_variant_id?: string
          id?: string
          product_variant_id?: string
          provider_available?: boolean
          sale_price_snapshot?: number
          source_product_id?: string
          supplier_cost_snapshot?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_platform_store_variants_product_variant_id_fkey"
            columns: ["product_variant_id"]
            isOneToOne: true
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_platform_store_variants_product_variant_id_fkey"
            columns: ["product_variant_id"]
            isOneToOne: true
            referencedRelation: "product_variants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_platform_store_variants_source_product_id_fkey"
            columns: ["source_product_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_products"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_product_events: {
        Row: {
          created_at: string
          created_by: string | null
          event_type: string
          id: string
          metadata: NonNullable<Json>
          next_status: string | null
          previous_status: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          next_status?: string | null
          previous_status?: string | null
          product_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          next_status?: string | null
          previous_status?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_product_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_product_events_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_products"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_products: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          category_id: string | null
          category_name: string | null
          created_at: string
          currency: string
          description: NonNullable<Json>
          external_product_id: string
          external_sku: string | null
          id: string
          images: NonNullable<Json>
          last_synced_at: string | null
          manual_stock_quantity: number | null
          name: NonNullable<Json>
          platform_product_id: string | null
          provider_available: boolean
          provider_id: string
          shipping_note: string
          source_payload: NonNullable<Json>
          source_price: number | null
          source_status: string
          supplier_cost_egp: number | null
          updated_at: string
          variants: NonNullable<Json>
          weight_grams: number | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          category_id?: string | null
          category_name?: string | null
          created_at?: string
          currency?: string
          description?: NonNullable<Json>
          external_product_id: string
          external_sku?: string | null
          id?: string
          images?: NonNullable<Json>
          last_synced_at?: string | null
          manual_stock_quantity?: number | null
          name?: NonNullable<Json>
          platform_product_id?: string | null
          provider_available?: boolean
          provider_id: string
          shipping_note?: string
          source_payload?: NonNullable<Json>
          source_price?: number | null
          source_status?: string
          supplier_cost_egp?: number | null
          updated_at?: string
          variants?: NonNullable<Json>
          weight_grams?: number | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          category_id?: string | null
          category_name?: string | null
          created_at?: string
          currency?: string
          description?: NonNullable<Json>
          external_product_id?: string
          external_sku?: string | null
          id?: string
          images?: NonNullable<Json>
          last_synced_at?: string | null
          manual_stock_quantity?: number | null
          name?: NonNullable<Json>
          platform_product_id?: string | null
          provider_available?: boolean
          provider_id?: string
          shipping_note?: string
          source_payload?: NonNullable<Json>
          source_price?: number | null
          source_status?: string
          supplier_cost_egp?: number | null
          updated_at?: string
          variants?: NonNullable<Json>
          weight_grams?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_products_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_products_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_providers: {
        Row: {
          capabilities: NonNullable<Json>
          created_at: string
          customer_cod_supported: boolean
          customer_cod_terms: string
          customer_cod_verified_at: string | null
          customer_cod_verified_by: string | null
          display_name: string
          id: string
          integration_status: string
          last_error_code: string | null
          last_sync_at: string | null
          last_verified_at: string | null
          public_status_message: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capabilities?: NonNullable<Json>
          created_at?: string
          customer_cod_supported?: boolean
          customer_cod_terms?: string
          customer_cod_verified_at?: string | null
          customer_cod_verified_by?: string | null
          display_name: string
          id: string
          integration_status?: string
          last_error_code?: string | null
          last_sync_at?: string | null
          last_verified_at?: string | null
          public_status_message?: string
          updated_at?: string
        }
        Update: {
          capabilities?: NonNullable<Json>
          created_at?: string
          customer_cod_supported?: boolean
          customer_cod_terms?: string
          customer_cod_verified_at?: string | null
          customer_cod_verified_by?: string | null
          display_name?: string
          id?: string
          integration_status?: string
          last_error_code?: string | null
          last_sync_at?: string | null
          last_verified_at?: string | null
          public_status_message?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_providers_customer_cod_verified_by_fkey"
            columns: ["customer_cod_verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_settlements: {
        Row: {
          amount: number
          created_at: string
          currency: string
          effective_at: string
          id: string
          idempotency_key: string
          note: string
          recorded_by: string | null
          reference: string | null
          settlement_type: string
          supplier_order_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          effective_at?: string
          id?: string
          idempotency_key: string
          note?: string
          recorded_by?: string | null
          reference?: string | null
          settlement_type: string
          supplier_order_id: string
          vendor_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          effective_at?: string
          id?: string
          idempotency_key?: string
          note?: string
          recorded_by?: string | null
          reference?: string | null
          settlement_type?: string
          supplier_order_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_settlements_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_settlements_supplier_order_id_fkey"
            columns: ["supplier_order_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_settlements_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_shipping_prices: {
        Row: {
          cities: NonNullable<Json>
          external_id: string
          governorate_name: string
          governorate_name_ar: string
          id: string
          is_active: boolean
          last_synced_at: string
          price: number
          provider_id: string
        }
        ComputedFields: never
        Insert: {
          cities?: NonNullable<Json>
          external_id: string
          governorate_name: string
          governorate_name_ar?: string
          id?: string
          is_active?: boolean
          last_synced_at?: string
          price: number
          provider_id: string
        }
        Update: {
          cities?: NonNullable<Json>
          external_id?: string
          governorate_name?: string
          governorate_name_ar?: string
          id?: string
          is_active?: boolean
          last_synced_at?: string
          price?: number
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_shipping_prices_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_store_product_variants: {
        Row: {
          created_at: string
          external_variant_id: string
          id: string
          product_variant_id: string
          provider_available: boolean
          sale_price_snapshot: number | null
          store_product_id: string
          supplier_cost_snapshot: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_variant_id: string
          id?: string
          product_variant_id: string
          provider_available?: boolean
          sale_price_snapshot?: number | null
          store_product_id: string
          supplier_cost_snapshot?: number | null
        }
        Update: {
          created_at?: string
          external_variant_id?: string
          id?: string
          product_variant_id?: string
          provider_available?: boolean
          sale_price_snapshot?: number | null
          store_product_id?: string
          supplier_cost_snapshot?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_store_product_variants_product_variant_id_fkey"
            columns: ["product_variant_id"]
            isOneToOne: true
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_store_product_variants_product_variant_id_fkey"
            columns: ["product_variant_id"]
            isOneToOne: true
            referencedRelation: "product_variants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_store_product_variants_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_store_products: {
        Row: {
          created_at: string
          id: string
          markup_egp: number
          product_id: string
          sale_price_snapshot: number
          source_product_id: string
          source_status: string
          supplier_cost_snapshot: number
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          markup_egp: number
          product_id: string
          sale_price_snapshot: number
          source_product_id: string
          source_status?: string
          supplier_cost_snapshot: number
          updated_at?: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          markup_egp?: number
          product_id?: string
          sale_price_snapshot?: number
          source_product_id?: string
          source_status?: string
          supplier_cost_snapshot?: number
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_store_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_store_products_source_product_id_fkey"
            columns: ["source_product_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_store_products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_sync_runs: {
        Row: {
          completed_at: string | null
          error_count: number
          id: string
          imported_count: number
          metadata: NonNullable<Json>
          operation: string
          provider_id: string
          requested_by: string | null
          response_time_ms: number | null
          safe_error_code: string | null
          started_at: string
          status: string
          updated_count: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          error_count?: number
          id?: string
          imported_count?: number
          metadata?: NonNullable<Json>
          operation: string
          provider_id: string
          requested_by?: string | null
          response_time_ms?: number | null
          safe_error_code?: string | null
          started_at?: string
          status: string
          updated_count?: number
        }
        Update: {
          completed_at?: string | null
          error_count?: number
          id?: string
          imported_count?: number
          metadata?: NonNullable<Json>
          operation?: string
          provider_id?: string
          requested_by?: string | null
          response_time_ms?: number | null
          safe_error_code?: string | null
          started_at?: string
          status?: string
          updated_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_sync_runs_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "local_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_sync_runs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      local_dropship_webhook_tokens: {
        Row: {
          provider_id: string
          token_hash: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          provider_id: string
          token_hash: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          provider_id?: string
          token_hash?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "local_dropship_webhook_tokens_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: true
            referencedRelation: "local_dropship_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "local_dropship_webhook_tokens_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_applications: {
        Row: {
          address: string
          business_name: string
          city: string
          commercial_register: string | null
          contact_phone: string
          cover_url: string | null
          created_at: string
          description: string
          documents: NonNullable<Json>
          email: string
          id: string
          logo_url: string | null
          national_id_back_path: string | null
          national_id_front_path: string | null
          owner_id: string
          owner_name: string
          phone: string
          region: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          social_links: NonNullable<Json>
          status: Database["public"]["Enums"]["merchant_application_status"]
          store_address: string
          store_name: string
          submitted_at: string | null
          tax_number: string | null
          terms_accepted_at: string | null
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          business_name: string
          city: string
          commercial_register?: string | null
          contact_phone: string
          cover_url?: string | null
          created_at?: string
          description?: string
          documents?: NonNullable<Json>
          email: string
          id?: string
          logo_url?: string | null
          national_id_back_path?: string | null
          national_id_front_path?: string | null
          owner_id: string
          owner_name: string
          phone: string
          region: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          social_links?: NonNullable<Json>
          status?: Database["public"]["Enums"]["merchant_application_status"]
          store_address: string
          store_name: string
          submitted_at?: string | null
          tax_number?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          address?: string
          business_name?: string
          city?: string
          commercial_register?: string | null
          contact_phone?: string
          cover_url?: string | null
          created_at?: string
          description?: string
          documents?: NonNullable<Json>
          email?: string
          id?: string
          logo_url?: string | null
          national_id_back_path?: string | null
          national_id_front_path?: string | null
          owner_id?: string
          owner_name?: string
          phone?: string
          region?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          social_links?: NonNullable<Json>
          status?: Database["public"]["Enums"]["merchant_application_status"]
          store_address?: string
          store_name?: string
          submitted_at?: string | null
          tax_number?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "merchant_applications_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_applications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_applications_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_ledger_backfill_candidates: {
        Row: {
          commission_amount: number
          commission_rate: number
          currency: string
          effective_at: string
          fixed_fee: number
          gross_amount: number
          net_amount: number
          order_id: string
          run_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          commission_amount: number
          commission_rate: number
          currency?: string
          effective_at: string
          fixed_fee: number
          gross_amount: number
          net_amount: number
          order_id: string
          run_id: string
          vendor_id: string
        }
        Update: {
          commission_amount?: number
          commission_rate?: number
          currency?: string
          effective_at?: string
          fixed_fee?: number
          gross_amount?: number
          net_amount?: number
          order_id?: string
          run_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_ledger_backfill_candidates_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_ledger_backfill_candidates_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "merchant_ledger_backfill_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_ledger_backfill_candidates_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_ledger_backfill_runs: {
        Row: {
          commission_total: number
          committed_at: string | null
          created_at: string
          created_by: string
          eligible_count: number
          fallback_rate: number | null
          gross_total: number
          id: string
          net_total: number
          posted_count: number
          skipped_count: number
          status: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          commission_total?: number
          committed_at?: string | null
          created_at?: string
          created_by: string
          eligible_count?: number
          fallback_rate?: number | null
          gross_total?: number
          id?: string
          net_total?: number
          posted_count?: number
          skipped_count?: number
          status?: string
          vendor_id?: string | null
        }
        Update: {
          commission_total?: number
          committed_at?: string | null
          created_at?: string
          created_by?: string
          eligible_count?: number
          fallback_rate?: number | null
          gross_total?: number
          id?: string
          net_total?: number
          posted_count?: number
          skipped_count?: number
          status?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "merchant_ledger_backfill_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_ledger_backfill_runs_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_ledger_entries: {
        Row: {
          collection_party: string | null
          commission_amount: number
          commission_basis: number
          commission_rate: number
          component_policy: NonNullable<Json>
          created_at: string
          created_by: string | null
          currency: string
          delivery_amount: number
          effective_at: string
          entry_type: string
          exchange_rate_to_base: number | null
          fee_amount: number
          gross_amount: number
          id: string
          idempotency_key: string | null
          net_amount: number
          notes: string | null
          order_id: string | null
          order_value: number
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          reference: string | null
          refund_party: string | null
          reversal_of: string | null
          service_fee_amount: number
          settlement_id: string | null
          tax_amount: number
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          collection_party?: string | null
          commission_amount?: number
          commission_basis?: number
          commission_rate?: number
          component_policy?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          currency?: string
          delivery_amount?: number
          effective_at?: string
          entry_type: string
          exchange_rate_to_base?: number | null
          fee_amount?: number
          gross_amount?: number
          id?: string
          idempotency_key?: string | null
          net_amount: number
          notes?: string | null
          order_id?: string | null
          order_value?: number
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          reference?: string | null
          refund_party?: string | null
          reversal_of?: string | null
          service_fee_amount?: number
          settlement_id?: string | null
          tax_amount?: number
          vendor_id: string
        }
        Update: {
          collection_party?: string | null
          commission_amount?: number
          commission_basis?: number
          commission_rate?: number
          component_policy?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          currency?: string
          delivery_amount?: number
          effective_at?: string
          entry_type?: string
          exchange_rate_to_base?: number | null
          fee_amount?: number
          gross_amount?: number
          id?: string
          idempotency_key?: string | null
          net_amount?: number
          notes?: string | null
          order_id?: string | null
          order_value?: number
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          reference?: string | null
          refund_party?: string | null
          reversal_of?: string | null
          service_fee_amount?: number
          settlement_id?: string | null
          tax_amount?: number
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_ledger_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "merchant_ledger_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_ledger_entries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_ledger_entries_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: false
            referencedRelation: "merchant_ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_ledger_entries_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_ledger_settlement_fk"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "merchant_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_settlements: {
        Row: {
          amount: number
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          currency: string
          exchange_rate_to_base: number | null
          id: string
          idempotency_key: string | null
          method: string
          notes: string | null
          proof_path: string | null
          status: string
          transfer_reference: string | null
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate_to_base?: number | null
          id?: string
          idempotency_key?: string | null
          method: string
          notes?: string | null
          proof_path?: string | null
          status?: string
          transfer_reference?: string | null
          vendor_id: string
        }
        Update: {
          amount?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate_to_base?: number | null
          id?: string
          idempotency_key?: string | null
          method?: string
          notes?: string | null
          proof_path?: string | null
          status?: string
          transfer_reference?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_settlements_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_settlements_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "merchant_settlements_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_campaigns: {
        Row: {
          audience: string
          body: string
          created_at: string
          created_by: string
          ends_at: string
          href: string
          id: string
          image_url: string | null
          recipient_count: number
          sent_at: string | null
          starts_at: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body: string
          created_at?: string
          created_by: string
          ends_at?: string
          href?: string
          id?: string
          image_url?: string | null
          recipient_count?: number
          sent_at?: string | null
          starts_at?: string
          status?: string
          title: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          created_by?: string
          ends_at?: string
          href?: string
          id?: string
          image_url?: string | null
          recipient_count?: number
          sent_at?: string | null
          starts_at?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          category: string
          email_enabled: boolean
          marketing_consent: boolean
          push_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          email_enabled?: boolean
          marketing_consent?: boolean
          push_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          email_enabled?: boolean
          marketing_consent?: boolean
          push_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: NonNullable<Json>
          category: string
          created_at: string
          data: NonNullable<Json>
          dedupe_key: string | null
          id: string
          is_archived: boolean
          is_read: boolean
          order_id: string | null
          recipient_role: Database["public"]["Enums"]["user_role"] | null
          required_permission: string | null
          ticket_id: string | null
          title: NonNullable<Json>
          user_id: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: NonNullable<Json>
          category?: string
          created_at?: string
          data?: NonNullable<Json>
          dedupe_key?: string | null
          id?: string
          is_archived?: boolean
          is_read?: boolean
          order_id?: string | null
          recipient_role?: Database["public"]["Enums"]["user_role"] | null
          required_permission?: string | null
          ticket_id?: string | null
          title: NonNullable<Json>
          user_id: string
          vendor_id?: string | null
        }
        Update: {
          body?: NonNullable<Json>
          category?: string
          created_at?: string
          data?: NonNullable<Json>
          dedupe_key?: string | null
          id?: string
          is_archived?: boolean
          is_read?: boolean
          order_id?: string | null
          recipient_role?: Database["public"]["Enums"]["user_role"] | null
          required_permission?: string | null
          ticket_id?: string | null
          title?: NonNullable<Json>
          user_id?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          currency: string
          discount_amount: number
          exchange_rate_to_base: number
          id: string
          inventory_tracked: boolean
          order_id: string
          product_id: string | null
          product_name: NonNullable<Json>
          quantity: number
          tax_amount: number
          total_amount: number
          unit_price: number
          variant_id: string | null
          variant_name: string | null
          enqueue_local_dropship_order_item_row: undefined | null
        }
        ComputedFields: "enqueue_local_dropship_order_item_row"
        Insert: {
          currency?: string
          discount_amount?: number
          exchange_rate_to_base?: number
          id?: string
          inventory_tracked?: boolean
          order_id: string
          product_id?: string | null
          product_name: NonNullable<Json>
          quantity: number
          tax_amount?: number
          total_amount: number
          unit_price: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Update: {
          currency?: string
          discount_amount?: number
          exchange_rate_to_base?: number
          id?: string
          inventory_tracked?: boolean
          order_id?: string
          product_id?: string | null
          product_name?: NonNullable<Json>
          quantity?: number
          tax_amount?: number
          total_amount?: number
          unit_price?: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          new_status: string
          old_status: string | null
          order_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          new_status: string
          old_status?: string | null
          order_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          new_status?: string
          old_status?: string | null
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          accepted_at: string | null
          address_id: string | null
          admin_deleted_at: string | null
          admin_deleted_by: string | null
          coupon_code: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          customer_id: string
          delivered_at: string | null
          delivery_driver_type: string
          delivery_fee: number
          delivery_proof_path: string | null
          delivery_zone_id: string | null
          discount_amount: number
          driver_arrived_customer_at: string | null
          driver_arrived_store_at: string | null
          driver_assigned_at: string | null
          driver_assignment_version: number
          driver_delivery_completed_at: string | null
          driver_dispatch_version: number
          driver_id: string | null
          driver_pickup_confirmed_at: string | null
          exchange_rate_to_base: number
          fulfillment_type: string
          id: string
          notes: string | null
          order_number: string
          parent_order_id: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          service_fee: number
          status: Database["public"]["Enums"]["order_status"]
          store_driver_id: string | null
          subtotal: number
          tax_amount: number
          tip_amount: number
          total_amount: number
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          address_id?: string | null
          admin_deleted_at?: string | null
          admin_deleted_by?: string | null
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          customer_id: string
          delivered_at?: string | null
          delivery_driver_type?: string
          delivery_fee?: number
          delivery_proof_path?: string | null
          delivery_zone_id?: string | null
          discount_amount?: number
          driver_arrived_customer_at?: string | null
          driver_arrived_store_at?: string | null
          driver_assigned_at?: string | null
          driver_assignment_version?: number
          driver_delivery_completed_at?: string | null
          driver_dispatch_version?: number
          driver_id?: string | null
          driver_pickup_confirmed_at?: string | null
          exchange_rate_to_base?: number
          fulfillment_type?: string
          id?: string
          notes?: string | null
          order_number?: string
          parent_order_id?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          service_fee?: number
          status?: Database["public"]["Enums"]["order_status"]
          store_driver_id?: string | null
          subtotal?: number
          tax_amount?: number
          tip_amount?: number
          total_amount?: number
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          address_id?: string | null
          admin_deleted_at?: string | null
          admin_deleted_by?: string | null
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          customer_id?: string
          delivered_at?: string | null
          delivery_driver_type?: string
          delivery_fee?: number
          delivery_proof_path?: string | null
          delivery_zone_id?: string | null
          discount_amount?: number
          driver_arrived_customer_at?: string | null
          driver_arrived_store_at?: string | null
          driver_assigned_at?: string | null
          driver_assignment_version?: number
          driver_delivery_completed_at?: string | null
          driver_dispatch_version?: number
          driver_id?: string | null
          driver_pickup_confirmed_at?: string | null
          exchange_rate_to_base?: number
          fulfillment_type?: string
          id?: string
          notes?: string | null
          order_number?: string
          parent_order_id?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          service_fee?: number
          status?: Database["public"]["Enums"]["order_status"]
          store_driver_id?: string | null
          subtotal?: number
          tax_amount?: number
          tip_amount?: number
          total_amount?: number
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_admin_deleted_by_fkey"
            columns: ["admin_deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_delivery_zone_id_fkey"
            columns: ["delivery_zone_id"]
            isOneToOne: false
            referencedRelation: "delivery_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "parent_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_driver_id_fkey"
            columns: ["store_driver_id"]
            isOneToOne: false
            referencedRelation: "store_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_orders: {
        Row: {
          address_id: string
          coupon_codes: NonNullable<Json>
          created_at: string
          customer_id: string
          delivery_fee: number
          discount_amount: number
          id: string
          idempotency_fingerprint: string | null
          idempotency_key: string | null
          notes: string | null
          order_number: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          tax_amount: number
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_id: string
          coupon_codes?: NonNullable<Json>
          created_at?: string
          customer_id: string
          delivery_fee?: number
          discount_amount?: number
          id?: string
          idempotency_fingerprint?: string | null
          idempotency_key?: string | null
          notes?: string | null
          order_number?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          tax_amount?: number
          total_amount?: number
          updated_at?: string
        }
        Update: {
          address_id?: string
          coupon_codes?: NonNullable<Json>
          created_at?: string
          customer_id?: string
          delivery_fee?: number
          discount_amount?: number
          id?: string
          idempotency_fingerprint?: string | null
          idempotency_key?: string | null
          notes?: string | null
          order_number?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          tax_amount?: number
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_orders_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_webhook_events: {
        Row: {
          amount: number | null
          attempts: number
          body_sha256: string
          currency: string | null
          event_id: string
          event_payload: NonNullable<Json>
          event_type: string
          id: number
          last_error: string | null
          locked_at: string | null
          next_retry_at: string
          order_id: string | null
          payment_reference: string | null
          payment_status: string | null
          processed_at: string | null
          provider: string
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          attempts?: number
          body_sha256: string
          currency?: string | null
          event_id: string
          event_payload?: NonNullable<Json>
          event_type: string
          id?: never
          last_error?: string | null
          locked_at?: string | null
          next_retry_at?: string
          order_id?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          processed_at?: string | null
          provider: string
          received_at?: string
          status?: string
        }
        Update: {
          amount?: number | null
          attempts?: number
          body_sha256?: string
          currency?: string | null
          event_id?: string
          event_payload?: NonNullable<Json>
          event_type?: string
          id?: never
          last_error?: string | null
          locked_at?: string | null
          next_retry_at?: string
          order_id?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          processed_at?: string | null
          provider?: string
          received_at?: string
          status?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          collected_at: string | null
          collection_party: string
          created_at: string
          currency: string
          exchange_rate_to_base: number | null
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          payment_component: string
          provider_reference: string | null
          raw_response: NonNullable<Json>
          receipt_path: string | null
          receipt_submitted_at: string | null
          refund_party: string | null
          refunded_at: string | null
          status: Database["public"]["Enums"]["payment_status"]
        }
        ComputedFields: never
        Insert: {
          amount: number
          collected_at?: string | null
          collection_party?: string
          created_at?: string
          currency?: string
          exchange_rate_to_base?: number | null
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          payment_component?: string
          provider_reference?: string | null
          raw_response?: NonNullable<Json>
          receipt_path?: string | null
          receipt_submitted_at?: string | null
          refund_party?: string | null
          refunded_at?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
        }
        Update: {
          amount?: number
          collected_at?: string | null
          collection_party?: string
          created_at?: string
          currency?: string
          exchange_rate_to_base?: number | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          order_id?: string
          payment_component?: string
          provider_reference?: string | null
          raw_response?: NonNullable<Json>
          receipt_path?: string | null
          receipt_submitted_at?: string | null
          refund_party?: string | null
          refunded_at?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
        }
        Relationships: [
          {
            foreignKeyName: "payments_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_delivery_dispatches: {
        Row: {
          attempt_count: number
          current_offer_id: string | null
          order_id: string
          started_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          current_offer_id?: string | null
          order_id: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          current_offer_id?: string | null
          order_id?: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_delivery_dispatches_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      printer_settings: {
        Row: {
          auto_print: boolean
          connection_type: string
          copies: number
          device_name: string | null
          footer: NonNullable<Json>
          host: string | null
          id: string
          is_default: boolean
          orientation: string
          paper_width_mm: number
          port: number | null
          print_logo: boolean
          show_barcode: boolean
          show_customer: boolean
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          auto_print?: boolean
          connection_type: string
          copies?: number
          device_name?: string | null
          footer?: NonNullable<Json>
          host?: string | null
          id?: string
          is_default?: boolean
          orientation?: string
          paper_width_mm?: number
          port?: number | null
          print_logo?: boolean
          show_barcode?: boolean
          show_customer?: boolean
          vendor_id: string
        }
        Update: {
          auto_print?: boolean
          connection_type?: string
          copies?: number
          device_name?: string | null
          footer?: NonNullable<Json>
          host?: string | null
          id?: string
          is_default?: boolean
          orientation?: string
          paper_width_mm?: number
          port?: number | null
          print_logo?: boolean
          show_barcode?: boolean
          show_customer?: boolean
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "printer_settings_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: true
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      product_import_jobs: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          idempotency_hash: string | null
          imported_count: number
          skipped_count: number
          source_name: string
          updated_count: number
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          idempotency_hash?: string | null
          imported_count?: number
          skipped_count?: number
          source_name: string
          updated_count?: number
          vendor_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          idempotency_hash?: string | null
          imported_count?: number
          skipped_count?: number
          source_name?: string
          updated_count?: number
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_import_jobs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_import_jobs_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          barcode: string | null
          color: string | null
          currency: string
          id: string
          is_available: boolean
          is_default: boolean
          name: NonNullable<Json>
          price_delta: number
          product_id: string
          size: string | null
          sku: string | null
          sort_order: number
          stock_quantity: number
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          color?: string | null
          currency?: string
          id?: string
          is_available?: boolean
          is_default?: boolean
          name: NonNullable<Json>
          price_delta?: number
          product_id: string
          size?: string | null
          sku?: string | null
          sort_order?: number
          stock_quantity?: number
        }
        Update: {
          barcode?: string | null
          color?: string | null
          currency?: string
          id?: string
          is_available?: boolean
          is_default?: boolean
          name?: NonNullable<Json>
          price_delta?: number
          product_id?: string
          size?: string | null
          sku?: string | null
          sort_order?: number
          stock_quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          admin_deleted_at: string | null
          admin_deleted_by: string | null
          barcode: string | null
          catalog_scope: string
          category_id: string | null
          created_at: string
          currency: string
          description: NonNullable<Json>
          discount_price: number | null
          global_eta_days_max: number | null
          global_eta_days_min: number | null
          global_return_policy: NonNullable<Json>
          global_store_id: string | null
          id: string
          images: NonNullable<Json>
          in_stock: boolean | null
          is_available: boolean
          is_featured: boolean
          local_store_id: string | null
          name: NonNullable<Json>
          preparation_minutes: number
          price: number
          sku: string | null
          slug: string | null
          specifications: NonNullable<Json>
          stock_quantity: number
          tax_rate: number
          updated_at: string
          vendor_id: string | null
          vendor_product_category_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_deleted_at?: string | null
          admin_deleted_by?: string | null
          barcode?: string | null
          catalog_scope?: string
          category_id?: string | null
          created_at?: string
          currency?: string
          description?: NonNullable<Json>
          discount_price?: number | null
          global_eta_days_max?: number | null
          global_eta_days_min?: number | null
          global_return_policy?: NonNullable<Json>
          global_store_id?: string | null
          id?: string
          images?: NonNullable<Json>
          in_stock?: never
          is_available?: boolean
          is_featured?: boolean
          local_store_id?: string | null
          name: NonNullable<Json>
          preparation_minutes?: number
          price: number
          sku?: string | null
          slug?: string | null
          specifications?: NonNullable<Json>
          stock_quantity?: number
          tax_rate?: number
          updated_at?: string
          vendor_id?: string | null
          vendor_product_category_id?: string | null
        }
        Update: {
          admin_deleted_at?: string | null
          admin_deleted_by?: string | null
          barcode?: string | null
          catalog_scope?: string
          category_id?: string | null
          created_at?: string
          currency?: string
          description?: NonNullable<Json>
          discount_price?: number | null
          global_eta_days_max?: number | null
          global_eta_days_min?: number | null
          global_return_policy?: NonNullable<Json>
          global_store_id?: string | null
          id?: string
          images?: NonNullable<Json>
          in_stock?: never
          is_available?: boolean
          is_featured?: boolean
          local_store_id?: string | null
          name?: NonNullable<Json>
          preparation_minutes?: number
          price?: number
          sku?: string | null
          slug?: string | null
          specifications?: NonNullable<Json>
          stock_quantity?: number
          tax_rate?: number
          updated_at?: string
          vendor_id?: string | null
          vendor_product_category_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_admin_deleted_by_fkey"
            columns: ["admin_deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "products_global_store_id_fkey"
            columns: ["global_store_id"]
            isOneToOne: false
            referencedRelation: "global_category_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_internal_category_store_fkey"
            columns: ["vendor_product_category_id", "vendor_id"]
            isOneToOne: false
            referencedRelation: "vendor_product_categories"
            referencedColumns: ["id", "vendor_id"]
          },
          {
            foreignKeyName: "products_local_store_fk"
            columns: ["local_store_id"]
            isOneToOne: false
            referencedRelation: "local_category_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_active: boolean
          phone: string | null
          preferred_language: string
          role: Database["public"]["Enums"]["user_role"]
          staff_permissions_enforced: boolean
          theme_mode: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean
          phone?: string | null
          preferred_language?: string
          role?: Database["public"]["Enums"]["user_role"]
          staff_permissions_enforced?: boolean
          theme_mode?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          phone?: string | null
          preferred_language?: string
          role?: Database["public"]["Enums"]["user_role"]
          staff_permissions_enforced?: boolean
          theme_mode?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_delivery_attempts: {
        Row: {
          attempts: number
          delivered_at: string | null
          id: number
          last_error: string | null
          notification_id: string
          status: string
          subscription_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          delivered_at?: string | null
          id?: never
          last_error?: string | null
          notification_id: string
          status: string
          subscription_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          delivered_at?: string | null
          id?: never
          last_error?: string | null
          notification_id?: string
          status?: string
          subscription_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_delivery_attempts_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      push_delivery_outbox: {
        Row: {
          attempts: number
          created_at: string
          delivered_at: string | null
          id: number
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          notification_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          id?: never
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          notification_id: string
          status?: string
          user_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          id?: never
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          notification_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_delivery_outbox_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          payload: NonNullable<Json>
          report_type: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          payload?: NonNullable<Json>
          report_type: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          payload?: NonNullable<Json>
          report_type?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_permission_grants: {
        Row: {
          created_at: string
          granted_by: string | null
          permission_key: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          permission_key: string
          profile_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          permission_key?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_permission_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_permission_grants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_drivers: {
        Row: {
          created_at: string
          created_by: string
          driver_type: string
          full_name: string
          id: string
          is_active: boolean
          phone: string
          plate_number: string
          updated_at: string
          vehicle_model: string
          vehicle_type: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          driver_type?: string
          full_name: string
          id?: string
          is_active?: boolean
          phone: string
          plate_number: string
          updated_at?: string
          vehicle_model: string
          vehicle_type: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          driver_type?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string
          plate_number?: string
          updated_at?: string
          vehicle_model?: string
          vehicle_type?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_drivers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_drivers_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      store_owner_email_change_requests: {
        Row: {
          completed_at: string | null
          expires_at: string
          id: string
          new_email: string
          owner_id: string
          requested_at: string
          requested_by: string
          status: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          expires_at?: string
          id?: string
          new_email: string
          owner_id: string
          requested_at?: string
          requested_by: string
          status?: string
          vendor_id: string
        }
        Update: {
          completed_at?: string | null
          expires_at?: string
          id?: string
          new_email?: string
          owner_id?: string
          requested_at?: string
          requested_by?: string
          status?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_owner_email_change_requests_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_owner_email_change_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_owner_email_change_requests_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          attachment_path: string | null
          author_id: string
          body: string
          created_at: string
          id: string
          idempotency_key: string | null
          is_internal: boolean
          operation_fingerprint: string | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_path?: string | null
          author_id: string
          body: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          is_internal?: boolean
          operation_fingerprint?: string | null
          ticket_id: string
        }
        Update: {
          attachment_path?: string | null
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          is_internal?: boolean
          operation_fingerprint?: string | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          category: string
          created_at: string
          id: string
          idempotency_fingerprint: string | null
          idempotency_key: string | null
          order_id: string | null
          priority: string
          requester_id: string
          requester_role: string
          status: string
          subject: string
          ticket_number: string
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          category: string
          created_at?: string
          id?: string
          idempotency_fingerprint?: string | null
          idempotency_key?: string | null
          order_id?: string | null
          priority?: string
          requester_id: string
          requester_role: string
          status?: string
          subject: string
          ticket_number?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          category?: string
          created_at?: string
          id?: string
          idempotency_fingerprint?: string | null
          idempotency_key?: string | null
          order_id?: string | null
          priority?: string
          requester_id?: string
          requester_role?: string
          status?: string
          subject?: string
          ticket_number?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      used_listing_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: NonNullable<Json>
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: NonNullable<Json>
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: NonNullable<Json>
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      used_listing_images: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          listing_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          listing_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
          listing_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "used_listing_images_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "used_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      used_listing_inquiries: {
        Row: {
          buyer_id: string
          created_at: string
          id: string
          listing_id: string
          seller_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          id?: string
          listing_id: string
          seller_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          id?: string
          listing_id?: string
          seller_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "used_listing_inquiries_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listing_inquiries_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "used_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listing_inquiries_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      used_listing_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          inquiry_id: string
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          inquiry_id: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          inquiry_id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "used_listing_messages_inquiry_id_fkey"
            columns: ["inquiry_id"]
            isOneToOne: false
            referencedRelation: "used_listing_inquiries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listing_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      used_listing_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          listing_id: string
          reason: string
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          listing_id: string
          reason: string
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          listing_id?: string
          reason?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "used_listing_reports_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "used_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listing_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listing_reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      used_listing_status_history: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          listing_id: string
          new_status: string
          note: string | null
          old_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          listing_id: string
          new_status: string
          note?: string | null
          old_status?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          listing_id?: string
          new_status?: string
          note?: string | null
          old_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "used_listing_status_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listing_status_history_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "used_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      used_listings: {
        Row: {
          brand: string | null
          category_id: string
          condition: string
          contact_method: string
          contact_phone: string | null
          contact_phone_consent_at: string | null
          created_at: string
          description: string
          expires_at: string | null
          featured: boolean
          id: string
          location: string | null
          model: string | null
          owner_id: string
          price: number
          published_at: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category_id: string
          condition: string
          contact_method?: string
          contact_phone?: string | null
          contact_phone_consent_at?: string | null
          created_at?: string
          description: string
          expires_at?: string | null
          featured?: boolean
          id?: string
          location?: string | null
          model?: string | null
          owner_id: string
          price: number
          published_at?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          brand?: string | null
          category_id?: string
          condition?: string
          contact_method?: string
          contact_phone?: string | null
          contact_phone_consent_at?: string | null
          created_at?: string
          description?: string
          expires_at?: string | null
          featured?: boolean
          id?: string
          location?: string | null
          model?: string | null
          owner_id?: string
          price?: number
          published_at?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "used_listings_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "used_listing_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_listings_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      used_market_settings: {
        Row: {
          listing_duration_days: number
          singleton: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          listing_duration_days?: number
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          listing_duration_days?: number
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "used_market_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_categories: {
        Row: {
          category_id: string
          created_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          vendor_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_categories_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_product_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: NonNullable<Json>
          sort_order: number
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: NonNullable<Json>
          sort_order?: number
          updated_at?: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_product_categories_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_working_hours: {
        Row: {
          closes_at: string
          id: string
          is_closed: boolean
          opens_at: string
          vendor_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          id?: string
          is_closed?: boolean
          opens_at: string
          vendor_id: string
          weekday: number
        }
        Update: {
          closes_at?: string
          id?: string
          is_closed?: boolean
          opens_at?: string
          vendor_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "vendor_working_hours_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          additional_phones: string[]
          approved_at: string | null
          approved_by: string | null
          banner_url: string | null
          business_name: string
          category_id: string | null
          city: string | null
          commercial_register: string
          created_at: string
          delivery_driver_mode: string
          description: NonNullable<Json>
          documents: NonNullable<Json>
          email: string
          finance_include_delivery: boolean
          finance_include_service_fee: boolean
          finance_include_tax: boolean
          id: string
          inventory_mode: string
          is_open: boolean
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          national_id_back_url: string
          national_id_front_url: string
          owner_id: string
          owner_name: string
          phone: string
          rating: number
          region: string | null
          rejection_reason: string | null
          settings: NonNullable<Json>
          slug: string
          social_links: NonNullable<Json>
          specialization: string | null
          status: Database["public"]["Enums"]["approval_status"]
          store_address: string
          tax_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          additional_phones?: string[]
          approved_at?: string | null
          approved_by?: string | null
          banner_url?: string | null
          business_name: string
          category_id?: string | null
          city?: string | null
          commercial_register: string
          created_at?: string
          delivery_driver_mode?: string
          description?: NonNullable<Json>
          documents?: NonNullable<Json>
          email: string
          finance_include_delivery?: boolean
          finance_include_service_fee?: boolean
          finance_include_tax?: boolean
          id?: string
          inventory_mode?: string
          is_open?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          national_id_back_url: string
          national_id_front_url: string
          owner_id: string
          owner_name: string
          phone: string
          rating?: number
          region?: string | null
          rejection_reason?: string | null
          settings?: NonNullable<Json>
          slug?: string
          social_links?: NonNullable<Json>
          specialization?: string | null
          status?: Database["public"]["Enums"]["approval_status"]
          store_address: string
          tax_number: string
          updated_at?: string
        }
        Update: {
          additional_phones?: string[]
          approved_at?: string | null
          approved_by?: string | null
          banner_url?: string | null
          business_name?: string
          category_id?: string | null
          city?: string | null
          commercial_register?: string
          created_at?: string
          delivery_driver_mode?: string
          description?: NonNullable<Json>
          documents?: NonNullable<Json>
          email?: string
          finance_include_delivery?: boolean
          finance_include_service_fee?: boolean
          finance_include_tax?: boolean
          id?: string
          inventory_mode?: string
          is_open?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          national_id_back_url?: string
          national_id_front_url?: string
          owner_id?: string
          owner_name?: string
          phone?: string
          rating?: number
          region?: string | null
          rejection_reason?: string | null
          settings?: NonNullable<Json>
          slug?: string
          social_links?: NonNullable<Json>
          specialization?: string | null
          status?: Database["public"]["Enums"]["approval_status"]
          store_address?: string
          tax_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendors_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendors_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendors_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          amount: number
          created_at: string
          currency: string | null
          exchange_rate_to_base: number | null
          id: string
          order_id: string | null
          reason: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string | null
          exchange_rate_to_base?: number | null
          id?: string
          order_id?: string | null
          reason: string
          wallet_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string | null
          exchange_rate_to_base?: number | null
          id?: string
          order_id?: string | null
          reason?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "wallet_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance: number
          currency: string
          exchange_rate_to_base: number | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          currency?: string
          exchange_rate_to_base?: number | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          currency?: string
          exchange_rate_to_base?: number | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_currency_fk"
            columns: ["currency"]
            isOneToOne: false
            referencedRelation: "currencies"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      web_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          expiration_time: string | null
          id: string
          last_success_at: string | null
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          expiration_time?: string | null
          id?: string
          last_success_at?: string | null
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          expiration_time?: string | null
          id?: string
          last_success_at?: string | null
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      product_variants_public: {
        Row: {
          id: string | null
          is_available: boolean | null
          is_default: boolean | null
          name: Json | null
          price_delta: number | null
          product_id: string | null
          sort_order: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_global_product_to_cart: {
        Args: {
          p_product_id: string
          p_quantity?: number
          p_variant_id?: string
        }
        Returns: string
      }
      add_local_dropship_product_to_store:
        | {
            Args: {
              p_markup_egp: number
              p_sale_price: number
              p_source_product_id: string
            }
            Returns: string
          }
        | {
            Args: {
              p_category_id: string
              p_markup_egp: number
              p_sale_price: number
              p_source_product_id: string
            }
            Returns: string
          }
      adjust_product_inventory: {
        Args: { p_delta: number; p_product_id: string; p_reason: string }
        Returns: number
      }
      admin_bulk_delete_orders: {
        Args: { p_delete_all?: boolean; p_order_ids?: string[] }
        Returns: Json
      }
      admin_bulk_delete_payments: {
        Args: { p_delete_all?: boolean; p_payment_ids?: string[] }
        Returns: Json
      }
      admin_bulk_delete_products: {
        Args: { p_delete_all?: boolean; p_product_ids?: string[] }
        Returns: Json
      }
      admin_delete_merchant_account: {
        Args: { p_profile_id: string }
        Returns: string
      }
      admin_delete_order: { Args: { p_order_id: string }; Returns: Json }
      admin_delete_vendor: { Args: { p_vendor_id: string }; Returns: string }
      admin_save_currency: {
        Args: {
          p_code: string
          p_decimal_places: number
          p_is_active: boolean
          p_make_default: boolean
          p_name_ar: string
          p_name_en: string
          p_note?: string
          p_rate_to_base: number
          p_symbol: string
        }
        Returns: undefined
      }
      admin_set_customer_active: {
        Args: { p_active: boolean; p_customer_id: string }
        Returns: boolean
      }
      admin_support_reply:
        | {
            Args: {
              p_assigned_to?: string
              p_body: string
              p_internal: boolean
              p_priority: string
              p_status: string
              p_ticket_id: string
            }
            Returns: boolean
          }
        | {
            Args: {
              p_assigned_to: string
              p_attachment_path: string
              p_body: string
              p_idempotency_key: string
              p_internal: boolean
              p_priority: string
              p_status: string
              p_ticket_id: string
            }
            Returns: boolean
          }
      advance_platform_driver_dispatch: {
        Args: { p_order_id: string }
        Returns: string
      }
      apply_payment_webhook: {
        Args: {
          p_allowed_methods: string[]
          p_amount: number
          p_body_sha256: string
          p_currency: string
          p_event_id: string
          p_event_payload?: Json
          p_event_type: string
          p_order_id: string
          p_payment_reference: string
          p_provider: string
          p_success: boolean
        }
        Returns: string
      }
      approve_merchant_application: {
        Args: { p_application_id: string }
        Returns: string
      }
      assert_global_cart_moq: {
        Args: { p_customer_id: string }
        Returns: boolean
      }
      assert_global_moq: { Args: { p_lines: Json }; Returns: boolean }
      assign_order_driver: {
        Args: { p_driver_id?: string; p_order_id: string }
        Returns: boolean
      }
      assign_store_driver_to_order: {
        Args: { p_order_id: string; p_store_driver_id: string }
        Returns: boolean
      }
      calculate_global_customer_shipping_fee: {
        Args: { p_rate_percent: number; p_supplier_shipping_egp: number }
        Returns: number
      }
      calculate_global_shipping_cod_deposit: {
        Args: { p_customer_shipping_fee: number; p_rate_percent: number }
        Returns: number
      }
      can_upload_admin_store_media: {
        Args: { p_vendor_id: string }
        Returns: boolean
      }
      claim_global_dropshipping_jobs: {
        Args: { p_limit: number; p_worker: string }
        Returns: {
          attempts: number
          id: string
          job_type: string
          max_attempts: number
          payload: Json
          provider_id: string
        }[]
      }
      claim_global_product_translation: {
        Args: { p_product_id: string }
        Returns: Json
      }
      claim_local_dropship_order: {
        Args: {
          p_order_id: string
          p_provider_commission: number
          p_provider_total: number
          p_shipping_city_id: string
          p_shipping_governorate_id: string
        }
        Returns: string
      }
      claim_payment_webhook_retries: {
        Args: { p_limit?: number }
        Returns: {
          amount: number | null
          attempts: number
          body_sha256: string
          currency: string | null
          event_id: string
          event_payload: NonNullable<Json>
          event_type: string
          id: number
          last_error: string | null
          locked_at: string | null
          next_retry_at: string
          order_id: string | null
          payment_reference: string | null
          payment_status: string | null
          processed_at: string | null
          provider: string
          received_at: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "payment_webhook_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_push_delivery_batch: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          created_at: string
          delivered_at: string | null
          id: number
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          notification_id: string
          status: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "push_delivery_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      commit_merchant_ledger_backfill: {
        Args: { p_run_id: string }
        Returns: {
          commission_total: number
          gross_total: number
          net_total: number
          posted_count: number
        }[]
      }
      confirm_merchant_settlement: {
        Args: {
          p_proof_path?: string
          p_reference: string
          p_settlement_id: string
        }
        Returns: boolean
      }
      create_admin_store: {
        Args: {
          p_category_ids: string[]
          p_owner_id: string
          p_request_id: string
          p_values: Json
        }
        Returns: string
      }
      create_global_catalog_product: {
        Args: { p_input: Json }
        Returns: string
      }
      create_global_catalog_product_with_metadata: {
        Args: {
          p_idempotency_key: string
          p_images: Json
          p_input: Json
          p_price: Json
          p_variants: Json
        }
        Returns: string
      }
      create_global_catalog_product_with_metadata_to_list: {
        Args: {
          p_idempotency_key: string
          p_images: Json
          p_input: Json
          p_list_id: string
          p_localized_payload: Json
          p_price: Json
          p_translation_status: string
          p_variants: Json
        }
        Returns: string
      }
      create_global_dropship_supplier: {
        Args: {
          p_display_name: string
          p_external_supplier_id: string
          p_provider_id: string
          p_public_profile_url: string
          p_source_country: string
        }
        Returns: string
      }
      create_global_import_list: { Args: { p_name: string }; Returns: string }
      create_merchant_settlement: {
        Args: {
          p_amount: number
          p_idempotency_key: string
          p_method: string
          p_notes: string
          p_vendor_id: string
        }
        Returns: string
      }
      create_notification_campaign: {
        Args: {
          p_body: string
          p_ends_at?: string
          p_href?: string
          p_image_url?: string
          p_starts_at?: string
          p_title: string
        }
        Returns: {
          campaign_id: string
          recipient_count: number
          status: string
        }[]
      }
      create_parent_order:
        | {
            Args: { p_address_id: string; p_notes?: string }
            Returns: {
              order_number: string
              parent_order_id: string
              total_amount: number
            }[]
          }
        | {
            Args: {
              p_address_id: string
              p_idempotency_key: string
              p_notes: string
              p_payment_method: string
            }
            Returns: {
              order_number: string
              parent_order_id: string
              total_amount: number
            }[]
          }
      create_parent_order_with_options: {
        Args: {
          p_address_id: string
          p_idempotency_key: string
          p_notes: string
          p_payment_method: string
        }
        Returns: {
          order_number: string
          parent_order_id: string
          total_amount: number
        }[]
      }
      create_parent_order_with_options_idempotent_v1: {
        Args: {
          p_address_id: string
          p_idempotency_key: string
          p_notes: string
          p_payment_method: string
        }
        Returns: {
          order_number: string
          parent_order_id: string
          total_amount: number
        }[]
      }
      create_parent_order_with_options_local: {
        Args: {
          p_address_id: string
          p_notes?: string
          p_payment_method?: string
        }
        Returns: {
          order_number: string
          parent_order_id: string
          total_amount: number
        }[]
      }
      create_parent_order_with_options_unkeyed: {
        Args: {
          p_address_id: string
          p_notes: string
          p_payment_method: string
        }
        Returns: {
          order_number: string
          parent_order_id: string
          total_amount: number
        }[]
      }
      create_support_ticket: {
        Args: {
          p_body: string
          p_category: string
          p_idempotency_key: string
          p_order_id: string
          p_requester_role: string
          p_subject: string
          p_vendor_id: string
        }
        Returns: string
      }
      create_used_listing_inquiry: {
        Args: { p_listing_id: string; p_message: string }
        Returns: string
      }
      current_app_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      delete_global_import_list: {
        Args: { p_list_id: string }
        Returns: boolean
      }
      dispatch_notification_campaigns: {
        Args: { p_limit?: number }
        Returns: number
      }
      enqueue_global_dropshipping_job: {
        Args: {
          p_idempotency_key: string
          p_job_type: string
          p_payload: Json
          p_provider_id: string
        }
        Returns: string
      }
      enqueue_local_dropship_order_item_row: {
        Args: {
          p_item: Omit<
            Database["public"]["Tables"]["order_items"]["Row"],
            Database["public"]["Tables"]["order_items"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      ensure_global_category_store: {
        Args: { p_category_id: string }
        Returns: string
      }
      ensure_local_category_store: {
        Args: { p_category_id: string }
        Returns: string
      }
      fail_global_product_translation_claim: {
        Args: { p_error_code: string; p_product_id: string }
        Returns: boolean
      }
      fail_local_dropship_order_dispatch: {
        Args: {
          p_order_id: string
          p_safe_error_code: string
          p_uncertain?: boolean
        }
        Returns: boolean
      }
      finish_global_dropshipping_job: {
        Args: {
          p_error_code: string
          p_job_id: string
          p_retry_seconds: number
          p_status: string
          p_worker: string
        }
        Returns: boolean
      }
      finish_local_dropship_order_dispatch: {
        Args: {
          p_external_order_id: string
          p_external_serial_number: string
          p_order_id: string
          p_response_metadata?: Json
        }
        Returns: boolean
      }
      get_admin_cod_receipt_candidates: {
        Args: { p_vendor_id: string }
        Returns: {
          amount: number
          collected_at: string
          currency: string
          order_id: string
          order_number: string
          payment_id: string
          received_by_admin: number
          remaining: number
        }[]
      }
      get_admin_cod_receipt_summary: {
        Args: { p_vendor_id: string }
        Returns: {
          cod_due_base: number
          cod_received_base: number
        }[]
      }
      get_admin_coupon_summaries: {
        Args: Record<PropertyKey, never>
        Returns: {
          coupon_id: string
          discount_total: number
          usage_count: number
        }[]
      }
      get_admin_dashboard_summary: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      get_admin_merchant_finance_accounts: {
        Args: { p_from?: string; p_to?: string }
        Returns: {
          admin_cash_received: number
          admin_instapay: number
          admin_vodafone_cash: number
          business_name: string
          cash_due: number
          gross_sales: number
          include_delivery: boolean
          include_service_fee: boolean
          include_tax: boolean
          merchant_balance: number
          merchant_cash_collected: number
          merchant_owes_admin: number
          order_value: number
          paid_out: number
          period_collected_order_value: number
          period_order_value: number
          period_sales: number
          platform_commission: number
          refunds: number
          reserved: number
          vendor_id: string
        }[]
      }
      get_admin_merchant_finance_balances: {
        Args: Record<PropertyKey, never>
        Returns: {
          available: number
          balance: number
          reserved: number
          vendor_id: string
        }[]
      }
      get_admin_merchant_finance_statement: {
        Args: {
          p_from?: string
          p_page?: number
          p_page_size?: number
          p_to?: string
          p_vendor_id: string
        }
        Returns: Json
      }
      get_admin_order_customer_contacts: {
        Args: { p_order_ids: string[] }
        Returns: {
          customer_email: string
          customer_name: string
          customer_phone: string
          order_id: string
        }[]
      }
      get_admin_payments_page: {
        Args: { p_page?: number; p_page_size?: number; p_status?: string }
        Returns: Json
      }
      get_admin_sales_series: {
        Args: { p_from: string; p_to: string }
        Returns: {
          day: string
          delivered_sales: number
          order_count: number
        }[]
      }
      get_admin_sales_series_filtered: {
        Args: {
          p_from: string
          p_payment_method?: string
          p_status?: string
          p_to: string
          p_vendor_id?: string
        }
        Returns: {
          confirmed_sales: number
          day: string
          order_count: number
        }[]
      }
      get_admin_sales_summary: {
        Args: {
          p_from: string
          p_payment_method?: string
          p_status?: string
          p_to: string
          p_vendor_id?: string
        }
        Returns: Json
      }
      get_admin_store_details: { Args: { p_vendor_id: string }; Returns: Json }
      get_admin_vendor_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          delivered_order_count: number
          delivered_sales: number
          order_count: number
          product_count: number
          vendor_id: string
        }[]
      }
      get_aliexpress_integration_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_label: string
          expires_at: string
          refresh_expires_at: string
          status: string
          updated_at: string
        }[]
      }
      get_authorized_product_inventory: {
        Args: {
          p_product_ids?: string[]
          p_stock_filter?: string
          p_vendor_id?: string
        }
        Returns: {
          inventory_mode: string
          product_id: string
          stock_quantity: number
          vendor_id: string
        }[]
      }
      get_best_selling_products: {
        Args: { p_limit?: number }
        Returns: {
          product_id: string
          units_sold: number
        }[]
      }
      get_driver_assignable_orders: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          created_at: string
          driver_id: string
          order_id: string
          order_number: string
          region: string
          store_name: string
          vendor_id: string
        }[]
      }
      get_driver_available_for_admin: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          driver_id: string
          full_name: string
          last_seen_at: string
          vehicle_model: string
          vehicle_type: string
          work_areas: string[]
        }[]
      }
      get_global_category_store_summaries: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_id: string
          category_name: Json
          category_slug: string
          created_at: string
          image_url: string
          product_count: number
          published_count: number
          review_count: number
          store_description: Json
          store_id: string
          store_name: Json
          store_slug: string
          store_status: string
          unavailable_count: number
        }[]
      }
      get_global_cod_deposit_policy: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_global_operations_dashboard_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_global_shipping_charge_rate: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_invoice_archive_queue: {
        Args: { p_limit?: number }
        Returns: {
          invoice_id: string
        }[]
      }
      get_merchant_dashboard_summary: {
        Args: { p_from: string; p_to: string; p_vendor_id: string }
        Returns: Json
      }
      get_merchant_finance_period_summary: {
        Args: { p_from?: string; p_to?: string; p_vendor_id: string }
        Returns: {
          admin_cash_received: number
          admin_instapay: number
          admin_vodafone_cash: number
          cash_due: number
          merchant_cash_collected: number
          period_collected_order_value: number
          period_commission: number
          period_order_value: number
          period_sales: number
          refunds: number
        }[]
      }
      get_merchant_finance_statement: {
        Args: {
          p_from?: string
          p_page?: number
          p_page_size?: number
          p_to?: string
          p_vendor_id: string
        }
        Returns: Json
      }
      get_merchant_finance_summary: {
        Args: { p_vendor_id: string }
        Returns: {
          available: number
          balance: number
          commission_total: number
          fees_total: number
          gross_sales: number
          paid_out: number
          reserved: number
        }[]
      }
      get_merchant_internal_category_usage: {
        Args: { p_vendor_id: string }
        Returns: {
          category_id: string
          product_count: number
        }[]
      }
      get_merchant_order_customer_contacts: {
        Args: { p_order_ids: string[] }
        Returns: {
          customer_email: string
          customer_name: string
          customer_phone: string
          order_id: string
        }[]
      }
      get_merchant_sales_report: {
        Args: {
          p_from: string
          p_payment_method?: string
          p_status?: string
          p_to: string
          p_vendor_id: string
        }
        Returns: Json
      }
      get_merchant_sales_series: {
        Args: { p_from: string; p_to: string; p_vendor_id: string }
        Returns: {
          day: string
          delivered_sales: number
          order_count: number
        }[]
      }
      get_my_global_order_tracking: {
        Args: { p_order_id: string }
        Returns: Json
      }
      get_my_pending_store_email_changes: {
        Args: Record<PropertyKey, never>
        Returns: {
          expires_at: string
          new_email: string
          request_id: string
          store_name: string
          vendor_id: string
        }[]
      }
      get_my_platform_driver_offers: {
        Args: Record<PropertyKey, never>
        Returns: {
          delivery_city: string
          expires_at: string
          offer_id: string
          offered_at: string
          order_id: string
          order_number: string
          pickup_city: string
          pickup_region: string
          store_name: string
        }[]
      }
      get_my_staff_permissions: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_my_store_email_change: {
        Args: { p_request_id: string }
        Returns: {
          new_email: string
        }[]
      }
      get_notification_campaign_delivery_summaries: {
        Args: { p_campaign_ids: string[] }
        Returns: {
          campaign_id: string
          push_delivered: number
          push_failed: number
          push_pending: number
          push_skipped: number
          recipient_count: number
        }[]
      }
      get_notification_campaign_delivery_summary: {
        Args: { p_campaign_id: string }
        Returns: {
          push_delivered: number
          push_failed: number
          push_pending: number
          push_skipped: number
          recipient_count: number
        }[]
      }
      get_order_driver_public_details: {
        Args: { p_order_id: string }
        Returns: {
          avatar_url: string
          driver_id: string
          driver_name: string
          last_seen_at: string
          phone: string
          vehicle_model: string
          vehicle_type: string
        }[]
      }
      get_order_store_driver_public_details: {
        Args: { p_order_id: string }
        Returns: {
          driver_name: string
          phone: string
          store_driver_id: string
          vehicle_model: string
          vehicle_type: string
        }[]
      }
      get_owned_vendor_registration: {
        Args: { p_vendor_id: string }
        Returns: {
          commercial_register: string
          national_id_back_url: string
          national_id_front_url: string
          tax_number: string
        }[]
      }
      get_platform_driver_demand_areas: {
        Args: Record<PropertyKey, never>
        Returns: {
          center_latitude: number
          center_longitude: number
          intensity: number
        }[]
      }
      get_platform_driver_manual_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempt_count: number
          city: string
          created_at: string
          dispatch_status: string
          driver_id: string
          order_id: string
          order_number: string
          region: string
          store_name: string
          vendor_id: string
        }[]
      }
      get_public_checkout_details: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_public_checkout_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_public_platform_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_public_seo_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_support_assignees: {
        Args: Record<PropertyKey, never>
        Returns: {
          full_name: string
          id: string
        }[]
      }
      get_used_listing_inquiry_details: {
        Args: { p_inquiry_id: string }
        Returns: {
          buyer_id: string
          buyer_name: string
          listing_id: string
          listing_status: string
          listing_title: string
          seller_id: string
          seller_name: string
        }[]
      }
      get_used_listing_owner: {
        Args: { p_owner_id: string }
        Returns: {
          email: string
          full_name: string
          phone: string
        }[]
      }
      get_used_listing_seller: {
        Args: { p_listing_id: string }
        Returns: {
          full_name: string
        }[]
      }
      get_vendor_available_drivers: {
        Args: { p_order_id: string }
        Returns: {
          avatar_url: string
          driver_id: string
          full_name: string
          last_seen_at: string
          vehicle_model: string
          vehicle_type: string
          work_areas: string[]
        }[]
      }
      get_vendor_available_drivers_for_store: {
        Args: { p_vendor_id: string }
        Returns: {
          avatar_url: string
          driver_id: string
          full_name: string
          last_seen_at: string
          vehicle_model: string
          vehicle_type: string
          work_areas: string[]
        }[]
      }
      get_vendor_delivery_activity: {
        Args: { p_vendor_id: string }
        Returns: {
          delivery_driver_type: string
          driver_id: string
          driver_name: string
          last_seen_at: string
          order_id: string
          order_number: string
          order_status: Database["public"]["Enums"]["order_status"]
          store_driver_id: string
          vehicle_model: string
          vehicle_type: string
        }[]
      }
      get_vendor_driver_activity: {
        Args: { p_vendor_id: string }
        Returns: {
          created_at: string
          driver_avatar_url: string
          driver_id: string
          driver_name: string
          last_seen_at: string
          order_id: string
          order_number: string
          order_status: Database["public"]["Enums"]["order_status"]
          vehicle_model: string
          vehicle_type: string
        }[]
      }
      get_vendor_store_drivers: {
        Args: { p_vendor_id: string }
        Returns: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          phone: string
          plate_number: string
          vehicle_model: string
          vehicle_type: string
          vendor_id: string
        }[]
      }
      global_root_category_id: {
        Args: { p_category_id: string }
        Returns: string
      }
      has_staff_permission: { Args: { p_permission: string }; Returns: boolean }
      has_staff_permission_for_profile: {
        Args: { p_permission: string; p_profile_id: string }
        Returns: boolean
      }
      has_staff_permission_for_user: {
        Args: { p_permission: string; p_profile_id: string }
        Returns: boolean
      }
      import_product_catalog: {
        Args: {
          p_idempotency_key?: string
          p_mode: string
          p_rows: Json
          p_source_name: string
          p_vendor_id: string
        }
        Returns: {
          category_count: number
          imported_count: number
          job_id: string
          skipped_count: number
          updated_count: number
        }[]
      }
      import_vendor_products: {
        Args: { p_mode: string; p_rows: Json; p_source_name: string }
        Returns: {
          imported_count: number
          job_id: string
          skipped_count: number
          updated_count: number
        }[]
      }
      is_active_account: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_global_product_public: {
        Args: { p_product_id: string }
        Returns: boolean
      }
      is_safe_global_https_url: {
        Args: {
          p_max_length: number
          p_reject_userinfo?: boolean
          p_url: string
        }
        Returns: boolean
      }
      link_global_product_to_import_list: {
        Args: { p_list_id: string; p_product_id: string }
        Returns: boolean
      }
      local_dropship_get_cart_payment_policy: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      mark_my_store_email_change_sent: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      materialize_notification_campaign: {
        Args: { p_campaign_id: string }
        Returns: number
      }
      move_global_product_between_import_lists: {
        Args: {
          p_from_list_id: string
          p_product_id: string
          p_to_list_id: string
        }
        Returns: boolean
      }
      owns_vendor: { Args: { target_vendor: string }; Returns: boolean }
      persist_global_product_import_metadata: {
        Args: {
          p_idempotency_key: string
          p_images: Json
          p_price: Json
          p_product_id: string
          p_variants: Json
        }
        Returns: boolean
      }
      post_merchant_finance_correction: {
        Args: {
          p_amount: number
          p_idempotency_key: string
          p_notes: string
          p_reversal_of: string
          p_vendor_id: string
        }
        Returns: string
      }
      post_merchant_order_accrual: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      preview_merchant_ledger_backfill: {
        Args: { p_fallback_rate?: number; p_vendor_id?: string }
        Returns: {
          commission_total: number
          eligible_count: number
          gross_total: number
          net_total: number
          run_id: string
          skipped_count: number
        }[]
      }
      preview_notification_campaign_recipients: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_expired_platform_driver_offers: {
        Args: { p_limit?: number }
        Returns: number
      }
      publish_local_dropship_product: {
        Args: { p_category_id: string; p_source_product_id: string }
        Returns: string
      }
      rate_driver_for_order: {
        Args: { p_comment?: string; p_order_id: string; p_rating: number }
        Returns: boolean
      }
      recalculate_order_payment_status_after_payment_change: {
        Args: {
          p_local_status: Database["public"]["Enums"]["payment_status"]
          p_order_id: string
        }
        Returns: undefined
      }
      record_admin_cod_receipt: {
        Args: {
          p_amount_base: number
          p_idempotency_key: string
          p_notes: string
          p_reference: string
          p_vendor_id: string
        }
        Returns: number
      }
      record_driver_delivery_stage: {
        Args: { p_order_id: string; p_stage: string }
        Returns: boolean
      }
      record_global_cj_order_submission: {
        Args: { p_fulfillment_id: string; p_provider_order_reference: string }
        Returns: boolean
      }
      record_global_financial_entry: {
        Args: {
          p_amount: number
          p_currency: string
          p_entry_type: string
          p_fulfillment_id: string
          p_fx_rate: number
          p_idempotency_key: string
          p_notes: string
          p_reference: string
        }
        Returns: string
      }
      record_global_product_import_attempt: {
        Args: {
          p_error_code?: string
          p_external_product_id: string
          p_list_id: string
          p_product_id: string
          p_provider_id: string
          p_status: string
        }
        Returns: string
      }
      record_manual_global_purchase: {
        Args: {
          p_actual_cost: number
          p_carrier_name: string
          p_currency: string
          p_destination_country: string
          p_document_path: string
          p_estimated_delivery_at: string
          p_external_purchase_reference: string
          p_fulfillment_id: string
          p_note: string
          p_origin_country: string
          p_purchased_at: string
          p_tracking_number: string
          p_tracking_url: string
        }
        Returns: boolean
      }
      record_manual_local_dropship_acceptance: {
        Args: {
          p_external_order_id: string
          p_external_serial_number?: string
          p_order_id: string
        }
        Returns: boolean
      }
      record_used_listing_view: {
        Args: { p_listing_id: string }
        Returns: undefined
      }
      refresh_global_fulfillment_payment_snapshot: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      reject_merchant_settlement: {
        Args: { p_reason: string; p_settlement_id: string }
        Returns: boolean
      }
      remove_global_provider_credential: {
        Args: { p_provider_id: string }
        Returns: boolean
      }
      rename_global_import_list: {
        Args: { p_list_id: string; p_name: string }
        Returns: boolean
      }
      reorder_banners: { Args: { p_banner_ids: string[] }; Returns: undefined }
      reply_support_ticket: {
        Args: { p_body: string; p_idempotency_key: string; p_ticket_id: string }
        Returns: string
      }
      reply_support_ticket_with_attachment:
        | {
            Args: {
              p_attachment_path: string
              p_body: string
              p_internal?: boolean
              p_ticket_id: string
            }
            Returns: string
          }
        | {
            Args: {
              p_attachment_path: string
              p_body: string
              p_idempotency_key: string
              p_internal: boolean
              p_ticket_id: string
            }
            Returns: string
          }
      report_used_listing: {
        Args: { p_details?: string; p_listing_id: string; p_reason: string }
        Returns: string
      }
      request_admin_store_owner_email_change: {
        Args: { p_new_email: string; p_vendor_id: string }
        Returns: string
      }
      resolve_global_import_price_rule: {
        Args: {
          p_category_id?: string
          p_provider_id: string
          p_supplier_id: string
        }
        Returns: {
          allow_loss: boolean
          id: string
          method: string
          scope: string
          value: number
        }[]
      }
      respond_to_platform_driver_offer: {
        Args: { p_decision: string; p_offer_id: string }
        Returns: string
      }
      resubmit_merchant_application: {
        Args: {
          p_address: string
          p_application_id: string
          p_city: string
          p_commercial_register: string
          p_cover_url: string
          p_description: string
          p_documents: Json
          p_email: string
          p_logo_url: string
          p_national_id_back_path: string
          p_national_id_front_path: string
          p_owner_name: string
          p_phone: string
          p_region: string
          p_store_name: string
          p_tax_number: string
        }
        Returns: undefined
      }
      retry_global_dropshipping_job: {
        Args: { p_job_id: string }
        Returns: boolean
      }
      review_driver_application: {
        Args: { p_action: string; p_application_id: string; p_note?: string }
        Returns: boolean
      }
      review_global_purchase: {
        Args: { p_approve: boolean; p_fulfillment_id: string; p_note?: string }
        Returns: boolean
      }
      review_merchant_application: {
        Args: {
          p_application_id: string
          p_note?: string
          p_status: Database["public"]["Enums"]["merchant_application_status"]
        }
        Returns: undefined
      }
      review_payment:
        | {
            Args: {
              p_collection_party?: string
              p_payment_id: string
              p_reason?: string
              p_status: Database["public"]["Enums"]["payment_status"]
            }
            Returns: undefined
          }
        | {
            Args: {
              p_collection_party?: string
              p_collection_reference?: string
              p_payment_id: string
              p_reason?: string
              p_status: Database["public"]["Enums"]["payment_status"]
            }
            Returns: undefined
          }
      review_payment_refund: {
        Args: {
          p_payment_id: string
          p_reason: string
          p_refund_party: string
          p_refund_reference: string
        }
        Returns: undefined
      }
      review_used_listing: {
        Args: {
          p_featured?: boolean
          p_listing_id: string
          p_reason?: string
          p_status: string
        }
        Returns: boolean
      }
      review_used_listing_report: {
        Args: { p_report_id: string; p_status: string }
        Returns: boolean
      }
      save_global_moq_rule: {
        Args: {
          p_is_active: boolean
          p_minimum_order_value_egp: number
          p_minimum_quantity: number
          p_name: string
          p_provider_id: string
          p_rule_id: string
          p_scope: string
          p_target_id: string
          p_warehouse_id: string
        }
        Returns: string
      }
      save_global_product_translation: {
        Args: {
          p_description: Json
          p_error_code?: string
          p_localized_payload: Json
          p_name: Json
          p_product_id: string
          p_status: string
          p_variant_names: Json
        }
        Returns: boolean
      }
      save_global_provider_credential: {
        Args: { p_ciphertext: string; p_provider_id: string }
        Returns: string
      }
      save_product_with_price_options: {
        Args: {
          p_barcode: string
          p_category_id: string
          p_description: Json
          p_discount_price: number
          p_images: Json
          p_is_available: boolean
          p_is_featured: boolean
          p_name: Json
          p_price: number
          p_price_options: Json
          p_product_id: string
          p_sku: string
          p_slug: string
          p_specifications: Json
          p_stock_quantity: number
          p_update_stock: boolean
          p_vendor_id: string
          p_vendor_product_category_id: string
        }
        Returns: string
      }
      save_vendor_store_driver: {
        Args: {
          p_full_name: string
          p_phone: string
          p_plate_number: string
          p_store_driver_id?: string
          p_vehicle_model: string
          p_vehicle_type: string
          p_vendor_id: string
        }
        Returns: string
      }
      search_admin_store_owners: {
        Args: { p_query?: string }
        Returns: {
          email: string
          full_name: string
          id: string
          phone: string
        }[]
      }
      send_admin_notification: {
        Args: {
          p_audience: string
          p_body: string
          p_title: string
          p_user_id: string
        }
        Returns: number
      }
      send_used_listing_message: {
        Args: { p_inquiry_id: string; p_message: string }
        Returns: string
      }
      set_admin_store_approval: {
        Args: {
          p_rejection_reason?: string
          p_status: string
          p_vendor_id: string
        }
        Returns: boolean
      }
      set_driver_account_active: {
        Args: { p_driver_id: string; p_is_active: boolean; p_reason?: string }
        Returns: boolean
      }
      set_driver_delivery_proof: {
        Args: { p_order_id: string; p_storage_path: string }
        Returns: boolean
      }
      set_driver_earning: {
        Args: {
          p_amount: number
          p_note?: string
          p_order_id: string
          p_status: string
        }
        Returns: boolean
      }
      set_driver_presence: {
        Args: {
          p_available: boolean
          p_latitude?: number
          p_longitude?: number
        }
        Returns: boolean
      }
      set_global_category_store_status: {
        Args: { p_status: string; p_store_id: string }
        Returns: boolean
      }
      set_global_cod_deposit_policy: {
        Args: { p_payment_method: string; p_rate_percent: number }
        Returns: boolean
      }
      set_global_dropship_supplier_status: {
        Args: { p_status: string; p_supplier_id: string }
        Returns: boolean
      }
      set_global_import_list_status: {
        Args: { p_list_id: string; p_status: string }
        Returns: boolean
      }
      set_global_product_status: {
        Args: { p_product_id: string; p_status: string }
        Returns: boolean
      }
      set_global_provider_connection_status: {
        Args: { p_error_code?: string; p_provider_id: string; p_status: string }
        Returns: boolean
      }
      set_global_shipping_charge_rate: {
        Args: { p_rate_percent: number }
        Returns: boolean
      }
      set_local_dropship_product_category: {
        Args: { p_category_id: string; p_source_product_id: string }
        Returns: string
      }
      set_staff_permissions: {
        Args: {
          p_full_access: boolean
          p_permission_keys?: string[]
          p_profile_id: string
        }
        Returns: boolean
      }
      set_store_inventory_mode: {
        Args: { p_inventory_mode: string; p_vendor_id: string }
        Returns: undefined
      }
      set_used_listing_owner_status: {
        Args: { p_listing_id: string; p_status: string }
        Returns: boolean
      }
      set_vendor_categories: {
        Args: { p_category_ids: string[]; p_vendor_id: string }
        Returns: undefined
      }
      set_vendor_delivery_driver_mode: {
        Args: { p_mode: string; p_vendor_id: string }
        Returns: boolean
      }
      set_vendor_finance_components: {
        Args: {
          p_include_delivery: boolean
          p_include_service_fee: boolean
          p_include_tax: boolean
          p_vendor_id: string
        }
        Returns: boolean
      }
      set_vendor_store_driver_active: {
        Args: {
          p_is_active: boolean
          p_store_driver_id: string
          p_vendor_id: string
        }
        Returns: boolean
      }
      submit_driver_application: {
        Args: {
          p_application_id: string
          p_district: string
          p_documents: Json
          p_email: string
          p_full_name: string
          p_governorate: string
          p_home_address: string
          p_phone: string
          p_plate_number: string
          p_terms_accepted: boolean
          p_vehicle_model: string
          p_vehicle_type: string
          p_work_areas: string[]
        }
        Returns: string
      }
      submit_payment_receipt:
        | {
            Args: {
              p_order_id: string
              p_payment_id: string
              p_storage_path: string
            }
            Returns: undefined
          }
        | {
            Args: { p_order_id: string; p_storage_path: string }
            Returns: undefined
          }
      sync_global_supplier_prices: {
        Args: {
          p_product_id: string
          p_supplier_cost: number
          p_variant_supplier_costs: Json
        }
        Returns: boolean
      }
      sync_product_price_options: {
        Args: { p_options: Json; p_product_id: string }
        Returns: undefined
      }
      transition_order_status: {
        Args: {
          p_order_id: string
          p_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: undefined
      }
      unlink_global_product_from_import_list: {
        Args: { p_list_id: string; p_product_id: string }
        Returns: boolean
      }
      update_admin_store: {
        Args: {
          p_banner_url: string
          p_business_name: string
          p_category_ids: string[]
          p_description: Json
          p_email: string
          p_is_open: boolean
          p_logo_url: string
          p_owner_id?: string
          p_phone: string
          p_slug: string
          p_store_address: string
          p_vendor_id: string
        }
        Returns: boolean
      }
      update_admin_store_details: {
        Args: {
          p_category_ids: string[]
          p_owner_id?: string
          p_values: Json
          p_vendor_id: string
        }
        Returns: boolean
      }
      update_admin_store_media: {
        Args: { p_banner_url: string; p_logo_url: string; p_vendor_id: string }
        Returns: boolean
      }
      update_driver_profile: {
        Args: {
          p_district: string
          p_governorate: string
          p_home_address: string
          p_phone: string
          p_plate_number: string
          p_vehicle_model: string
          p_vehicle_type: string
          p_work_areas: string[]
        }
        Returns: boolean
      }
      update_global_fulfillment_tracking: {
        Args: {
          p_event_note: string
          p_fulfillment_id: string
          p_status: string
          p_tracking_number: string
          p_tracking_url: string
        }
        Returns: boolean
      }
      update_global_product_presentation_with_localization: {
        Args: {
          p_category_id: string
          p_description: Json
          p_discount_price: number
          p_eta_max: number
          p_eta_min: number
          p_images: Json
          p_localized_payload: Json
          p_name: Json
          p_product_id: string
          p_return_policy: Json
          p_sale_price: number
          p_translation_status: string
          p_variant_names: Json
        }
        Returns: boolean
      }
      update_global_product_pricing_and_supply_costs: {
        Args: {
          p_fx_rate: number
          p_price_mode: string
          p_product_id: string
          p_profit_percent: number
          p_sale_price: number
          p_shipping_cost: number
        }
        Returns: boolean
      }
      update_global_product_supply_costs: {
        Args: {
          p_fx_rate: number
          p_product_id: string
          p_shipping_cost: number
        }
        Returns: boolean
      }
      update_used_market_duration: {
        Args: { p_days: number }
        Returns: boolean
      }
      upsert_global_price_rule: {
        Args: {
          p_allow_loss: boolean
          p_method: string
          p_provider_id: string
          p_scope: string
          p_target_id: string
          p_value: number
        }
        Returns: string
      }
    }
    Enums: {
      approval_status: "pending" | "approved" | "rejected" | "archived"
      merchant_application_status:
        | "draft"
        | "pending"
        | "under_review"
        | "needs_changes"
        | "approved"
        | "rejected"
      order_status:
        | "pending"
        | "accepted"
        | "preparing"
        | "ready"
        | "out_for_delivery"
        | "delivered"
        | "cancelled"
        | "refunded"
      payment_method:
        | "cash"
        | "card"
        | "apple_pay"
        | "google_pay"
        | "stripe"
        | "myfatoorah"
        | "vodafone_cash"
        | "instapay"
      payment_status: "pending" | "paid" | "failed" | "refunded"
      user_role:
        | "super_admin"
        | "admin"
        | "vendor"
        | "driver"
        | "customer"
        | "guest"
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
      approval_status: ["pending", "approved", "rejected", "archived"],
      merchant_application_status: [
        "draft",
        "pending",
        "under_review",
        "needs_changes",
        "approved",
        "rejected",
      ],
      order_status: [
        "pending",
        "accepted",
        "preparing",
        "ready",
        "out_for_delivery",
        "delivered",
        "cancelled",
        "refunded",
      ],
      payment_method: [
        "cash",
        "card",
        "apple_pay",
        "google_pay",
        "stripe",
        "myfatoorah",
        "vodafone_cash",
        "instapay",
      ],
      payment_status: ["pending", "paid", "failed", "refunded"],
      user_role: [
        "super_admin",
        "admin",
        "vendor",
        "driver",
        "customer",
        "guest",
      ],
    },
  },
} as const
