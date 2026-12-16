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
          role?: 'user' | 'admin';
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
          role?: 'user' | 'admin';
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
          role?: 'user' | 'admin';
          preferences?: Json;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      custom_puzzles: {
        Row: {
          id: string;
          title: string;
          description: string;
          fen: string;
          side_to_move: 'w' | 'b';
          solution_moves: string[];
          rating: number;
          category: string;
          difficulty: string;
          themes: string[];
          hints: Json;
          source_pgn: string | null;
          is_published: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          title: string;
          description?: string;
          fen: string;
          side_to_move: 'w' | 'b';
          solution_moves: string[];
          rating?: number;
          category?: string;
          difficulty?: string;
          themes?: string[];
          hints?: Json;
          source_pgn?: string | null;
          is_published?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string;
          fen?: string;
          side_to_move?: 'w' | 'b';
          solution_moves?: string[];
          rating?: number;
          category?: string;
          difficulty?: string;
          themes?: string[];
          hints?: Json;
          source_pgn?: string | null;
          is_published?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      learn_courses: {
        Row: {
          id: string;
          title: string;
          description: string;
          category: 'basics' | 'tactics' | 'openings' | 'endgame';
          level_label: string;
          is_published: boolean;
          lessons: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          title: string;
          description?: string;
          category?: 'basics' | 'tactics' | 'openings' | 'endgame';
          level_label?: string;
          is_published?: boolean;
          lessons?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string;
          category?: 'basics' | 'tactics' | 'openings' | 'endgame';
          level_label?: string;
          is_published?: boolean;
          lessons?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tournaments: {
        Row: {
          id: string;
          name: string;
          description: string;
          format: 'round_robin' | 'single_elimination';
          time_control: Json;
          max_participants: number;
          allow_registration: boolean;
          status: 'upcoming' | 'registration' | 'in_progress' | 'completed' | 'cancelled';
          participants: Json;
          rounds: Json;
          standings: Json;
          result: Json | null;
          created_by: string | null;
          started_at: string | null;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name: string;
          description?: string;
          format: 'round_robin' | 'single_elimination';
          time_control: Json;
          max_participants?: number;
          allow_registration?: boolean;
          status?: 'upcoming' | 'registration' | 'in_progress' | 'completed' | 'cancelled';
          participants?: Json;
          rounds?: Json;
          standings?: Json;
          result?: Json | null;
          created_by?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          format?: 'round_robin' | 'single_elimination';
          time_control?: Json;
          max_participants?: number;
          allow_registration?: boolean;
          status?: 'upcoming' | 'registration' | 'in_progress' | 'completed' | 'cancelled';
          participants?: Json;
          rounds?: Json;
          standings?: Json;
          result?: Json | null;
          created_by?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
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
      player_ratings: {
        Row: {
          user_id: string;
          pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          current_rating: number;
          initial_rating: number;
          peak_rating: number;
          wins: number;
          draws: number;
          losses: number;
          games_played: number;
          current_win_streak: number;
          best_win_streak: number;
          last_updated_at: string | null;
        };
        Insert: {
          user_id: string;
          pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          current_rating?: number;
          initial_rating?: number;
          peak_rating?: number;
          wins?: number;
          draws?: number;
          losses?: number;
          games_played?: number;
          current_win_streak?: number;
          best_win_streak?: number;
          last_updated_at?: string | null;
        };
        Update: {
          user_id?: string;
          pool?: 'bullet' | 'blitz' | 'rapid' | 'classical';
          current_rating?: number;
          initial_rating?: number;
          peak_rating?: number;
          wins?: number;
          draws?: number;
          losses?: number;
          games_played?: number;
          current_win_streak?: number;
          best_win_streak?: number;
          last_updated_at?: string | null;
        };
        Relationships: [];
      };
      rating_history: {
        Row: {
          id: string;
          user_id: string;
          game_id: string;
          pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          played_at: string;
          rating_before: number;
          rating_after: number;
          delta: number;
          result: 'win' | 'draw' | 'loss';
          opponent_id: string;
          opponent_username: string;
          opponent_rating: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          game_id: string;
          pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          played_at?: string;
          rating_before: number;
          rating_after: number;
          delta: number;
          result: 'win' | 'draw' | 'loss';
          opponent_id: string;
          opponent_username: string;
          opponent_rating: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          game_id?: string;
          pool?: 'bullet' | 'blitz' | 'rapid' | 'classical';
          played_at?: string;
          rating_before?: number;
          rating_after?: number;
          delta?: number;
          result?: 'win' | 'draw' | 'loss';
          opponent_id?: string;
          opponent_username?: string;
          opponent_rating?: number;
        };
        Relationships: [];
      };
      devteam_updates: {
        Row: {
          id: string;
          body: string;
          author_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          body: string;
          author_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          body?: string;
          author_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      recent_played_games: {
        Row: {
          id: string;
          user_id: string;
          game_id: string;
          pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          player_color: 'w' | 'b';
          result: 'win' | 'draw' | 'loss';
          result_reason: string | null;
          opponent_id: string | null;
          opponent_username: string;
          opponent_rating: number | null;
          white_username: string;
          black_username: string;
          white_rating: number | null;
          black_rating: number | null;
          time_control: string;
          moves_count: number;
          initial_fen: string;
          pgn: string;
          played_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          game_id: string;
          pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          player_color: 'w' | 'b';
          result: 'win' | 'draw' | 'loss';
          result_reason?: string | null;
          opponent_id?: string | null;
          opponent_username: string;
          opponent_rating?: number | null;
          white_username: string;
          black_username: string;
          white_rating?: number | null;
          black_rating?: number | null;
          time_control: string;
          moves_count?: number;
          initial_fen: string;
          pgn: string;
          played_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          game_id?: string;
          pool?: 'bullet' | 'blitz' | 'rapid' | 'classical';
          player_color?: 'w' | 'b';
          result?: 'win' | 'draw' | 'loss';
          result_reason?: string | null;
          opponent_id?: string | null;
          opponent_username?: string;
          opponent_rating?: number | null;
          white_username?: string;
          black_username?: string;
          white_rating?: number | null;
          black_rating?: number | null;
          time_control?: string;
          moves_count?: number;
          initial_fen?: string;
          pgn?: string;
          played_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      join_tournament: {
        Args: {
          p_tournament_id: string;
        };
        Returns: Database['public']['Tables']['tournaments']['Row'];
      };
      leave_tournament: {
        Args: {
          p_tournament_id: string;
        };
        Returns: Database['public']['Tables']['tournaments']['Row'];
      };
      record_tournament_match_result: {
        Args: {
          p_tournament_id: string;
          p_match_id: string;
          p_result: 'white_win' | 'black_win' | 'draw';
          p_pgn?: string | null;
        };
        Returns: Database['public']['Tables']['tournaments']['Row'];
      };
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
      record_online_rated_game: {
        Args: {
          p_game_id: string;
          p_pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          p_result: 'win' | 'draw' | 'loss';
          p_opponent_id: string;
          p_opponent_username: string;
          p_opponent_rating?: number;
          p_moves_count?: number;
          p_played_at?: string;
        };
        Returns: Json;
      };
      get_global_leaderboard: {
        Args: {
          p_pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<{
          player_id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          pool: 'bullet' | 'blitz' | 'rapid' | 'classical';
          current_rating: number;
          peak_rating: number;
          wins: number;
          draws: number;
          losses: number;
          games_played: number;
          total_count: number;
        }>;
      };
      touch_user_presence: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      get_admin_users_presence: {
        Args: {
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<{
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          role: 'user' | 'admin';
          last_seen_at: string | null;
          created_at: string;
          total_count: number;
        }>;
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
export type CustomPuzzleRow = Database['public']['Tables']['custom_puzzles']['Row'];
export type CustomPuzzleInsert = Database['public']['Tables']['custom_puzzles']['Insert'];
export type LearnCourseRow = Database['public']['Tables']['learn_courses']['Row'];
export type LearnCourseInsert = Database['public']['Tables']['learn_courses']['Insert'];
export type TournamentRow = Database['public']['Tables']['tournaments']['Row'];
export type TournamentInsert = Database['public']['Tables']['tournaments']['Insert'];
export type SavedAnalysisRow = Database['public']['Tables']['saved_analyses']['Row'];
export type SavedAnalysisInsert = Database['public']['Tables']['saved_analyses']['Insert'];
export type PuzzleAttemptRow = Database['public']['Tables']['puzzle_attempts']['Row'];
export type PuzzleStatsRow = Database['public']['Tables']['puzzle_stats']['Row'];
export type PlayerRatingRow = Database['public']['Tables']['player_ratings']['Row'];
export type RatingHistoryRow = Database['public']['Tables']['rating_history']['Row'];
export type DevTeamUpdateRow = Database['public']['Tables']['devteam_updates']['Row'];
export type RecentPlayedGameRow = Database['public']['Tables']['recent_played_games']['Row'];
export type RecentPlayedGameInsert = Database['public']['Tables']['recent_played_games']['Insert'];
