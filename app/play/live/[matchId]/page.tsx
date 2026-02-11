"use client";
import React, { useState, useEffect, useRef, useCallback, memo } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Crown, Ghost, Loader2 } from "lucide-react";
import Link from "next/link";

import PlayerProfile from "@/component/(mainGame)/PlayerProfile";
import OpponentProfile from "@/component/(mainGame)/OpponentProfile";
import { determineWinner, Move } from "@/component/(mainGame)/gameLogic";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import GameControls from "@/component/(mainGame)/GameControls";
import GameBoard from "@/component/(mainGame)/GameBoard";
import VoiceHandler from "@/component/(mainGame)/VoiceHandler";

function LiveMatchComponent() {
  const params = useParams();
  const matchId = (params.matchId || params.id) as string;
  const router = useRouter();

  const { socket, isConnected } = useSocket();
  const { user } = useAuth();

  const isFinishedRef = useRef(false);
  const resolveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const joinedRoomRef = useRef(false);

  // 🎯 GAME STATE
  const [round, setRound] = useState(1);
  const [playerMove, setPlayerMove] = useState<Move | null>(null);
  const [opponentMove, setOpponentMove] = useState<Move | null>(null);
  const [roundEndTime, setRoundEndTime] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [scores, setScores] = useState({ player: 0, opponent: 0 });
  const [opponentId, setOpponentId] = useState<string>("");
  const [isSyncing, setIsSyncing] = useState(false); // No more fetching, so start false

  const roundRef = useRef(round);
  const playerMoveRef = useRef(playerMove);
  const opponentMoveRef = useRef(opponentMove);
  const userRef = useRef(user);

  useEffect(() => {
    roundRef.current = round;
    playerMoveRef.current = playerMove;
    opponentMoveRef.current = opponentMove;
    userRef.current = user;
  }, [round, playerMove, opponentMove, user]);

  // 🎯 START NEW ROUND
  const startNewRound = useCallback(
    (roundNum: number, existingEndTime?: number) => {
      const newEndTime = existingEndTime || Date.now() + 16000;
      setRound(roundNum);
      setRoundEndTime(newEndTime);
      setPlayerMove(null);
      setOpponentMove(null);
      setShowResult(false);

      if (!existingEndTime && socket) {
        socket.emit("sync-round", {
          matchId,
          round: roundNum,
          roundEndTime: newEndTime,
          senderId: String(userRef.current?._id),
        });
      }
    },
    [matchId, socket],
  );

  // 🎯 TIMER LOGIC
  useEffect(() => {
    if (!roundEndTime) return;
    const interval = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((roundEndTime - Date.now()) / 1000),
      );
      setTimeLeft(remaining);
    }, 1000);
    return () => clearInterval(interval);
  }, [roundEndTime]);

  // 🎯 RESOLVE ROUND
  const resolveRound = useCallback(() => {
    if (!playerMoveRef.current || !opponentMoveRef.current || showResult)
      return;

    setShowResult(true);
    const result = determineWinner(
      playerMoveRef.current,
      opponentMoveRef.current,
    );

    setScores((prev) => {
      const newScores = {
        player: result === "win" ? prev.player + 1 : prev.player,
        opponent: result === "lose" ? prev.opponent + 1 : prev.opponent,
      };

      const nextRound = roundRef.current + 1;
      setTimeout(() => {
        if (nextRound > 6) {
          router.push(
            `/result?status=${newScores.player > newScores.opponent ? "win" : "lose"}&wins=${newScores.player}`,
          );
        } else {
          startNewRound(nextRound);
        }
      }, 3000);
      return newScores;
    });
  }, [showResult, startNewRound, router]);

  // 🚀 SOCKET LOGIC
  useEffect(() => {
    if (!socket || !isConnected || !matchId || !user?._id) return;

    if (!joinedRoomRef.current) {
      socket.emit("join-match", { matchId, userId: user._id });
      joinedRoomRef.current = true;
      startNewRound(1); // Start first round immediately
    }

    socket.on("opponent-move", (data) => {
      if (data.senderId !== user._id) {
        setOpponentId(data.senderId); // Learn who the opponent is from their move
        setOpponentMove(data.move);
      }
    });

    socket.on("sync-round", (data) => {
      if (data.senderId !== user._id) {
        setOpponentId(data.senderId); // Or learn it from sync
        startNewRound(data.round, data.roundEndTime);
      }
    });

    return () => {
      socket.off("opponent-move");
      socket.off("sync-round");
    };
  }, [socket, isConnected, matchId, user?._id, startNewRound]);

  const handleMove = (move: Move) => {
    if (playerMove || showResult) return;
    setPlayerMove(move);
    socket?.emit("player-move", { matchId, move, senderId: user?._id });
  };

  useEffect(() => {
    if (playerMove && opponentMove && !showResult) resolveRound();
  }, [playerMove, opponentMove, showResult, resolveRound]);

  return (
    <div className="min-h-screen bg-[#060908] text-white flex flex-col relative overflow-hidden">
      {/* Voice Handler: Mounts as soon as we know who the opponent is */}
      {opponentId && user?._id && (
        <VoiceHandler
          matchId={matchId}
          receiverId={opponentId}
          userId={user._id}
        />
      )}

      <header className="p-6 flex justify-between items-center z-10">
        <Link href="/">
          <ArrowLeft className="w-6 h-6 text-white/50" />
        </Link>
        <div className="bg-white/5 px-4 py-2 rounded-2xl border border-white/10">
          <span className="text-emerald-400 font-black text-sm uppercase">
            ROUND {round} / 6
          </span>
        </div>
        <div className="w-6" />
      </header>

      <main className="flex-1 flex flex-col items-center justify-between p-6 z-10">
        <div className="flex justify-between items-center w-full max-w-md">
          <PlayerProfile isMyTurn={!playerMove} />
          <div className="text-xl font-black italic text-white/10">VS</div>
          <OpponentProfile
            name="Opponent"
            avatar="/downloadm.png"
            micStatus={opponentId ? "on" : "off"}
          />
        </div>

        <GameBoard
          playerMove={playerMove}
          opponentMove={opponentMove}
          showResult={showResult}
        />

        <div className="text-center">
          <motion.p
            key={timeLeft}
            className={`text-6xl font-black ${timeLeft < 5 ? "text-red-500" : "text-white"}`}
          >
            {timeLeft}s
          </motion.p>
        </div>

        <GameControls
          onMove={handleMove}
          playerMove={playerMove}
          disabled={showResult}
        />
      </main>
    </div>
  );
}

export default memo(LiveMatchComponent);
