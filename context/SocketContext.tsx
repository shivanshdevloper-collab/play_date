"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { socket } from "./socket.js";
import { useAuth } from "./AuthContext";

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);

  // STATE for call

  // 1. SETUP PEER CONNECTION (Helper Function)
  // This creates the WebRTC engine

  //Online users
  useEffect(() => {
    socket.on("online-users", (users) => {
      setOnlineUsers(users);
    });
    return () => {
      socket.off("online-users");
    };
  }, []);

  useEffect(() => {
    if (user && isConnected) {
      socket.emit("register", user);
    }
  }, [user, isConnected]);

  // 1. Handle Connection Status
  useEffect(() => {
    if (socket.connected) {
      onConnect();
    }

    function onConnect() {
      setIsConnected(true);
    }
    function onDisconnect() {
      setIsConnected(false);
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  return (
    <SocketContext.Provider value={{ onlineUsers, socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);

 // If context is null, it means we forgot to wrap the app in the Provider
  if (!context) {
    throw new Error("useSocket must be used within a SocketProvider");
  }
  return context;
};
