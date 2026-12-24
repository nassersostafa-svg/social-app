import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type ChatMessage, type Conversation, type User } from '../api';
import { useAuth } from '../auth';
import { useSocket } from '../socket';
import { Avatar } from '../components/Avatar';
import { Empty, RowSkeleton } from '../components/States';
import { clockTime, dayLabel, relativeTime } from '../time';

type WireMessage = { _id: string; content: string; createdAt: string; from?: User };

type Row = { person: User; lastMessage: string; at?: string };

const otherParticipant = (participants: User[], meId?: string): User | undefined =>
  participants.find((participant) => participant._id !== meId);

export function MessagesPage() {
  const { userId } = useParams();
  const { user, profile, reloadProfile } = useAuth();
  const { socket, online, connected } = useSocket();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [other, setOther] = useState<User | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [theyAreTyping, setTheyAreTyping] = useState(false);
  const [error, setError] = useState('');
  const [accepting, setAccepting] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const typingSent = useRef(false);
  const typingTimer = useRef<number | undefined>(undefined);
  const typingClear = useRef<number | undefined>(undefined);

  const meId = user?._id;

  const loadList = useCallback(async () => {
    try {
      const result = await api.conversations();
      setConversations(result.data.conversations);
    } catch {
      setConversations([]);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!userId) {
      setOther(null);
      setMessages([]);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setThreadLoading(true);
      setError('');
      setTheyAreTyping(false);
      try {
        const result = await api.chat(userId);
        if (cancelled) return;
        const chat = result.data.chat;
        if (chat) {
          const person = otherParticipant(chat.participants, meId) ?? null;
          setOther(person);
          setMessages(
            [...(chat.messages ?? [])].sort(
              (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
            ),
          );
        } else {
          const profileResult = await api.publicProfile(userId);
          if (cancelled) return;
          setOther(profileResult.data.user);
          setMessages([]);
        }
      } catch (problem) {
        if (!cancelled) setError(problem instanceof Error ? problem.message : 'Could not open that conversation.');
      } finally {
        if (!cancelled) setThreadLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [userId, meId]);

  const append = useCallback((message: ChatMessage) => {
    setMessages((current) => {
      if (current.some((item) => item._id === message._id)) return current;
      const withoutPending = current.filter(
        (item) => !(item.pending && item.content === message.content && item.createdBy === message.createdBy),
      );
      return [...withoutPending, message];
    });
  }, []);

  useEffect(() => {
    if (!socket) return;

    const onNew = (payload: WireMessage) => {
      if (!userId) return;
      const from = payload.from?._id;
      if (from !== userId) return;
      append({
        _id: payload._id,
        content: payload.content,
        createdBy: from ?? userId,
        createdAt: payload.createdAt,
      });
      setTheyAreTyping(false);
      void loadList();
    };

    const onSuccess = (payload: WireMessage) => {
      if (!userId) return;
      append({
        _id: payload._id,
        content: payload.content,
        createdBy: payload.from?._id ?? meId ?? '',
        createdAt: payload.createdAt,
      });
      void loadList();
    };

    const onTyping = (payload: { userId: string; chatId: string; isTyping: boolean }) => {
      if (payload.userId !== userId) return;
      setTheyAreTyping(payload.isTyping);
      window.clearTimeout(typingClear.current);
      if (payload.isTyping) {
        typingClear.current = window.setTimeout(() => setTheyAreTyping(false), 4000);
      }
    };

    const onError = (payload: { message: string }) => setError(payload.message);

    socket.on('newMessage', onNew);
    socket.on('successMessage', onSuccess);
    socket.on('typing_status', onTyping);
    socket.on('custom_error', onError);

    return () => {
      socket.off('newMessage', onNew);
      socket.off('successMessage', onSuccess);
      socket.off('typing_status', onTyping);
      socket.off('custom_error', onError);
      window.clearTimeout(typingClear.current);
    };
  }, [socket, userId, meId, append, loadList]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, theyAreTyping, threadLoading]);

  const onDraft = (value: string) => {
    setDraft(value);
    if (!socket || !userId) return;
    if (!typingSent.current) {
      typingSent.current = true;
      socket.emit('typing', { chatId: userId, isTyping: true });
    }
    window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => {
      typingSent.current = false;
      socket.emit('typing', { chatId: userId, isTyping: false });
    }, 1500);
  };

  const send = () => {
    const content = draft.trim();
    if (!content || !socket || !userId || !meId) return;
    append({
      _id: `pending-${Date.now()}`,
      content,
      createdBy: meId,
      createdAt: new Date().toISOString(),
      pending: true,
    });
    socket.emit('sendMessage', { content, sendTo: userId });
    setDraft('');
    typingSent.current = false;
    window.clearTimeout(typingTimer.current);
    socket.emit('typing', { chatId: userId, isTyping: false });
  };

  const accept = async (requestId: string) => {
    setAccepting(requestId);
    try {
      await api.acceptFriendRequest(requestId);
      await reloadProfile();
      await loadList();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not accept that request.');
    } finally {
      setAccepting('');
    }
  };

  const friends = profile?.friends ?? [];
  const requests = profile?.requests ?? [];

  const rows = useMemo<Row[]>(() => {
    const seen = new Set<string>();
    const list: Row[] = [];
    for (const conversation of conversations) {
      const person = otherParticipant(conversation.participants, meId);
      if (!person) continue;
      seen.add(person._id);
      list.push({
        person,
        lastMessage: conversation.lastMessage?.content ?? '',
        at: conversation.lastMessage?.createdAt ?? conversation.updatedAt,
      });
    }
    for (const friend of friends) {
      if (seen.has(friend._id)) continue;
      list.push({ person: friend, lastMessage: 'Start a conversation' });
    }
    return list.sort((a, b) => {
      const left = a.at ? new Date(a.at).getTime() : 0;
      const right = b.at ? new Date(b.at).getTime() : 0;
      return right - left;
    });
  }, [conversations, friends, meId]);

  const grouped = useMemo(() => {
    const groups: { label: string; items: ChatMessage[] }[] = [];
    for (const message of messages) {
      const label = dayLabel(message.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(message);
      else groups.push({ label, items: [message] });
    }
    return groups;
  }, [messages]);

  return (
    <div className="shell page messages-page">
      <div className={`messages-shell${userId ? ' has-thread' : ''}`}>
        <aside className="thread-list" aria-label="Conversations">
          <div className="thread-list-head">
            <h1 className="list-title">Messages</h1>
            <span className={`connection${connected ? ' is-live' : ''}`} title={connected ? 'Live' : 'Reconnecting'}>
              {connected ? 'Live' : 'Offline'}
            </span>
          </div>

          {requests.length ? (
            <div className="request-block">
              <p className="request-title">Requests</p>
              {requests.map((request) => (
                <div key={request._id} className="request-row">
                  <Avatar user={request.createdBy} size={30} />
                  <span className="request-name">
                    {request.createdBy.firstName} {request.createdBy.lastName}
                  </span>
                  <button
                    type="button"
                    className="button button-small button-primary"
                    onClick={() => accept(request._id)}
                    disabled={accepting === request._id}
                  >
                    {accepting === request._id ? 'Accepting' : 'Accept'}
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {listLoading ? (
            <RowSkeleton count={3} />
          ) : rows.length === 0 ? (
            <p className="list-empty">No conversations yet. Open someone&apos;s profile and send a request to start one.</p>
          ) : (
            <nav className="thread-items">
              {rows.map((row) => (
                <Link
                  key={row.person._id}
                  to={`/messages/${row.person._id}`}
                  className={`thread-row${row.person._id === userId ? ' is-active' : ''}`}
                >
                  <Avatar user={row.person} size={42} online={online.has(row.person._id)} />
                  <span className="thread-row-text">
                    <span className="thread-row-top">
                      <strong>
                        {row.person.firstName} {row.person.lastName}
                      </strong>
                      {row.at ? <time>{relativeTime(row.at)}</time> : null}
                    </span>
                    <span className="thread-row-preview">{row.lastMessage || 'No messages yet'}</span>
                  </span>
                </Link>
              ))}
            </nav>
          )}
        </aside>

        <section className="thread" aria-label="Conversation">
          {!userId ? (
            <div className="thread-placeholder">
              <Empty
                title="Pick a conversation"
                body="Your messages stay between the two of you. Choose someone on the left to open the thread."
              />
            </div>
          ) : (
            <>
              <header className="thread-head">
                <Link to="/messages" className="thread-back" aria-label="Back to messages">
                  ←
                </Link>
                {other ? (
                  <>
                    <Avatar user={other} size={40} online={online.has(other._id)} link />
                    <div className="thread-identity">
                      <Link to={`/u/${other._id}`} className="thread-name">
                        {other.firstName} {other.lastName}
                      </Link>
                      <span className="thread-status">
                        {theyAreTyping ? 'Typing…' : online.has(other._id) ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  </>
                ) : (
                  <span className="thread-name">Conversation</span>
                )}
              </header>

              <div className="thread-body" ref={scrollRef}>
                {threadLoading ? (
                  <RowSkeleton count={4} />
                ) : messages.length === 0 ? (
                  <div className="thread-empty">
                    <p className="empty-title">Say hello</p>
                    <p className="empty-body">
                      This is the beginning of your conversation{other ? ` with ${other.firstName}` : ''}.
                    </p>
                  </div>
                ) : (
                  grouped.map((group) => (
                    <div key={group.label} className="day-group">
                      <div className="day-divider">
                        <span>{group.label}</span>
                      </div>
                      {group.items.map((message) => {
                        const mine = (typeof message.createdBy === 'string' ? message.createdBy : message.createdBy._id) === meId;
                        return (
                          <div key={message._id} className={`bubble-row${mine ? ' is-mine' : ''}`}>
                            <div className={`bubble${message.pending ? ' is-pending' : ''}`}>
                              <p>{message.content}</p>
                              <time>{clockTime(message.createdAt)}</time>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))
                )}
                {theyAreTyping ? (
                  <div className="bubble-row">
                    <div className="bubble bubble-typing" aria-label="Typing">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                ) : null}
              </div>

              {error ? <p className="form-error thread-error">{error}</p> : null}

              <form
                className="thread-composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  send();
                }}
              >
                <input
                  className="input"
                  value={draft}
                  onChange={(event) => onDraft(event.target.value)}
                  placeholder={other ? `Message ${other.firstName}` : 'Write a message'}
                  aria-label="Message"
                  maxLength={2000}
                />
                <button type="submit" className="button button-primary" disabled={!draft.trim()}>
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
