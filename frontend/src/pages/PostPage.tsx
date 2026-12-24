import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Comment, type Post } from '../api';
import { useAuth } from '../auth';
import { Avatar } from '../components/Avatar';
import { CommentLine, PostCard } from '../components/PostCard';
import { PostSkeleton } from '../components/States';
import { fullDate, relativeTime } from '../time';

export function PostPage() {
  const { postId = '' } = useParams();
  const { user } = useAuth();
  const [post, setPost] = useState<(Post & { comments?: Comment[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError('');
      try {
        const result = await api.post(postId);
        if (!cancelled) setPost(result.post);
      } catch (problem) {
        if (!cancelled) setError(problem instanceof Error ? problem.message : 'Could not load that post.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [postId]);

  const submit = async () => {
    const content = draft.trim();
    if (content.length < 2 || !post) return;
    setSending(true);
    try {
      const comment = await api.comment(post._id, content);
      setPost({ ...post, comments: [...(post.comments ?? []), comment] });
      setDraft('');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not add that comment.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="shell page narrow">
        <PostSkeleton />
      </div>
    );
  }

  if (error && !post) {
    return (
      <div className="shell page narrow">
        <p className="eyebrow">Post</p>
        <h1 className="page-title">That post is not available</h1>
        <p className="hero-copy">{error}</p>
        <Link to="/" className="button button-primary">
          Back to the feed
        </Link>
      </div>
    );
  }

  if (!post) return null;

  const comments = (post.comments ?? []).filter((comment) => !comment.commentId);
  const repliesFor = (commentId: string) => (post.comments ?? []).filter((comment) => comment.commentId === commentId);
  const author = typeof post.createdBy === 'object' ? post.createdBy : undefined;

  return (
    <div className="shell page narrow">
      <Link to="/" className="back-link">
        ← Back to the feed
      </Link>

      <PostCard post={post} comments={comments} linkComments={false} showComments={false} />

      <section className="comments-panel" aria-label="Comments">
        <h2 className="section-title">
          {comments.length === 0 ? 'No comments yet' : `${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}`}
        </h2>

        <div className="comment-list">
          {comments.map((comment) => (
            <div key={comment._id} className="comment">
              <div className="comment-head">
                <Avatar user={typeof comment.createdBy === 'object' ? comment.createdBy : undefined} size={30} link />
                <CommentLine comment={comment} />
              </div>
              {repliesFor(comment._id).map((reply) => (
                <div key={reply._id} className="comment-reply">
                  <CommentLine comment={reply} />
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="comment-form">
          <Avatar user={user} size={34} />
          <textarea
            className="input comment-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={author ? `Reply to ${author.firstName}` : 'Write a comment'}
            rows={2}
            maxLength={2000}
            aria-label="Write a comment"
          />
          <button
            type="button"
            className="button button-primary"
            onClick={submit}
            disabled={sending || draft.trim().length < 2}
          >
            {sending ? 'Sending' : 'Comment'}
          </button>
        </div>
        {error ? <p className="form-error">{error}</p> : null}
      </section>

      <p className="post-footnote">
        Posted {relativeTime(post.createdAt)}
        {post.createdAt ? ` · ${fullDate(post.createdAt)}` : ''}
      </p>
    </div>
  );
}
