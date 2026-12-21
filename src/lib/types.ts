export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  account_type: 'personal' | 'business' | null;
  onboarded: boolean;
  business_id: string | null;
  club_id: string | null;
  title_id: string;
  points_balance: number;
  lifetime_points: number;
  challenges_completed: number;
  kg_saved: number;
  current_streak: number;
  longest_streak: number;
  last_active_date: string | null;
  created_at: string;
}

export interface FootprintRow {
  user_id: string;
  subject: 'personal' | 'business';
  answers: unknown;
  total_kg: number;
  headline_kg: number;
  breakdown: Record<string, number>;
  updated_at: string;
}

export interface Challenge {
  id: string; title: string; description: string; category: string;
  audience: 'personal' | 'business' | 'both'; points: number; kg_saved: number;
}
export interface Title { id: string; name: string; description: string; cost: number; sort: number }
export interface Badge { id: string; name: string; description: string; icon: string; sort: number; metric: string; threshold: number }
export interface WeeklyEvent { id: number; name: string; description: string; category: string; multiplier: number }
export interface Club { id: string; name: string; description: string; owner_id: string | null; created_at: string }

export interface UserRank {
  rank: number; user_id: string; username: string; display_name: string | null; avatar_url: string | null;
  title_name: string | null; club_name: string | null; points: number;
}
export interface ClubRank { rank: number; club_id: string; name: string; description: string; member_count: number; points: number }
export interface ClubMember {
  user_id: string; username: string; display_name: string | null; avatar_url: string | null; title_name: string | null;
  weekly_points: number; lifetime_points: number; is_owner: boolean;
}
export interface BusinessOverview {
  id: string; name: string; industry: string | null; employee_count: number; invite_code: string | null; is_owner: boolean;
  footprint: { total_kg: number; headline_kg: number; breakdown: Record<string, number>; updated_at: string } | null;
  members: { user_id: string; username: string; display_name: string | null; avatar_url: string | null; is_owner: boolean; weekly_points: number }[];
}
