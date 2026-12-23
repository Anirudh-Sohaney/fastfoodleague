export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      messages: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          read_at: string | null;
          recipient_id: string;
          sender_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          recipient_id: string;
          sender_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          recipient_id?: string;
          sender_id?: string;
        };
        Relationships: [];
      };
      badges: {
        Row: {
          description: string;
          id: string;
          name: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          description: string;
          id: string;
          name: string;
          sort?: number;
        };
        Update: {
          description?: string;
          id?: string;
          name?: string;
          sort?: number;
        };
        Relationships: [];
      };
      discovered_shops: {
        Row: {
          chain: string;
          chain_key: string;
          discovery_order: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chain: string;
          chain_key: string;
          discovery_order?: never;
          user_id: string;
        };
        Update: {
          chain?: string;
          chain_key?: string;
          discovery_order?: never;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "discovered_shops_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      feed_posts: {
        Row: {
          badge_id: string | null;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["feed_kind"];
          rivalry_id: string | null;
          user_id: string;
          visit_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          badge_id?: string | null;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["feed_kind"];
          rivalry_id?: string | null;
          user_id: string;
          visit_id?: string | null;
        };
        Update: {
          badge_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["feed_kind"];
          rivalry_id?: string | null;
          user_id?: string;
          visit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "feed_posts_badge_id_fkey";
            columns: ["badge_id"];
            isOneToOne: false;
            referencedRelation: "badges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feed_posts_rivalry_id_fkey";
            columns: ["rivalry_id"];
            isOneToOne: false;
            referencedRelation: "rivalries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feed_posts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feed_posts_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      friendships: {
        Row: {
          addressee_id: string;
          created_at: string;
          id: string;
          requester_id: string;
          status: Database["public"]["Enums"]["friendship_status"];
        };
        ComputedFields: never;
        Insert: {
          addressee_id: string;
          created_at?: string;
          id?: string;
          requester_id: string;
          status?: Database["public"]["Enums"]["friendship_status"];
        };
        Update: {
          addressee_id?: string;
          created_at?: string;
          id?: string;
          requester_id?: string;
          status?: Database["public"]["Enums"]["friendship_status"];
        };
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey";
            columns: ["addressee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friendships_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          created_at: string;
          id: string;
          kind: string;
          read_at: string | null;
          recipient_id: string;
          subject_id: string;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          read_at?: string | null;
          recipient_id: string;
          subject_id: string;
          text: string;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          read_at?: string | null;
          recipient_id?: string;
          subject_id?: string;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_private: {
        Row: {
          birth_year: number | null;
          id: string;
          reminder_time: string | null;
          scoring_enabled: boolean;
          show_on_everyone: boolean;
        };
        ComputedFields: never;
        Insert: {
          birth_year?: number | null;
          id: string;
          reminder_time?: string | null;
          scoring_enabled?: boolean;
          show_on_everyone?: boolean;
        };
        Update: {
          birth_year?: number | null;
          id?: string;
          reminder_time?: string | null;
          scoring_enabled?: boolean;
          show_on_everyone?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "profile_private_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_tone: string;
          created_at: string;
          first_name: string;
          id: string;
          last_visit_day: string | null;
          streak_days: number;
          title_badge_id: string | null;
          total_points: number;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_tone?: string;
          created_at?: string;
          first_name: string;
          id: string;
          last_visit_day?: string | null;
          streak_days?: number;
          title_badge_id?: string | null;
          total_points?: number;
          username: string;
        };
        Update: {
          avatar_tone?: string;
          created_at?: string;
          first_name?: string;
          id?: string;
          last_visit_day?: string | null;
          streak_days?: number;
          title_badge_id?: string | null;
          total_points?: number;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_title_badge_id_fkey";
            columns: ["title_badge_id"];
            isOneToOne: false;
            referencedRelation: "badges";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          feed_post_id: string | null;
          id: string;
          message_id: string | null;
          message_text: string | null;
          reason: string;
          reporter_id: string;
          target_user_id: string;
          visit_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          feed_post_id?: string | null;
          id?: string;
          message_id?: string | null;
          message_text?: string | null;
          reason: string;
          reporter_id?: string;
          target_user_id: string;
          visit_id?: string | null;
        };
        Update: {
          created_at?: string;
          feed_post_id?: string | null;
          id?: string;
          message_id?: string | null;
          message_text?: string | null;
          reason?: string;
          reporter_id?: string;
          target_user_id?: string;
          visit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reports_feed_post_id_fkey";
            columns: ["feed_post_id"];
            isOneToOne: false;
            referencedRelation: "feed_posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_target_user_id_fkey";
            columns: ["target_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      rivalries: {
        Row: {
          challenger_id: string;
          challenger_points: number;
          created_at: string;
          days: number;
          ends_at: string | null;
          forfeited_by: string | null;
          id: string;
          opponent_id: string;
          opponent_points: number;
          starts_at: string | null;
          status: Database["public"]["Enums"]["rivalry_status"];
          winner_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          challenger_id: string;
          challenger_points?: number;
          created_at?: string;
          days: number;
          ends_at?: string | null;
          forfeited_by?: string | null;
          id?: string;
          opponent_id: string;
          opponent_points?: number;
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["rivalry_status"];
          winner_id?: string | null;
        };
        Update: {
          challenger_id?: string;
          challenger_points?: number;
          created_at?: string;
          days?: number;
          ends_at?: string | null;
          forfeited_by?: string | null;
          id?: string;
          opponent_id?: string;
          opponent_points?: number;
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["rivalry_status"];
          winner_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rivalries_challenger_id_fkey";
            columns: ["challenger_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rivalries_forfeited_by_fkey";
            columns: ["forfeited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rivalries_opponent_id_fkey";
            columns: ["opponent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rivalries_winner_id_fkey";
            columns: ["winner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      scan_debug: {
        Row: { created_at: string; id: number; lines: Json; parsed: Json; user_id: string };
        Insert: { lines: Json; parsed: Json };
        Update: Record<string, never>;
        Relationships: [];
      };
      user_badges: {
        Row: {
          badge_id: string;
          earned_at: string;
          expires_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          badge_id: string;
          earned_at?: string;
          expires_at?: string | null;
          user_id: string;
        };
        Update: {
          badge_id?: string;
          earned_at?: string;
          expires_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey";
            columns: ["badge_id"];
            isOneToOne: false;
            referencedRelation: "badges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_badges_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_details: {
        Row: {
          order_number: string | null;
          store_number: string | null;
          total_cents: number;
          user_id: string;
          visit_id: string;
        };
        ComputedFields: never;
        Insert: {
          order_number?: string | null;
          store_number?: string | null;
          total_cents: number;
          user_id: string;
          visit_id: string;
        };
        Update: {
          order_number?: string | null;
          store_number?: string | null;
          total_cents?: number;
          user_id?: string;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_details_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_details_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: true;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      visits: {
        Row: {
          chain: string;
          created_at: string;
          id: string;
          points: number;
          purchased_at: string;
          status: Database["public"]["Enums"]["visit_status"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chain: string;
          created_at?: string;
          id?: string;
          points?: number;
          purchased_at: string;
          status: Database["public"]["Enums"]["visit_status"];
          user_id: string;
        };
        Update: {
          chain?: string;
          created_at?: string;
          id?: string;
          points?: number;
          purchased_at?: string;
          status?: Database["public"]["Enums"]["visit_status"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      account_exists: { Args: { email: string }; Returns: boolean };
      chat_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          friend_id: string;
          last_at: string;
          last_body: string;
          last_from_me: boolean;
          unread: number;
        }[];
      };
      mark_chat_read: { Args: { other: string }; Returns: undefined };
      send_reaction: { Args: { reaction: string; target: string }; Returns: undefined };
      app_snapshot: { Args: Record<PropertyKey, never>; Returns: Json };
      block_feed: { Args: Record<PropertyKey, never>; Returns: Json };
      block_user: { Args: { other: string }; Returns: undefined };
      blocked_users: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_tone: string;
          id: string;
          username: string;
        }[];
      };
      board_view: {
        Args: {
          board: string;
          period: Database["public"]["Enums"]["board_period"];
        };
        Returns: Json;
      };
      capture_token: { Args: Record<PropertyKey, never>; Returns: Json };
      check_receipt: {
        Args: { chain: string; order_number: string | null; purchased_at: string; store_number: string | null; total_cents: number };
        Returns: string | null;
      };
      create_rivalry: {
        Args: { length_days: number; opponent: string };
        Returns: string;
      };
      dev_skip_rivalry_wait: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      everyone_leaderboard: {
        Args: { period: Database["public"]["Enums"]["board_period"] };
        Returns: {
          avatar_tone: string;
          id: string;
          move: number;
          points: number;
          rank: number;
          streak_days: number;
          title: string;
          username: string;
        }[];
      };
      forfeit_rivalry: { Args: { rivalry: string }; Returns: undefined };
      friend_requests: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_tone: string;
          created_at: string;
          direction: string;
          id: string;
          points: number;
          streak_days: number;
          title: string;
          username: string;
        }[];
      };
      friends_leaderboard: {
        Args: { period: Database["public"]["Enums"]["board_period"] };
        Returns: {
          avatar_tone: string;
          first_name: string;
          id: string;
          move: number;
          points: number;
          rank: number;
          streak_days: number;
          title: string;
          username: string;
        }[];
      };
      get_my_profile: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_tone: string;
          birth_year: number;
          created_at: string;
          first_name: string;
          id: string;
          reminder_time: string;
          scoring_enabled: boolean;
          show_on_everyone: boolean;
          streak_days: number;
          title_badge_id: string;
          total_points: number;
          username: string;
        }[];
      };
      list_notifications: { Args: Record<PropertyKey, never>; Returns: Json };
      mark_notifications_read: { Args: { ids: string[] }; Returns: undefined };
      my_rivalry_lock: {
        Args: Record<PropertyKey, never>;
        Returns: {
          reason: string;
          rival: string;
          until: string;
        }[];
      };
      profile_stats: {
        Args: { target: string };
        Returns: {
          top_chain: string;
          top_chain_visits: number;
          total_spent_cents: number;
          visits: number;
        }[];
      };
      player_badges: {
        Args: { target: string };
        Returns: {
          description: string;
          earned_at: string;
          id: string;
          name: string;
        }[];
      };
      friend_avatars: {
        Args: Record<PropertyKey, never>;
        Returns: { avatar_path: string; id: string }[];
      };
      public_cards: {
        Args: { ids: string[] };
        Returns: {
          avatar_tone: string;
          id: string;
          points: number;
          streak_days: number;
          title: string;
          username: string;
        }[];
      };
      receipt_multiplier: { Args: Record<PropertyKey, never>; Returns: number };
      remove_friend: { Args: { other: string }; Returns: undefined };
      respond_friend_request: {
        Args: { accept: boolean; requester: string };
        Returns: undefined;
      };
      respond_rivalry: {
        Args: { accept: boolean; rivalry: string };
        Returns: undefined;
      };
      rival_candidates: { Args: { query?: string }; Returns: Json };
      rivalry_records: { Args: { ids: string[] }; Returns: Json };
      search_users: {
        Args: { query: string };
        Returns: {
          avatar_tone: string;
          id: string;
          points: number;
          relation: string;
          streak_days: number;
          title: string;
          username: string;
        }[];
      };
      send_friend_request: {
        Args: { target: string };
        Returns: Database["public"]["Enums"]["friendship_status"];
      };
      set_title: { Args: { badge: string }; Returns: undefined };
      unblock_user: { Args: { other: string }; Returns: undefined };
      username_available: { Args: { name: string }; Returns: boolean };
    };
    Enums: {
      board_period: "week" | "all";
      feed_kind: "logged" | "badge" | "rivalry_result";
      friendship_status: "pending" | "accepted" | "blocked";
      rivalry_status: "pending" | "active" | "done";
      visit_status: "counted" | "held" | "removed";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      board_period: ["week", "all"],
      feed_kind: ["logged", "badge", "rivalry_result"],
      friendship_status: ["pending", "accepted", "blocked"],
      rivalry_status: ["pending", "active", "done"],
      visit_status: ["counted", "held", "removed"],
    },
  },
} as const;
