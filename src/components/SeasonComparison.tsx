"use client";

import { useState } from "react";
import { History } from "lucide-react";
import { getPreviousSeason, type SeasonConfig } from "@/config/data-sources";
import { useOOMData, type OOMPlayer } from "@/hooks/use-leaderboard";
import { findSamePlayer } from "@/lib/names";
import { placementForIndex } from "@/lib/playoff-outlook";

// Validated against the card surface (#161D1A) for colorblind separation and contrast.
const THIS_SEASON = "#339966"; // = --primary
const LAST_SEASON = "#5b8ff0";
const SURFACE = "hsl(var(--card))";
const MAX_POINTS = 42;

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

function playedCount(player: OOMPlayer): number {
  return player.rounds.filter((points) => points > 0).length;
}

function finishLabel(player: OOMPlayer): string {
  const placement = placementForIndex(player.rank - 1);
  return placement === "out" ? "outside the top 24" : `Group ${placement}`;
}

interface SeasonComparisonProps {
  season: SeasonConfig;
  me: OOMPlayer;
  isLive: boolean;
}

const SeasonComparison = ({ season, me, isLive }: SeasonComparisonProps) => {
  const previous = getPreviousSeason(season.id);
  const lastOOM = useOOMData(previous);

  if (!previous) return null;

  const last = lastOOM.data ? findSamePlayer(lastOOM.data, me.screenName) : undefined;
  const previousShort = previous.label.split(" ")[0];

  return (
    <section className="glass-card rounded-xl p-4">
      <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-foreground">
        <History className="h-3.5 w-3.5 text-primary" />
        vs {previous.label}
      </h3>

      {lastOOM.isLoading ? (
        <p className="mt-2 text-xs text-muted-foreground">Loading {previous.label}...</p>
      ) : !last ? (
        <p className="mt-2 text-xs text-muted-foreground">
          No {previous.label} results under this name. First season with us? Welcome aboard.
        </p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat
              label="Avg pts"
              now={me.appr.toFixed(1)}
              then={last.appr.toFixed(1)}
              delta={me.appr - last.appr}
              format={(d) => `${d > 0 ? "+" : ""}${d.toFixed(1)}`}
            />
            <Stat
              label={isLive ? "Rank" : "Finish"}
              now={ordinal(me.rank)}
              then={ordinal(last.rank)}
              delta={last.rank - me.rank}
              format={(d) => `${d > 0 ? "▲" : "▼"} ${Math.abs(d)}`}
            />
            <Stat label="Rounds" now={`${playedCount(me)}`} then={`${playedCount(last)}`} />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {previous.label}: finished {ordinal(last.rank)} of {lastOOM.data!.length} with {last.grandTotal} pts,{" "}
            {finishLabel(last)}.
          </p>
          <RoundsChart
            season={season}
            previous={previous}
            now={me.rounds}
            then={last.rounds}
            nowLabel={season.label.split(" ")[0]}
            thenLabel={previousShort}
          />
        </>
      )}
    </section>
  );
};

function Stat({
  label,
  now,
  then,
  delta,
  format,
}: {
  label: string;
  now: string;
  then: string;
  delta?: number;
  format?: (delta: number) => string;
}) {
  const showDelta = delta !== undefined && format && Math.abs(delta) >= 0.05;
  return (
    <div className="rounded-lg bg-secondary/50 px-2.5 py-2">
      <p className="font-display text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-base font-bold leading-tight text-foreground">{now}</p>
      <p className="text-[11px] text-muted-foreground">
        was {then}
        {showDelta ? (
          <span className={`ml-1 font-display font-semibold ${delta! > 0 ? "text-primary" : "text-muted-foreground"}`}>
            {format!(delta!)}
          </span>
        ) : null}
      </p>
    </div>
  );
}

const W = 320;
const H = 150;
const PAD = { left: 22, right: 10, top: 10, bottom: 20 };
const ROUNDS = 7;

function xFor(round: number) {
  return PAD.left + (round * (W - PAD.left - PAD.right)) / (ROUNDS - 1);
}

function yFor(points: number) {
  return PAD.top + (1 - points / MAX_POINTS) * (H - PAD.top - PAD.bottom);
}

/** Path through played rounds; a skipped round breaks the line rather than diving to zero. */
function linePath(rounds: number[]): string {
  let d = "";
  let drawing = false;
  rounds.forEach((points, round) => {
    if (points > 0) {
      d += `${drawing ? "L" : "M"}${xFor(round).toFixed(1)},${yFor(points).toFixed(1)}`;
      drawing = true;
    } else {
      drawing = false;
    }
  });
  return d;
}

function RoundsChart({
  season,
  previous,
  now,
  then,
  nowLabel,
  thenLabel,
}: {
  season: SeasonConfig;
  previous: SeasonConfig;
  now: number[];
  then: number[];
  nowLabel: string;
  thenLabel: string;
}) {
  const lastPlayed = now.reduce((latest, points, round) => (points > 0 ? round : latest), 0);
  const [active, setActive] = useState(lastPlayed);

  const describe = (points: number) => (points > 0 ? `${points} pts` : "didn't play");
  const summary = `Points per round. ${nowLabel}: ${now.map(describe).join(", ")}. ${thenLabel}: ${then
    .map(describe)
    .join(", ")}.`;

  return (
    <div className="mt-4">
      <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
        <LegendSwatch color={THIS_SEASON} label={season.label} />
        <LegendSwatch color={LAST_SEASON} label={previous.label} dashed />
      </div>

      <div className="mt-2 space-y-0.5 rounded-lg bg-secondary/40 px-2.5 py-1.5 text-[11px]">
        <Readout color={THIS_SEASON} label={`${nowLabel} R${active + 1}`} course={season.courseLegend[active]?.name} points={now[active]} />
        <Readout color={LAST_SEASON} label={`${thenLabel} R${active + 1}`} course={previous.courseLegend[active]?.name} points={then[active]} dashed />
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full touch-none select-none" role="img" aria-label={summary}>
        {[0, 20, 40].map((value) => (
          <g key={value}>
            <line x1={PAD.left} x2={W - PAD.right} y1={yFor(value)} y2={yFor(value)} stroke="hsl(var(--border))" strokeWidth={1} />
            <text x={PAD.left - 6} y={yFor(value) + 3} textAnchor="end" className="fill-muted-foreground" fontSize={9}>
              {value}
            </text>
          </g>
        ))}

        <line
          x1={xFor(active)}
          x2={xFor(active)}
          y1={PAD.top - 4}
          y2={H - PAD.bottom}
          stroke="hsl(var(--muted-foreground))"
          strokeOpacity={0.35}
          strokeWidth={1}
        />

        <path d={linePath(then)} fill="none" stroke={LAST_SEASON} strokeWidth={2} strokeDasharray="4 3" strokeLinejoin="round" strokeLinecap="round" />
        <path d={linePath(now)} fill="none" stroke={THIS_SEASON} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {[
          { rounds: then, color: LAST_SEASON },
          { rounds: now, color: THIS_SEASON },
        ].map(({ rounds, color }) =>
          rounds.map((points, round) =>
            points > 0 ? (
              <circle
                key={`${color}-${round}`}
                cx={xFor(round)}
                cy={yFor(points)}
                r={round === active ? 5 : 4}
                fill={color}
                stroke={SURFACE}
                strokeWidth={2}
              />
            ) : null
          )
        )}

        {Array.from({ length: ROUNDS }, (_, round) => (
          <text
            key={round}
            x={xFor(round)}
            y={H - 5}
            textAnchor="middle"
            fontSize={9}
            className={round === active ? "fill-foreground" : "fill-muted-foreground"}
          >
            R{round + 1}
          </text>
        ))}

        {/* Hit areas wider than the marks: one column per round. */}
        {Array.from({ length: ROUNDS }, (_, round) => {
          const step = (W - PAD.left - PAD.right) / (ROUNDS - 1);
          return (
            <rect
              key={`hit-${round}`}
              x={xFor(round) - step / 2}
              y={0}
              width={step}
              height={H}
              fill="transparent"
              onPointerEnter={() => setActive(round)}
              onClick={() => setActive(round)}
            />
          );
        })}
      </svg>
    </div>
  );
}

function LegendSwatch({ color, label, dashed = false }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg width="18" height="8" aria-hidden>
        <line x1="1" x2="17" y1="4" y2="4" stroke={color} strokeWidth={2} strokeDasharray={dashed ? "4 3" : undefined} strokeLinecap="round" />
      </svg>
      {label}
    </span>
  );
}

function Readout({
  color,
  label,
  course,
  points,
  dashed = false,
}: {
  color: string;
  label: string;
  course?: string;
  points: number;
  dashed?: boolean;
}) {
  return (
    <p className="flex items-center gap-1.5 text-muted-foreground">
      <svg width="12" height="8" aria-hidden className="shrink-0">
        <line x1="1" x2="11" y1="4" y2="4" stroke={color} strokeWidth={2} strokeDasharray={dashed ? "3 2" : undefined} strokeLinecap="round" />
      </svg>
      <span className="font-display font-medium text-foreground">{label}</span>
      <span className="min-w-0 flex-1 truncate">{course}</span>
      <span className="shrink-0 font-display font-semibold text-foreground">{points > 0 ? `${points} pts` : "—"}</span>
    </p>
  );
}

export default SeasonComparison;
