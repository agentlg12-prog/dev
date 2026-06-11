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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      call_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          claim_id: string
          created_at: string
          id: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          claim_id: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          claim_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      call_signals: {
        Row: {
          claim_id: string
          created_at: string
          id: string
          payload: Json | null
          recipient_id: string
          sender_id: string
          type: string
        }
        Insert: {
          claim_id: string
          created_at?: string
          id?: string
          payload?: Json | null
          recipient_id: string
          sender_id: string
          type: string
        }
        Update: {
          claim_id?: string
          created_at?: string
          id?: string
          payload?: Json | null
          recipient_id?: string
          sender_id?: string
          type?: string
        }
        Relationships: []
      }
      claims: {
        Row: {
          cancellation_reason: string | null
          cancelled_by: string | null
          claimer_id: string
          created_at: string
          expires_at: string | null
          id: string
          item_id: string
          status: string
          updated_at: string
        }
        Insert: {
          cancellation_reason?: string | null
          cancelled_by?: string | null
          claimer_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          item_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_by?: string | null
          claimer_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          item_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tokens: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      item_likes: {
        Row: {
          created_at: string
          id: string
          item_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_likes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_locations: {
        Row: {
          item_id: string
          latitude: number
          longitude: number
          updated_at: string
        }
        Insert: {
          item_id: string
          latitude: number
          longitude: number
          updated_at?: string
        }
        Update: {
          item_id?: string
          latitude?: number
          longitude?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_locations_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          asker_id: string | null
          content: string
          created_at: string
          id: string
          item_id: string
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          asker_id?: string | null
          content: string
          created_at?: string
          id?: string
          item_id: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          asker_id?: string | null
          content?: string
          created_at?: string
          id?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_questions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_watchers: {
        Row: {
          created_at: string
          id: string
          item_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          user_id?: string
        }
        Relationships: []
      }
      items: {
        Row: {
          address: string | null
          category: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          image_urls: string[] | null
          latitude: number | null
          longitude: number | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[] | null
          latitude?: number | null
          longitude?: number | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[] | null
          latitude?: number | null
          longitude?: number | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      message_moderation_decisions: {
        Row: {
          claim_id: string | null
          content_snippet: string | null
          created_at: string
          filter_kind: string
          id: string
          item_id: string | null
          reason: string | null
          surface: string
          user_id: string
        }
        Insert: {
          claim_id?: string | null
          content_snippet?: string | null
          created_at?: string
          filter_kind: string
          id?: string
          item_id?: string | null
          reason?: string | null
          surface: string
          user_id: string
        }
        Update: {
          claim_id?: string | null
          content_snippet?: string | null
          created_at?: string
          filter_kind?: string
          id?: string
          item_id?: string | null
          reason?: string | null
          surface?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          claim_id: string
          content: string
          created_at: string
          id: string
          item_id: string
          sender_id: string
        }
        Insert: {
          claim_id: string
          content: string
          created_at?: string
          id?: string
          item_id: string
          sender_id: string
        }
        Update: {
          claim_id?: string
          content?: string
          created_at?: string
          id?: string
          item_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_appeals: {
        Row: {
          created_at: string
          decision_id: string
          decision_kind: string
          id: string
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_note: string | null
          status: string
          updated_at: string
          user_id: string
          user_message: string
        }
        Insert: {
          created_at?: string
          decision_id: string
          decision_kind: string
          id?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_note?: string | null
          status?: string
          updated_at?: string
          user_id: string
          user_message: string
        }
        Update: {
          created_at?: string
          decision_id?: string
          decision_kind?: string
          id?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_note?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          user_message?: string
        }
        Relationships: []
      }
      moderation_decisions: {
        Row: {
          allowed: boolean
          category: string | null
          created_at: string
          degraded: boolean
          description: string | null
          id: string
          image_count: number
          item_category: string | null
          item_id: string | null
          latency_ms: number | null
          model: string | null
          reason: string | null
          title: string | null
          user_id: string
        }
        Insert: {
          allowed: boolean
          category?: string | null
          created_at?: string
          degraded?: boolean
          description?: string | null
          id?: string
          image_count?: number
          item_category?: string | null
          item_id?: string | null
          latency_ms?: number | null
          model?: string | null
          reason?: string | null
          title?: string | null
          user_id: string
        }
        Update: {
          allowed?: boolean
          category?: string | null
          created_at?: string
          degraded?: boolean
          description?: string | null
          id?: string
          image_count?: number
          item_category?: string | null
          item_id?: string | null
          latency_ms?: number | null
          model?: string | null
          reason?: string | null
          title?: string | null
          user_id?: string
        }
        Relationships: []
      }
      content_reports: {
        Row: {
          created_at: string
          description: string | null
          id: string
          item_id: string | null
          reason_category: string
          reporter_id: string
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_note: string | null
          status: string
          target_id: string
          target_type: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          item_id?: string | null
          reason_category: string
          reporter_id: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_note?: string | null
          status?: string
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          item_id?: string | null
          reason_category?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_note?: string | null
          status?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      monthly_winners: {
        Row: {
          created_at: string
          id: string
          month_key: string
          points: number
          rank: number
          tokens_awarded: number
          urban_area_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          month_key: string
          points: number
          rank: number
          tokens_awarded?: number
          urban_area_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          month_key?: string
          points?: number
          rank?: number
          tokens_awarded?: number
          urban_area_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monthly_winners_urban_area_id_fkey"
            columns: ["urban_area_id"]
            isOneToOne: false
            referencedRelation: "urban_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          claim_id: string | null
          content: string
          created_at: string
          id: string
          item_id: string | null
          link: string | null
          read: boolean
          type: string
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          claim_id?: string | null
          content: string
          created_at?: string
          id?: string
          item_id?: string | null
          link?: string | null
          read?: boolean
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          claim_id?: string | null
          content?: string
          created_at?: string
          id?: string
          item_id?: string | null
          link?: string | null
          read?: boolean
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      point_events: {
        Row: {
          claim_id: string | null
          counterpart_id: string | null
          created_at: string
          id: string
          kind: string
          month_key: string
          points: number
          suspicious: boolean
          user_id: string
        }
        Insert: {
          claim_id?: string | null
          counterpart_id?: string | null
          created_at?: string
          id?: string
          kind: string
          month_key: string
          points: number
          suspicious?: boolean
          user_id: string
        }
        Update: {
          claim_id?: string | null
          counterpart_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          month_key?: string
          points?: number
          suspicious?: boolean
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          price_id: string
          product_id: string
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          price_id: string
          product_id: string
          status?: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          price_id?: string
          product_id?: string
          status?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      urban_area_aliases: {
        Row: {
          alias: string
          country: string
          created_at: string
          id: string
          urban_area_id: string
        }
        Insert: {
          alias: string
          country: string
          created_at?: string
          id?: string
          urban_area_id: string
        }
        Update: {
          alias?: string
          country?: string
          created_at?: string
          id?: string
          urban_area_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "urban_area_aliases_urban_area_id_fkey"
            columns: ["urban_area_id"]
            isOneToOne: false
            referencedRelation: "urban_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      urban_areas: {
        Row: {
          country: string
          created_at: string
          id: string
          is_autonomous: boolean
          lat: number | null
          lng: number | null
          name: string
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          country: string
          created_at?: string
          id?: string
          is_autonomous?: boolean
          lat?: number | null
          lng?: number | null
          name: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          country?: string
          created_at?: string
          id?: string
          is_autonomous?: boolean
          lat?: number | null
          lng?: number | null
          name?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "urban_areas_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "urban_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          avatar_url: string | null
          banned_at: string | null
          banned_by: string | null
          banned_reason: string | null
          country: string | null
          created_at: string
          display_name: string | null
          id: string
          points: number
          premium_last_unlock_at: string | null
          updated_at: string
          urban_area_id: string | null
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          banned_at?: string | null
          banned_by?: string | null
          banned_reason?: string | null
          country?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          points?: number
          premium_last_unlock_at?: string | null
          updated_at?: string
          urban_area_id?: string | null
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          banned_at?: string | null
          banned_by?: string | null
          banned_reason?: string | null
          country?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          points?: number
          premium_last_unlock_at?: string | null
          updated_at?: string
          urban_area_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_urban_area_id_fkey"
            columns: ["urban_area_id"]
            isOneToOne: false
            referencedRelation: "urban_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_tokens: {
        Row: {
          balance: number
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      action_content_report: {
        Args: { p_action: string; p_note?: string; p_report_id: string }
        Returns: undefined
      }
      add_user_tokens: {
        Args: { p_amount: number; p_user_id: string }
        Returns: undefined
      }
      admin_set_user_ban: {
        Args: { p_ban: boolean; p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      award_points: {
        Args: {
          p_claim_id?: string
          p_counterpart_id?: string
          p_kind: string
          p_points: number
          p_user_id: string
        }
        Returns: undefined
      }
      cancel_claim: {
        Args: { p_claim_id: string; p_user_id: string }
        Returns: undefined
      }
      claim_item: {
        Args: { p_claimer_id: string; p_item_id: string }
        Returns: string
      }
      confirm_pickup: {
        Args: { p_claim_id: string; p_user_id: string }
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      expire_pending_claims: { Args: never; Returns: number }
      finalize_monthly_winners: {
        Args: { p_month_key?: string }
        Returns: number
      }
      fuzz_coordinate: {
        Args: { p_lat: number; p_lng: number }
        Returns: {
          lat: number
          lng: number
        }[]
      }
      get_admin_daily_stats: {
        Args: { p_days?: number }
        Returns: {
          day: string
          items_published: number
          signups: number
        }[]
      }
      get_admin_dashboard_kpis: { Args: never; Returns: Json }
      get_admin_message_block_stats: {
        Args: { p_days?: number }
        Returns: {
          filter_kind: string
          surface: string
          total: number
        }[]
      }
      get_admin_user_stats: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string }
        Returns: {
          avatar_url: string
          banned_reason: string
          claims_completed: number
          claims_failed: number
          country: string
          created_at: string
          display_name: string
          is_admin: boolean
          is_banned: boolean
          items_blocked: number
          items_published: number
          messages_blocked: number
          points: number
          total_count: number
          user_id: string
        }[]
      }
      get_item_exact_location: {
        Args: { p_item_id: string }
        Returns: {
          latitude: number
          longitude: number
        }[]
      }
      get_monthly_leaderboard: {
        Args: {
          p_limit?: number
          p_month_key?: string
          p_urban_area_id?: string
        }
        Returns: {
          country: string
          display_name: string
          points: number
          urban_area_id: string
          user_id: string
        }[]
      }
      get_my_premium_last_unlock: { Args: never; Returns: string }
      get_queue_position: {
        Args: { p_item_id: string; p_user_id: string }
        Returns: number
      }
      get_user_leaderboard_rank: {
        Args: { p_country?: string; p_user_id: string }
        Returns: number
      }
      get_user_monthly_rank: {
        Args: {
          p_month_key?: string
          p_urban_area_id?: string
          p_user_id: string
        }
        Returns: number
      }
      get_user_reliability: {
        Args: { p_user_id: string }
        Returns: {
          claimer_completed: number
          claimer_failed: number
          published_count: number
          publisher_completed: number
          publisher_failed: number
        }[]
      }
      has_active_subscription: {
        Args: { check_env?: string; user_uuid: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_banned: { Args: { _user_id: string }; Returns: boolean }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      promote_next_claim: { Args: { p_item_id: string }; Returns: string }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recompute_urban_area_autonomy: { Args: never; Returns: undefined }
      register_device_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      register_user_urban_area: {
        Args: { p_area_id: string }
        Returns: undefined
      }
      republish_item: { Args: { p_item_id: string }; Returns: undefined }
      resolve_urban_area: {
        Args: {
          p_city: string
          p_country?: string
          p_lat?: number
          p_lng?: number
        }
        Returns: string
      }
      send_pickup_reminders: { Args: never; Returns: number }
      set_item_location: {
        Args: { p_item_id: string; p_lat: number; p_lng: number }
        Returns: undefined
      }
      set_user_admin_role: {
        Args: { p_grant: boolean; p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
