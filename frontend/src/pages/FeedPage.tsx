import { useEffect, useState } from 'react';
import { api, type FeedItem, type Post } from '../api';
import { useAuth } from '../auth';
import { Composer } from '../components/Composer';
import { PostCard } from '../components/PostCard';
import { Empty, FeedSkeleton } from '../components/States';
import { greeting } from '../time';

export function FeedPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError('');
      try {
        const feed = await api.feed(1, 10);
        if (cancelled) return;
        setItems(feed.resault);
        setPage(feed.currentPage);
        setPages(feed.pages);
      } catch (problem) {
        if (!cancelled) setError(problem instanceof Error ? problem.message : 'Could not load the feed.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const feed = await api.feed(page + 1, 10);
      setItems((current) => [...current, ...feed.resault]);
      setPage(feed.currentPage);
      setPages(feed.pages);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not load more posts.');
    } finally {
      setLoadingMore(false);
    }
  };

  const onPosted = (post: Post) => {
    setItems((current) => [{ post, comments: [] }, ...current]);
  };

  return (
    <div className="shell page feed-page">
      <div className="feed-column">
        <div className="page-head">
          <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="page-title">
            {greeting()}
            {user ? `, ${user.firstName}` : ''}
          </h1>
        </div>

        <Composer onPosted={onPosted} />

        {error ? <p className="form-error">{error}</p> : null}

        {loading ? (
          <FeedSkeleton />
        ) : items.length === 0 ? (
          <Empty
            title="Nothing here yet"
            body="The feed is empty. Write the first post and it will show up right here."
          />
        ) : (
          <div className="stack">
            {items.map((item) => (
              <PostCard key={item.post._id} post={item.post} comments={item.comments} />
            ))}
          </div>
        )}

        {!loading && page < pages ? (
          <button type="button" className="button button-quiet load-more" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Loading' : 'Load older posts'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
