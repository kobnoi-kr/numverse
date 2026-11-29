import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ensureGuest, playUrl } from "./lib/api.js";
import { logout, isElevatedAdmin } from "./lib/session.js";
import {
  connectDashboardWs,
  disconnectDashboardWs,
  onDashboardMessage
} from "./lib/ws.js";
import {
  enforceMaintenanceGate,
  applyLiveMaintenance,
  applyMaintenanceCountdown
} from "./lib/maintenance.js";
import { applyBanNotice, restoreBanNotice, clearBanNotice } from "./lib/ban.js";
import { showRoomInviteBanner } from "./lib/invites.js";
import {
  loadAnnouncementToasts,
  onLiveAnnouncement,
  startAnnouncementPoll,
  stopAnnouncementPoll
} from "./lib/toasts.js";

import OverviewView from "./views/OverviewView.jsx";
import LibraryView from "./views/LibraryView.jsx";
import RoomsView from "./views/RoomsView.jsx";
import RankingView from "./views/RankingView.jsx";
import LevelView from "./views/LevelView.jsx";
import FriendsView from "./views/FriendsView.jsx";
import ProfileView from "./views/ProfileView.jsx";
import DecorateView from "./views/DecorateView.jsx";
import ShopView from "./views/ShopView.jsx";
import InventoryView from "./views/InventoryView.jsx";
import PtsHistoryView from "./views/PtsHistoryView.jsx";

import CreateRoomModal from "./components/CreateRoomModal.jsx";
import ContactModal from "./components/ContactModal.jsx";
import NotificationsPanel, {
  refreshNotifications,
  onNotificationPush,
  useNotificationsUnread
} from "./components/NotificationsPanel.jsx";
import ChatPanel, {
  onChatDmPush,
  refreshChatUnread,
  useChatUnread,
  canUseChat
} from "./components/ChatPanel.jsx";

const TITLES = {
  overview: "Overview",
  library: "Game Library",
  rooms: "My Rooms",
  ranking: "Ranking",
  level: "Level",
  friends: "Friends",
  decorate: "ตกแต่งโปรไฟล์",
  shop: "Shop",
  inventory: "กระเป๋า",
  "pts-history": "ประวัติ pts",
  profile: "Profile & Settings"
};

const VIEWS = new Set(Object.keys(TITLES));

const ROLE_RANK = ["super_admin", "admin", "moderator", "player"];
const ROLE_LABEL = {
  super_admin: "SUPER ADMIN",
  admin: "ADMIN",
  moderator: "MODERATOR",
  player: "PLAYER"
};

function primaryRole(user) {
  const roles = (user && user.roles) || [];
  if (!roles.length) return user && user.accountType === "guest" ? "guest" : "player";
  for (const name of ROLE_RANK) {
    if (roles.includes(name)) return name;
  }
  return roles[0];
}

function roleLabel(user) {
  const role = primaryRole(user);
  return ROLE_LABEL[role] || String(role || "PLAYER").replace(/_/g, " ").toUpperCase();
}

function readHashView() {
  const raw = (location.hash || "#overview").replace(/^#/, "") || "overview";
  return VIEWS.has(raw) ? raw : "overview";
}

function normalizeMode(mode) {
  return mode === "wheel" ||
    mode === "snake" ||
    mode === "secret" ||
    mode === "imposter" ||
    mode === "cardmemory" ||
    mode === "werewolf"
    ? mode
    : "";
}

function lastPlayedKey(userId) {
  return userId ? "nv-last-played:" + userId : "";
}

function writeLastPlayedLocal(userId, mode) {
  const key = lastPlayedKey(userId);
  if (!key) return;
  try {
    if (mode) localStorage.setItem(key, mode);
    else localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function readLastPlayedLocal(userId) {
  const key = lastPlayedKey(userId);
  if (!key) return "";
  try {
    return normalizeMode(localStorage.getItem(key) || "");
  } catch {
    return "";
  }
}

export default function App({ onReady }) {
  const [user, setUser] = useState(null);
  const [view, setView] = useState(readHashView);
  const [booted, setBooted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [lastPlayedMode, setLastPlayedMode] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const [guestBanner, setGuestBanner] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [createCat, setCreateCat] = useState("secret");
  const [createLock, setCreateLock] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [viewTick, setViewTick] = useState(0);

  const notifUnread = useNotificationsUnread();
  const chatUnread = useChatUnread();
  const admin = isElevatedAdmin(user);
  const showChat = canUseChat(user);

  const displayName = (user && (user.displayName || user.username)) || "Player";
  const pageTitle = TITLES[view] || "NUMVERSE";

  const navigate = useCallback((next) => {
    const v = VIEWS.has(next) ? next : "overview";
    setView(v);
    location.hash = v === "overview" ? "" : "#" + v;
    setNavOpen(false);
  }, []);

  const openCreate = useCallback((opts = {}) => {
    setCreateCat(opts.cat || "secret");
    setCreateLock(!!opts.lockCat);
    setCreateOpen(true);
  }, []);

  const onSaved = useCallback((nextUser) => {
    if (!nextUser) return;
    setUser((prev) => Object.assign({}, prev || {}, nextUser));
  }, []);

  const bumpView = useCallback(() => setViewTick((n) => n + 1), []);

  // Boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let nextUser = null;
      try {
        const data = await ensureGuest();
        nextUser = data.user || data;
        clearBanNotice();
        if (nextUser && nextUser.id) localStorage.setItem("dpn-token", nextUser.id);
        if (nextUser && (nextUser.displayName || nextUser.username)) {
          localStorage.setItem("dpn-name", nextUser.displayName || nextUser.username);
        }
        try {
          window.__nvUserId = nextUser && nextUser.id ? nextUser.id : "";
        } catch {
          /* ignore */
        }
        if (!cancelled) setUser(nextUser);
      } catch {
        restoreBanNotice();
        if (!cancelled) setUser(null);
      }

      try {
        const kicked = sessionStorage.getItem("nv-maint-msg");
        if (kicked != null) {
          sessionStorage.removeItem("nv-maint-msg");
          if (!isElevatedAdmin(nextUser)) {
            applyLiveMaintenance(kicked || "ระบบปิดปรับปรุงชั่วคราว กรุณากลับมาใหม่ภายหลัง");
            if (!cancelled) {
              setBlocked(true);
              setBooted(true);
              onReady && onReady();
            }
            return;
          }
        }
      } catch {
        /* ignore */
      }

      const [summary, gate, active] = await Promise.all([
        api("/api/v1/dashboard/summary", { method: "GET" }).catch(() => ({
          res: { ok: false },
          data: null
        })),
        enforceMaintenanceGate({ hardBlock: true }),
        api("/api/v1/rooms/active", { method: "GET" }).catch(() => ({
          res: { ok: false },
          data: null
        }))
      ]);

      if (cancelled) return;

      if (summary && summary.data) {
        setSummaryData(summary.data);
        const registered = !!(nextUser && nextUser.accountType === "registered" && nextUser.id);
        const fromServer = normalizeMode(summary.data.lastGame && summary.data.lastGame.gameMode);
        if (registered) {
          setLastPlayedMode(fromServer || "");
          writeLastPlayedLocal(nextUser.id, fromServer || "");
        } else {
          setLastPlayedMode("");
        }
        if (summary.data.user && summary.data.user.roles) {
          setUser((prev) =>
            Object.assign({}, prev || nextUser || {}, { roles: summary.data.user.roles })
          );
        }
      } else if (nextUser && nextUser.id) {
        setLastPlayedMode(readLastPlayedLocal(nextUser.id));
      }

      if (gate && gate.blocked) {
        setBlocked(true);
        setBooted(true);
        onReady && onReady();
        return;
      }

      const seat = active && active.data && active.data.active;
      if (seat && seat.code && seat.phase !== "over") {
        location.replace(
          playUrl({ code: seat.code, name: localStorage.getItem("dpn-name") || "" })
        );
        return;
      }

      connectDashboardWs();
      loadAnnouncementToasts().catch(() => {});
      startAnnouncementPoll(25000);
      refreshChatUnread().catch(() => {});
      refreshNotifications().catch(() => {});

      const q = new URLSearchParams(location.search);
      if (q.get("create") === "1" || q.get("cat")) {
        setCreateCat(q.get("cat") || "secret");
        setCreateLock(!!q.get("cat"));
        setCreateOpen(true);
      }

      setView(readHashView());
      setBooted(true);
      onReady && onReady();
    })();

    return () => {
      cancelled = true;
      disconnectDashboardWs();
      stopAnnouncementPoll();
    };
  }, [onReady]);

  // Hash routing
  useEffect(() => {
    const onHash = () => {
      const next = readHashView();
      setView((cur) => (cur === next ? cur : next));
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    document.title = pageTitle + " — NUMVERSE";
  }, [pageTitle]);

  // Body scroll lock for mobile nav
  useEffect(() => {
    if (!navOpen) {
      document.body.classList.remove("nav-open");
      document.body.style.top = "";
      return;
    }
    const scrollY = window.scrollY || 0;
    document.body.classList.add("nav-open");
    document.body.style.top = `-${scrollY}px`;
    return () => {
      document.body.classList.remove("nav-open");
      document.body.style.top = "";
      window.scrollTo(0, scrollY);
    };
  }, [navOpen]);

  // WS fan-out
  useEffect(() => {
    if (!booted || blocked) return undefined;
    return onDashboardMessage((msg) => {
      if (msg.t === "lobby" && view === "rooms") bumpView();
      if (msg.t === "chat:dm") {
        onChatDmPush(msg);
        return;
      }
      if (msg.t === "notification:new") {
        onNotificationPush(msg);
        refreshNotifications();
      }
      if (msg.t === "announcement:new") {
        onLiveAnnouncement(msg.announcement);
        refreshNotifications();
      }
      if (msg.t === "roomInvite") showRoomInviteBanner(msg);
      if (msg.t === "banned") {
        disconnectDashboardWs();
        applyBanNotice(msg);
        return;
      }
      if (msg.t === "unbanned") clearBanNotice();
      if (msg.t === "maintenance:countdown") {
        applyMaintenanceCountdown(msg, { bypass: isElevatedAdmin(user) });
      }
      if (msg.t === "maintenance" && msg.enabled !== false) {
        applyLiveMaintenance(msg.message, { bypass: isElevatedAdmin(user) });
      }
      if (msg.t === "dashboard:update" && view === "overview") bumpView();
      if ((msg.t === "friend:update" || msg.t === "presence") && view === "friends") bumpView();
    });
  }, [booted, blocked, view, user, bumpView]);

  const viewCtx = useMemo(
    () => ({
      user,
      openCreate,
      openRooms: () => navigate("rooms"),
      lastPlayedMode,
      summaryData: view === "overview" ? summaryData : null,
      onSaved
    }),
    [user, openCreate, navigate, lastPlayedMode, summaryData, view, onSaved]
  );

  // Consume one-shot summary after first overview paint
  useEffect(() => {
    if (view === "overview" && summaryData) {
      const t = setTimeout(() => setSummaryData(null), 0);
      return () => clearTimeout(t);
    }
  }, [view, summaryData]);

  const showGuestBanner =
    guestBanner &&
    user &&
    user.accountType === "guest" &&
    sessionStorage.getItem("nv-guest-banner") !== "1";

  function renderView() {
    const key = view + ":" + viewTick;
    switch (view) {
      case "library":
        return <LibraryView key={key} {...viewCtx} />;
      case "rooms":
        return <RoomsView key={key} {...viewCtx} />;
      case "ranking":
        return <RankingView key={key} {...viewCtx} />;
      case "level":
        return <LevelView key={key} {...viewCtx} />;
      case "friends":
        return <FriendsView key={key} {...viewCtx} />;
      case "decorate":
        return <DecorateView key={key} {...viewCtx} />;
      case "shop":
        return <ShopView key={key} {...viewCtx} />;
      case "inventory":
        return <InventoryView key={key} {...viewCtx} />;
      case "pts-history":
        return <PtsHistoryView key={key} {...viewCtx} />;
      case "profile":
        return <ProfileView key={key} {...viewCtx} />;
      case "overview":
      default:
        return <OverviewView key={key} {...viewCtx} />;
    }
  }

  if (!booted) {
    return null;
  }

  if (blocked) {
    return null;
  }

  return (
    <>
      <div className="app" id="app">
        <aside className={"sidebar" + (navOpen ? " open" : "")} id="sidebar">
          <div className="sidebar-brand">
            <a href="/" className="brand-link brand-link-logo">
              <img
                className="brand-wordmark"
                src="/images/numverse.png"
                alt="NUMVERSE"
                width="180"
                height="68"
              />
            </a>
            <span className={"role-badge" + (admin ? " admin" : "")}>{roleLabel(user)}</span>
          </div>
          <nav className="nav" id="sideNav">
            <div className="nav-section">MAIN MENU</div>
            <NavBtn view="overview" current={view} onNavigate={navigate} icon="fi-rr-apps" label="Overview" />
            <NavBtn view="library" current={view} onNavigate={navigate} icon="fi-rr-gamepad" label="Game Library" />
            <NavBtn view="rooms" current={view} onNavigate={navigate} icon="fi-rr-door-open" label="My Rooms" />
            <NavBtn view="ranking" current={view} onNavigate={navigate} icon="fi-rr-trophy" label="Ranking" />
            <NavBtn view="level" current={view} onNavigate={navigate} icon="fi-rr-badge" label="Level" />
            <NavBtn view="friends" current={view} onNavigate={navigate} icon="fi-rr-users" label="Friends" />
            <div className="nav-section">COSMETICS</div>
            <NavBtn view="decorate" current={view} onNavigate={navigate} icon="fi-rr-palette" label="ตกแต่ง" />
            <NavBtn view="shop" current={view} onNavigate={navigate} icon="fi-rr-shopping-bag" label="Shop" />
            <NavBtn view="inventory" current={view} onNavigate={navigate} icon="fi-rr-box" label="กระเป๋า" />
            <NavBtn view="pts-history" current={view} onNavigate={navigate} icon="fi-rr-time-past" label="ประวัติ pts" />
            <div className="nav-section">ACCOUNT</div>
            <NavBtn view="profile" current={view} onNavigate={navigate} icon="fi-rr-settings" label="Profile & Settings" />
            {admin ? (
              <a className="admin-nav" href="/admin">
                <i className="fi fi-rr-shield-check ico" aria-hidden="true" /> Admin Dashboard
              </a>
            ) : null}
          </nav>
          <div className="sidebar-foot">
            <p className="sidebar-legal sidebar-legal-line">
              <a href="/terms">ข้อกำหนด</a>
              <span className="sep">·</span>
              <a href="/faq">FAQ</a>
              <span className="sep">·</span>
              <button type="button" className="linkish" onClick={() => setContactOpen(true)}>
                ติดต่อแอดมิน
              </button>
            </p>
            <div className="sidebar-user">
              {user && user.avatarUrl ? (
                <img
                  id="sideAvatar"
                  src={user.avatarUrl}
                  alt=""
                  width="40"
                  height="40"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div id="sideAvatar" className="avatar-fallback">
                  {displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="meta">
                <div className="name">{displayName}</div>
                <div className="status">
                  {roleLabel(user)}
                  {user ? ` · ${Number(user.shopPts) || 0} pts` : ""}
                </div>
              </div>
              <button
                type="button"
                className="logout"
                title="Logout"
                aria-label="Logout"
                onClick={() => logout()}
              >
                <img src="/images/power-off.png" alt="" width="18" height="18" decoding="async" />
              </button>
            </div>
          </div>
        </aside>

        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-toggle"
            aria-label="Menu"
            onClick={() => setNavOpen((v) => !v)}
          >
            <i className="fi fi-rr-menu-burger" aria-hidden="true" />
          </button>
          <h1>{pageTitle}</h1>
          <a className="btn ghost sm home-link" href="/">
            หน้าแรก
          </a>
          {showChat ? (
            <button
              type="button"
              className="icon-btn"
              id="chatBtn"
              aria-label="Chat"
              onClick={() => {
                setNotifOpen(false);
                setChatOpen((v) => !v);
              }}
            >
              <i className="fi fi-rr-comment" aria-hidden="true" />
              <span className={"badge-dot" + (chatUnread > 0 ? "" : " hidden")} />
            </button>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            id="notifBtn"
            aria-label="Notifications"
            onClick={() => {
              setChatOpen(false);
              setNotifOpen((v) => !v);
            }}
          >
            <i className="fi fi-rr-bell" aria-hidden="true" />
            <span className={"badge-dot" + (notifUnread > 0 ? "" : " hidden")} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Account"
            onClick={() => navigate("profile")}
          >
            <i className="fi fi-rr-circle-user" aria-hidden="true" />
          </button>
        </header>

        <main className="main">
          {showGuestBanner ? (
            <div className="guest-banner">
              <div className="grow">กำลังเล่นแบบ Guest — ผูกบัญชีเพื่อเก็บความคืบหน้า</div>
              <a className="btn sm" href="#profile" onClick={() => navigate("profile")}>
                ผูกบัญชี
              </a>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  sessionStorage.setItem("nv-guest-banner", "1");
                  setGuestBanner(false);
                }}
              >
                ดำเนินการต่อ
              </button>
            </div>
          ) : null}
          <div id="viewRoot">{renderView()}</div>
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        <NavBtn view="overview" current={view} onNavigate={navigate} icon="fi-rr-apps" label="Overview" bottom />
        <NavBtn view="library" current={view} onNavigate={navigate} icon="fi-rr-gamepad" label="Games" bottom />
        <NavBtn view="rooms" current={view} onNavigate={navigate} icon="fi-rr-door-open" label="Rooms" bottom />
        <NavBtn view="ranking" current={view} onNavigate={navigate} icon="fi-rr-trophy" label="Rank" bottom />
        <NavBtn view="friends" current={view} onNavigate={navigate} icon="fi-rr-users" label="Friends" bottom />
        <NavBtn view="inventory" current={view} onNavigate={navigate} icon="fi-rr-box" label="กระเป๋า" bottom />
        <NavBtn view="profile" current={view} onNavigate={navigate} icon="fi-rr-circle-user" label="Me" bottom />
      </nav>

      <div
        className={"backdrop" + (navOpen ? "" : " hidden")}
        onClick={() => setNavOpen(false)}
      />

      <NotificationsPanel
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        user={user}
      />
      <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} user={user} />
      <CreateRoomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        user={user}
        initialCat={createCat}
        lockCat={createLock}
      />
      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} user={user} />
    </>
  );
}

function NavBtn({ view, current, onNavigate, icon, label, bottom }) {
  return (
    <button
      type="button"
      data-view={view}
      className={current === view ? "active" : ""}
      onClick={() => onNavigate(view)}
    >
      <i className={"fi " + icon + (bottom ? "" : " ico")} aria-hidden="true" />
      {bottom ? <span>{label}</span> : label}
    </button>
  );
}
