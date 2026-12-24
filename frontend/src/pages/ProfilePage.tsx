import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Post, type User } from '../api';
import { useAuth } from '../auth';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { Empty, FeedSkeleton } from '../components/States';
import { fullDate } from '../time';

export function ProfilePage() {
  const { userId = '' } = useParams();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [person, setPerson] = useState<User | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requestState, setRequestState] = useState<'idle' | 'sending' | 'sent'>('idle');

  const isSelf = Boolean(user && user._id === userId);
  const isFriend = Boolean(profile?.friends?.some((friend) => friend._id === userId));

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError('');
      try {
        if (isSelf && user) {
          const feed = await api.feed(1, 50, userId);
          if (cancelled) return;
          setPerson(user);
          setPosts(feed.resault.map((item) => item.post));
        } else {
          const result = await api.publicProfile(userId);
          if (cancelled) return;
          setPerson(result.data.user);
          setPosts(result.data.posts);
        }
      } catch (problem) {
        if (!cancelled) setError(problem instanceof Error ? problem.message : 'Could not load that profile.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [userId, isSelf, user]);

  const sendRequest = async () => {
    setRequestState('sending');
    try {
      await api.sendFriendRequest(userId);
      setRequestState('sent');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not send that request.');
      setRequestState('idle');
    }
  };

  if (loading) {
    return (
      <div className="shell page narrow">
        <div className="profile-card">
          <span className="skeleton skeleton-avatar" style={{ width: 76, height: 76 }} />
          <div className="row-skeleton-lines">
            <span className="skeleton skeleton-line" style={{ width: 180, height: 18 }} />
            <span className="skeleton skeleton-line" style={{ width: 120, height: 11 }} />
          </div>
        </div>
        <FeedSkeleton count={2} />
      </div>
    );
  }

  if (error && !person) {
    return (
      <div className="shell page narrow">
        <h1 className="page-title">Profile not found</h1>
        <p className="hero-copy">{error}</p>
        <Link to="/" className="button button-primary">
          Back to the feed
        </Link>
      </div>
    );
  }

  if (!person) return null;

  return (
    <div className="shell page narrow">
      <section className="profile-card">
        <Avatar user={person} size={76} />
        <div className="profile-main">
          <h1 className="profile-name">
            {person.firstName} {person.lastName}
          </h1>
          <p className="profile-meta">
            {posts.length} {posts.length === 1 ? 'post' : 'posts'}
            {person.createdAt ? ` · Joined ${fullDate(person.createdAt)}` : ''}
          </p>
          {isSelf && person.email ? <p className="profile-email">{person.email}</p> : null}
        </div>
        <div className="profile-actions">
          {isSelf ? (
            <span className="badge">This is you</span>
          ) : isFriend ? (
            <button type="button" className="button button-primary" onClick={() => navigate(`/messages/${person._id}`)}>
              Message
            </button>
          ) : (
            <button
              type="button"
              className="button button-quiet"
              onClick={sendRequest}
              disabled={requestState !== 'idle'}
            >
              {requestState === 'sent' ? 'Request sent' : requestState === 'sending' ? 'Sending' : 'Send request'}
            </button>
          )}
        </div>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      {posts.length === 0 ? (
        <Empty
          title="No posts yet"
          body={isSelf ? 'Your posts will appear here once you publish one.' : 'Nothing published yet.'}
          action={
            isSelf ? (
              <Link to="/" className="button button-primary">
                Write a post
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="stack">
          {posts.map((post) => (
            <PostCard key={post._id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
