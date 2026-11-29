// React port of public/js/dashboard/chat.js (friend DMs).
//
// Module-level exports for App WS wiring:
//   - onChatDmPush(msg)      call on WS `chat:dm`
//   - refreshChatUnread()    call at boot / after friend changes
//   - useChatUnread()        hook for the topbar dot (#chatDot)
//   - canUseChat(user)       registered accounts only (hide #chatBtn otherwise)
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api } from "../lib/api.js";
import { playSfx } from "../lib/sfx.js";

const DM_SOUND = "/audio/snapchat-message.mp3";
const CHAT_EMOJIS = [
  "😀","😁","😂","🤣","😊","😍","😘","😎",
  "🤩","😇","🙂","😉","😭","😤","😡","🤔",
  "😴","🤒","🤢","😈","👻","💀","🔥","✨",
  "💥","❤️","🧡","💛","💚","💙","💜","🖤",
  "👍","👎","👏","🙌","🤝","✌️","🤞","💪",
  "🎮","🎲","🐍","🪜","🏆","🥇","🎯","⚡",
  "🍀","🎉","🎊","💯","✅","❌","⭐","🌟"
];

export function canUseChat(user) {
  return !!(user && user.accountType === "registered");
}

/* ---------------------------------------------------------- unread store */

let unreadCount = 0;
const unreadListeners = new Set();

function setUnread(n) {
  const next = Math.max(0, Number(n) || 0);
  if (next === unreadCount) return;
  unreadCount = next;
  for (const fn of unreadListeners) fn();
}
function subscribeUnread(fn) {
  unreadListeners.add(fn);
  return () => unreadListeners.delete(fn);
}
function getUnread() {
  return unreadCount;
}

/** Hook: number of unread DMs (use `> 0` for the dot). */
export function useChatUnread() {
  return useSyncExternalStore(subscribeUnread, getUnread, getUnread);
}

export async function refreshChatUnread() {
  const { res, data } = await api("/api/v1/chat/unread", { method: "GET" });
  if (!res.ok) {
    setUnread(0);
    return 0;
  }
  setUnread(data.unread || 0);
  return data.unread || 0;
}

/* ----------------------------------------------------- panel <-> push bridge */

// ChatPanel registers itself here so onChatDmPush (called from App's WS handler,
// outside React) can see the same state vanilla chat.js kept in module variables.
let bridge = null;

/** Live WS (`chat:dm`). msg = { message: { senderId, ... } } */
export function onChatDmPush(msg) {
  const senderId = msg && msg.message && msg.message.senderId;
  const b = bridge;
  const mutedLocal = !!b && b.isMuted(senderId);
  if (mutedLocal) {
    // Muted peers: no sound / unread bump from push
    if (b.isOpen() && b.activePeer() && senderId === b.activePeer()) b.openThread(b.activePeer());
    return;
  }
  playSfx(DM_SOUND, 0.5);
  const open = !!b && b.isOpen();
  if (open && b.activePeer() && senderId === b.activePeer()) {
    b.openThread(b.activePeer());
  } else if (open && !b.activePeer()) {
    b.loadConversations();
  } else {
    refreshChatUnread();
  }
}

/* -------------------------------------------------------------- helpers */

function clipChatBody(s) {
  return Array.from(String(s || "").trim().replace(/\s+/g, " ")).slice(0, 280).join("");
}

function looksLikeEmojiOnly(s) {
  const t = String(s || "").trim();
  if (!t) return false;
  return Array.from(t).length <= 8 && /[\p{Extended_Pictographic}\uFE0F\u200D]/u.test(t);
}

function when(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    if (diff < 60_000) return "เมื่อสักครู่";
    if (diff < 3_600_000) return Math.floor(diff / 60_000) + " นาทีที่แล้ว";
    return d.toLocaleString("th-TH", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function Avatar({ user }) {
  const name = (user && (user.displayName || user.username)) || "?";
  if (user && user.avatarUrl) {
    return <img className="chat-av" src={user.avatarUrl} alt="" width="36" height="36" referrerPolicy="no-referrer" />;
  }
  return <div className="chat-av ph">{name.slice(0, 1).toUpperCase()}</div>;
}

function Bubble({ m, mine }) {
  const emoji = looksLikeEmojiOnly(m.body);
  return (
    <div className={"chat-bubble-row" + (mine ? " mine" : "")}>
      <div className={"chat-bubble" + (emoji ? " is-emoji" : "")}>{m.body}</div>
      <div className="chat-bubble-time">{when(m.createdAt)}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- panel */

/**
 * Props:
 *  - open / onClose: controlled visibility
 *  - user: current user (needs id + accountType). Renders nothing for guests.
 *  - ignoreSelector: clicks inside this selector are not "outside" (default "#chatBtn")
 */
export default function ChatPanel({ open, onClose, user, ignoreSelector = "#chatBtn" }) {
  const registered = canUseChat(user);
  const meId = user && user.id ? String(user.id) : "";

  const [conversations, setConversations] = useState([]);
  const [convLoading, setConvLoading] = useState(false);
  const [convError, setConvError] = useState("");
  const [filter, setFilter] = useState("");
  const [activePeerId, setActivePeerId] = useState(null);
  const [thread, setThread] = useState({ peer: null, messages: [], loading: false, error: false });
  const [input, setInput] = useState("");
  const [sendMsg, setSendMsg] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);

  const panelRef = useRef(null);
  const formRef = useRef(null);
  const msgsRef = useRef(null);
  const inputRef = useRef(null);
  const threadReq = useRef(0);

  // latest-state refs for the bridge / async callbacks
  const openRef = useRef(open);
  const activeRef = useRef(activePeerId);
  const convRef = useRef(conversations);
  openRef.current = open;
  activeRef.current = activePeerId;
  convRef.current = conversations;

  async function loadConversations() {
    setConvLoading(true);
    setConvError("");
    const { res, data } = await api("/api/v1/chat/conversations", { method: "GET" });
    setConvLoading(false);
    if (!res.ok) {
      setConversations([]);
      setConvError(res.status === 403 ? "เข้าสู่ระบบด้วยบัญชีจริงเพื่อแชทกับเพื่อน" : "โหลดแชทไม่ได้");
      setUnread(0);
      return;
    }
    setConversations(data.conversations || []);
    setUnread(data.unread || 0);
  }

  async function openThread(peerId) {
    const req = ++threadReq.current;
    setActivePeerId(peerId);
    const row = convRef.current.find((c) => c.userId === peerId) || {};
    setThread({ peer: row.user || null, messages: [], loading: true, error: false });
    setInput("");
    setSendMsg("");
    setEmojiOpen(false);
    const { res, data } = await api(`/api/v1/chat/with/${encodeURIComponent(peerId)}?limit=80`, { method: "GET" });
    if (req !== threadReq.current) return;
    if (!res.ok) {
      setThread((t) => ({ ...t, loading: false, error: true }));
      return;
    }
    if (typeof data.muted === "boolean") {
      setConversations((cs) => cs.map((c) => (c.userId === peerId ? { ...c, muted: data.muted } : c)));
    }
    setUnread(data.unread || 0);
    setThread({ peer: data.peer || row.user || null, messages: data.messages || [], loading: false, error: false });
    requestAnimationFrame(() => inputRef.current && inputRef.current.focus());
  }

  function backToList() {
    threadReq.current++;
    setActivePeerId(null);
    loadConversations();
  }

  // register push bridge
  useEffect(() => {
    if (!registered) return undefined;
    const b = {
      isOpen: () => !!openRef.current,
      activePeer: () => activeRef.current,
      isMuted: (id) => convRef.current.some((c) => c.userId === id && c.muted),
      openThread: (id) => openThread(id),
      loadConversations: () => loadConversations()
    };
    bridge = b;
    return () => {
      if (bridge === b) bridge = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registered]);

  // boot: unread dot
  useEffect(() => {
    if (registered) refreshChatUnread().catch(() => {});
  }, [registered, meId]);

  // open -> list view + load; close -> close emoji
  useEffect(() => {
    if (!registered) return;
    if (open) {
      threadReq.current++;
      setActivePeerId(null);
      loadConversations();
    } else {
      setEmojiOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, registered]);

  // outside click
  useEffect(() => {
    if (!open || !registered) return undefined;
    const onDoc = (e) => {
      const t = e.target;
      if (!t || t.isConnected === false) return;
      if (panelRef.current && panelRef.current.contains(t)) return;
      if (ignoreSelector && t.closest && t.closest(ignoreSelector)) return;
      if (typeof onClose === "function") onClose();
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, [open, registered, onClose, ignoreSelector]);

  // emoji panel closes on click outside the form
  useEffect(() => {
    if (!emojiOpen) return undefined;
    const onDoc = (e) => {
      if (formRef.current && formRef.current.contains(e.target)) return;
      setEmojiOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, [emojiOpen]);

  // stick thread to bottom
  useLayoutEffect(() => {
    const box = msgsRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [thread.messages]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const u = c.user || {};
      const hay = `${u.displayName || ""} ${u.username || ""} ${u.friendCode || ""}`.toLowerCase();
      const preview = c.lastMessage && c.lastMessage.body ? String(c.lastMessage.body) : "";
      return hay.includes(q) || preview.toLowerCase().includes(q);
    });
  }, [conversations, filter]);

  async function toggleMute(peerId) {
    const row = conversations.find((c) => c.userId === peerId);
    const wasMuted = !!(row && row.muted);
    const { res, data } = await api(`/api/v1/chat/mute/${encodeURIComponent(peerId)}`, {
      method: wasMuted ? "DELETE" : "POST",
      body: "{}"
    });
    if (!res.ok) return;
    const nextMuted = !!(data && data.muted);
    setConversations((cs) =>
      cs.map((c) => (c.userId === peerId ? { ...c, muted: nextMuted, unread: nextMuted ? 0 : c.unread } : c))
    );
    refreshChatUnread();
  }

  async function sendThread() {
    if (!activePeerId) return;
    const body = input.trim();
    if (!body) return;
    setSendMsg("");
    const { res, data } = await api(`/api/v1/chat/with/${encodeURIComponent(activePeerId)}`, {
      method: "POST",
      body: JSON.stringify({ body })
    });
    if (!res.ok) {
      setSendMsg(res.status === 429 ? "ส่งบ่อยเกินไป" : res.status === 403 ? "แชทได้เฉพาะเพื่อน" : "ส่งไม่สำเร็จ");
      return;
    }
    setInput("");
    setEmojiOpen(false);
    if (data && data.message) {
      setThread((t) => ({ ...t, messages: [...t.messages, data.message] }));
    }
  }

  if (!registered) return null;

  const activeRow = conversations.find((c) => c.userId === activePeerId);
  const threadMuted = !!(activeRow && activeRow.muted);
  const threadTitle = (thread.peer && thread.peer.displayName) || "แชท";
  const stop = (e) => e.stopPropagation();

  let emptyText = "";
  if (convError) emptyText = convError;
  else if (!conversations.length && !convLoading) emptyText = "ยังไม่มีเพื่อน — ไปเพิ่มเพื่อนก่อน";
  else if (conversations.length && !rows.length) emptyText = "ไม่พบเพื่อนตามคำค้น";

  return (
    <div id="chatPanel" ref={panelRef} className={"card chat-panel" + (open ? "" : " hidden")} onClick={stop} onMouseDown={stop}>
      <div id="chatListView" className={activePeerId ? "hidden" : ""}>
        <div className="chat-head">
          <div>
            <h3 className="chat-title">แชทเพื่อน</h3>
            <p className="chat-sub">เฉพาะเพื่อนที่ยอมรับแล้ว · เก็บ 3 วัน</p>
          </div>
          <button type="button" className="btn ghost sm" id="chatCloseBtn" aria-label="ปิด" onClick={() => onClose && onClose()}>
            ✕
          </button>
        </div>
        <input
          id="chatListFilter"
          className={"input chat-list-filter" + (conversations.length ? "" : " hidden")}
          type="search"
          maxLength={64}
          placeholder="ค้นหาเพื่อนในแชท…"
          autoComplete="off"
          aria-label="ค้นหาเพื่อนในแชท"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <div id="chatConvList" className="chat-conv-list">
          {convLoading && !conversations.length ? <div className="loading">Loading…</div> : null}
          {rows.map((c) => {
            const u = c.user || {};
            const preview = c.lastMessage ? c.lastMessage.body : "เริ่มแชท…";
            const muted = !!c.muted;
            return (
              <div key={c.userId} className={"chat-conv-row" + (c.unread ? " has-unread" : "") + (muted ? " is-muted" : "")}>
                <button type="button" className="chat-conv" data-peer={c.userId} onClick={() => openThread(c.userId)}>
                  <Avatar user={u} />
                  <span className="chat-conv-meta">
                    <span className="chat-conv-name">
                      {u.displayName || "เพื่อน"}
                      {c.unread > 0 ? <span className="chat-unread">{c.unread > 99 ? "99+" : c.unread}</span> : null}
                      {muted ? <span className="chat-muted-tag">ปิดเสียง</span> : null}
                    </span>
                    <span className="chat-conv-preview">{preview}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="btn ghost sm chat-mute-btn"
                  data-mute={c.userId}
                  title={muted ? "เปิดเสียงแชท" : "ปิดเสียงแชท"}
                  aria-label={muted ? "เปิดเสียง" : "ปิดเสียง"}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleMute(c.userId);
                  }}
                >
                  {muted ? "🔔" : "🔇"}
                </button>
              </div>
            );
          })}
        </div>
        <p className={"empty tiny chat-empty" + (emptyText ? "" : " hidden")} id="chatEmpty">
          {emptyText}
        </p>
      </div>

      <div id="chatThreadView" className={activePeerId ? "" : "hidden"}>
        <div className="chat-head chat-thread-head">
          <button type="button" className="btn ghost sm" id="chatThreadBack" aria-label="กลับ" onClick={backToList}>
            ←
          </button>
          <h3 className="chat-title" id="chatThreadTitle">
            {threadTitle}
          </h3>
          <button
            type="button"
            className={"btn ghost sm" + (threadMuted ? " is-muted" : "")}
            id="chatThreadMuteBtn"
            title={threadMuted ? "เปิดเสียงแชท" : "ปิดเสียงแชท"}
            aria-label={threadMuted ? "เปิดเสียง" : "ปิดเสียง"}
            onClick={() => activePeerId && toggleMute(activePeerId)}
          >
            {threadMuted ? "🔔" : "🔇"}
          </button>
          <button type="button" className="btn ghost sm" id="chatThreadCloseBtn" aria-label="ปิด" onClick={() => onClose && onClose()}>
            ✕
          </button>
        </div>
        <div id="chatThreadMsgs" ref={msgsRef} className="chat-thread-msgs">
          {thread.loading ? <div className="loading">Loading…</div> : null}
          {thread.error ? <div className="empty">โหลดข้อความไม่ได้</div> : null}
          {thread.messages.map((m) => (
            <Bubble key={m.id || m.createdAt + m.body} m={m} mine={!!meId && String(m.senderId) === meId} />
          ))}
        </div>
        <form
          id="chatThreadForm"
          ref={formRef}
          className="chat-thread-form"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            sendThread();
          }}
        >
          <button
            type="button"
            className="chat-emoji-btn"
            id="chatEmojiBtn"
            aria-label="อิโมจิ"
            aria-expanded={emojiOpen ? "true" : "false"}
            title="อิโมจิ"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setEmojiOpen((v) => !v);
            }}
          >
            😊
          </button>
          <div id="chatEmojiPanel" className={"chat-emoji-panel" + (emojiOpen ? "" : " hidden")} role="listbox" aria-label="เลือกอิโมจิ">
            {CHAT_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                data-emoji={em}
                aria-label={em}
                onClick={() => {
                  setInput((v) => clipChatBody(v + em));
                  if (inputRef.current) inputRef.current.focus();
                }}
              >
                {em}
              </button>
            ))}
          </div>
          <input
            id="chatThreadInput"
            ref={inputRef}
            type="text"
            maxLength={280}
            placeholder="พิมพ์ข้อความหรืออิโมจิ…"
            aria-label="ข้อความ"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button className="btn sm" type="submit">
            ส่ง
          </button>
        </form>
        <p className="msg tiny" id="chatThreadMsg">
          {sendMsg}
        </p>
      </div>
    </div>
  );
}
