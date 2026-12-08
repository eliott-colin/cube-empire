import type { GameState, TribeId } from '@/game/types';
import { supabase } from './supabase';

export interface GameRow {
  id: string;
  host_id: string;
  status: 'lobby' | 'active' | 'finished';
  mode: 'glory' | 'domination';
  max_players: number;
  max_turns: number;
  state: GameState | null;
  version: number;
  current_user_id: string | null;
  winner_id: string | null;
  updated_at: string;
}

export interface SeatRow {
  game_id: string;
  user_id: string;
  seat: number;
  tribe: TribeId;
  profiles: { username: string } | null;
}

const LIST_COLS = 'id,host_id,status,mode,max_players,max_turns,version,current_user_id,winner_id,updated_at';

export async function listOpenGames() {
  const { data, error } = await supabase()
    .from('games')
    .select(LIST_COLS)
    .eq('status', 'lobby')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as unknown as GameRow[];
}

export async function listMyGames(userId: string) {
  const { data: seats, error } = await supabase().from('game_players').select('game_id').eq('user_id', userId);
  if (error) throw error;
  const ids = (seats ?? []).map((s) => s.game_id as string);
  if (!ids.length) return [];
  const { data, error: e2 } = await supabase()
    .from('games')
    .select(LIST_COLS)
    .in('id', ids)
    .order('updated_at', { ascending: false });
  if (e2) throw e2;
  return (data ?? []) as unknown as GameRow[];
}

export async function getGame(id: string) {
  const { data, error } = await supabase().from('games').select('*').eq('id', id).single();
  if (error) throw error;
  return data as GameRow;
}

export async function getSeats(id: string) {
  const { data, error } = await supabase()
    .from('game_players')
    .select('game_id,user_id,seat,tribe,profiles(username)')
    .eq('game_id', id)
    .order('seat');
  if (error) throw error;
  return (data ?? []) as unknown as SeatRow[];
}

export async function createOnlineGame(mode: 'glory' | 'domination', maxPlayers: number, maxTurns: number, tribe: TribeId) {
  const { data, error } = await supabase().rpc('create_game', {
    p_mode: mode,
    p_max_players: maxPlayers,
    p_max_turns: maxTurns,
    p_tribe: tribe,
  });
  if (error) throw error;
  return data as string;
}

export async function joinGame(id: string, tribe: TribeId) {
  const { error } = await supabase().rpc('join_game', { p_game: id, p_tribe: tribe });
  if (error) throw error;
}

export async function leaveGame(id: string) {
  const { error } = await supabase().rpc('leave_game', { p_game: id });
  if (error) throw error;
}

export async function startGame(id: string, state: GameState) {
  const { error } = await supabase().rpc('start_game', { p_game: id, p_state: state });
  if (error) throw error;
}

export async function submitTurn(id: string, version: number, state: GameState) {
  const { data, error } = await supabase().rpc('submit_turn', { p_game: id, p_version: version, p_state: state });
  if (error) throw error;
  return data as number;
}

/** Abonnement temps réel aux changements d'une partie et de ses participants. */
export function subscribeGame(id: string, onChange: () => void) {
  const ch = supabase()
    .channel(`game:${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'games', filter: `id=eq.${id}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players', filter: `game_id=eq.${id}` }, onChange)
    .subscribe();
  return () => {
    supabase().removeChannel(ch);
  };
}
