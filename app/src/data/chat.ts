// Friends chat (docs/PRD.md, section 6). Loads separately from the league snapshot: `chat_list()`
// for the list and unread dots, one conversation straight from `messages` (RLS: friends only,
// last 30 days). Realtime rows are only a signal to reload. Sending goes through `send-message`,
// which runs the filters. The demo account keeps its chat on the device.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useGameplayStore } from './store';

export const MESSAGE_MAX = 300;

export type Message = {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
};

export type ChatSummary = { friendId: string; body: string; at: string; fromMe: boolean; unread: number };

export type SendResult = { ok: true; support: boolean } | { ok: false; message: string };

type Row = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string };
const fromRow = (r: Row): Message => ({
  id: r.id, senderId: r.sender_id, recipientId: r.recipient_id, body: r.body, createdAt: r.created_at,
});

// ---------- Demo account: kept in memory on the device ----------

const demo = new Map<string, Message[]>(); // friend id -> newest first
const demoListeners = new Set<() => void>();
const demoChanged = () => demoListeners.forEach((l) => l());
const demoList = (): ChatSummary[] =>
  [...demo.entries()]
    .filter(([, list]) => list.length)
    .map(([friendId, [last]]) => ({ friendId, body: last.body, at: last.createdAt, fromMe: true, unread: 0 }))
    .sort((a, b) => b.at.localeCompare(a.at));

// ---------- Hooks ----------

let channelCount = 0;
const channelName = (key: string) => `${key}:${++channelCount}`;

/** Conversations with friends, newest first. Null until the first load. */
export function useChatList(): ChatSummary[] | null {
  const { isDemo, me } = useGameplayStore();
  const [list, setList] = useState<ChatSummary[] | null>(null);
  const live = useRef(true);

  const load = useCallback(async () => {
    if (isDemo) return setList(demoList());
    const { data, error } = await supabase.rpc('chat_list');
    // Keep the last good list on a failed refresh.
    if (!error && data && live.current) {
      setList(data.map((r) => ({
        friendId: r.friend_id, body: r.last_body, at: r.last_at, fromMe: r.last_from_me, unread: r.unread,
      })));
    }
  }, [isDemo]);

  // Coming back from a conversation updates its unread dot.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => {
    live.current = true;
    if (isDemo) {
      const listener = () => void load();
      demoListeners.add(listener);
      return () => {
        live.current = false;
        demoListeners.delete(listener);
      };
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 150);
    };
    const channel = supabase
      .channel(channelName(`chats:${me.id}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, soon)
      .subscribe();
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') soon();
    });
    return () => {
      live.current = false;
      clearTimeout(timer);
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [isDemo, me.id, load]);

  return list;
}

const SEND_ERRORS: Record<string, string> = {
  slur: 'That message can’t be sent. Keep it friendly.',
  ai: 'That message can’t be sent. Keep it friendly.',
  contact: 'Links, numbers and social handles can’t be sent.',
  not_friends: 'You can only message friends.',
  paused: 'Chat is paused for a few minutes.',
  slow_down: 'Slow down a little. Try again in a minute.',
  too_long: `${MESSAGE_MAX} characters max.`,
};
const SEND_FAILED = 'Couldn’t send. Try again.';

async function sendError(error: unknown): Promise<string> {
  if (!(error instanceof FunctionsHttpError)) return SEND_FAILED;
  const body = await error.context.json().catch(() => ({}));
  return SEND_ERRORS[body.reason ?? body.error] ?? SEND_FAILED;
}

/** One conversation, newest first. `messages` is null until the first load. */
export function useConversation(friendId: string) {
  const { isDemo, me } = useGameplayStore();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [failed, setFailed] = useState(false);
  const loadRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let live = true;
    if (isDemo) {
      const sync = () => setMessages([...(demo.get(friendId) ?? [])]);
      sync();
      demoListeners.add(sync);
      return () => {
        demoListeners.delete(sync);
      };
    }
    const pair = `and(sender_id.eq.${me.id},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${me.id})`;
    const load = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('id, sender_id, recipient_id, body, created_at')
        .or(pair)
        .order('created_at', { ascending: false })
        .limit(200);
      if (!live) return;
      setFailed(!!error);
      if (error) return;
      setMessages(data.map(fromRow));
      if (data.some((r) => r.sender_id === friendId)) void supabase.rpc('mark_chat_read', { other: friendId });
    };
    loadRef.current = load;
    void load();
    const channel = supabase
      .channel(channelName(`chat:${me.id}:${friendId}`))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `sender_id=eq.${friendId}` },
        () => void load(),
      )
      // Anything sent between the first load and the subscription.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void load();
      });
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void load();
    });
    return () => {
      live = false;
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [isDemo, me.id, friendId]);

  const send = useCallback(async (text: string): Promise<SendResult> => {
    if (isDemo) {
      const message: Message = {
        id: `demo-${Date.now()}`, senderId: me.id, recipientId: friendId, body: text.trim(),
        createdAt: new Date().toISOString(),
      };
      demo.set(friendId, [message, ...(demo.get(friendId) ?? [])]);
      demoChanged();
      return { ok: true, support: false };
    }
    try {
      const { data, error } = await supabase.functions.invoke('send-message', { body: { to: friendId, text } });
      if (error) return { ok: false, message: await sendError(error) };
      const message = fromRow(data.message as Row);
      setMessages((list) => [message, ...(list ?? []).filter((m) => m.id !== message.id)]);
      return { ok: true, support: !!data.support };
    } catch {
      return { ok: false, message: SEND_FAILED };
    }
  }, [isDemo, me.id, friendId]);

  const retry = useCallback(() => void loadRef.current(), []);

  return { messages, failed, send, retry };
}
