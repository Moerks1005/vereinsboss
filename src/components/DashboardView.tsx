import { Fragment, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  FastForward,
  MessageCircle,
  Newspaper,
  Play,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Club, GameState, NewsItem, StandingRow } from '../engine/types';
import { getClubAverageRating, getFacilityScore } from '../engine/generator';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { ClubCrestFromClub } from './ClubCrest';
import { ClubSquadModal } from './ClubSquadModal';
import { SeasonSummaryView } from './SeasonSummaryView';
import { formatEuro, getMoodLabel } from './formatters';

interface DashboardViewProps {
  state: GameState;
  onPlayMatchday: () => void;
  onPlayMultiple: (count: number) => void;
  onStartNextSeason: () => void;
  onNavigate: (
    tab: 'dashboard' | 'leagues' | 'squad' | 'youth' | 'recruiting' | 'club',
  ) => void;
  onJumpToRecruit?: (clubId: string) => void;
}

const NEWS_CATEGORY_META: Record<
  NewsItem['category'] | 'youth',
  { label: string; pillClass: string }
> = {
  match: { label: 'Spieltag', pillClass: 'pill--green' },
  recruiting: { label: 'Scouting', pillClass: 'pill--gold' },
  club: { label: 'Verein', pillClass: 'pill--neutral' },
  league: { label: 'Liga', pillClass: 'pill--green' },
  cup: { label: 'Pokal', pillClass: 'pill--gold' },
  youth: { label: 'Jugend', pillClass: 'pill--green' },
};

function formatSignedEuro(amount: number): string {
  const prefix = amount > 0 ? '+' : '';
  return `${prefix}${formatEuro(amount)}`;
}

function formatGoalDiff(gd: number): string {
  return gd > 0 ? `+${gd}` : `${gd}`;
}

interface ClickableTeamButtonProps {
  club: Club;
  badgeText: string;
  onSelect: (clubId: string) => void;
}

function ClickableTeamButton({
  club,
  badgeText,
  onSelect,
}: ClickableTeamButtonProps) {
  return (
    <button
      type="button"
      className="match-preview__team match-preview__team--clickable"
      onClick={() => onSelect(club.id)}
      aria-label={`Kader von ${club.name} ansehen`}
    >
      <ClubCrestFromClub club={club} size="md" />
      <div className="match-preview__team-name">{club.name}</div>
      <span className="pill pill--neutral tnum">{badgeText}</span>
      <span className="match-preview__team-hint">
        <Users size={12} />
        <span>Kader ansehen</span>
      </span>
    </button>
  );
}

interface MiniStandingEntry {
  rank: number;
  row: StandingRow;
  gapBefore: boolean;
}

export function DashboardView({
  state,
  onPlayMatchday,
  onPlayMultiple,
  onStartNextSeason,
  onNavigate,
  onJumpToRecruit,
}: DashboardViewProps) {
  const [inspectClubId, setInspectClubId] = useState<string | null>(null);

  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];

  const standingIndex = userLeague.standings.findIndex((r) => r.clubId === userClub.id);
  const rank = standingIndex >= 0 ? standingIndex + 1 : 1;
  const userRow = standingIndex >= 0 ? userLeague.standings[standingIndex] : null;

  const moodInfo = getMoodLabel(userClub.teamMood);
  const facilityScore = getFacilityScore(userClub.facilities);
  const clubRating = getClubAverageRating(userClub);

  // Next league fixture for user club
  const nextFixture =
    state.phase === 'in_season'
      ? userLeague.fixtures.find(
          (f) =>
            !f.played &&
            f.matchday >= state.matchday &&
            (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
        )
      : undefined;

  const homeClub = nextFixture ? state.clubs[nextFixture.homeClubId] : null;
  const awayClub = nextFixture ? state.clubs[nextFixture.awayClubId] : null;

  // Next cup fixture for user club
  const nextCupFixture = state.cup.fixtures.find(
    (f) => !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
  );
  const cupOpponent = nextCupFixture
    ? state.clubs[
        nextCupFixture.homeClubId === userClub.id
          ? nextCupFixture.awayClubId
          : nextCupFixture.homeClubId
      ]
    : null;

  const report = state.lastUserMatchReport;
  const reportHomeClub = report ? state.clubs[report.homeClubId] : null;
  const reportAwayClub = report ? state.clubs[report.awayClubId] : null;

  let reportOutcome: { label: string; pillClass: string } | null = null;
  if (report) {
    const isHome = report.homeClubId === userClub.id;
    const userGoals = isHome ? report.homeGoals : report.awayGoals;
    const oppGoals = isHome ? report.awayGoals : report.homeGoals;
    if (userGoals > oppGoals) {
      reportOutcome = { label: 'Sieg', pillClass: 'pill--green' };
    } else if (userGoals < oppGoals) {
      reportOutcome = { label: 'Niederlage', pillClass: 'pill--crimson' };
    } else {
      reportOutcome = { label: 'Unentschieden', pillClass: 'pill--gold' };
    }
  }

  // Personality / Mood events (prefer recentMoodEvents, fallback to lastMoodEvent)
  const moodEvents = useMemo(() => {
    if (state.recentMoodEvents && state.recentMoodEvents.length > 0) {
      return state.recentMoodEvents;
    }
    return state.lastMoodEvent ? [state.lastMoodEvent] : [];
  }, [state.recentMoodEvents, state.lastMoodEvent]);

  // Mini-Standings: Top 3 + own club with ±1 neighbor
  const miniStandings = useMemo<MiniStandingEntry[]>(() => {
    const rows = userLeague.standings;
    if (rows.length === 0) return [];
    const indexSet = new Set<number>();
    for (let i = 0; i < Math.min(3, rows.length); i++) {
      indexSet.add(i);
    }
    if (standingIndex >= 0) {
      for (let d = -1; d <= 1; d++) {
        const idx = standingIndex + d;
        if (idx >= 0 && idx < rows.length) {
          indexSet.add(idx);
        }
      }
    }
    const sortedIndices = Array.from(indexSet).sort((a, b) => a - b);
    return sortedIndices.map((idx, pos) => ({
      rank: idx + 1,
      row: rows[idx],
      gapBefore: pos > 0 && idx - sortedIndices[pos - 1] > 1,
    }));
  }, [userLeague.standings, standingIndex]);

  const getZoneClass = (tableRank: number): string => {
    const total = userLeague.standings.length;
    if (tableRank <= userLeague.promotionSpots) return 'zone-promo';
    if (tableRank <= userLeague.promotionSpots + userLeague.promotionPlayoffSpots) {
      return 'zone-playoff';
    }
    if (tableRank > total - userLeague.relegationSpots) return 'zone-relegation';
    if (
      tableRank >
      total - userLeague.relegationSpots - userLeague.relegationPlayoffSpots
    ) {
      return 'zone-playoff';
    }
    return '';
  };

  const latestNews = state.news.slice(0, 6);

  const hasReport = Boolean(report && reportHomeClub && reportAwayClub && reportOutcome);

  return (
    <>
      {/* Club Header Banner */}
      <section className="hero-banner">
        <div className="hero-banner__top">
          <div className="hero-banner__club">
            <ClubCrestFromClub club={userClub} size="lg" />
            <div>
              <h1 className="hero-banner__name">{userClub.name}</h1>
              <div className="hero-banner__meta">
                <span className="pill pill--dark">{userLeague.name}</span>
                <span className="pill pill--dark">
                  {userLeague.isAmateur ? 'Amateur-Modus' : 'Profi-Modus'}
                </span>
                <span>
                  {userClub.town} · {userClub.stadiumName}
                </span>
              </div>
            </div>
          </div>

          <div className="hero-banner__right">
            <div className="hero-banner__season">
              <div style={{ fontSize: 12, opacity: 0.78 }}>Saison {state.season}</div>
              <div
                className="tnum"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 20,
                  fontWeight: 700,
                }}
              >
                {state.phase === 'season_end'
                  ? 'Saisonende'
                  : `Spieltag ${state.matchday} / ${state.maxMatchdays}`}
              </div>
            </div>
            <button
              type="button"
              className="hero-quick-btn"
              onClick={() => onNavigate('leagues')}
            >
              <Trophy size={15} />
              <span>Tabelle</span>
              <span className="hero-quick-btn__rank tnum">#{rank}</span>
            </button>
          </div>
        </div>

        <div className="hero-banner__stats">
          <div className="hero-stat">
            <div className="hero-stat__label">Teamstimmung</div>
            <div className="hero-stat__value tnum">{userClub.teamMood}/100</div>
            <div className="hero-stat__sub">{moodInfo.text}</div>
          </div>

          <div className="hero-stat">
            <div className="hero-stat__label">Sportplatz-Note</div>
            <div className="hero-stat__value tnum">{facilityScore.toFixed(1)} / 10</div>
            <div className="hero-stat__sub">Anlage &amp; Umfeld</div>
          </div>

          <div className="hero-stat">
            <div className="hero-stat__label">Vereinskasse</div>
            <div className="hero-stat__value tnum">{formatEuro(userClub.cash)}</div>
            <div className="hero-stat__sub">
              {userLeague.isAmateur ? 'Kein Gehaltsetat' : 'Laufender Etat'}
            </div>
          </div>

          <div className="hero-stat">
            <div className="hero-stat__label">Kaderstärke</div>
            <div className="hero-stat__value tnum">Ø {clubRating.toFixed(1)}</div>
            <div className="hero-stat__sub">{userClub.players.length} Spieler</div>
          </div>
        </div>
      </section>

      {/* Season End Summary OR In-Season Match Cards */}
      {state.phase === 'season_end' ? (
        <SeasonSummaryView state={state} onStartNextSeason={onStartNextSeason} />
      ) : (
        <>
          {/* Last Played Match Report Card */}
          {hasReport && report && reportHomeClub && reportAwayClub && reportOutcome && (
            <section className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">
                    <Calendar size={18} />
                    {report.competitionName} · {report.matchday}. Spieltag
                  </h2>
                  <p className="card__subtitle">
                    {reportHomeClub.stadiumName} · Endergebnis
                  </p>
                </div>
                <span className={`pill ${reportOutcome.pillClass}`}>
                  {reportOutcome.label}
                </span>
              </div>

              {/* Big Scoreboard with Clickable Teams */}
              <div className="match-scoreboard">
                <ClickableTeamButton
                  club={reportHomeClub}
                  badgeText="Heim"
                  onSelect={setInspectClubId}
                />

                <div className="match-scoreboard__score">
                  <div className="match-scoreboard__digits tnum">
                    {report.homeGoals} : {report.awayGoals}
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Abpfiff</span>
                </div>

                <ClickableTeamButton
                  club={reportAwayClub}
                  badgeText="Auswärts"
                  onSelect={setInspectClubId}
                />
              </div>

              {/* Compact Events (Goals, Assists, Cards) */}
              {report.events.length > 0 && (
                <div className="match-events-list">
                  {report.events.map((ev, idx) => {
                    const clubShort = state.clubs[ev.clubId]?.shortName ?? '';
                    return (
                      <span
                        key={`${ev.minute}-${ev.playerName}-${idx}`}
                        className="match-event-chip"
                      >
                        <span className="match-event-chip__min">{ev.minute}&apos;</span>
                        {ev.type === 'goal' ? (
                          <span aria-label="Tor">⚽</span>
                        ) : ev.type === 'yellow' ? (
                          <span
                            className="match-event-chip__card match-event-chip__card--yellow"
                            aria-label="Gelbe Karte"
                          />
                        ) : (
                          <span
                            className="match-event-chip__card match-event-chip__card--red"
                            aria-label="Rote Karte"
                          />
                        )}
                        <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                          {ev.playerName}
                        </strong>
                        {ev.assistPlayerName && (
                          <span style={{ color: 'var(--text-muted)' }}>
                            ({ev.assistPlayerName})
                          </span>
                        )}
                        {clubShort && (
                          <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                            [{clubShort}]
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* 3-Item Summary Strip */}
              <div className="match-summary-strip" style={{ marginBottom: 0 }}>
                <div className="match-summary-item">
                  <div className="match-summary-item__label">Zuschauer</div>
                  <div className="match-summary-item__value tnum">
                    {report.attendance.toLocaleString('de-DE')}
                  </div>
                  <div className="match-summary-item__hint">
                    {reportHomeClub.stadiumName}
                  </div>
                </div>

                <div className="match-summary-item">
                  <div className="match-summary-item__label">Netto-Kasse</div>
                  <div
                    className="match-summary-item__value tnum"
                    style={{
                      color:
                        report.netIncome > 0
                          ? 'var(--brand-accent)'
                          : report.netIncome < 0
                            ? 'var(--accent-crimson)'
                            : 'var(--text-primary)',
                    }}
                  >
                    {formatSignedEuro(report.netIncome)}
                  </div>
                  <div className="match-summary-item__hint tnum">
                    Brutto {formatEuro(report.grossRevenue)} · Kosten{' '}
                    {formatEuro(report.matchCosts)}
                  </div>
                </div>

                <div className="match-summary-item">
                  <div className="match-summary-item__label">Stimmung Δ</div>
                  <div
                    className="match-summary-item__value tnum"
                    style={{
                      color:
                        report.moodDelta > 0
                          ? 'var(--brand-accent)'
                          : report.moodDelta < 0
                            ? 'var(--accent-crimson)'
                            : 'var(--text-secondary)',
                    }}
                  >
                    {report.moodDelta > 0 ? `+${report.moodDelta}` : report.moodDelta}
                  </div>
                  <div className="match-summary-item__hint">
                    Aktuell {userClub.teamMood}/100
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Next Match Preview Card (shown BOTH before 1st matchday AND after a played match) */}
          <section className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">
                  <Calendar size={18} />
                  Nächstes Spiel ·{' '}
                  {nextFixture ? `${nextFixture.matchday}. Spieltag` : 'Spielfrei'}
                </h2>
                <p className="card__subtitle">
                  {nextFixture && homeClub
                    ? `${homeClub.stadiumName} · ${userLeague.name}`
                    : userLeague.name}
                </p>
              </div>
              {nextFixture && (
                <span
                  className={`pill ${
                    nextFixture.homeClubId === userClub.id
                      ? 'pill--green'
                      : 'pill--neutral'
                  }`}
                >
                  {nextFixture.homeClubId === userClub.id ? 'Heimspiel' : 'Auswärts'}
                </span>
              )}
            </div>

            {nextFixture && homeClub && awayClub ? (
              <div className="match-preview">
                <ClickableTeamButton
                  club={homeClub}
                  badgeText={`Ø ${getClubAverageRating(homeClub).toFixed(1)} · Heim`}
                  onSelect={setInspectClubId}
                />

                <div className="match-preview__vs">
                  <span className="match-preview__vs-label">VS</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {nextFixture.matchday}. SpT
                  </span>
                </div>

                <ClickableTeamButton
                  club={awayClub}
                  badgeText={`Ø ${getClubAverageRating(awayClub).toFixed(1)} · Auswärts`}
                  onSelect={setInspectClubId}
                />
              </div>
            ) : (
              <div className="empty-state">Kein ausstehendes Ligaspiel gefunden.</div>
            )}

            <div className="action-row">
              <button
                type="button"
                className="btn btn--primary btn--lg"
                onClick={onPlayMatchday}
              >
                <Play size={17} />
                {hasReport ? 'Nächsten Spieltag spielen' : 'Spieltag spielen'}
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--lg"
                onClick={() => onPlayMultiple(5)}
              >
                <FastForward size={17} />
                5 Spieltage
              </button>
            </div>
          </section>

          {/* Spielertyp-Ereignisse (Personality / Mood Events) */}
          {moodEvents.length > 0 && (
            <section
              className="mood-events-stack"
              aria-label="Spielertyp-Ereignisse"
            >
              {moodEvents.length > 1 && (
                <div className="mood-events-stack__header">
                  <MessageCircle size={15} />
                  <span>Spielertyp-Ereignisse ({moodEvents.length})</span>
                </div>
              )}

              {moodEvents.map((ev) => {
                const evMeta = PERSONALITY_META[ev.personality];
                return (
                  <article
                    key={ev.id}
                    className={`mood-event-card ${
                      ev.moodDelta < 0
                        ? 'mood-event-card--negative'
                        : ev.moodDelta === 0
                          ? 'mood-event-card--neutral'
                          : ''
                    }`}
                  >
                    <div className="mood-event-card__top">
                      <div className="mood-event-card__who">
                        <MessageCircle size={15} style={{ color: 'var(--text-muted)' }} />
                        <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                          Spielertyp-Ereignis
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>·</span>
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {ev.playerName}
                        </strong>
                        {evMeta && (
                          <span
                            className={`personality-badge personality-badge--${evMeta.moodTone}`}
                            title={evMeta.shortDesc}
                          >
                            {evMeta.label}
                          </span>
                        )}
                        <span className="pill pill--neutral tnum" style={{ padding: '1px 7px', fontSize: 11 }}>
                          {ev.matchday}. SpT
                        </span>
                      </div>

                      <div className="mood-event-card__badges">
                        <span
                          className={`pill tnum ${
                            ev.moodDelta > 0
                              ? 'pill--green'
                              : ev.moodDelta < 0
                                ? 'pill--crimson'
                                : 'pill--gold'
                          }`}
                        >
                          Stimmung {ev.moodDelta > 0 ? `+${ev.moodDelta}` : ev.moodDelta}
                        </span>
                        {typeof ev.formDelta === 'number' && ev.formDelta !== 0 && (
                          <span
                            className={`pill tnum ${
                              ev.formDelta > 0 ? 'pill--green' : 'pill--crimson'
                            }`}
                          >
                            Form {ev.formDelta > 0 ? `+${ev.formDelta}` : ev.formDelta}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mood-event-card__title">{ev.title}</div>
                    <p className="mood-event-card__body">{ev.description}</p>
                    {ev.effectSummary && (
                      <div className="mood-event-card__effect">
                        Auswirkung: <strong>{ev.effectSummary}</strong>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {/* Compact Mini-Standings Card */}
      {miniStandings.length > 0 && (
        <section className="card card--flush">
          <div className="card__header mini-standings__header">
            <div>
              <h2 className="card__title">
                <Trophy size={18} />
                Tabelle · {userLeague.shortName}
              </h2>
              <p className="card__subtitle">
                Tippe auf einen Verein, um dessen Kader anzusehen
              </p>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onNavigate('leagues')}
            >
              <span>Vollständige Tabelle</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <table className="data-table mini-standings__table">
            <thead>
              <tr>
                <th className="num" style={{ width: 34 }}>
                  #
                </th>
                <th>Verein</th>
                <th className="num">Sp.</th>
                <th className="num">TD</th>
                <th className="num">Pkt.</th>
              </tr>
            </thead>
            <tbody>
              {miniStandings.map((entry) => {
                const club = state.clubs[entry.row.clubId];
                if (!club) return null;
                const isUser = club.id === userClub.id;
                const gd = entry.row.goalsFor - entry.row.goalsAgainst;
                const zoneClass = getZoneClass(entry.rank);
                return (
                  <Fragment key={club.id}>
                    {entry.gapBefore && (
                      <tr className="mini-standings__gap">
                        <td colSpan={5}>···</td>
                      </tr>
                    )}
                    <tr
                      className={`is-clickable ${zoneClass} ${isUser ? 'is-user-club' : ''}`}
                      onClick={() => setInspectClubId(club.id)}
                    >
                      <td className="num tnum" style={{ fontWeight: 700 }}>
                        {entry.rank}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="mini-standings__club-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectClubId(club.id);
                          }}
                        >
                          <ClubCrestFromClub club={club} size="xs" />
                          <span className="mini-standings__club-name">{club.name}</span>
                        </button>
                      </td>
                      <td className="num tnum">{entry.row.played}</td>
                      <td className="num tnum">{formatGoalDiff(gd)}</td>
                      <td className="num tnum" style={{ fontWeight: 700 }}>
                        {entry.row.points}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Quick Status Strip */}
      <section className="stat-strip">
        <button
          type="button"
          className="stat-tile"
          style={{ textAlign: 'left', width: '100%' }}
          onClick={() => onNavigate('leagues')}
        >
          <div>
            <div className="stat-tile__label">Tabellenplatz</div>
            <div className="stat-tile__value tnum">
              {rank}. Platz{' '}
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
                ({userRow ? `${userRow.points} Pkt.` : '0 Pkt.'})
              </span>
            </div>
          </div>
          <span className="stat-tile__icon">
            <Trophy size={18} />
          </span>
        </button>

        <button
          type="button"
          className="stat-tile"
          style={{ textAlign: 'left', width: '100%' }}
          onClick={() => onNavigate('recruiting')}
        >
          <div>
            <div className="stat-tile__label">Offene Probetrainings</div>
            <div className="stat-tile__value tnum">
              {state.trialists.length}{' '}
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
                Spieler
              </span>
            </div>
          </div>
          <span className="stat-tile__icon">
            <UserPlus size={18} />
          </span>
        </button>

        <button
          type="button"
          className="stat-tile"
          style={{ textAlign: 'left', width: '100%' }}
          onClick={() => onNavigate('leagues')}
        >
          <div>
            <div className="stat-tile__label">{state.cup.name}</div>
            <div className="stat-tile__value" style={{ fontSize: 15 }}>
              {cupOpponent
                ? `vs. ${cupOpponent.shortName} (${state.cup.roundName})`
                : state.cup.winnerClubId === userClub.id
                  ? 'Pokalsieger!'
                  : 'Ausgeschieden'}
            </div>
          </div>
          <span className="stat-tile__icon">
            <Award size={18} />
          </span>
        </button>
      </section>

      {/* Recent News Feed */}
      <section className="card">
        <div className="card__header">
          <h2 className="card__title">
            <Newspaper size={18} />
            Aktuelles rund um den Verein
          </h2>
          <span className="pill pill--neutral tnum">{latestNews.length} Meldungen</span>
        </div>

        {latestNews.length === 0 ? (
          <div className="empty-state">
            Noch keine Meldungen — spiele den ersten Spieltag!
          </div>
        ) : (
          <div className="news-list">
            {latestNews.map((item) => {
              const cat = NEWS_CATEGORY_META[item.category] ?? NEWS_CATEGORY_META.club;
              return (
                <article key={item.id} className="news-item">
                  <div className="news-item__meta">
                    <span className={`pill ${cat.pillClass}`} style={{ padding: '1px 8px' }}>
                      {cat.label}
                    </span>
                    <span className="tnum">
                      Saison {item.season} · Spieltag {item.matchday}
                    </span>
                  </div>
                  <div className="news-item__title">{item.title}</div>
                  <p className="news-item__body">{item.body}</p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Club Squad Modal for inspecting any team from the dashboard */}
      <ClubSquadModal
        state={state}
        clubId={inspectClubId}
        onClose={() => setInspectClubId(null)}
        onJumpToRecruit={onJumpToRecruit}
        onJumpToOwnSquad={() => onNavigate('squad')}
      />
    </>
  );
}
