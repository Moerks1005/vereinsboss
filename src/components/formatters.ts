import type { PlayingTimeRole, Position } from '../engine/types';

export function formatEuro(amount: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getPositionClass(pos: Position): string {
  switch (pos) {
    case 'TW':
      return 'pos-badge pos-badge--tw';
    case 'ABW':
      return 'pos-badge pos-badge--abw';
    case 'MIT':
      return 'pos-badge pos-badge--mit';
    case 'STU':
      return 'pos-badge pos-badge--stu';
  }
}

export function getRoleClass(role: PlayingTimeRole): string {
  switch (role) {
    case 'Stammspieler':
      return 'role-badge role-badge--starter';
    case 'Rotation':
      return 'role-badge role-badge--rotation';
    case 'Bankdrücker':
      return 'role-badge role-badge--bench';
  }
}

export function getMoodLabel(mood: number): { text: string; tone: 'good' | 'mid' | 'low' } {
  if (mood >= 75) return { text: 'Top-Stimmung', tone: 'good' };
  if (mood >= 55) return { text: 'Solide', tone: 'mid' };
  return { text: 'Angespannt', tone: 'low' };
}

export function getLoyaltyLabel(loyalty: number): string {
  if (loyalty >= 100) return 'Urgestein';
  if (loyalty >= 80) return 'Tief verwurzelt';
  if (loyalty >= 60) return 'Vereinstreu';
  if (loyalty >= 40) return 'Offen';
  return 'Wechselwillig';
}
