export type Json =
  | string
  | number
  | boolean
  | null
  | {[key: string]: Json | undefined}
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          bio: string;
          avatar_url: string | null;
          preferences: Json;
          last_seen_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name: string;
          bio?: string;
          avatar_url?: string | null;
          preferences?: Json;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          display_name?: string;
          bio?: string;
          avatar_url?: string | null;
          preferences?: Json;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      saved_analyses: {
        Row: {
          id: string;
          user_id: string;
          client_sync_id: string;
          title: string;
          moves_count: number;
          opening_name: string | null;
          result: string;
          game_data: Json;
          analysis_data: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          client_sync_id: string;
          title: string;
          moves_count?: number;
          opening_name?: string | null;
          result?: string;
          game_data: Json;
          analysis_data: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          client_sync_id?: string;
          title?: string;
          moves_count?: number;
          opening_name?: string | null;
          result?: string;
          game_data?: Json;
          analysis_data?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      puzzle_attempts: {
        Row: {
          id: string;
          user_id: string;
          client_attempt_id: string;
          puzzle_id: string;
          puzzle_title: string;
          category: string;
          puzzle_rating: number;
          outcome: 'solved' | 'failed' | 'revealed';
          is_solved: boolean;
          attempts_count: number;
          wrong_moves_count: number;
          hints_used: number;
          time_spent_seconds: number;
          points_awarded: number;
          completed_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          client_attempt_id: string;
          puzzle_id: string;
          puzzle_title?: string;
          category?: string;
          puzzle_rating?: number;
          outcome: 'solved' | 'failed' | 'revealed';
          is_solved: boolean;
          attempts_count?: number;
          wrong_moves_count?: number;
          hints_used?: number;
          time_spent_seconds?: number;
          points_awarded?: number;
          completed_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          client_attempt_id?: string;
          puzzle_id?: string;
          puzzle_title?: string;
          category?: string;
          puzzle_rating?: number;
          outcome?: 'solved' | 'failed' | 'revealed';
          is_solved?: boolean;
          attempts_count?: number;
          wrong_moves_count?: number;
          hints_used?: number;
          time_spent_seconds?: number;
          points_awarded?: number;
          completed_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      puzzle_stats: {
        Row: {
          user_id: string;
          solved_count: number;
          correct_solutions: number;
          attempted_count: number;
          errors_count: number;
          current_streak: number;
          best_streak: number;
          hints_used: number;
          session_points: number;
          solved_ids: string[];
          active_draft: Json | null;
          last_reset_at: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          solved_count?: number;
          correct_solutions?: number;
          attempted_count?: number;
          errors_count?: number;
          current_streak?: number;
          best_streak?: number;
          hints_used?: number;
          session_points?: number;
          solved_ids?: string[];
          active_draft?: Json | null;
          last_reset_at?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          solved_count?: number;
          correct_solutions?: number;
          attempted_count?: number;
          errors_count?: number;
          current_streak?: number;
          best_streak?: number;
          hints_used?: number;
          session_points?: number;
          solved_ids?: string[];
          active_draft?: Json | null;
          last_reset_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_username_available: {
        Args: {
          candidate_username: string;
        };
        Returns: boolean;
      };
      save_active_puzzle_draft: {
        Args: {
          p_draft?: Json | null;
        };
        Returns: Database['public']['Tables']['puzzle_stats']['Row'];
      };
      record_puzzle_attempt: {
        Args: {
          p_client_attempt_id: string;
          p_puzzle_id: string;
          p_puzzle_title: string;
          p_category: string;
          p_puzzle_rating: number;
          p_outcome: 'solved' | 'failed' | 'revealed';
          p_attempts_count: number;
          p_wrong_moves_count: number;
          p_hints_used: number;
          p_time_spent_seconds: number;
          p_completed_at?: string;
        };
        Returns: Database['public']['Tables']['puzzle_stats']['Row'];
      };
      migrate_local_puzzle_stats: {
        Args: {
          p_solved_ids: string[];
          p_correct_solutions: number;
          p_errors: number;
          p_current_streak: number;
          p_best_streak: number;
          p_hints_used: number;
          p_session_points: number;
          p_attempts?: Json;
        };
        Returns: Database['public']['Tables']['puzzle_stats']['Row'];
      };
      reset_own_puzzle_stats: {
        Args: Record<PropertyKey, never>;
        Returns: Database['public']['Tables']['puzzle_stats']['Row'];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];
export type SavedAnalysisRow = Database['public']['Tables']['saved_analyses']['Row'];
export type SavedAnalysisInsert = Database['public']['Tables']['saved_analyses']['Insert'];
export type PuzzleAttemptRow = Database['public']['Tables']['puzzle_attempts']['Row'];
export type PuzzleStatsRow = Database['public']['Tables']['puzzle_stats']['Row'];
