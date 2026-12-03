import {
  Award,
  Calendar,
  FastForward,
  MessageCircle,
  Newspaper,
  Play,
  Trophy,
  UserPlus,
} from 'lucide-react';
import type { GameState, NewsItem } from '../engine/types';
import { getClubAverageRating, getFacilityScore } from '../engine/generator';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { ClubCrestFromClub } from './ClubCrest';
import { SeasonSummaryView } from './SeasonSummaryView';
import { formatEuro, getMoodLabel } from './formatters';

interface DashboardViewProps {
  state: GameState;
  onPlayMatchday: () => void;
  onPlayMultiple: (count: number) => void;
  onStartNextSeason: () => void;
  onNavigate: (tab: 'dashboard' | 'leagues' | 'squad' | 'recruiting' | 'club') => void;
}

const NEWS_CATEGORY_META: Record<
  NewsItem['category'],
  { label: string; pillClass: string }
> = {
  match: { label: 'Spieltag', pillClass: 'pill--green' },
  recruiting: { label: 'Scouting', pillClass: 'pill--gold' },
  club: { label: 'Verein', pillClass: 'pill--neutral' },
  league: { label: 'Liga', pillClass: 'pill--green' },
  cup: { label: 'Pokal', pillClass: 'pill--gold' },
};

function formatSignedEuro(amount: number): string {
  const prefix = amount > 0 ? '+' : '';
  return `${prefix}${formatEuro(amount)}`;
}

export function DashboardView({
  state,
  onPlayMatchday,
  onPlayMultiple,
  onStartNextSeason,
  onNavigate,
}: DashboardViewProps) {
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

  const moodEvent = state.lastMoodEvent;
  const moodEventMeta = moodEvent ? PERSONALITY_META[moodEvent.personality] : null;

  const latestNews = state.news.slice(0, 6);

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

          <div style={{ textAlign: 'right' }}>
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

      {/* Season End Summary OR In-Season Match Card */}
      {state.phase === 'season_end' ? (
        <SeasonSummaryView state={state} onStartNextSeason={onStartNextSeason} />
      ) : (
        <>
          <section className="card">
            {report && reportHomeClub && reportAwayClub && reportOutcome ? (
              <>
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

                {/* Big Scoreboard */}
                <div className="match-scoreboard">
                  <div className="match-preview__team">
                    <ClubCrestFromClub club={reportHomeClub} size="md" />
                    <div className="match-preview__team-name">{reportHomeClub.name}</div>
                    <span className="pill pill--neutral">Heim</span>
                  </div>

                  <div className="match-scoreboard__score">
                    <div className="match-scoreboard__digits tnum">
                      {report.homeGoals} : {report.awayGoals}
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      Abpfiff
                    </span>
                  </div>

                  <div className="match-preview__team">
                    <ClubCrestFromClub club={reportAwayClub} size="md" />
                    <div className="match-preview__team-name">{reportAwayClub.name}</div>
                    <span className="pill pill--neutral">Auswärts</span>
                  </div>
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
                <div className="match-summary-strip">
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

                {/* Next Fixture Preview + 1-Tap Play Actions */}
                <div className="next-fixture-footer">
                  {nextFixture && homeClub && awayClub && (
                    <div className="next-fixture-preview">
                      <span>
                        <strong>Nächstes Spiel ({nextFixture.matchday}. SpT):</strong>{' '}
                        {homeClub.name} vs. {awayClub.name}
                      </span>
                      <span className="pill pill--neutral">
                        {nextFixture.homeClubId === userClub.id ? 'Heimspiel' : 'Auswärts'}
                      </span>
                    </div>
                  )}

                  <div className="action-row">
                    <button
                      type="button"
                      className="btn btn--primary btn--lg"
                      onClick={onPlayMatchday}
                    >
                      <Play size={17} />
                      Nächsten Spieltag spielen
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
                </div>
              </>
            ) : (
              <>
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
                </div>

                {nextFixture && homeClub && awayClub ? (
                  <div className="match-preview">
                    <div className="match-preview__team">
                      <ClubCrestFromClub club={homeClub} size="md" />
                      <div className="match-preview__team-name">{homeClub.name}</div>
                      <span className="pill pill--neutral tnum">
                        Ø {getClubAverageRating(homeClub).toFixed(1)} · Heim
                      </span>
                    </div>

                    <div className="match-preview__vs">
                      <span className="match-preview__vs-label">VS</span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {nextFixture.matchday}. SpT
                      </span>
                    </div>

                    <div className="match-preview__team">
                      <ClubCrestFromClub club={awayClub} size="md" />
                      <div className="match-preview__team-name">{awayClub.name}</div>
                      <span className="pill pill--neutral tnum">
                        Ø {getClubAverageRating(awayClub).toFixed(1)} · Auswärts
                      </span>
                    </div>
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
                    Spieltag spielen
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
              </>
            )}
          </section>

          {/* Kabinen-Event Card */}
          {moodEvent && moodEventMeta && (
            <section
              className={`mood-event-card ${
                moodEvent.moodDelta < 0
                  ? 'mood-event-card--negative'
                  : moodEvent.moodDelta === 0
                    ? 'mood-event-card--neutral'
                    : ''
              }`}
              aria-label="Kabinen-Event"
            >
              <div className="mood-event-card__top">
                <div className="mood-event-card__who">
                  <MessageCircle size={15} style={{ color: 'var(--text-muted)' }} />
                  <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Kabinen-Event
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>·</span>
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {moodEvent.playerName}
                  </strong>
                  <span
                    className={`personality-badge personality-badge--${moodEventMeta.moodTone}`}
                  >
                    {moodEventMeta.label}
                  </span>
                </div>
                <span
                  className={`pill tnum ${
                    moodEvent.moodDelta > 0
                      ? 'pill--green'
                      : moodEvent.moodDelta < 0
                        ? 'pill--crimson'
                        : 'pill--gold'
                  }`}
                >
                  Stimmung {moodEvent.moodDelta > 0 ? `+${moodEvent.moodDelta}` : moodEvent.moodDelta}
                </span>
              </div>

              <div className="mood-event-card__title">{moodEvent.title}</div>
              <p className="mood-event-card__body">{moodEvent.description}</p>
            </section>
          )}
        </>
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
                {state.trialists.length === 1 ? 'Spieler' : 'Spieler'}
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
              const cat = NEWS_CATEGORY_META[item.category];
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
    </>
  );
}
