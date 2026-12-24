import { Link } from 'react-router-dom';
import { assetUrl, type User } from '../api';
import { initials } from '../time';

const TINTS = ['#dfe4dd', '#e6ded4', '#dee2e6', '#e7e1d6', '#dde3df', '#e4dfe6'];

const tintFor = (name: string): string => {
  let total = 0;
  for (const character of name) total += character.charCodeAt(0);
  return TINTS[total % TINTS.length] as string;
};

type AvatarProps = {
  user?: Pick<User, '_id' | 'firstName' | 'lastName' | 'profileImage'> | null;
  size?: number;
  online?: boolean;
  link?: boolean;
};

export function Avatar({ user, size = 40, online, link }: AvatarProps) {
  const image = assetUrl(user?.profileImage);
  const name = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'Unknown';
  const body = (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.36),
        background: image ? undefined : tintFor(name),
      }}
      title={name}
    >
      {image ? <img src={image} alt={name} /> : initials(user)}
    </span>
  );

  return (
    <span className="avatar-wrap">
      {link && user?._id ? (
        <Link to={`/u/${user._id}`} aria-label={name} className="avatar-link">
          {body}
        </Link>
      ) : (
        body
      )}
      {online ? <span className="presence-dot" aria-label="Online" /> : null}
    </span>
  );
}
