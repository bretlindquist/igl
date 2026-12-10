import type { Metadata } from "next";
import PlayoffCenter from "@/components/PlayoffCenter";
import "./playoffs.css";

export const metadata: Metadata = {
  title: "Autumn 2026 Playoffs",
  description: "The Cup, Shield and Plate brackets for the Itaewon Golf League Autumn 2026 playoffs.",
};

export default function PlayoffsPage() {
  return <PlayoffCenter />;
}
