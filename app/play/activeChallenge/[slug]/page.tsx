"use client";
import React, { useState, useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { determineWinner, Move } from "@/component/(mainGame)/gameLogic";
import { Loader2 } from "lucide-react";
import OpponentProfile from "@/component/(mainGame)/OpponentProfile";
import PlayerProfile from "@/component/(mainGame)/PlayerProfile";
import GameBoard from "@/component/(mainGame)/GameBoard";
import GameControls from "@/component/(mainGame)/GameControls";

export default function MatchGame() {
  const router = useRouter();
  const params = useParams();
  // We use params.slug because your folder is [slug]
  const challengeId = params.slug;
  const { user } = useAuth();

  // Game State
  const [opponentSavedMoves, setOpponentSavedMoves] = useState<Move[]>([]);
  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState(1);
  const [scores, setScores] = useState({ player: 0, opponent: 0 });
  const [playerMove, setPlayerMove] = useState<Move>(null);
  const [opponentMove, setOpponentMove] = useState<Move>(null);
  const [showResult, setShowResult] = useState(false);

  const isFinishedRef = useRef(false);

  // 1. FETCH CHALLENGE DATA
  useEffect(() => {
    async function fetchChallengeData() {
      console.log("📡 [FETCH] Checking Challenge ID:", challengeId);
      try {
        const res = await fetch(`/api/challenge?id=${challengeId}`);
        const data = await res.json();

        console.log("📦 [DATA RECEIVED]:", data);

        if (data && data.challengerMoves && data.challengerMoves.length > 0) {
          setOpponentSavedMoves(data.challengerMoves);
          setLoading(false);
        } else {
          console.error("❌ ERROR: No moves found!");
          alert("Challenge moves not found or game already finished.");
          router.push("/dashboard");
        }
      } catch (err) {
        console.error("🔥 Fetch Error:", err);
        setLoading(false);
      }
    }

    if (challengeId) fetchChallengeData();
  }, [challengeId, router]);

  // 2. PENALTY LOGIC (If user leaves early)
  useEffect(() => {
    return () => {
      if (!isFinishedRef.current && !loading && opponentSavedMoves.length > 0) {
        console.log("⚠️ [CLEANUP] User left early. Marking as loss.");
        fetch("/api/challenge", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            challengeId: challengeId,
            winnerId: "FORFEIT", // You can change this to opponent's ID if needed
            finalScore: { player: 0, opponent: 6 },
          }),
          keepalive: true,
        });
      }
    };
  }, [loading, opponentSavedMoves, challengeId]);

  // 3. COMPLETE GAME LOGIC
  const completeChallenge = async (pScore: number, oScore: number) => {
    if (isFinishedRef.current) return;
    isFinishedRef.current = true;

    // Determine who wins based on 6 rounds
    let winnerId = pScore > oScore ? user?._id : "OPPONENT";
    if (pScore === oScore) winnerId = "DRAW";

    try {
      await fetch("/api/challenge", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: challengeId,
          winnerId: winnerId,
          finalScore: { player: pScore, opponent: oScore },
        }),
        keepalive: true,
      });
    } catch (error) {
      console.error("Patch Error:", error);
    }

    router.push(
      `/result?wins=${pScore}&losses=${oScore}&status=${pScore > oScore ? "win" : "lose"}`,
    );
  };

  // 4. HANDLE PLAYER MOVE
  const handleMove = (move: Move) => {
    if (playerMove || showResult || loading) return;

    // Get the move the opponent made in the past for this specific round
    const oMove = opponentSavedMoves[round - 1] || "ROCK";

    setPlayerMove(move);
    setOpponentMove(oMove);

    setTimeout(() => {
      setShowResult(true);
      const result = determineWinner(move, oMove);

      let pScore = scores.player;
      let oScore = scores.opponent;
      if (result === "win") pScore++;
      if (result === "lose") oScore++;

      setScores({ player: pScore, opponent: oScore });

      setTimeout(() => {
        if (round >= 6) {
          completeChallenge(pScore, oScore);
        } else {
          setRound((r) => r + 1);
          setPlayerMove(null);
          setOpponentMove(null);
          setShowResult(false);
        }
      }, 2000);
    }, 500);
  };

  if (loading)
    return (
      <div className="min-h-screen bg-[#060908] flex items-center justify-center">
        <Loader2 className="animate-spin text-emerald-500" size={40} />
      </div>
    );

  return (
    <div className="min-h-screen bg-[#060908] text-white flex flex-col p-6 items-center">
      <div className="bg-white/5 px-6 py-2 rounded-full border border-white/10 mb-8">
        <span className="text-emerald-400 font-black tracking-widest uppercase text-xs">
          Match Game Round {round} / 6
        </span>
      </div>

      <div className="flex justify-between items-center w-full max-w-md mb-12">
        <PlayerProfile name={user?.name || "You"} isMyTurn={true} />
        <div className="text-xl font-black italic text-white/10">VS</div>
        <OpponentProfile
          name={`Challenger`}
          avatar="/downloadm.png"
          micStatus="muted"
        />
      </div>

      <GameBoard
        playerMove={playerMove}
        opponentMove={opponentMove}
        showResult={showResult}
      />

      <GameControls
        onMove={handleMove}
        playerMove={playerMove}
        disabled={showResult}
      />
    </div>
  );
}
