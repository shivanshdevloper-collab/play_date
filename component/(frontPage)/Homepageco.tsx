"use client";
import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Loader2, Swords, ShieldCheck, Timer } from "lucide-react";
import { toast } from "sonner";
import StickyNote from "./StickyNote";
// import GuestPopup from "./GuestPopup";
import { useSocket } from "@/context/SocketContext";

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();
  const { onlineUsers, socket } = useSocket();

  // State to hold the specific user we want to challenge
  const [recentOpponent, setRecentOpponent] = useState<any>(null);

  const [isMatching, setIsMatching] = useState(false);
  const [countdown, setCountdown] = useState(30);
  const [showGuestPopup, setShowGuestPopup] = useState(false);

  // 1. FILTER: Get everyone online except me
  const availableUsers = onlineUsers.filter((u) => u._id !== user?._id);

  // 2. SELECT OPPONENT: Automatically pick the first available user to show in the UI
  useEffect(() => {
    if (availableUsers.length > 0) {
      // Logic: You can pick random or just the first one.
      // Here we pick the first one to keep it simple.
      setRecentOpponent(availableUsers[0]);
    } else {
      setRecentOpponent(null);
    }
  }, [onlineUsers, user]);

  // 3. LISTENERS: Handle Incoming Matches and Acceptance
  useEffect(() => {
    if (!socket) return;

    // A: Someone accepted YOUR challenge
    socket.on("match-accepted", ({ matchId }) => {
      toast.success("Match Accepted! Starting game...");
      router.push(`/play/live/${matchId}`);
    });

    // B: Someone is challenging YOU (Pop up a toast)
    socket.on("incoming-match", ({ fromUser }) => {
      toast.custom(
        (t) => (
          <div className="bg-white p-6 rounded-2xl shadow-2xl border-2 border-pink-500 flex flex-col items-center gap-4">
            <p className="font-bold text-lg text-gray-800">
              👊 {fromUser.name} challenges you!
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  toast.dismiss(t);
                  handleAcceptChallenge(fromUser._id);
                }}
                className="bg-green-500 hover:bg-green-600 text-white px-6 py-2 rounded-full font-bold"
              >
                Accept
              </button>
              <button
                onClick={() => toast.dismiss(t)}
                className="bg-gray-200 text-gray-700 px-6 py-2 rounded-full font-bold"
              >
                Decline
              </button>
            </div>
          </div>
        ),
        { duration: 10000 },
      ); // Show for 10 seconds
    });

    return () => {
      socket.off("match-accepted");
      socket.off("incoming-match");
    };
  }, [socket, router]);

  // 4. ACTION: Send a challenge
  const startLiveMatch = () => {
    if (!recentOpponent) {
      toast.error("No opponents online right now!");
      return;
    }

    setIsMatching(true);
    setCountdown(30); // Reset timer visual

    // Emit to server
    socket.emit("match-request", {
      from: user,
      to: recentOpponent._id,
    });

    toast.info(`Challenging ${recentOpponent.name}... waiting for response.`);
  };

  // 5. ACTION: Accept a challenge (Called from the Toast above)
  const handleAcceptChallenge = (challengerId: string) => {
    // Generate a simple ID for the URL (or use uuid)
    const matchId = `${user._id}-${challengerId}-${Date.now()}`;

    socket.emit("match-accepted", {
      to: challengerId,
      matchId,
    });

    // Redirect self immediately
    router.push(`/play/live/${matchId}`);
  };

  return (
    <main className="relative min-h-screen bg-[rgb(253,242,248)] px-4 py-10 md:py-20 font-sans">
      {/* Coin header */}
      <div className="absolute top-6 right-6 z-50 flex items-center gap-1 bg-white/60 backdrop-blur-sm px-3 py-1 rounded-full border border-pink-100 shadow-sm">
        <span className="text-sm font-bold text-gray-700">1,000</span>
        <span className="text-base" role="img" aria-label="gold coin">
          💰
        </span>
      </div>

      {/* <GuestPopup isOpen={showGuestPopup} /> */}

      {/* Main Title Area */}
      <div className="max-w-4xl mx-auto text-center mb-14">
        <div className="flex justify-center gap-3 mb-6 animate-bounce">
          <span className="text-pink-500 text-3xl">👊</span>
          <span className="text-purple-400 text-3xl">✋</span>
          <span className="text-blue-500 text-3xl">✌️</span>
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold mb-6 bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 bg-clip-text text-transparent leading-tight">
          Rock Paper Scissors <br /> A Fun Dating Experience
        </h1>

        <p className="text-gray-600 text-lg md:text-xl max-w-2xl mx-auto font-semibold">
          Why <span className="text-pink-500 font-bold">swipe</span> when you
          can play? <span className="text-pink-500 font-bold">Defeat</span> her
          in game and <span className="text-pink-500 font-bold">win</span> her
          in life 💖
        </p>
        <StickyNote text="Everything is private" />
      </div>

      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-10 items-center">
        {/* LEFT CARD: My User */}
        <div className="flex justify-center">
          <div className="relative w-full max-w-[300px] aspect-[4/5] rounded-3xl overflow-hidden shadow-xl bg-white hover:scale-105 transition border-4 border-white">
            <Image
              src={user?.photo || "/downloade.png"}
              alt="User"
              sizes="(max-width: 768px) 100vw, 300px"
              fill
              className="object-cover"
              priority
            />
            {user && (
              <div className="absolute bottom-4 left-4 bg-black/40 backdrop-blur-md px-4 py-1 rounded-full text-white text-xs font-bold flex items-center gap-2">
                <ShieldCheck size={14} className="text-blue-300" />
                {user.name} (You)
              </div>
            )}
          </div>
        </div>

        {/* MIDDLE CARD: Action Button */}
        <div className="flex justify-center">
          <div className="relative bg-white p-7 rounded-[42px] shadow-2xl border-8 border-white w-full max-w-[300px] flex flex-col items-center before:absolute before:inset-0 before:rounded-[42px] before:bg-gradient-to-r before:from-pink-500 before:to-blue-500 before:blur-xl before:opacity-30">
            <p className="text-gray-400 text-[10px] font-black uppercase tracking-widest mb-2 z-10">
              {isMatching ? "Requesting..." : "Challenge Now"}
            </p>

            <h2 className="text-xl font-black text-gray-800 mb-6 text-center z-10 leading-tight">
              {isMatching ? "AWAITING\nRESPONSE" : "ROCK\nPAPER\nSCISSORS"}
            </h2>

            <div className="relative h-24 w-full flex justify-center items-center mb-8 z-10">
              {isMatching ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="relative">
                    <Swords
                      size={48}
                      className="text-pink-500 animate-spin-slow"
                    />
                    <div className="absolute inset-0 animate-ping bg-pink-500/20 rounded-full" />
                  </div>
                  <div className="flex items-center gap-1 text-slate-500 font-bold text-sm">
                    <Timer size={14} /> <span>Waiting...</span>
                  </div>
                </div>
              ) : (
                <>
                  <span className="text-5xl absolute -rotate-12 -translate-x-10 animate-pulse">
                    👊
                  </span>
                  <span className="text-6xl absolute z-10 animate-bounce">
                    ✋
                  </span>
                  <span className="text-5xl absolute rotate-12 translate-x-10 animate-pulse">
                    ✌️
                  </span>
                </>
              )}
            </div>

            <button
              onClick={startLiveMatch}
              disabled={isMatching || !recentOpponent}
              className={`w-full py-4 rounded-2xl text-white font-extrabold text-lg transition-all shadow-xl z-10 flex items-center justify-center gap-2 ${
                isMatching || !recentOpponent
                  ? "bg-slate-800 scale-95 opacity-80 cursor-not-allowed"
                  : "bg-gradient-to-r from-pink-500 to-blue-500 hover:scale-105 active:scale-95 shadow-pink-300"
              }`}
            >
              {isMatching ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" /> Waiting...
                </>
              ) : (
                "▶ Match Live"
              )}
            </button>
          </div>
        </div>

        {/* RIGHT CARD: Opponent */}
        <div className="flex justify-center">
          <div className="relative w-full max-w-[300px] aspect-[4/5] rounded-3xl overflow-hidden shadow-xl hover:scale-105 transition border-4 border-white bg-slate-200">
            <Image
              // Fallback image if no opponent found or no photo
              src={recentOpponent?.photo || "/downloadm.png"}
              alt="Opponent"
              sizes="(max-width: 768px) 100vw, 300px"
              fill
              className="object-cover"
              priority
            />

            {/* Online Status Indicator */}
            {recentOpponent ? (
              <div className="absolute top-4 right-4 bg-green-500 h-4 w-4 rounded-full border-2 border-white animate-pulse shadow-[0_0_10px_rgba(34,197,94,0.8)]" />
            ) : (
              <div className="absolute top-4 right-4 bg-gray-400 h-4 w-4 rounded-full border-2 border-white" />
            )}

            <div className="absolute bottom-4 left-4 bg-black/40 backdrop-blur-md px-4 py-1 rounded-full text-white text-xs font-bold">
              {recentOpponent ? recentOpponent.name : "Waiting for users..."}
            </div>

            {recentOpponent && (
              <div className="absolute top-4 left-4 bg-green-500/20 backdrop-blur-md px-3 py-1 rounded-full text-green-700 text-[10px] font-black uppercase tracking-tighter">
                Live
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
