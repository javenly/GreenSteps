interface Props {
  url: string | null | undefined;
  name: string;
  size?: 'sm' | 'lg';
}

export function Avatar({ url, name, size = 'sm' }: Props) {
  const initials = (name || 'J')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'J';

  const cls = size === 'lg' ? 'avatar avatar-lg' : 'avatar';
  if (url) {
    return <img src={url} alt={name} className={cls} />;
  }
  return <div className={cls} aria-label={name}>{initials}</div>;
}
