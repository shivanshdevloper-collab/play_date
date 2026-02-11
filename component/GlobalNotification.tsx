"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Swords, Heart } from "lucide-react";

export default function GlobalNotificationHandler() {
  const { user } = useAuth();
  const { socket, isConnected } = useSocket();
  const router = useRouter();

  const shownChallenges = useRef<Set<string>>(new Set());
  const hasCheckedOffline = useRef(false);

  // ------------------------------------------------------------
  // 1. UI RENDERER (The Toast Logic)
  // ------------------------------------------------------------
  const showNotificationToast = async (
    data: any,
    source: "SOCKET" | "DATABASE",
  ) => {
    const uniqueId =
      data.challengeId || data.notificationId || Date.now().toString();

    if (shownChallenges.current.has(String(uniqueId))) return;
    shownChallenges.current.add(String(uniqueId));

    const isLiveMatch = data.type === "live-challenge" || source === "SOCKET";

    toast.custom(
      (t) => (
        <div
          onClick={async () => {
            toast.dismiss(t);
            console.log("👆 Notification Clicked. Type:", data.type);

            // Handle Live Match Redirection Handshake
            if (data.type === "live-challenge") {
              const challengerId = data.senderId;
              const matchId = `live-${challengerId}-${Date.now()}`;

              console.log(
                "🤝 [ACCEPT] Generating Match ID and notifying challenger:",
                matchId,
              );

              if (socket) {
                socket.emit("match-accepted", {
                  to: challengerId,
                  matchId: matchId,
                });
              }
              // Redirect Acceptor immediately
              router.push(`/play/live/${matchId}`);
              return;
            }

            // Fallback for standard challenges/likes
            router.push("/profile");
          }}
          className={`p-4 rounded-[24px] shadow-2xl flex items-center gap-4 w-full max-w-sm border cursor-pointer hover:scale-[1.02] transition-all bg-slate-900 ${
            data.type === "like" ? "border-pink-500" : "border-orange-500"
          }`}
        >
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white ${
              data.type === "like"
                ? "bg-gradient-to-br from-pink-500 to-rose-600"
                : "bg-gradient-to-br from-orange-400 to-pink-600"
            }`}
          >
            {data.type === "like" ? (
              <Heart size={24} fill="white" />
            ) : (
              <Swords size={24} />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h3
              className={`text-[10px] font-black uppercase tracking-widest mb-0.5 ${
                data.type === "like" ? "text-pink-400" : "text-orange-400"
              }`}
            >
              {isLiveMatch ? "LIVE CHALLENGE" : "NEW ACTIVITY"}
            </h3>
            <p className="text-sm font-bold text-white">
              <span className="text-pink-400">{data.senderName}</span>
              {data.type === "like"
                ? " liked your profile!"
                : " wants to play LIVE!"}
            </p>
          </div>
        </div>
      ),
      { duration: 10000 },
    );
  };

  // ------------------------------------------------------------
  // 2. SOCKET LISTENERS (Live Events)
  // ------------------------------------------------------------
  useEffect(() => {
    if (!socket || !isConnected || !user?._id) return;

    // A. Someone is challenging ME
    const handleIncomingMatch = (data: any) => {
      console.log("⚔️ [SOCKET] Incoming Live Match Request:", data);
      showNotificationToast(
        {
          senderName: data.fromUser.name,
          senderId: data.fromUser._id,
          type: "live-challenge",
        },
        "SOCKET",
      );
    };

    // B. Someone ACCEPTED my challenge (I am the challenger)
    const handleMatchAccepted = ({ matchId }: { matchId: string }) => {
      console.log("✅ [SOCKET] Match Accepted! Redirecting to room:", matchId);
      toast.success("Challenge Accepted! Joining...");
      router.push(`/play/live/${matchId}`);
    };

    // C. Generic Notifications
    const handleGenericNotification = (data: any) => {
      console.log("🔔 [SOCKET] Generic Notification:", data);
      // Logic for likes/views can go here, currently handles like UI
      showNotificationToast(
        {
          senderName: data.senderName,
          type: data.type,
          challengeId: Date.now(),
        },
        "SOCKET",
      );
    };

    socket.on("incoming-match", handleIncomingMatch);
    socket.on("match-accepted", handleMatchAccepted);
    socket.on("receive-notification", handleGenericNotification);

    return () => {
      socket.off("incoming-match", handleIncomingMatch);
      socket.off("match-accepted", handleMatchAccepted);
      socket.off("receive-notification", handleGenericNotification);
    };
  }, [socket, isConnected, user?._id, router]);

  // ------------------------------------------------------------
  // 3. OFFLINE CHECKER (Database)
  // ------------------------------------------------------------
  useEffect(() => {
    if (!user?._id || hasCheckedOffline.current) return;

    const checkOfflineNotifications = async () => {
      hasCheckedOffline.current = true;
      console.log("🔍 [INIT] Checking database for missed activity...");

      try {
        const res = await fetch(
          `/api/notifications?userId=${user._id}&t=${Date.now()}`,
        );
        if (!res.ok) return;
        const data = await res.json();

        // Standard challenges (Non-live)
        if (data.challenges?.length) {
          data.challenges.forEach((n: any) => {
            showNotificationToast(
              {
                senderName: n.senderId?.name || "Player",
                challengeId: n.challengeId?._id || n.challengeId,
                notificationId: n._id,
                type: "game",
              },
              "DATABASE",
            );
          });
        }

        // Likes
        if (data.likes?.length) {
          showNotificationToast(
            {
              senderName: data.likes[0].senderId?.name || "Someone",
              type: "like",
              notificationId: data.likes[0]._id,
            },
            "DATABASE",
          );
        }
      } catch (err) {
        console.error("Offline fetch error:", err);
      }
    };

    checkOfflineNotifications();
  }, [user?._id]);

  return null;
}
