"use client";
import { useEffect, useRef, useState } from "react";
import { useSocket } from "@/context/SocketContext";

interface VoiceProps {
  matchId: string;
  receiverId: string;
  userId: string;
}

export default function VoiceHandler({ receiverId, userId }: VoiceProps) {
  const { socket } = useSocket();
  const [onCall, setOnCall] = useState(false);
  const [isCalling, setIsCalling] = useState(false);

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  // 🕒 Queue for candidates that arrive too early
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);

  // 🛠️ Improve Audio Quality by Hacking the SDP
  const boostAudioBitrate = (sdp: string) => {
    // This tells Opus to use 64kbps (much higher than default)
    return sdp.replace(
      "useinbandfec=1",
      "useinbandfec=1;maxaveragebitrate=64000",
    );
  };

  const createPeer = (targetId: string, stream: MediaStream) => {
    console.log("🏗️ [Voice] Initializing High-Quality Peer Connection...");
    const peer = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });

    peer.onicecandidate = (e) => {
      if (e.candidate) {
        socket?.emit("ice-candidate", { to: targetId, candidate: e.candidate });
      }
    };

    peer.ontrack = (e) => {
      console.log("🔊 [Voice] Receiving High-Def Audio!");
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = e.streams[0];
        // Ensure volume is up and auto-play is ready
        remoteAudioRef.current.volume = 1.0;
      }
    };

    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peerRef.current = peer;
    return peer;
  };

  const startCall = async () => {
    if (isCalling || onCall) return;
    setIsCalling(true);
    try {
      // 🎤 Step 1: Request Studio-quality constraints
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      localStreamRef.current = stream;

      const peer = createPeer(receiverId, stream);
      let offer = await peer.createOffer();

      // 🚀 Step 2: Apply the bitrate boost
      offer = new RTCSessionDescription({
        type: offer.type,
        sdp: boostAudioBitrate(offer.sdp!),
      });

      await peer.setLocalDescription(offer);

      socket?.emit("call-user", {
        to: receiverId,
        fromUser: { _id: userId, name: "Player" },
        offer: offer,
      });
    } catch (err) {
      console.error("❌ [Voice] Mic Access Error:", err);
      setIsCalling(false);
    }
  };

  useEffect(() => {
    if (!socket) return;

    socket.on("incoming-call", async ({ fromUserId, offer }) => {
      console.log("📥 [Voice] Incoming HD Call...");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      localStreamRef.current = stream;

      const peer = createPeer(fromUserId, stream);
      await peer.setRemoteDescription(new RTCSessionDescription(offer));

      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);

      // Process any candidates that arrived while we were setting up
      iceCandidatesQueue.current.forEach((cand) =>
        peer.addIceCandidate(new RTCIceCandidate(cand)),
      );
      iceCandidatesQueue.current = [];

      socket.emit("call-accepted", { to: fromUserId, answer });
      setOnCall(true);
    });

    socket.on("call-accepted", async ({ answer }) => {
      if (peerRef.current) {
        await peerRef.current.setRemoteDescription(
          new RTCSessionDescription(answer),
        );
        setOnCall(true);
        setIsCalling(false);

        // Process queued candidates
        iceCandidatesQueue.current.forEach((cand) =>
          peerRef.current?.addIceCandidate(new RTCIceCandidate(cand)),
        );
        iceCandidatesQueue.current = [];
      }
    });

    socket.on("ice-candidate", async ({ candidate }) => {
      if (peerRef.current && peerRef.current.remoteDescription) {
        await peerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        // 🗳️ Queue the candidate because the "connection room" isn't ready yet
        iceCandidatesQueue.current.push(candidate);
      }
    });

    return () => {
      socket.off("incoming-call");
      socket.off("call-accepted");
      socket.off("ice-candidate");
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      peerRef.current?.close();
    };
  }, [socket, receiverId, userId]);

  return (
    <div className="fixed bottom-32 right-6 z-50">
      <audio ref={remoteAudioRef} autoPlay playsInline />
      {!onCall && !isCalling && (
        <button
          onClick={startCall}
          className="bg-emerald-600 hover:bg-emerald-500 text-white p-3 rounded-full shadow-2xl transition-all hover:scale-110 active:scale-90"
        >
          🎤 Join Voice
        </button>
      )}
      {isCalling && (
        <div className="bg-black/50 backdrop-blur-md px-4 py-2 rounded-full text-yellow-500 animate-pulse text-[10px] font-bold uppercase tracking-widest border border-yellow-500/30">
          Connecting...
        </div>
      )}
      {onCall && (
        <div className="bg-emerald-500/10 backdrop-blur-md px-4 py-2 rounded-full text-emerald-500 text-[10px] font-bold uppercase tracking-widest border border-emerald-500/30 flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          Voice Live
        </div>
      )}
    </div>
  );
}
