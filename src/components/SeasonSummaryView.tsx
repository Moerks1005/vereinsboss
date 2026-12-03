import {
  AlertTriangle,
  Award,
  Clock,
  Coins,
  Medal,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import type { GameState } from '../engine/types';
import { formatEuro, getPositionClass } from './formatters';

interface SeasonSummaryViewProps {
  state: GameState;
  onStartNextSeason: () => void;
}

function formatSignedEuro(amount: number): string {
  const prefix = amount > 0 ? '+' : '';
  return `${prefix}${formatEuro(amount)}`;
}

export function SeasonSummaryView({
  state,
  onStartNextSeason,
}: SeasonSummaryViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];

  const standingIndex = userLeague.standings.findIndex(
    (row) => row.clubId === userClub.id,
  );
  const rank = standingIndex >= 0 ? standingIndex + 1 : 1;
  const userRow = standingIndex >= 0 ? userLeague.standings[standingIndex] : null;
  const totalClubs = userLeague.standings.length || userLeague.clubIds.length;

  const goalDiff = userRow ? userRow.goalsFor - userRow.goalsAgainst : 0;

  // Determine season outcome badge
  let outcomeLabel = 'Klassenerhalt';
  let outcomePillClass = 'pill--neutral';
  if (rank <= userLeague.promotionSpots) {
    outcomeLabel = 'Aufstieg';
    outcomePillClass = 'pill--green';
  } else if (
    userLeague.promotionPlayoffSpots > 0 &&
    rank <= userLeague.promotionSpots + userLeague.promotionPlayoffSpots
  ) {
    outcomeLabel = 'Relegation (Aufstieg)';
    outcomePillClass = 'pill--gold';
  } else if (
    userLeague.relegationSpots > 0 &&
    rank > totalClubs - userLeague.relegationSpots
  ) {
    outcomeLabel = 'Abstieg';
    outcomePillClass = 'pill--crimson';
  } else if (
    userLeague.relegationPlayoffSpots > 0 &&
    rank >
      totalClubs -
        userLeague.relegationSpots -
        userLeague.relegationPlayoffSpots
  ) {
    outcomeLabel = 'Relegation (Abstieg)';
    outcomePillClass = 'pill--gold';
  }

  // Cup result
  const userCupFixtures = state.cup.fixtures.filter(
    (f) => f.homeClubId === userClub.id || f.awayClubId === userClub.id,
  );
  const lastCupFixture = userCupFixtures[userCupFixtures.length - 1];
  const cupResultText =
    state.cup.winnerClubId === userClub.id
      ? 'Pokalsieger!'
      : lastCupFixture
        ? lastCupFixture.cupRoundName
          ? `Aus in ${lastCupFixture.cupRoundName}`
          : `Ausgeschieden (${state.cup.roundName})`
        : 'Nicht teilgenommen';

  const players = userClub.players;

  // Beste Scorer (Top 3)
  const topScorers = players
    .slice()
    .sort((a, b) => {
      const ptsDiff = b.goals + b.assists - (a.goals + a.assists);
      if (ptsDiff !== 0) return ptsDiff;
      if (b.goals !== a.goals) return b.goals - a.goals;
      return b.rating - a.rating;
    })
    .slice(0, 3);

  // Torschützenkönig
  const topGoalscorer = players
    .slice()
    .sort((a, b) => {
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      return b.rating - a.rating;
    })[0];

  // Meiste Spielzeit
  const ironman = players
    .slice()
    .sort((a, b) => {
      if (b.minutesPlayed !== a.minutesPlayed) {
        return b.minutesPlayed - a.minutesPlayed;
      }
      if (b.appearances !== a.appearances) return b.appearances - a.appearances;
      return b.starts - a.starts;
    })[0];

  // Meiste Karten
  const mostCarded = players
    .slice()
    .sort((a, b) => {
      const scoreA = a.yellowCards + a.redCards * 2;
      const scoreB = b.yellowCards + b.redCards * 2;
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (b.redCards !== a.redCards) return b.redCards - a.redCards;
      return b.yellowCards - a.yellowCards;
    })[0];

  const avgAttendance =
    state.seasonHomeMatches > 0
      ? Math.round(state.seasonAttendanceTotal / state.seasonHomeMatches)
      : 0;

  return (
    <section className="card">
      {/* Season Headline Banner */}
      <div className="season-summary-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <span className={`pill ${outcomePillClass}`}>
              <Trophy size={13} />
              {outcomeLabel}
            </span>
            <span className="pill pill--neutral">Saison {state.season}</span>
          </div>
          <h2 className="card__title" style={{ fontSize: 22 }}>
            Saisonbilanz · {userLeague.name}
          </h2>
          <p className="card__subtitle">
            {userClub.name} beendet die Spielzeit auf dem{' '}
            <strong className="tnum">{rank}. Platz</strong> von {totalClubs} Teams.
          </p>
        </div>

        <button
          type="button"
          className="btn btn--gold btn--lg"
          onClick={onStartNextSeason}
        >
          <Award size={18} />
          Nächste Saison starten
        </button>
      </div>

      {/* Headline KPIs */}
      <div className="season-summary-kpis">
        <div className="season-kpi">
          <div className="season-kpi__label">Endplatzierung</div>
          <div className="season-kpi__value tnum">{rank}. Platz</div>
          <div className="season-kpi__sub">
            {userRow
              ? `${userRow.won}S · ${userRow.drawn}U · ${userRow.lost}N`
              : '—'}
          </div>
        </div>

        <div className="season-kpi">
          <div className="season-kpi__label">Punkte</div>
          <div className="season-kpi__value tnum">
            {userRow ? `${userRow.points} Pkt.` : '0 Pkt.'}
          </div>
          <div className="season-kpi__sub tnum">
            {userRow ? `${userRow.played} Ligaspiele` : '—'}
          </div>
        </div>

        <div className="season-kpi">
          <div className="season-kpi__label">Tordifferenz</div>
          <div className="season-kpi__value tnum">
            {goalDiff > 0 ? `+${goalDiff}` : goalDiff}
          </div>
          <div className="season-kpi__sub tnum">
            {userRow ? `${userRow.goalsFor}:${userRow.goalsAgainst} Tore` : '0:0 Tore'}
          </div>
        </div>

        <div className="season-kpi">
          <div className="season-kpi__label">{state.cup.name}</div>
          <div className="season-kpi__value" style={{ fontSize: 15 }}>
            {cupResultText}
          </div>
          <div className="season-kpi__sub">Pokalwettbewerb</div>
        </div>
      </div>

      {/* Team Season Awards & Stats Grid */}
      <div className="season-awards-grid">
        {/* Beste Scorer Top 3 */}
        <div className="award-card award-card--wide">
          <div className="award-card__head">
            <Medal size={15} />
            Beste Scorer (Tore + Vorlagen)
          </div>
          <div className="scorer-list">
            {topScorers.map((p, idx) => (
              <div key={p.id} className="scorer-row">
                <div className="scorer-row__left">
                  <span className="scorer-row__rank">{idx + 1}.</span>
                  <span className={getPositionClass(p.position)}>{p.position}</span>
                  <span style={{ fontWeight: 600 }}>{p.name}</span>
                </div>
                <div className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {p.goals + p.assists} Pkt.{' '}
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                    ({p.goals}T / {p.assists}V)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Torschützenkönig */}
        <div className="award-card">
          <div className="award-card__head">
            <Target size={15} />
            Torschützenkönig
          </div>
          {topGoalscorer ? (
            <>
              <div className="award-card__primary">
                <span>{topGoalscorer.name}</span>
                <span className="pill pill--green tnum">{topGoalscorer.goals} Tore</span>
              </div>
              <div className="award-card__sub tnum">
                {topGoalscorer.position} · {topGoalscorer.appearances} Einsätze ·{' '}
                {topGoalscorer.assists} Vorlagen
              </div>
            </>
          ) : (
            <div className="award-card__sub">Keine Daten verfügbar</div>
          )}
        </div>

        {/* Meiste Spielzeit */}
        <div className="award-card">
          <div className="award-card__head">
            <Clock size={15} />
            Meiste Spielzeit
          </div>
          {ironman ? (
            <>
              <div className="award-card__primary">
                <span>{ironman.name}</span>
                <span className="pill pill--neutral tnum">
                  {ironman.minutesPlayed.toLocaleString('de-DE')} Min.
                </span>
              </div>
              <div className="award-card__sub tnum">
                {ironman.position} · {ironman.appearances} Einsätze ({ironman.starts}{' '}
                Startelf)
              </div>
            </>
          ) : (
            <div className="award-card__sub">Keine Daten verfügbar</div>
          )}
        </div>

        {/* Meiste Karten */}
        <div className="award-card">
          <div className="award-card__head">
            <AlertTriangle size={15} />
            Meiste Karten
          </div>
          {mostCarded && mostCarded.yellowCards + mostCarded.redCards > 0 ? (
            <>
              <div className="award-card__primary">
                <span>{mostCarded.name}</span>
                <span className="pill pill--gold tnum">
                  {mostCarded.yellowCards}G / {mostCarded.redCards}R
                </span>
              </div>
              <div className="award-card__sub tnum">
                {mostCarded.position} · {mostCarded.appearances} Einsätze
              </div>
            </>
          ) : (
            <div className="award-card__sub">
              Fair-Play-Saison – keine nennenswerten Karten!
            </div>
          )}
        </div>

        {/* Zuschauerschnitt & Saison-Kasse */}
        <div className="award-card">
          <div className="award-card__head">
            <Coins size={15} />
            Zuschauer &amp; Saison-Kasse
          </div>
          <div className="award-card__primary">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Users size={15} style={{ color: 'var(--text-muted)' }} />
              <span className="tnum">Ø {avgAttendance.toLocaleString('de-DE')}</span>
            </span>
            <span
              className={`pill tnum ${
                state.seasonNetIncome >= 0 ? 'pill--green' : 'pill--crimson'
              }`}
            >
              {formatSignedEuro(state.seasonNetIncome)}
            </span>
          </div>
          <div className="award-card__sub tnum">
            {state.seasonHomeMatches} Heimspiele ({state.seasonAttendanceTotal.toLocaleString('de-DE')}{' '}
            gesamt) · Kasse: {formatEuro(userClub.cash)}
          </div>
        </div>
      </div>

      {/* Prominent Bottom CTA */}
      <button
        type="button"
        className="btn btn--gold btn--lg btn--block"
        onClick={onStartNextSeason}
      >
        <Award size={18} />
        Nächste Saison starten (Saison {state.season + 1})
      </button>
    </section>
  );
}
