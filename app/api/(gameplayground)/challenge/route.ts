import { dbConnect } from "@/lib/db";
import Challenge from "@/models/challengeSchema";
import User from "@/models/User";
import { NextResponse } from "next/server";
// Pusher server import removed

import Notification from "@/models/Notification";

// 1. GET: Fetching data for Activity Tab or Match Game
export async function GET(req: Request) {
  try {
    await dbConnect(); // Ensure this is cached!

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    const challengeId = searchParams.get("id");
    const status = searchParams.get("status") || "pending";

    // CASE 1: Fetch single challenge (Game Start)
    if (challengeId) {
      const challenge = await Challenge.findById(challengeId)
        .populate("challengerId", "name photo")
        .lean();
      return NextResponse.json(challenge);
    }

    // CASE 2: Fetch by userId (Polling for new challenges)
    if (userId) {
      const query: any = { status: status };

      if (status === "completed") {
        query.$or = [{ challengerId: userId }, { receiverId: userId }];
      } else {
        // Optimized pending query
        const fortyFiveSecondsAgo = new Date(Date.now() - 45 * 1000);
        query.receiverId = userId;
        query.$or = [
          { mode: "recorded" },
          { mode: "live", createdAt: { $gte: fortyFiveSecondsAgo } },
        ];
      }

      const challenges = await Challenge.find(query)
        .populate("challengerId", "name")
        .select("challengerId status mode createdAt") // ⚡️ ONLY select what the list needs
        .sort({ createdAt: -1 })
        .limit(status === "completed" ? 15 : 5) // Lowered limit for speed
        .lean();

      return NextResponse.json(challenges);
    }

    return NextResponse.json({ error: "No ID" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: "Server Error" }, { status: 500 });
  }
}

// 2. POST: Saving the moves when you record a game
export async function POST(req: Request) {
  try {
    await dbConnect();
    const body = await req.json();
    const { challengerId, receiverId, moves } = body;

    console.log("------------------------------------");
    console.log("👉 DEBUG: Sender (Challenger):", challengerId);
    console.log("👉 DEBUG: Target (Receiver):", receiverId);
    console.log("------------------------------------");

    // 1. Create Challenge
    const newChallenge = await Challenge.create({
      challengerId,
      receiverId,
      challengerMoves: moves,
      status: "pending",
      mode: "recorded",
    });

    // 2. Create Notification
    const savedNotification = await Notification.create({
      userId: receiverId,
      senderId: challengerId,
      type: "CHALLENGE",
      challengeId: newChallenge._id,
      seen: false,
    });

    console.log("🔔 NOTIFICATION DETAILS SAVED TO DB:", savedNotification._id);

    // Pusher trigger logic removed from here

    return NextResponse.json(
      { success: true, id: newChallenge._id },
      { status: 201 },
    );
  } catch (error: any) {
    console.error("🔥 Global API Error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// 3. PATCH: Completing the game and wiping moves
export async function PATCH(req: Request) {
  try {
    await dbConnect();
    const body = await req.json();
    const { challengeId, status, winnerId, finalScore } = body;

    const existingChallenge = await Challenge.findById(challengeId);
    if (!existingChallenge) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (existingChallenge.status === "completed") {
      return NextResponse.json({ success: true, message: "Already processed" });
    }

    const updateData: any = {};

    if (status === "accepted") {
      updateData.status = "accepted";
      // Pusher trigger for match-accepted removed
    } else {
      updateData.status = "completed";
      updateData.result = { winnerId, finalScore };
    }

    const updatedChallenge = await Challenge.findByIdAndUpdate(
      challengeId,
      {
        $set: updateData,
        ...(updateData.status === "completed"
          ? { $unset: { challengerMoves: "", receiverMoves: "" } }
          : {}),
      },
      { new: true },
    );

    // Badge Logic
    if (updateData.status === "completed" && winnerId && winnerId !== "DRAW") {
      const isChallengerWinner =
        winnerId.toString() === updatedChallenge.challengerId.toString();
      const loserId = isChallengerWinner
        ? updatedChallenge.receiverId
        : updatedChallenge.challengerId;

      await Promise.all([
        User.findByIdAndUpdate(winnerId, {
          $set: { statusBadge: "Horse" },
          $inc: { cheetahCount: 1 },
        }),
        User.findByIdAndUpdate(loserId, { $set: { statusBadge: "DONKEY" } }),
      ]);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("PATCH Error:", error);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
