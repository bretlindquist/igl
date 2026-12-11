"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, Flag, Trophy, X } from "lucide-react";
import { divisions, fixtures, playoffRounds, type Division } from "@/config/playoffs";
import { buildBracket, playingHandicap, type PlayoffMatch, type PlayoffPlayer, type PlayoffResults } from "@/lib/playoffs";

const queryKey = ["playoffs", "autumn-2026"];
const emptyResults: PlayoffResults = {};
const totalMatches = divisions.length * 7;

async function fetchResults(signal: AbortSignal): Promise<PlayoffResults> {
  const response = await fetch("/api/playoffs", { signal });
  if (!response.ok) throw new Error("Could not load results.");
  return (await response.json()).results;
}

export default function PlayoffCenter() {
  const [division, setDivision] = useState<Division>(divisions[0]);
  const [round, setRound] = useState(0);
  const [focus, setFocus] = useState("");
  const [matchId, setMatchId] = useState("");
  const [selected, setSelected] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey, queryFn: ({ signal }) => fetchResults(signal),
    refetchInterval: 30_000, retry: 1,
  });
  const results = query.data ?? emptyResults;
  const bracket = buildBracket(division, results);
  const allMatches = divisions.flatMap((group) => buildBracket(group, results).flat());
  const completed = allMatches.filter((match) => match.winner).length;
  const champion = bracket[2][0].winner;
  const active = allMatches.find((match) => match.id === matchId);
  const picked = active?.slots.find(({ player }) => player?.handle === selected)?.player;

  function openMatch(match: PlayoffMatch) {
    setMatchId(match.id);
    setSelected(undefined);
    setError("");
    dialog.current?.showModal();
  }

  function selectDivision(group: Division) {
    setDivision(group);
    setRound(0);
    setFocus("");
  }

  function jumpToFixture(id: string) {
    const group = divisions.find((item) => id.startsWith(item.id));
    if (group) selectDivision(group);
    setFocus(id);
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }

  async function reportWinner(match: PlayoffMatch, player: PlayoffPlayer) {
    setSaving(true);
    setError("");
    try {
      await queryClient.cancelQueries({ queryKey });
      const response = await fetch("/api/playoffs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: match.id, winner: player.handle, confirmed: true }),
      });
      const data = await response.json();
      if (data.results) queryClient.setQueryData(queryKey, data.results);
      if (!response.ok) throw new Error(data.error || "Could not save the winner. Try again.");
      setNotice(match.next ? `${player.name} advances to ${match.next}.` : `${player.name} wins the ${division.name}.`);
      dialog.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the winner. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="playoffs">
      <header className="po-masthead">
        <div className="po-wrap po-masthead-inner">
          <Link href="/" className="po-brand"><Flag size={16} aria-hidden /> Itaewon Golf League</Link>
          <Link href="/" className="po-back"><ArrowLeft size={14} aria-hidden /> <span>Leaderboard</span></Link>
        </div>
      </header>
      <section className="po-hero">
        <div className="po-wrap po-hero-content">
          <p className="po-eyebrow"><span /> Autumn 2026 <span /> Seoul, Korea</p>
          <h1>THE <em>PLAYOFFS</em></h1>
          <p className="po-hero-summary">24 qualifiers compete for the Cup, Shield, and Plate.</p>
        </div>
      </section>

      <main className="po-wrap po-main">
        <section className="po-fixtures" aria-label="Scheduled matchups">
          <div className="po-fixtures-label"><CalendarDays size={17} aria-hidden /><span>On the tee</span></div>
          {fixtures.map((fixture) => {
            const match = allMatches.find(({ id }) => id === fixture.id)!;
            const group = divisions.find(({ id }) => fixture.id.startsWith(id))!;
            return (
              <button type="button" className="po-fixture" key={fixture.id} onClick={() => jumpToFixture(fixture.id)}>
                <span className="po-kicker">{group.name} / {fixture.date}</span>
                <strong>{match.slots[0].player?.name} <small>vs</small> {match.slots[1].player?.name}</strong>
                <span>{match.winner ? `${match.winner.name} advances` : `${fixture.time} · ${fixture.venue}`}</span>
                <ArrowUpRight size={16} aria-hidden />
              </button>
            );
          })}
        </section>

        <section id="draw" className="po-draw" aria-labelledby="draw-title">
          <div className="po-draw-heading">
            <div>
              <p className="po-kicker">Autumn championship</p>
              <h2 id="draw-title">The draw</h2>
            </div>
            <div className="po-progress">
              <span>{query.data ? `${completed} / ${totalMatches} matches final` : "Shared results"}</span>
              <progress value={completed} max={totalMatches} aria-label="Matches completed" />
            </div>
          </div>
          <div className="po-divisions" aria-label="Choose a division">
            {divisions.map((group) => {
              const winner = allMatches.find(({ id }) => id === `${group.id}-f`)?.winner;
              return (
                <button key={group.id} type="button" aria-pressed={division.id === group.id} onClick={() => selectDivision(group)}>
                  <Trophy size={19} aria-hidden />
                  <span><strong>{group.name}</strong><small>{winner ? `${winner.name} · Champion` : `Seeds ${group.firstSeed}–${group.firstSeed + 7}`}</small></span>
                </button>
              );
            })}
          </div>
          <div className="po-round-picker" aria-label="Choose a round">
            {playoffRounds.map((stage, index) => (
              <button key={stage.name} type="button" aria-pressed={round === index} onClick={() => setRound(index)}>{stage.name}</button>
            ))}
          </div>
          <p className="po-status" aria-live="polite">
            {query.isError ? (
              <>Couldn&apos;t refresh results. <button type="button" onClick={() => void query.refetch()}>Try again</button></>
            ) : notice || (query.isPending ? "Checking shared results…" : "Open a matchup to report the winner.")}
          </p>
          <div className="po-bracket" aria-label={`${division.name} bracket`}>
            {playoffRounds.map((stage, index) => (
              <section className="po-round" key={stage.name} data-active={round === index}>
                <div className="po-round-heading">
                  <p className="po-kicker"><Flag size={13} aria-hidden /> Pin {stage.pin}</p>
                  <h3>{stage.name}</h3>
                  <p>{stage.course}</p>
                  <p lang="ko">{stage.korean}</p>
                </div>
                <div className="po-round-matches">
                  {bracket[index].map((match) => (
                    <div key={match.id} className="po-match-slot">
                      <MatchCard match={match} focused={focus === match.id} onOpen={() => openMatch(match)} />
                    </div>
                  ))}
                  {index === 2 && (
                    <div className="po-champion">
                      <Trophy size={27} aria-hidden />
                      <div><p className="po-kicker">{division.name} champion</p><strong>{champion?.name ?? "To be decided"}</strong></div>
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        </section>

        <details className="po-rules">
          <summary><span>Playing the playoffs</span><ChevronDown size={18} aria-hidden /></summary>
          <div>
            <p><strong>Format.</strong> Single elimination. The lower net wins. Playoff handicap is 90% of the published handicap, rounded to a whole stroke.</p>
            <p><strong>Ties.</strong> The Commish checks back 9, back 6, then back 3 using ½, ⅓ and ⅙ of full handicap respectively.</p>
            <p><strong>Scheduling.</strong> Aim to play each round within one to two weeks. If you&apos;re travelling, let the league chat know.</p>
            <p><strong>Results.</strong> Confirm the winner after the Commish settles the result. Contact the Commish if a published result needs correcting.</p>
          </div>
        </details>
        <footer className="po-footer">
          <Link href="/">Itaewon Golf League</Link>
          <a href="https://unsplash.com/photos/ukLahX7e3Ck">Photo by Bryce Wendler</a>
        </footer>
      </main>

      <dialog ref={dialog} className="po-dialog" aria-labelledby="match-title" onCancel={(event) => { if (saving) event.preventDefault(); }}>
        {active && (
          <div>
            <div className="po-dialog-head">
              <div><p className="po-kicker">{division.name} / {active.label}</p><h2 id="match-title">{active.winner ? "Match result" : picked ? "Confirm winner" : "Matchup"}</h2></div>
              <button type="button" className="po-close" aria-label="Close matchup" disabled={saving} onClick={() => dialog.current?.close()}><X size={20} /></button>
            </div>
            {active.winner ? (
              <p className="po-confirm-copy"><strong>{active.winner.name}</strong> {active.next ? `advances to ${active.next}.` : `wins the ${division.name}.`}</p>
            ) : picked ? (
              <>
                <p className="po-confirm-copy">Confirm <strong>{picked.name}</strong> as the winner. {active.next ? `They will advance to ${active.next}.` : `They will be listed as ${division.name} champion.`} Everyone will see this result.</p>
                <div className="po-dialog-actions">
                  <button type="button" className="po-secondary" onClick={() => { setSelected(undefined); setError(""); }} disabled={saving}>Back</button>
                  <button type="button" className="po-primary" onClick={() => void reportWinner(active, picked)} disabled={saving || query.isError}>
                    {saving ? "Publishing…" : "Confirm winner"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="po-confirm-copy">{active.slots.every(({ player }) => player)
                  ? "Select the winner after the Commish confirms the result."
                  : "This matchup will open when both players advance."}</p>
                <div className="po-pick-list">
                  {active.slots.map((slot, index) => {
                    const { player } = slot;
                    const other = active.slots[1 - index].player;
                    return (
                      <button type="button" key={index} disabled={!player || !other || !query.data || query.isError}
                        onClick={() => setSelected(player?.handle)}>
                        <PlayerLine slot={slot} />
                        {player && <span className="po-pick-meta">{player.points} OOM pts<br />Plays off {playingHandicap(player)}</span>}
                        {player && other && <ArrowRight size={16} aria-hidden />}
                      </button>
                    );
                  })}
                </div>
                {active.slots.every(({ player }) => player) && (
                  <p className="po-match-note">
                    {strokeAllowance(active.slots[0].player!, active.slots[1].player!)} The higher seed is home.
                  </p>
                )}
                {query.isError && <p className="po-error" role="status">Results are unavailable. Close this matchup to retry.</p>}
              </>
            )}
            {error && <p className="po-error" role="alert">{error}</p>}
          </div>
        )}
      </dialog>
    </div>
  );
}

function strokeAllowance(first: PlayoffPlayer, second: PlayoffPlayer) {
  const difference = playingHandicap(first) - playingHandicap(second);
  if (!difference) return "The players are level on handicap.";
  const recipient = difference > 0 ? first : second;
  const strokes = Math.abs(difference);
  return `${recipient.name} receives ${strokes} ${strokes === 1 ? "stroke" : "strokes"}.`;
}

function MatchCard({ match, focused, onOpen }: { match: PlayoffMatch; focused: boolean; onOpen: () => void }) {
  const [first, second] = match.slots.map(({ player }) => player);
  const ready = !!first && !!second;
  const allowance = first && second ? strokeAllowance(first, second) : undefined;
  const statsDescription = match.slots.flatMap(({ player }) => player
    ? [`${player.name}: handicap ${player.handicap}, playing handicap ${playingHandicap(player)}, ${player.points} OOM points.`]
    : []);
  const fixture = fixtures.find(({ id }) => id === match.id);
  const upset = match.winner && match.slots.some(({ player }) => player && player.seed < match.winner!.seed);
  return (
    <button id={match.id} type="button" className="po-match" data-focused={focused} data-final={!!match.winner} onClick={onOpen}
      aria-label={`${match.label}: ${match.slots.map(({ player, source }) => player?.name ?? `winner of ${source}`).join(" vs ")}${match.winner ? `, ${match.winner.name} won` : ""}`}
      aria-describedby={statsDescription.length ? `${match.id}-stats` : undefined}>
      <span className="po-match-head"><span>{match.label}</span><span>{match.winner ? (upset ? "Final · Upset" : "Final") : fixture ? "Scheduled" : ready ? "Ready" : "Pending"}</span></span>
      {(first || second) && (
        <span className="po-stat-head po-player-stats" aria-hidden="true">
          <span title="Published handicap">HCP</span><span title="Playing handicap">Play</span><span title="Order of Merit points">OOM</span>
        </span>
      )}
      {match.slots.map((slot, index) => (
        <PlayerLine key={index} slot={slot} showStats won={!!match.winner && slot.player?.handle === match.winner.handle} />
      ))}
      <span className="po-match-foot">
        <span className={allowance ? "po-stroke-note" : undefined}>{allowance ?? "Awaiting qualifiers"}</span>
        <ArrowRight size={13} aria-hidden />
      </span>
      {!!statsDescription.length && (
        <span id={`${match.id}-stats`} className="sr-only">{[...statsDescription, allowance].filter(Boolean).join(" ")}</span>
      )}
    </button>
  );
}

function PlayerLine({ slot, won = false, showStats = false }: { slot: PlayoffMatch["slots"][number]; won?: boolean; showStats?: boolean }) {
  const { player } = slot;
  return (
    <span className="po-player" data-winner={won}>
      <span className="po-seed">{player?.seed ?? "–"}</span>
      <span className="po-player-name">{player?.name ?? `Winner of ${slot.source}`}</span>
      {won && <Check size={16} aria-label="Winner" />}
      {showStats && player && (
        <span className="po-player-stats" aria-hidden="true">
          <span>{player.handicap}</span><span>{playingHandicap(player)}</span><span>{player.points}</span>
        </span>
      )}
    </span>
  );
}
