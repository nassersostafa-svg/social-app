import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, assetUrl, type Comment, type Post, type User } from '../api';
import { useAuth } from '../auth';
import { relativeTime } from '../time';
import { Avatar } from './Avatar';

const authorOf = (value?: User | string): User | undefined =>
  value && typeof value === 'object' ? value : undefined;

export function CommentLine({ comment }: { comment: Comment }) {
  const author = authorOf(comment.createdBy);
  return (
    <p className="comment-line">
      <Link to={author ? `/u/${author._id}` : '#'} className="comment-author">
        {author ? `${author.firstName} ${author.lastName}` : 'Someone'}
      </Link>
      <span className="comment-text">{comment.content}</span>
      <span className="comment-time">{relativeTime(comment.createdAt)}</span>
    </p>
  );
}

type PostCardProps = {
  post: Post;
  comments?: Comment[];
  onLikeChange?: (post: Post) => void;
  linkComments?: boolean;
  showComments?: boolean;
};

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export function PostCard({
  post,
  comments = [],
  onLikeChange,
  linkComments = true,
  showComments = true,
}: PostCardProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState(post);
  const [busy, setBusy] = useState(false);
  const author = authorOf(current.createdBy);
  const liked = Boolean(user && current.likes?.some((id) => id === user._id));
  const likeCount = current.likes?.length ?? 0;
  const images = (current.attachements ?? []).map(assetUrl).filter(Boolean) as string[];
  const shown = comments.slice(0, 2);

  const toggleLike = async () => {
    if (busy) return;
    setBusy(true);
    const optimistic = liked
      ? { ...current, likes: (current.likes ?? []).filter((id) => id !== user?._id) }
      : { ...current, likes: [...(current.likes ?? []), user?._id ?? ''] };
    setCurrent(optimistic);
    try {
      const result = await api.like(current._id);
      setCurrent(result.post);
      onLikeChange?.(result.post);
    } catch {
      setCurrent(current);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="post-card">
      <header className="post-head">
        <Avatar user={author} size={42} link />
        <div className="post-byline">
          <Link to={author ? `/u/${author._id}` : '#'} className="post-author">
            {author ? `${author.firstName} ${author.lastName}` : 'Unknown author'}
          </Link>
          <span className="post-time">{relativeTime(current.createdAt)}</span>
        </div>
      </header>

      {current.content ? <p className="post-body">{current.content}</p> : null}

      {images.length ? (
        <div
          className={`post-images count-${images.length}`}
          onClick={() => navigate(`/post/${current._id}`)}
          role="presentation"
        >
          {images.map((src) => (
            <img key={src} src={src} alt="" loading="lazy" />
          ))}
        </div>
      ) : null}

      <footer className="post-actions">
        <button
          type="button"
          className={`action-button${liked ? ' is-active' : ''}`}
          onClick={toggleLike}
          aria-pressed={liked}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M12 20s-7-4.35-7-9.2A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7 2.8C19 15.65 12 20 12 20z"
              fill={liked ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
          <span>{likeCount > 0 ? likeCount : 'Like'}</span>
        </button>

        {linkComments ? (
          <Link to={`/post/${current._id}`} className="action-button">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M20 12a8 8 0 1 1-3.2-6.4M20 4v5h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span>{comments.length > 0 ? plural(comments.length, 'comment', 'comments') : 'Comment'}</span>
          </Link>
        ) : (
          <span className="action-button is-static">
            <span>{plural(comments.length, 'comment', 'comments')}</span>
          </span>
        )}
      </footer>

      {showComments && shown.length ? (
        <div className="post-comments">
          {shown.map((comment) => (
            <CommentLine key={comment._id} comment={comment} />
          ))}
          {comments.length > shown.length && linkComments ? (
            <Link to={`/post/${current._id}`} className="comments-more">
              View all {comments.length} comments
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
