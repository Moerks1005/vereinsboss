import type { Club } from '../engine/types';

interface ClubCrestProps {
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function ClubCrest({
  name,
  shortName,
  primaryColor,
  secondaryColor,
  size = 'md',
}: ClubCrestProps) {
  const abbr = (shortName || name.slice(0, 3)).slice(0, 3).toUpperCase();
  return (
    <span
      className={`crest crest--${size}`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${primaryColor} 58%, ${secondaryColor} 58%, ${secondaryColor} 100%)`,
        borderColor: primaryColor,
      }}
      title={name}
      aria-label={`Wappen ${name}`}
    >
      <span className="crest__text">{abbr}</span>
    </span>
  );
}

export function ClubCrestFromClub({
  club,
  size = 'md',
}: {
  club: Club;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  return (
    <ClubCrest
      name={club.name}
      shortName={club.shortName}
      primaryColor={club.primaryColor}
      secondaryColor={club.secondaryColor}
      size={size}
    />
  );
}
