import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import Home from "@/components/Home";
import Blog from "@/components/pages/Blog";
import LobbyList from "@/components/pages/Lobby";
import Room from "@/components/pages/Lobby/Room";
import NotFound from "@/components/pages/NotFound";
import LobbyNotificationsProvider from "@/components/Lobby/LobbyNotificationsProvider";
import { AuthProvider } from "./components/AuthContext.tsx";
import { CursorProvider } from "./components/CursorContext.tsx";
import { BrowserRouter, Route, Routes } from "react-router-dom";

// Makes the site installable as an app (see public/sw.js; it caches nothing).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <LobbyNotificationsProvider>
        <BrowserRouter>
          <CursorProvider>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/blog/" element={<Blog />} />
              <Route path="/lobby/" element={<LobbyList />} />
              <Route path="/lobby/:name" element={<Room />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </CursorProvider>
        </BrowserRouter>
      </LobbyNotificationsProvider>
    </AuthProvider>
  </StrictMode>,
);
