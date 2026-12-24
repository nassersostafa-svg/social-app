import type { ReactNode } from 'react';

export function PostSkeleton() {
  return (
    <div className="post-card skeleton-card" aria-hidden="true">
      <div className="post-head">
        <span className="skeleton skeleton-avatar" />
        <div className="post-byline">
          <span className="skeleton skeleton-line" style={{ width: '38%' }} />
          <span className="skeleton skeleton-line" style={{ width: '18%', height: 10 }} />
        </div>
      </div>
      <span className="skeleton skeleton-line" style={{ width: '92%', height: 13 }} />
      <span className="skeleton skeleton-line" style={{ width: '76%', height: 13 }} />
      <span className="skeleton skeleton-image" />
      <div className="post-actions">
        <span className="skeleton skeleton-line" style={{ width: 60, height: 12 }} />
        <span className="skeleton skeleton-line" style={{ width: 76, height: 12 }} />
      </div>
    </div>
  );
}

export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading posts">
      {Array.from({ length: count }).map((_, index) => (
        <PostSkeleton key={index} />
      ))}
    </div>
  );
}

export function RowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="stack" aria-busy="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="row-skeleton">
          <span className="skeleton skeleton-avatar" />
          <div className="row-skeleton-lines">
            <span className="skeleton skeleton-line" style={{ width: '40%' }} />
            <span className="skeleton skeleton-line" style={{ width: '64%', height: 10 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      <p className="empty-body">{body}</p>
      {action}
    </div>
  );
}
