"use client";

import { Activity, Award, BarChart3, Flag, LockKeyhole, Sparkles, Target } from "lucide-react";
import type { SeasonConfig } from "@/config/data-sources";
import type { EclecticPlayer, OOMPlayer, TQEPlayer } from "@/hooks/use-leaderboard";
import {
  buildSeasonPerformance,
  type RoundPerformance,
  type SeasonPerformanceSummary,
} from "@/lib/season-performance";

interface SeasonPerformanceProps {
  season: SeasonConfig;
  me: OOMPlayer;
  tqeEvents: TQEPlayer[][];
  eclecticPlayers?: EclecticPlayer[];
}

function ordinal(value: number): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  return `${value}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[value % 10] ?? "th"}`;
}

function score(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

function signed(value: number): string {
  if (Math.abs(value) < 0.05) return "level";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

function consistencyLabel(value: number | null): string {
  if (value === null) return "—";
  if (value <= 2.5) return "Rock steady";
  if (value <= 4.5) return "Consistent";
  if (value <= 7) return "Some swing";
  return "High variance";
}

function seasonStory(stats: SeasonPerformanceSummary): string {
  if (!stats.roundsPlayed) return "Post your first TQE score to unlock your season story.";

  const parts = [`${stats.roundsPlayed} round${stats.roundsPlayed === 1 ? "" : "s"} in`];
  if (stats.bestRound?.finish) {
    parts.push(`your high point is ${ordinal(stats.bestRound.finish)} at ${stats.bestRound.course}`);
  }
  if (stats.averageVsField !== null) {
    const margin = Math.abs(stats.averageVsField).toFixed(1);
    parts.push(
      Math.abs(stats.averageVsField) < 0.05
        ? "you are level with the field median"
        : `you score ${margin} shot${margin === "1.0" ? "" : "s"} ${stats.averageVsField < 0 ? "better" : "higher"} than the field median on average`
    );
  }
  if (stats.trend !== null && Math.abs(stats.trend) >= 0.5) {
    parts.push(`your recent form is ${Math.abs(stats.trend).toFixed(1)} shots ${stats.trend > 0 ? "stronger" : "weaker"}`);
  }
  return `${parts.join("; ")}.`;
}

const SeasonPerformance = ({ season, me, tqeEvents, eclecticPlayers = [] }: SeasonPerformanceProps) => {
  const stats = buildSeasonPerformance(season, me, tqeEvents, eclecticPlayers);

  return (
    <div className="space-y-3">
      <section className="glass-card overflow-hidden rounded-xl">
        <div className="border-b border-border/50 bg-gradient-to-br from-primary/15 via-transparent to-accent/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Your season pulse
            </h3>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 font-display text-[10px] font-semibold uppercase tracking-widest text-primary">
              Live data
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-foreground/80">{seasonStory(stats)}</p>
        </div>

        <div className="grid grid-cols-2 gap-px bg-border/40 sm:grid-cols-4">
          <PulseStat label="Rounds" value={`${stats.roundsPlayed}/7`} note="scores posted" />
          <PulseStat label="Avg gross" value={score(stats.averageGross)} note={`net ${score(stats.averageNet)}`} />
          <PulseStat label="Avg comp" value={score(stats.averageComp)} note={fieldNote(stats.averageVsField)} />
          <PulseStat label="Avg points" value={score(stats.averagePoints)} note={`${stats.topTenFinishes} top-10${stats.topTenFinishes === 1 ? "" : "s"}`} />
        </div>
      </section>

      <section className="glass-card rounded-xl p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-foreground">
            <Activity className="h-3.5 w-3.5 text-primary" />
            Form &amp; fingerprints
          </h3>
          <span className="font-display text-[10px] uppercase tracking-widest text-muted-foreground">This season</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Fingerprint
            icon={<Award className="h-3.5 w-3.5" />}
            label="Best finish"
            value={stats.bestRound?.finish ? ordinal(stats.bestRound.finish) : "—"}
            note={stats.bestRound?.label ?? "No round yet"}
          />
          <Fingerprint
            icon={<Target className="h-3.5 w-3.5" />}
            label="Field beaten"
            value={stats.fieldBeaten === null ? "—" : `${Math.round(stats.fieldBeaten * 100)}%`}
            note="average per round"
          />
          <Fingerprint
            icon={<BarChart3 className="h-3.5 w-3.5" />}
            label="Consistency"
            value={consistencyLabel(stats.consistency)}
            note={stats.consistency === null ? "needs two rounds" : `${stats.consistency.toFixed(1)} shot spread`}
          />
          <Fingerprint
            icon={<Flag className="h-3.5 w-3.5" />}
            label="Momentum"
            value={stats.trend === null ? "—" : Math.abs(stats.trend) < 0.5 ? "Holding steady" : stats.trend > 0 ? "Trending up" : "Cooling off"}
            note={stats.trend === null ? "needs two rounds" : `${signed(stats.trend)} shots vs early form`}
          />
        </div>
      </section>

      <section className="glass-card rounded-xl p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">Round by round</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Competition score is compared with each event&apos;s median.</p>
          </div>
          <span className="shrink-0 font-display text-[10px] uppercase tracking-widest text-muted-foreground">Lower is better</span>
        </div>
        <div className="mt-3 space-y-2">
          {stats.rounds.map((round) => <RoundRow key={round.label} round={round} />)}
        </div>
      </section>

      {stats.eclectic ? <EclecticPulse player={stats.eclectic} totalPlayers={eclecticPlayers.length} /> : null}
    </div>
  );
};

function PulseStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-card/90 px-3 py-3">
      <p className="font-display text-[9px] font-medium uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-xl font-bold leading-tight text-foreground">{value}</p>
      <p className="mt-0.5 text-[10px] text-muted-foreground">{note}</p>
    </div>
  );
}

function fieldNote(value: number | null): string {
  if (value === null) return "no field data";
  if (Math.abs(value) < 0.05) return "at field median";
  return `${Math.abs(value).toFixed(1)} ${value < 0 ? "better" : "over"} median`;
}

function Fingerprint({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg bg-secondary/50 p-3">
      <p className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-wider text-muted-foreground">{icon}{label}</p>
      <p className="mt-1 truncate font-display text-sm font-bold text-foreground">{value}</p>
      <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{note}</p>
    </div>
  );
}

function RoundRow({ round }: { round: RoundPerformance }) {
  if (!round.played || !round.result) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-dashed border-border px-3 py-2.5">
        <RoundNumber index={round.index} muted />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xs font-semibold text-foreground/75">{round.course}</p>
          <p className="truncate text-[10px] text-muted-foreground">{round.setup ? `${round.setup} · ` : ""}{round.deadline ?? "No score posted"}</p>
        </div>
        <span className="rounded-full bg-secondary px-2 py-1 font-display text-[9px] uppercase tracking-wider text-muted-foreground">No round</span>
      </div>
    );
  }

  const delta = round.vsField;
  return (
    <div className="rounded-lg bg-secondary/40 px-3 py-2.5">
      <div className="flex items-center gap-3">
        <RoundNumber index={round.index} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xs font-semibold text-foreground">{round.course}</p>
          <p className="text-[10px] text-muted-foreground">{round.setup} · {round.entrants} scored</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-sm font-bold text-accent">{round.finish ? ordinal(round.finish) : "—"}</p>
          <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{round.points} pts</p>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1 text-center">
        <RoundMetric label="Gross" value={score(round.result.gross)} />
        <RoundMetric label="Net" value={score(round.result.absoluteNet)} />
        <RoundMetric label="Comp" value={score(round.result.compScore)} />
        <RoundMetric label="vs field" value={delta === undefined ? "—" : signed(delta)} highlight={delta !== undefined && delta < 0} />
      </div>
    </div>
  );
}

function RoundNumber({ index, muted = false }: { index: number; muted?: boolean }) {
  return (
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-xs font-bold ${muted ? "bg-secondary text-muted-foreground" : "bg-primary/15 text-primary"}`}>
      R{index + 1}
    </span>
  );
}

function RoundMetric({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-md bg-background/40 px-1 py-1.5">
      <p className="font-display text-[8px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`mt-0.5 font-display text-xs font-semibold ${highlight ? "text-primary" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

function EclecticPulse({ player, totalPlayers }: { player: EclecticPlayer; totalPlayers: number }) {
  const locked = player.holes.filter((hole) => hole !== null).length;
  const birdies = player.holes.filter((hole) => hole !== null && hole < 0).length;
  const percent = Math.round((locked / 18) * 100);

  return (
    <section className="glass-card rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-foreground">
            <LockKeyhole className="h-3.5 w-3.5 text-accent" />
            Eclectic hunt
          </h3>
          <p className="mt-1 text-[11px] text-muted-foreground">Your best locked score on every hole.</p>
        </div>
        <div className="text-right">
          <p className="font-display text-lg font-bold text-gradient-gold">{score(player.total)}</p>
          <p className="text-[9px] uppercase tracking-wider text-muted-foreground">adjusted total</p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-gradient-to-r from-primary to-accent" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2 text-center">
        <MiniStat label="Rank" value={`${ordinal(player.rank)}/${totalPlayers}`} />
        <MiniStat label="Locked" value={`${locked}/18`} />
        <MiniStat label="Birdie+" value={`${birdies}`} />
        <MiniStat label="Handicap" value={score(player.handicap)} />
      </div>
    </section>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="font-display text-sm font-semibold text-foreground">{value}</p>
      <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{label}</p>
    </div>
  );
}

export default SeasonPerformance;
