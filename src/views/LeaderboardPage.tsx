"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Loader2, Trophy } from "lucide-react";
import DeadlinesBanner from "@/components/DeadlinesBanner";
import EclecticPlayerCard from "@/components/EclecticPlayerCard";
import EclecticTable from "@/components/EclecticTable";
import OOMTable from "@/components/OOMTable";
import PlayerCard from "@/components/PlayerCard";
import SearchBar from "@/components/SearchBar";
import SeasonSelector from "@/components/SeasonSelector";
import TabNav from "@/components/TabNav";
import TQEPlayerCard from "@/components/TQEPlayerCard";
import TQETable from "@/components/TQETable";
import MyOutlook from "@/components/MyOutlook";
import ViewToggle, { type LeaderboardView } from "@/components/ViewToggle";
import { DEFAULT_SEASON, SEASONS, getSeason } from "@/config/data-sources";
import { useEclecticData, useOOMData, useTQEData } from "@/hooks/use-leaderboard";
import { parseName } from "@/lib/names";

function filterPlayers<T extends { screenName: string }>(players: T[], search: string): T[] {
  if (!search.trim()) {
    return players;
  }

  const terms = search
    .split(",")
    .map((term) => term.trim().toLowerCase())
    .filter(Boolean);

  return players.filter((player) =>
    terms.some((term) => player.screenName.toLowerCase().includes(term))
  );
}

function tabToTqeKey(tab: string): string {
  const match = tab.match(/^TQE-(\d+)$/);
  return match ? `tqe${match[1]}` : "";
}

export default function LeaderboardPage() {
  const [seasonId, setSeasonId] = useState(DEFAULT_SEASON.id);
  const [activeTab, setActiveTab] = useState("OOM");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<LeaderboardView>("cards");
  const season = getSeason(seasonId);

  const handleSeasonChange = (id: string) => {
    const nextSeason = getSeason(id);
    setSeasonId(id);
    if (!nextSeason.availableTabs.includes(activeTab)) {
      setActiveTab("OOM");
    }
  };

  const oom = useOOMData(season);
  const tqeKey = tabToTqeKey(activeTab);
  const tqe = useTQEData(season, tqeKey);
  const eclectic = useEclecticData(season);

  const filteredOOM = useMemo(() => filterPlayers(oom.data ?? [], search), [oom.data, search]);
  const isTQE = activeTab.startsWith("TQE");
  const isEclectic = activeTab === "Eclectic";
  const filteredTQE = useMemo(() => filterPlayers(tqe.data ?? [], search), [tqe.data, search]);
  const filteredEclectic = useMemo(
    () => filterPlayers(eclectic.data ?? [], search),
    [eclectic.data, search]
  );

  const isMe = view === "me";
  const isLive = season.id === SEASONS[0].id;
  const isLoading =
    activeTab === "OOM" ? oom.isLoading : isEclectic ? eclectic.isLoading : tqe.isLoading;

  const hasData =
    activeTab === "OOM"
      ? filteredOOM.length > 0
      : isEclectic
        ? filteredEclectic.length > 0
        : filteredTQE.some((player) => player.finalPoints > 0);

  const tqeName = isTQE ? season.tqeNames[tqeKey] || activeTab : "";
  const shellWidth = view === "table" ? "max-w-4xl" : "max-w-lg";

  return (
    <div className="golf-app-shell min-h-screen bg-background">
      <header className="golf-app-header sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-lg">
        <div className={`golf-app-header-inner container mx-auto px-4 py-3 ${shellWidth}`}>
          <div className="golf-app-header-row mb-3 flex items-center justify-between gap-3">
            <div className="golf-app-brand">
              <h1 className="golf-app-title font-display text-lg font-bold text-foreground">
                ⛳ Itaewon Golf League
              </h1>
              <SeasonSelector seasonId={seasonId} onChange={handleSeasonChange} />
            </div>
            <div className="golf-app-controls flex items-center gap-2">
              <ViewToggle view={view} onChange={setView} />
              <div className="golf-app-live-badge rounded-full bg-primary/10 px-2.5 py-1 font-display text-[10px] font-semibold uppercase tracking-widest text-primary">
                {isLive ? "Live" : "Archive"}
              </div>
            </div>
          </div>
          {isMe ? null : (
            <TabNav
              tabs={season.tabs}
              availableTabs={season.availableTabs}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          )}
        </div>
      </header>

      <main className={`golf-app-main container mx-auto space-y-4 px-4 py-4 ${shellWidth}`}>
        {isLive && (
          <Link href="/playoffs" className="flex items-center gap-2 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2.5 font-display text-sm font-semibold text-accent hover:bg-accent/15">
            <Trophy className="h-4 w-4 shrink-0" aria-hidden />
            <span className="flex-1">Autumn 2026 Playoffs</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        )}
        {isMe ? (
          <MyOutlook
            season={season}
            isLive={isLive}
            players={oom.data}
            eclecticPlayers={eclectic.data}
            isLoading={oom.isLoading}
          />
        ) : (
          <SearchBar value={search} onChange={setSearch} />
        )}

        {!isMe && isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : null}

        {isMe ? null : (
          <AnimatePresence mode="wait">
            {!isLoading && activeTab === "OOM" ? (
              <motion.div
                key={`oom-${view}-${seasonId}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
                className="space-y-2"
              >
                <p className="px-1 font-display text-xs text-muted-foreground">
                  Order of Merit - {filteredOOM.length} players
                </p>
                {view === "table" ? (
                  <OOMTable players={filteredOOM} courseLegend={season.courseLegend} />
                ) : (
                  filteredOOM.map((player, index) => {
                    const { username, displayName } = parseName(player.screenName);
                    return (
                      <PlayerCard
                        key={player.screenName}
                        rank={player.rank}
                        name={username}
                        displayName={displayName}
                        points={player.grandTotal}
                        appr={player.appr}
                        index={index}
                      />
                    );
                  })
                )}
              </motion.div>
            ) : null}

            {!isLoading && isTQE && hasData ? (
              <motion.div
                key={`${activeTab}-${view}-${seasonId}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
                className="space-y-2"
              >
                <p className="px-1 font-display text-xs text-muted-foreground">
                  {activeTab}: {tqeName} - {filteredTQE.length} players
                </p>
                {view === "table" ? (
                  <TQETable players={filteredTQE} />
                ) : (
                  filteredTQE.map((player, index) => {
                    const { username, displayName } = parseName(player.screenName);
                    return (
                      <TQEPlayerCard
                        key={player.screenName}
                        rank={index + 1}
                        name={username}
                        displayName={displayName}
                        gross={player.gross}
                        absoluteNet={player.absoluteNet}
                        compScore={player.compScore}
                        handiBonus={player.handiBonus}
                        finalPoints={player.finalPoints}
                        index={index}
                      />
                    );
                  })
                )}
              </motion.div>
            ) : null}

            {!isLoading && isTQE && !hasData ? (
              <motion.div
                key={`${activeTab}-empty-${seasonId}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col items-center justify-center py-20 text-center"
              >
                <p className="mb-3 text-4xl">🏌️</p>
                <p className="font-display font-semibold text-foreground">Coming Soon</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Results will appear after the event
                </p>
              </motion.div>
            ) : null}

            {!isLoading && isEclectic && filteredEclectic.length > 0 ? (
              <motion.div
                key={`eclectic-${view}-${seasonId}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
                className="space-y-2"
              >
                <p className="px-1 font-display text-xs text-muted-foreground">
                  Eclectic Leaderboard - {filteredEclectic.length} players
                </p>
                {view === "table" ? (
                  <EclecticTable players={filteredEclectic} />
                ) : (
                  filteredEclectic.map((player, index) => {
                    const { username, displayName } = parseName(player.screenName);
                    return (
                      <EclecticPlayerCard
                        key={player.screenName}
                        rank={index + 1}
                        name={username}
                        displayName={displayName}
                        score={player.score}
                        handicap={player.handicap}
                        total={player.total}
                        holesLocked={player.holesLocked}
                        holes={player.holes}
                        index={index}
                      />
                    );
                  })
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        )}

        {season.schedule.length > 0 ? (
          <DeadlinesBanner seasonLabel={season.label} events={season.schedule} />
        ) : null}

        <p className="pb-6 text-center font-display text-[10px] text-muted-foreground">
          Itaewon Golf League © 2026
        </p>
      </main>
    </div>
  );
}
