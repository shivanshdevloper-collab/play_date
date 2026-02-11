"use client";

import { Toaster } from "sonner";
import { SocketProvider } from "@/context/SocketContext";
import { AuthProvider } from "@/context/AuthContext";
import GlobalNotificationHandler from "@/component/GlobalNotification";
import BottomNav from "./BottomNav";

export default function ClientProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <SocketProvider>
        <Toaster
          position="top-center"
          richColors
          toastOptions={{
            style: { zIndex: 9999 }, // Ensure it's above home page elements
          }}
        />
        <GlobalNotificationHandler />
        {children}
        <BottomNav />
      </SocketProvider>
    </AuthProvider>
  );
}
