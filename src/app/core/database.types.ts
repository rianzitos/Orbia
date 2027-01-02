export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      comments: {
        Row: {
          author_id: string | null;
          body: string;
          created_at: string;
          deleted_at: string | null;
          depth: number;
          id: string;
          parent_comment_id: string | null;
          post_id: string;
          removed_at: string | null;
          reply_to_id: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          created_at?: string;
          deleted_at?: string | null;
          depth?: number;
          id?: string;
          parent_comment_id?: string | null;
          post_id: string;
          removed_at?: string | null;
          reply_to_id?: string | null;
          updated_at?: string | null;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          created_at?: string;
          deleted_at?: string | null;
          depth?: number;
          id?: string;
          parent_comment_id?: string | null;
          post_id?: string;
          removed_at?: string | null;
          reply_to_id?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'comments_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_parent_comment_id_fkey';
            columns: ['parent_comment_id'];
            isOneToOne: false;
            referencedRelation: 'comments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'feed_posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_reply_to_id_fkey';
            columns: ['reply_to_id'];
            isOneToOne: false;
            referencedRelation: 'comments';
            referencedColumns: ['id'];
          },
        ];
      };
      communities: {
        Row: {
          banner_path: string | null;
          color: Database['public']['Enums']['community_color'] | null;
          created_at: string;
          creator_id: string | null;
          description: string;
          icon_path: string | null;
          id: string;
          member_count: number;
          name: string;
          post_count: number;
          rules: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          banner_path?: string | null;
          color?: Database['public']['Enums']['community_color'] | null;
          created_at?: string;
          creator_id?: string | null;
          description: string;
          icon_path?: string | null;
          id?: string;
          member_count?: number;
          name: string;
          post_count?: number;
          rules?: string;
          slug: string;
        };
        Update: {
          banner_path?: string | null;
          color?: Database['public']['Enums']['community_color'] | null;
          created_at?: string;
          creator_id?: string | null;
          description?: string;
          icon_path?: string | null;
          id?: string;
          member_count?: number;
          name?: string;
          post_count?: number;
          rules?: string;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'communities_creator_id_fkey';
            columns: ['creator_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      community_members: {
        Row: {
          community_id: string;
          joined_at: string;
          role: Database['public']['Enums']['community_role'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          community_id: string;
          joined_at?: string;
          role?: Database['public']['Enums']['community_role'];
          user_id?: string;
        };
        Update: {
          community_id?: string;
          joined_at?: string;
          role?: Database['public']['Enums']['community_role'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'community_members_community_id_fkey';
            columns: ['community_id'];
            isOneToOne: false;
            referencedRelation: 'communities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'community_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      moderation_actions: {
        Row: {
          action: Database['public']['Enums']['moderation_action_type'];
          community_id: string;
          content_snapshot: string | null;
          created_at: string;
          id: string;
          moderator_id: string | null;
          reason: string;
          target_id: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: Database['public']['Enums']['moderation_action_type'];
          community_id: string;
          content_snapshot?: string | null;
          created_at?: string;
          id?: string;
          moderator_id?: string | null;
          reason?: string;
          target_id: string;
          target_type: string;
        };
        Update: {
          action?: Database['public']['Enums']['moderation_action_type'];
          community_id?: string;
          content_snapshot?: string | null;
          created_at?: string;
          id?: string;
          moderator_id?: string | null;
          reason?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'moderation_actions_community_id_fkey';
            columns: ['community_id'];
            isOneToOne: false;
            referencedRelation: 'communities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'moderation_actions_moderator_id_fkey';
            columns: ['moderator_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      posts: {
        Row: {
          author_id: string | null;
          body: string;
          comment_count: number;
          community_id: string;
          created_at: string;
          deleted_at: string | null;
          down_count: number;
          hot_rank: number;
          id: string;
          image_alt: string;
          image_height: number | null;
          image_path: string | null;
          image_width: number | null;
          origin_id: string | null;
          removed_at: string | null;
          score: number | null;
          search: unknown;
          title: string;
          type: Database['public']['Enums']['post_type'];
          up_count: number;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body?: string;
          comment_count?: number;
          community_id: string;
          created_at?: string;
          deleted_at?: string | null;
          down_count?: number;
          hot_rank?: number;
          id?: string;
          image_alt?: string;
          image_height?: number | null;
          image_path?: string | null;
          image_width?: number | null;
          origin_id?: string | null;
          removed_at?: string | null;
          score?: never;
          search?: never;
          title: string;
          type: Database['public']['Enums']['post_type'];
          up_count?: number;
          updated_at?: string | null;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          comment_count?: number;
          community_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          down_count?: number;
          hot_rank?: number;
          id?: string;
          image_alt?: string;
          image_height?: number | null;
          image_path?: string | null;
          image_width?: number | null;
          origin_id?: string | null;
          removed_at?: string | null;
          score?: never;
          search?: never;
          title?: string;
          type?: Database['public']['Enums']['post_type'];
          up_count?: number;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'posts_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'posts_community_id_fkey';
            columns: ['community_id'];
            isOneToOne: false;
            referencedRelation: 'communities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'posts_origin_id_fkey';
            columns: ['origin_id'];
            isOneToOne: false;
            referencedRelation: 'feed_posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'posts_origin_id_fkey';
            columns: ['origin_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          bio: string;
          created_at: string;
          display_name: string;
          id: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          bio?: string;
          created_at?: string;
          display_name: string;
          id: string;
          username: string;
        };
        Update: {
          avatar_path?: string | null;
          bio?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          username?: string;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          community_id: string;
          created_at: string;
          details: string;
          id: string;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id: string | null;
          resolved_at: string | null;
          status: Database['public']['Enums']['report_status'];
          target_id: string;
          target_type: Database['public']['Enums']['report_target'];
        };
        ComputedFields: never;
        Insert: {
          community_id: string;
          created_at?: string;
          details?: string;
          id?: string;
          reason: Database['public']['Enums']['report_reason'];
          reporter_id?: string | null;
          resolved_at?: string | null;
          status?: Database['public']['Enums']['report_status'];
          target_id: string;
          target_type: Database['public']['Enums']['report_target'];
        };
        Update: {
          community_id?: string;
          created_at?: string;
          details?: string;
          id?: string;
          reason?: Database['public']['Enums']['report_reason'];
          reporter_id?: string | null;
          resolved_at?: string | null;
          status?: Database['public']['Enums']['report_status'];
          target_id?: string;
          target_type?: Database['public']['Enums']['report_target'];
        };
        Relationships: [
          {
            foreignKeyName: 'reports_community_id_fkey';
            columns: ['community_id'];
            isOneToOne: false;
            referencedRelation: 'communities';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      tier_items: {
        Row: {
          id: string;
          image_path: string | null;
          label: string;
          position: number;
          post_id: string;
          tier_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          image_path?: string | null;
          label: string;
          position: number;
          post_id: string;
          tier_id?: string | null;
        };
        Update: {
          id?: string;
          image_path?: string | null;
          label?: string;
          position?: number;
          post_id?: string;
          tier_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'tier_items_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'feed_posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tier_items_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tier_items_tier_id_post_id_fkey';
            columns: ['tier_id', 'post_id'];
            isOneToOne: false;
            referencedRelation: 'tiers';
            referencedColumns: ['id', 'post_id'];
          },
        ];
      };
      tiers: {
        Row: {
          color_key: Database['public']['Enums']['tier_color'];
          id: string;
          label: string;
          position: number;
          post_id: string;
        };
        ComputedFields: never;
        Insert: {
          color_key?: Database['public']['Enums']['tier_color'];
          id?: string;
          label: string;
          position: number;
          post_id: string;
        };
        Update: {
          color_key?: Database['public']['Enums']['tier_color'];
          id?: string;
          label?: string;
          position?: number;
          post_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tiers_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'feed_posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tiers_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
        ];
      };
      votes: {
        Row: {
          created_at: string;
          post_id: string;
          user_id: string;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          post_id: string;
          user_id?: string;
          value: number;
        };
        Update: {
          created_at?: string;
          post_id?: string;
          user_id?: string;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'votes_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'feed_posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'votes_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'votes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      feed_posts: {
        Row: {
          author_avatar_path: string | null;
          author_id: string | null;
          author_name: string;
          author_username: string | null;
          body: string;
          comment_count: number;
          community_color: Database['public']['Enums']['community_color'] | null;
          community_icon_path: string | null;
          community_id: string;
          community_name: string;
          community_slug: string;
          created_at: string;
          deleted_at: string | null;
          down_count: number;
          excerpt: string | null;
          hot_rank: number;
          id: string;
          image_alt: string;
          image_height: number | null;
          image_path: string | null;
          image_width: number | null;
          in_my_orbit: boolean | null;
          is_truncated: boolean | null;
          my_vote: number;
          origin: Json | null;
          removed_at: string | null;
          score: number | null;
          search: unknown;
          tiers: Json | null;
          title: string;
          type: Database['public']['Enums']['post_type'];
          up_count: number;
          updated_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'posts_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'posts_community_id_fkey';
            columns: ['community_id'];
            isOneToOne: false;
            referencedRelation: 'communities';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      cast_vote: {
        Args: { p_post_id: string; p_value: number };
        Returns: {
          down_count: number;
          my_vote: number;
          up_count: number;
        }[];
      };
      delete_account: { Args: { p_erase_content: boolean }; Returns: undefined };
      delete_comment: { Args: { p_id: string }; Returns: undefined };
      enter_voice: { Args: { p_community_id: string }; Returns: Json };
      leave_voice: { Args: { p_seat: number }; Returns: undefined };
      moderate_content: {
        Args: {
          p_action: Database['public']['Enums']['moderation_action_type'];
          p_reason?: string;
          p_target_id: string;
          p_target_type: Database['public']['Enums']['report_target'];
        };
        Returns: undefined;
      };
      moderate_voice: {
        Args: { p_allow: boolean; p_community_id: string; p_person_id: string };
        Returns: undefined;
      };
      moderation_queue: {
        Args: { p_community_id: string };
        Returns: {
          author_username: string;
          details: string[];
          excerpt: string;
          first_reported_at: string;
          post_id: string;
          reasons: Database['public']['Enums']['report_reason'][];
          report_count: number;
          target_id: string;
          target_type: Database['public']['Enums']['report_target'];
          title: string;
        }[];
      };
      my_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: {
          actor_avatar_path: string;
          actor_name: string;
          actor_username: string;
          comment_id: string;
          community_name: string;
          community_slug: string;
          excerpt: string;
          happened_at: string;
          is_new: boolean;
          kind: string;
          post_id: string;
          post_title: string;
          vote_count: number;
        }[];
      };
      my_succession: {
        Args: Record<PropertyKey, never>;
        Returns: {
          community_name: string;
          community_slug: string;
          heir_name: string;
        }[];
      };
      save_tier_list: {
        Args: {
          p_body: string;
          p_community_id: string;
          p_id: string;
          p_origin_id?: string;
          p_pool?: Json;
          p_tiers: Json;
          p_title: string;
        };
        Returns: string;
      };
      search_communities: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          banner_path: string | null;
          color: Database['public']['Enums']['community_color'] | null;
          created_at: string;
          creator_id: string | null;
          description: string;
          icon_path: string | null;
          id: string;
          member_count: number;
          name: string;
          post_count: number;
          rules: string;
          slug: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'communities';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      search_posts: {
        Args: { p_limit?: number; p_offset?: number; p_query: string };
        Returns: {
          author_avatar_path: string | null;
          author_id: string | null;
          author_name: string;
          author_username: string | null;
          body: string;
          comment_count: number;
          community_color: Database['public']['Enums']['community_color'] | null;
          community_icon_path: string | null;
          community_id: string;
          community_name: string;
          community_slug: string;
          created_at: string;
          deleted_at: string | null;
          down_count: number;
          excerpt: string | null;
          hot_rank: number;
          id: string;
          image_alt: string;
          image_height: number | null;
          image_path: string | null;
          image_width: number | null;
          in_my_orbit: boolean | null;
          is_truncated: boolean | null;
          my_vote: number;
          origin: Json | null;
          removed_at: string | null;
          score: number | null;
          search: unknown;
          tiers: Json | null;
          title: string;
          type: Database['public']['Enums']['post_type'];
          up_count: number;
          updated_at: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'feed_posts';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      see_notifications: { Args: { p_until: string }; Returns: undefined };
      send_voice_signal: {
        Args: { p_seat: number; p_signal: Json; p_to: number };
        Returns: undefined;
      };
      set_member_role: {
        Args: {
          p_community_id: string;
          p_role: Database['public']['Enums']['community_role'];
          p_user_id: string;
        };
        Returns: undefined;
      };
      sync_voice: { Args: { p_seat: number }; Returns: Json };
      unread_notifications: { Args: Record<PropertyKey, never>; Returns: number };
      voice_room: { Args: { p_community_id: string }; Returns: Json };
    };
    Enums: {
      community_color: 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'violet' | 'pink';
      community_role: 'owner' | 'moderator' | 'member';
      moderation_action_type:
        'remove' | 'restore' | 'dismiss_reports' | 'set_role' | 'voice_remove' | 'voice_allow';
      post_type: 'text' | 'image' | 'tier_list';
      report_reason: 'spam' | 'harassment' | 'hate' | 'sensitive' | 'off_rules' | 'other';
      report_status: 'open' | 'resolved' | 'dismissed';
      report_target: 'post' | 'comment';
      tier_color: 'signal' | 'violet' | 'iris' | 'mist' | 'steel' | 'ink';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      community_color: ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'violet', 'pink'],
      community_role: ['owner', 'moderator', 'member'],
      moderation_action_type: [
        'remove',
        'restore',
        'dismiss_reports',
        'set_role',
        'voice_remove',
        'voice_allow',
      ],
      post_type: ['text', 'image', 'tier_list'],
      report_reason: ['spam', 'harassment', 'hate', 'sensitive', 'off_rules', 'other'],
      report_status: ['open', 'resolved', 'dismissed'],
      report_target: ['post', 'comment'],
      tier_color: ['signal', 'violet', 'iris', 'mist', 'steel', 'ink'],
    },
  },
} as const;
