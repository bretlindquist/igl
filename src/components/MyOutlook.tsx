"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, Flag, Loader2, Search, Target, UserRound } from "lucide-react";
import RankBadge from "@/components/RankBadge";
import SeasonComparison from "@/components/SeasonComparison";
import SeasonPerformance from "@/components/SeasonPerformance";
import type { SeasonConfig } from "@/config/data-sources";
import { useAllTQEData, type EclecticPlayer, type OOMPlayer } from "@/hooks/use-leaderboard";
import { parseName } from "@/lib/names";
import {
  buildOutlookModel,
  computePlayerOutlook,
  placementForIndex,
  type Group,
  type GroupTarget,
  type Placement,
  type PlayerOutlook,
} from "@/lib/playoff-outlook";

const STORAGE_KEY = "igl.me";

function readSavedName(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveName(name: string | null) {
  try {
    if (name) window.localStorage.setItem(STORAGE_KEY, name);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private browsing can block storage; the choice just won't persist.
  }
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

function percent(p: number): string {
  if (p > 0 && p < 0.01) return "<1%";
  if (p < 1 && p > 0.99) return ">99%";
  return `${Math.round(p * 100)}%`;
}

function listEvents(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

const PLACEMENT_LABEL: Record<Placement, string> = {
  A: "Group A",
  B: "Group B",
  C: "Group C",
  out: "Miss playoffs",
};

const BAR_COLOR: Record<Placement, string> = {
  A: "bg-accent",
  B: "bg-primary",
  C: "bg-primary/50",
  out: "bg-muted-foreground/30",
};

const CHIP_COLOR: Record<Group, string> = {
  A: "bg-accent/15 text-accent",
  B: "bg-primary/15 text-primary",
  C: "bg-secondary text-secondary-foreground",
};

interface MyOutlookProps {
  season: SeasonConfig;
  isLive: boolean;
  players: OOMPlayer[] | undefined;
  eclecticPlayers: EclecticPlayer[] | undefined;
  isLoading: boolean;
}

const MyOutlook = ({ season, isLive, players, eclecticPlayers, isLoading }: MyOutlookProps) => {
  const [myName, setMyName] = useState<string | null>(() =>
    typeof window === "undefined" ? null : readSavedName()
  );
  const [pending, setPending] = useState<OOMPlayer | null>(null);

  const choose = (name: string | null) => {
    saveName(name);
    setMyName(name);
    setPending(null);
  };

  if (isLoading || !players) {
    return <Spinner label="Loading the Order of Merit..." />;
  }

  if (pending) {
    return <ConfirmPlayer player={pending} onConfirm={() => choose(pending.screenName)} onBack={() => setPending(null)} />;
  }

  if (!myName) {
    return <PlayerPicker players={players} onPick={setPending} />;
  }

  const me = players.find((player) => player.screenName === myName);
  if (!me) {
    return (
      <Panel>
        <p className="font-display font-semibold text-foreground">No {season.label} results for {parseName(myName).displayName}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          You might not have played this season, or your screen name changed.
        </p>
        <button
          type="button"
          onClick={() => choose(null)}
          className="mt-4 rounded-lg bg-primary px-4 py-2 font-display text-sm font-semibold text-primary-foreground"
        >
          Choose my name
        </button>
      </Panel>
    );
  }

  return (
    <motion.div
      key={`${season.id}-${myName}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-3"
    >
      {isLive ? (
        <LiveProfile season={season} players={players} me={me} eclecticPlayers={eclecticPlayers} />
      ) : (
        <ArchiveProfile players={players} me={me} />
      )}
      <SeasonComparison season={season} me={me} isLive={isLive} />
      <AroundYou players={players} me={me} />
      <div className="space-y-2 pt-1 text-center">
        <button
          type="button"
          onClick={() => choose(null)}
          className="font-display text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          Not you? Change player
        </button>
      </div>
    </motion.div>
  );
};

function LiveProfile({
  season,
  players,
  me,
  eclecticPlayers,
}: {
  season: SeasonConfig;
  players: OOMPlayer[];
  me: OOMPlayer;
  eclecticPlayers: EclecticPlayer[] | undefined;
}) {
  const tqe = useAllTQEData(season);
  const model = useMemo(() => (tqe.data ? buildOutlookModel(players, tqe.data) : null), [players, tqe.data]);
  const meIndex = players.indexOf(me);

  const [result, setResult] = useState<{ key: string; outlook: PlayerOutlook } | null>(null);
  const key = `${season.id}:${me.screenName}`;

  useEffect(() => {
    if (!model || meIndex < 0) return;
    // Let the screen paint before running a few thousand simulated finishes.
    const id = window.setTimeout(() => {
      setResult({ key, outlook: computePlayerOutlook(model, meIndex) });
    }, 30);
    return () => window.clearTimeout(id);
  }, [model, meIndex, key]);

  const outlook = result?.key === key ? result.outlook : null;
  const played = season.tabs.filter((tab) => tab.startsWith("TQE")).length - (outlook?.openEvents.length ?? 0);

  return (
    <>
      <Hero me={me} subtitle={outlook ? `${played} of 7 rounds played` : undefined} />
      {tqe.isError ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Couldn&apos;t load the event results. Try refreshing in a minute.</p>
        </Panel>
      ) : !outlook ? (
        <Spinner label="Running the numbers..." />
      ) : (
        <>
          <SeasonPerformance season={season} me={me} tqeEvents={tqe.data!} eclecticPlayers={eclecticPlayers} />
          <OutlookBars outlook={outlook} />
          <Targets outlook={outlook} />
          <OpenRoundsNudge outlook={outlook} />
        </>
      )}
    </>
  );
}

function ArchiveProfile({ players, me }: { players: OOMPlayer[]; me: OOMPlayer }) {
  const placement = placementForIndex(players.indexOf(me));
  return (
    <>
      <Hero me={me} subtitle="Final standings" />
      <Panel>
        <p className="font-display text-xs uppercase tracking-widest text-muted-foreground">Season result</p>
        <p className="mt-1 font-display text-lg font-semibold text-foreground">
          {placement === "out" ? "Outside the top 24" : `Qualified for ${PLACEMENT_LABEL[placement]}`}
        </p>
      </Panel>
    </>
  );
}

function Hero({ me, subtitle }: { me: OOMPlayer; subtitle?: string }) {
  const { username, displayName } = parseName(me.screenName);
  const placement = placementForIndex(me.rank - 1);
  return (
    <div className="glass-card glow-green rounded-xl p-4">
      <div className="flex items-center gap-3">
        <RankBadge rank={me.rank} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base font-semibold text-foreground">{displayName}</p>
          <p className="truncate text-xs text-muted-foreground">{username}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-xl font-bold text-gradient-gold">{me.grandTotal}</p>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">OOM pts</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-display font-medium">
        <span className={`rounded-full px-2.5 py-1 ${placement === "out" ? "bg-secondary text-muted-foreground" : CHIP_COLOR[placement]}`}>
          {ordinal(me.rank)} · {placement === "out" ? "outside the top 24" : `in ${PLACEMENT_LABEL[placement]} today`}
        </span>
        {subtitle ? <span className="rounded-full bg-secondary px-2.5 py-1 text-muted-foreground">{subtitle}</span> : null}
      </div>
    </div>
  );
}

function OutlookBars({ outlook }: { outlook: PlayerOutlook }) {
  const rows: Placement[] = ["A", "B", "C", "out"];
  return (
    <Panel>
      <SectionTitle title="Playoff outlook" />
      <div className="mt-3 space-y-2.5">
        {rows.map((placement) => {
          const p = outlook.odds[placement];
          return (
            <div key={placement} className="flex items-center gap-3 text-xs">
              <span className="w-24 shrink-0 font-display text-muted-foreground">{PLACEMENT_LABEL[placement]}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                <motion.div
                  className={`h-full rounded-full ${BAR_COLOR[placement]}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(p * 100, p > 0 ? 2 : 0)}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                />
              </div>
              <span className="w-10 shrink-0 text-right font-display font-semibold text-foreground">{percent(p)}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        {outlook.openEvents.length
          ? "If you play your open rounds at your usual level. "
          : "You've played every round, so it's down to everyone else now. "}
        Simulated from this season&apos;s results and updates as new scores come in.
      </p>
    </Panel>
  );
}

function Targets({ outlook }: { outlook: PlayerOutlook }) {
  const open = outlook.openEvents.map((event) => event.label);
  if (!open.length) return null;

  const bestSafe = outlook.targets.findIndex((target) => target.status === "safe");
  const visible = outlook.targets.filter(
    (target, index) => target.status !== "out" && (bestSafe === -1 || index <= bestSafe)
  );

  return (
    <Panel>
      <SectionTitle title="What you need" icon={<Target className="h-3.5 w-3.5 text-accent" />} />
      {visible.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          The playoffs look out of reach this season, but course prizes are still up for grabs every round.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {visible.map((target) => (
            <TargetRow key={target.group} target={target} open={open} roster={outlook.roster} />
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Targets are finishing places because they hold up however hard a course plays.
        {open.length > 1 ? " Places are for each open round." : ""}
      </p>
    </Panel>
  );
}

function TargetRow({ target, open, roster }: { target: GroupTarget; open: string[]; roster: number }) {
  const where = open.length > 1 ? "each open round" : open[0];
  let headline: string;
  let detail: string;

  switch (target.status) {
    case "safe":
      headline = "Very likely even if you don't play again";
      detail = `${percent(target.chance)} chance as things stand`;
      break;
    case "longshot":
      headline = open.length > 1 ? "Needs wins" : `Needs a win in ${open[0]}`;
      detail = `Even 1st ${open.length > 1 ? "every time " : ""}gives about ${percent(target.chance)}`;
      break;
    default: {
      // A target near last place really means "any finish will do".
      const justPlay = (target.place ?? 0) >= roster - 3;
      headline = justPlay
        ? `Just post a score in ${listEvents(open)}`
        : `Finish ${ordinal(target.place ?? 1)} or better in ${where}`;
      detail = `About ${percent(target.chance)} chance if you do`;
    }
  }

  return (
    <li className="flex gap-3">
      <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-display text-xs font-bold ${CHIP_COLOR[target.group]}`}>
        {target.status === "safe" ? <Check className="h-3.5 w-3.5" /> : target.group}
      </span>
      <div className="min-w-0">
        <p className="font-display text-sm font-semibold text-foreground">
          {PLACEMENT_LABEL[target.group]}: <span className="font-medium">{headline}</span>
        </p>
        <p className="text-xs text-muted-foreground">{detail}</p>
        {target.hints.map((hint) => (
          <p key={hint.label} className="text-xs text-muted-foreground">
            {hint.label}: net {hint.net} or better so far
            {hint.gross !== null ? ` (≈ ${hint.gross} gross for you)` : ""}
          </p>
        ))}
      </div>
    </li>
  );
}

function OpenRoundsNudge({ outlook }: { outlook: PlayerOutlook }) {
  if (!outlook.openEvents.length) return null;
  const labels = outlook.openEvents.map((event) => event.label);
  const example = outlook.openEvents.find((event) => event.entries >= 5);

  return (
    <div className="flex gap-3 rounded-xl border border-accent/30 bg-accent/5 p-4">
      <Flag className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
      <p className="text-xs leading-relaxed text-foreground/90">
        <span className="font-display font-semibold">{listEvents(labels)} still open for you.</span>{" "}
        Deadlines only close the course prizes; late rounds still count toward the OOM.
        {example
          ? ` Even last place in ${example.label} is worth about ${example.minPoints} pts right now.`
          : ""}
      </p>
    </div>
  );
}

const GROUP_LINES = [8, 16, 24]; // standings index where each next tier starts

function lineLabel(index: number): string {
  return index === 24 ? "Playoff line" : `Group ${placementForIndex(index - 1)} cutoff`;
}

function AroundYou({ players, me }: { players: OOMPlayer[]; me: OOMPlayer }) {
  const index = players.indexOf(me);
  const shown = new Set<number>();
  for (let i = Math.max(0, index - 2); i <= Math.min(players.length - 1, index + 2); i++) shown.add(i);

  // Always show who sits on either side of the nearest cutoffs, so the gap to the line is visible.
  const lineAbove = [...GROUP_LINES].reverse().find((line) => line <= index);
  const lineBelow = GROUP_LINES.find((line) => line > index);
  if (lineAbove !== undefined) shown.add(lineAbove - 1);
  if (lineBelow !== undefined && lineBelow < players.length) shown.add(lineBelow);

  const positions = [...shown].sort((a, b) => a - b);

  return (
    <Panel>
      <SectionTitle title="Around you" estimate={false} />
      <div className="mt-2">
        {positions.map((position, i) => {
          const player = players[position];
          const previous = i > 0 ? positions[i - 1] : null;
          const isMe = player === me;
          const gap = player.grandTotal - me.grandTotal;
          const { displayName } = parseName(player.screenName);
          const line = previous === null ? undefined : GROUP_LINES.find((cut) => previous < cut && cut <= position);
          const skipped = previous !== null && position - previous > 1;
          // Hidden rows sit above the divider when the cutoff falls right at this row, otherwise below it.
          const dotsBeforeLine = skipped && (line === undefined || line === position);
          const dotsAfterLine = skipped && line !== undefined && line < position;
          const dots = <div className="py-0.5 pl-9 text-xs leading-none text-muted-foreground/50">⋯</div>;
          return (
            <div key={player.screenName}>
              {dotsBeforeLine ? dots : null}
              {line !== undefined ? (
                <div className="my-1 flex items-center gap-2 font-display text-[10px] uppercase tracking-widest text-muted-foreground/70">
                  <span className="h-px flex-1 bg-border" />
                  {lineLabel(line)}
                  <span className="h-px flex-1 bg-border" />
                </div>
              ) : null}
              {dotsAfterLine ? dots : null}
              <div
                className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-xs ${
                  isMe ? "bg-primary/10 font-semibold text-foreground" : "text-foreground/80"
                }`}
              >
                <span className="w-6 shrink-0 text-right font-display text-muted-foreground">{player.rank}</span>
                <span className="min-w-0 flex-1 truncate font-display">{isMe ? `${displayName} (you)` : displayName}</span>
                <span className="font-display">{player.grandTotal}</span>
                <span className={`w-10 shrink-0 text-right font-display ${gap > 0 ? "text-accent" : "text-muted-foreground"}`}>
                  {isMe ? "" : gap > 0 ? `+${gap}` : gap}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function PlayerPicker({ players, onPick }: { players: OOMPlayer[]; onPick: (player: OOMPlayer) => void }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const matches = term
    ? players.filter((player) => player.screenName.toLowerCase().includes(term))
    : players;

  return (
    <div className="space-y-3">
      <Panel>
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 text-primary" />
          <p className="font-display font-semibold text-foreground">Which player are you?</p>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Pick your name once to see your playoff outlook and what you need to finish. It stays on this device.
        </p>
        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            autoFocus
            placeholder="Find your name..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-lg border border-border bg-background/60 py-2.5 pl-10 pr-3 font-body text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
      </Panel>
      <div className="space-y-1.5">
        {matches.map((player) => {
          const { username, displayName } = parseName(player.screenName);
          return (
            <button
              key={player.screenName}
              type="button"
              onClick={() => onPick(player)}
              className="flex w-full items-center gap-3 rounded-lg bg-card/50 px-4 py-2.5 text-left transition-colors hover:bg-card"
            >
              <span className="w-6 shrink-0 text-right font-display text-xs text-muted-foreground">{player.rank}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-sm font-semibold text-foreground/90">{displayName}</span>
                <span className="block truncate text-xs text-muted-foreground">{username}</span>
              </span>
            </button>
          );
        })}
        {!matches.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No player matches &ldquo;{query}&rdquo;</p>
        ) : null}
      </div>
    </div>
  );
}

function ConfirmPlayer({ player, onConfirm, onBack }: { player: OOMPlayer; onConfirm: () => void; onBack: () => void }) {
  const { username, displayName } = parseName(player.screenName);
  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.2 }}>
      <Panel>
        <p className="text-center font-display text-xs uppercase tracking-widest text-muted-foreground">Is this you?</p>
        <div className="mt-3 flex items-center justify-center gap-3">
          <RankBadge rank={player.rank} />
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold text-foreground">{displayName}</p>
            <p className="truncate text-xs text-muted-foreground">{username} · {ordinal(player.rank)} · {player.grandTotal} pts</p>
          </div>
        </div>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onBack}
            className="flex-1 rounded-lg border border-border px-4 py-2.5 font-display text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Choose again
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 font-display text-sm font-semibold text-primary-foreground"
          >
            Yes, that&apos;s me
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">You can change this any time.</p>
      </Panel>
    </motion.div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <section className="glass-card rounded-xl p-4">{children}</section>;
}

function SectionTitle({ title, icon, estimate = true }: { title: string; icon?: React.ReactNode; estimate?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-foreground">
        {icon}
        {title}
      </h3>
      {estimate ? (
        <span className="rounded-full bg-secondary px-2 py-0.5 font-display text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
          Estimate
        </span>
      ) : null}
    </div>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      {label}
    </div>
  );
}

export default MyOutlook;
