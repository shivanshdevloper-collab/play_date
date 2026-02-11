import { createServer } from "http";
import next from "next";
import { Server } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = 3000;

const app = next({ dev, hostname, port });
const handler = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer(handler);

  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  // Map<UserId, { socketId, userData }>
  const onlineUsers = new Map();

  const emitOnlineUsers = () => {
    const usersList = Array.from(onlineUsers.values()).map((u) => u.userData);
    io.emit("online-users", usersList);
  };

  io.on("connection", (socket) => {
    console.log("we are listening", socket.id);

    socket.on("register", (userData) => {
      onlineUsers.set(userData._id, {
        socketId: socket.id,
        userData,
      });
      emitOnlineUsers();
    });

    // ---------------- CALL LOGIC ----------------

    socket.on("call-user", ({ to, fromUser, offer }) => {
      const receiver = onlineUsers.get(to);
      if (receiver) {
        io.to(receiver.socketId).emit("incoming-call", {
          fromUserId: fromUser._id,
          fromName: fromUser.name,
          offer,
        });
      }
    });

    socket.on("call-accepted", ({ to, answer }) => {
      const receiver = onlineUsers.get(to);
      if (receiver) {
        io.to(receiver.socketId).emit("call-accepted", { answer });
      }
    });

    socket.on("ice-candidate", ({ to, candidate }) => {
      const receiver = onlineUsers.get(to);
      if (receiver) {
        io.to(receiver.socketId).emit("ice-candidate", { candidate });
      }
    });

    // ---------------- MATCH / NOTIFICATION ----------------

    socket.on("match-request", ({ from, to }) => {
      const receiver = onlineUsers.get(to);
      if (receiver) {
        io.to(receiver.socketId).emit("incoming-match", {
          fromUser: from,
          type: "live-challenge",
        });
      }
    });

    socket.on("send-notification", ({ to, type, senderName, data }) => {
      const receiver = onlineUsers.get(to);
      if (receiver) {
        io.to(receiver.socketId).emit("receive-notification", {
          type,
          senderName,
          data,
        });
      }
    });

    socket.on("match-accepted", ({ to, matchId }) => {
      const receiver = onlineUsers.get(to);
      if (receiver) {
        io.to(receiver.socketId).emit("match-accepted", { matchId });
      }
    });

    // ---------------- MATCH ROOM ----------------

    socket.on("join-match", ({ matchId, userId }) => {
      socket.join(matchId);
      console.log(`User ${userId} joined match room ${matchId}`);
    });

    socket.on("player-move", ({ matchId, move, senderId }) => {
      socket.to(matchId).emit("opponent-move", { move, senderId });
    });

    socket.on("sync-round", ({ matchId, round, roundEndTime, senderId }) => {
      socket.to(matchId).emit("sync-round", {
        round,
        roundEndTime,
        senderId,
      });
    });

    socket.on("player-left", ({ matchId, userId }) => {
      socket.to(matchId).emit("player-left", { userId });
    });

    // ---------------- DISCONNECT ----------------

    socket.on("disconnect", () => {
      for (const [key, value] of onlineUsers.entries()) {
        if (value.socketId === socket.id) {
          onlineUsers.delete(key);
          break;
        }
      }
      emitOnlineUsers();
    });
  });

  httpServer
    .once("error", (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(`> Ready on http://${hostname}:${port}`);
    });
});
