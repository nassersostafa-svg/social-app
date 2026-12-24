import { useEffect, useRef, useState } from 'react';
import { api, type Post } from '../api';
import { useAuth } from '../auth';
import { Avatar } from './Avatar';

type ComposerProps = {
  onPosted: (post: Post) => void;
};

export function Composer({ onPosted }: ComposerProps) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(area.scrollHeight, 320)}px`;
  }, [text]);

  const canPublish = !busy && (text.trim().length > 1 || files.length > 0);

  const publish = async () => {
    if (!canPublish) return;
    setBusy(true);
    setError('');
    try {
      const post = await api.createPost(text.trim(), files);
      setText('');
      setFiles([]);
      onPosted(post);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not publish that.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="composer" aria-label="Write a post">
      <div className="composer-row">
        <Avatar user={user} size={40} />
        <div className="composer-main">
          <textarea
            ref={areaRef}
            className="composer-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="What is on your mind?"
            rows={2}
            maxLength={5000}
            aria-label="Post text"
          />
          {previews.length ? (
            <div className={`composer-previews count-${previews.length}`}>
              {previews.map((src, index) => (
                <figure key={src} className="composer-preview">
                  <img src={src} alt="" />
                  <button
                    type="button"
                    className="preview-remove"
                    aria-label="Remove image"
                    onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                  >
                    ×
                  </button>
                </figure>
              ))}
            </div>
          ) : null}
          {error ? <p className="form-error">{error}</p> : null}
          <div className="composer-actions">
            <button
              type="button"
              className="icon-button"
              onClick={() => inputRef.current?.click()}
              disabled={files.length >= 2}
              title={files.length >= 2 ? 'Two images is the limit' : 'Add an image'}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <circle cx="8.5" cy="9.5" r="1.6" fill="currentColor" />
                <path d="M4 17l4.5-4.5 3 3L15 12l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
              <span>Image</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              multiple
              hidden
              onChange={(event) => {
                const picked = Array.from(event.target.files ?? []).slice(0, 2 - files.length);
                setFiles((current) => [...current, ...picked].slice(0, 2));
                event.target.value = '';
              }}
            />
            <span className="composer-hint">{text.length > 4000 ? `${text.length}/5000` : ''}</span>
            <button type="button" className="button button-primary" onClick={publish} disabled={!canPublish}>
              {busy ? 'Publishing' : 'Publish'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
