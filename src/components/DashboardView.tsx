import {
  Calendar,
  FastForward,
  Newspaper,
  Play,
  Trophy,
  UserPlus,
  Award,
} from 'lucide-react';
import type { GameState, NewsItem } from '../engine/types';
import { getClubAverageRating, getFacilityScore } from '../engine/generator';
import { ClubCrestFromClub } from './ClubCrest';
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

      {/* Next Match Card */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">
              <Calendar size={18} />
              {state.phase === 'season_end'
                ? `Saison ${state.season} abgeschlossen`
                : `Nächstes Spiel · ${nextFixture ? `${nextFixture.matchday}. Spieltag` : 'Spielfrei'}`}
            </h2>
            <p className="card__subtitle">
              {state.phase === 'season_end'
                ? `Endplatzierung: ${rank}. Platz in der ${userLeague.name}. Bereit für Aufstieg, Abstieg & neue Saison.`
                : nextFixture && homeClub
                  ? `${homeClub.stadiumName} · ${userLeague.name}`
                  : userLeague.name}
            </p>
          </div>
        </div>

        {state.phase === 'season_end' ? (
          <div className="info-banner info-banner--gold" style={{ marginBottom: 16 }}>
            <Award size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Saisonabschluss:</strong> Alle Spiele der Saison {state.season} sind
              gespielt. Starte jetzt die neue Saison, um Auf- und Absteiger zu übernehmen und
              frische Talente zu sichten.
            </div>
          </div>
        ) : nextFixture && homeClub && awayClub ? (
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
          {state.phase === 'season_end' ? (
            <button
              type="button"
              className="btn btn--gold btn--lg"
              onClick={onStartNextSeason}
            >
              <Award size={18} />
              Nächste Saison starten
            </button>
          ) : (
            <>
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
            </>
          )}
        </div>
      </section>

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
