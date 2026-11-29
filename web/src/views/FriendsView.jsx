import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { confirmDialog } from "../lib/dialogs.jsx";

const PAGE_SIZE = 24;
const POLL_MS = 15000;

const TABS = [
  { id: "friends", label: "เพื่อน" },
  { id: "incoming", label: "คำขอเข้า" },
  { id: "outgoing", label: "คำขอที่ส่ง" },
  { id: "blocked", label: "บล็อก" }
];

const REQUEST_ERRORS = {
  user_not_found: "ไม่พบผู้ใช้นี้",
  cannot_friend_self: "เพิ่มตัวเองไม่ได้",
  already_friends: "เป็นเพื่อนกันอยู่แล้ว",
  request_pending: "มีคำขอค้างอยู่แล้ว",
  registered_required: "ต้องผูกบัญชีก่อน",
  user_blocked: "บล็อกอยู่ — ปลดบล็อกก่อน"
};

function itemUser(item) {
  return item && (item.user || item);
}

function matchQuery(item, q) {
  if (!q) return true;
  const u = itemUser(item);
  if (!u) return false;
  const hay = `${u.displayName || ""} ${u.friendCode || ""} ${u.username || ""}`.toLowerCase();
  return hay.includes(q);
}

function UserMeta({ u, online }) {
  return (
    <div className="friend-meta">
      {u.avatarUrl ? (
        <img
          className="friend-av"
          src={u.avatarUrl}
          alt=""
          width="32"
          height="32"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span className="friend-av ph">{(u.displayName || "?").slice(0, 1).toUpperCase()}</span>
      )}
      <div>
        <div className="friend-name-line">
          {online ? <span className="live-dot" title="ออนไลน์" /> : null}
          <span>{u.displayName}</span>
        </div>
        {u.friendCode ? <div className="tiny">{u.friendCode}</div> : null}
      </div>
    </div>
  );
}

function GhostBtn({ onClick, children, cls }) {
  return (
    <button type="button" className={"btn ghost sm" + (cls ? " " + cls : "")} onClick={onClick}>
      {children}
    </button>
  );
}

function emptyCopy(tab, onlineOnly, total, filtered) {
  if (!total) {
    if (tab === "incoming") return "ไม่มีคำขอเข้า";
    if (tab === "outgoing") return "ยังไม่ได้ส่งคำขอ";
    if (tab === "blocked") return "ยังไม่มีรายการบล็อก";
    return "ยังไม่มีเพื่อน";
  }
  if (!filtered) {
    if (tab === "friends" && onlineOnly) return "ไม่มีเพื่อนออนไลน์ตามตัวกรอง";
    return "ไม่พบรายการที่ตรงกับตัวกรอง";
  }
  return "";
}

export default function FriendsView({ user }) {
  const guest = !user || user.accountType === "guest";

  const [msg, setMsgState] = useState({ text: "", ok: false });
  const [myCode, setMyCode] = useState("—");
  const [cache, setCache] = useState({ friends: [], incoming: [], outgoing: [], blocked: [] });
  const [onlineIds, setOnlineIds] = useState(() => new Set());
  const [tab, setTab] = useState("friends");
  const [listQuery, setListQuery] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [codeInput, setCodeInput] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [searchUsers, setSearchUsers] = useState(null); // null = nothing to show

  const alive = useRef(true);
  const setMsg = useCallback((text, ok) => {
    if (alive.current) setMsgState({ text: text || "", ok: !!ok });
  }, []);

  const refreshFriends = useCallback(async () => {
    let list;
    try {
      list = await api("/api/v1/friends", { method: "GET" });
    } catch {
      list = { res: { ok: false }, data: null };
    }
    if (!alive.current) return;
    if (!list.res.ok) {
      setMsg(
        (list.data && list.data.error) === "registered_required"
          ? "ผูกบัญชีก่อนถึงจะใช้ระบบเพื่อนได้"
          : "โหลดเพื่อนไม่สำเร็จ",
        false
      );
      return;
    }
    const data = list.data || {};
    let onlineRes;
    try {
      onlineRes = await api("/api/v1/friends/online", { method: "GET" });
    } catch {
      onlineRes = { data: null };
    }
    if (!alive.current) return;
    setMyCode((data.me && data.me.friendCode) || "—");
    setCache({
      friends: data.friends || [],
      incoming: data.incoming || [],
      outgoing: data.outgoing || [],
      blocked: data.blocked || []
    });
    setOnlineIds(new Set((onlineRes.data && onlineRes.data.online) || []));
  }, [setMsg]);

  useEffect(() => {
    alive.current = true;
    if (guest) return undefined;
    refreshFriends();
    const t = setInterval(refreshFriends, POLL_MS);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [guest, refreshFriends]);

  // Debounced user search (250ms).
  useEffect(() => {
    if (guest) return undefined;
    const q = searchQ.trim();
    if (q.length < 2) {
      setSearchUsers(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      let r;
      try {
        r = await api("/api/v1/friends/search?q=" + encodeURIComponent(q), { method: "GET" });
      } catch {
        r = { data: null };
      }
      if (!cancelled) setSearchUsers((r.data && r.data.users) || []);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [guest, searchQ]);

  async function sendRequest(body) {
    const { res, data } = await api("/api/v1/friends/request", {
      method: "POST",
      body: JSON.stringify(body)
    });
    const err = data && data.error;
    setMsg(res.ok ? "ส่งคำขอแล้ว" : REQUEST_ERRORS[err] || err || "ล้มเหลว", res.ok);
    if (res.ok) {
      setTab("outgoing");
      setPage(0);
      refreshFriends();
    }
  }

  if (guest) {
    return (
      <>
        <FriendsHead />
        <p className="msg" id="friendMsg" />
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            ผูกบัญชี Google/Discord ก่อนถึงจะใช้ระบบเพื่อนได้
          </p>
          <p style={{ margin: "12px 0 0" }}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                location.hash = "#profile";
              }}
            >
              ไปที่โปรไฟล์
            </button>
          </p>
        </div>
      </>
    );
  }

  // ---- derived list state ----
  const isOnline = (item) => {
    const u = itemUser(item);
    return !!(u && onlineIds.has(u.id));
  };
  const all = cache[tab] || [];
  const q = listQuery.trim().toLowerCase();
  let items = all.filter((item) => matchQuery(item, q));
  if (tab === "friends" && onlineOnly) items = items.filter(isOnline);

  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE) || 1);
  const curPage = Math.max(0, Math.min(page, pages - 1));
  const start = curPage * PAGE_SIZE;
  const slice = items.slice(start, start + PAGE_SIZE);
  const showPager = items.length > PAGE_SIZE;

  let metaText = "";
  if (items.length) {
    metaText =
      items.length <= PAGE_SIZE
        ? `${items.length} รายการ`
        : `${start + 1}–${start + slice.length} จาก ${items.length}`;
  }

  const counts = {
    friends: cache.friends.length,
    incoming: cache.incoming.length,
    outgoing: cache.outgoing.length,
    blocked: cache.blocked.length
  };
  const onlineCount = cache.friends.filter(isOnline).length;

  function rowActions(item) {
    if (tab === "incoming") {
      return (
        <>
          <GhostBtn
            onClick={async () => {
              const r = await api("/api/v1/friends/" + item.friendshipId + "/accept", {
                method: "POST",
                body: "{}"
              });
              setMsg(r.res.ok ? "เป็นเพื่อนแล้ว" : "รับไม่สำเร็จ", r.res.ok);
              refreshFriends();
            }}
          >
            รับ
          </GhostBtn>
          <GhostBtn
            onClick={async () => {
              await api("/api/v1/friends/" + item.friendshipId + "/decline", {
                method: "POST",
                body: "{}"
              });
              refreshFriends();
            }}
          >
            ปฏิเสธ
          </GhostBtn>
        </>
      );
    }
    if (tab === "outgoing") {
      return (
        <GhostBtn
          onClick={async () => {
            await api("/api/v1/friends/" + item.friendshipId, { method: "DELETE" });
            refreshFriends();
          }}
        >
          ยกเลิก
        </GhostBtn>
      );
    }
    if (tab === "blocked") {
      return (
        <GhostBtn
          onClick={async () => {
            const uid = item.user && item.user.id;
            if (!uid) return;
            const res = await api("/api/v1/friends/" + uid + "/block", { method: "DELETE" });
            setMsg(res.res.ok ? "ปลดบล็อกแล้ว" : "ปลดบล็อกไม่สำเร็จ", res.res.ok);
            refreshFriends();
          }}
        >
          อันบล็อก
        </GhostBtn>
      );
    }
    return (
      <>
        <GhostBtn
          cls="danger-outline"
          onClick={async () => {
            if (!(await confirmDialog("ลบเพื่อนคนนี้?", { danger: true }))) return;
            await api("/api/v1/friends/" + item.friendshipId, { method: "DELETE" });
            refreshFriends();
          }}
        >
          ลบ
        </GhostBtn>
        <GhostBtn
          cls="danger-outline"
          onClick={async () => {
            if (!(await confirmDialog("บล็อกเพื่อนคนนี้? จะเลิกเป็นเพื่อนด้วย", { danger: true }))) return;
            const uid = item.user && item.user.id;
            if (!uid) return;
            const res = await api("/api/v1/friends/" + uid + "/block", {
              method: "POST",
              body: "{}"
            });
            setMsg(res.res.ok ? "บล็อกแล้ว" : "บล็อกไม่สำเร็จ", res.res.ok);
            refreshFriends();
          }}
        >
          บล็อก
        </GhostBtn>
      </>
    );
  }

  const emptyText = emptyCopy(tab, onlineOnly, all.length, items.length);

  return (
    <>
      <FriendsHead />
      <p className={"msg" + (msg.ok ? " ok" : "")} id="friendMsg">
        {msg.text}
      </p>
      <div className="friends-shell">
        <div className="card friends-tools">
          <div className="friends-tools-top">
            <div>
              <span className="tiny muted">รหัสเพื่อนของคุณ</span>
              <div className="friend-code-row">
                <code id="myCode">{myCode}</code>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={async () => {
                    const t = myCode.trim();
                    if (!t || t === "—") return;
                    try {
                      await navigator.clipboard.writeText(t);
                      setMsg("คัดลอกแล้ว", true);
                    } catch {
                      setMsg(t, true);
                    }
                  }}
                >
                  คัดลอก
                </button>
              </div>
            </div>
            <form
              className="friends-add-form"
              onSubmit={async (e) => {
                e.preventDefault();
                await sendRequest({ friendCode: codeInput });
                setCodeInput("");
              }}
            >
              <label className="friends-field">
                เพิ่มด้วยรหัส
                <input
                  type="text"
                  maxLength={16}
                  placeholder="NV-XXXXXX"
                  autoComplete="off"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                />
              </label>
              <button className="btn" type="submit">
                ส่งคำขอ
              </button>
            </form>
          </div>
          <div className="friends-find">
            <label className="friends-field">
              ค้นหาคนมาเพิ่ม
              <input
                type="text"
                maxLength={64}
                placeholder="พิมพ์อย่างน้อย 2 ตัวอักษร"
                autoComplete="off"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
            </label>
            <ul className={"list friends-find-results" + (searchUsers ? " has-results" : "")}>
              {searchUsers && searchUsers.length
                ? searchUsers.map((u) => (
                    <li key={u.id}>
                      <UserMeta u={u} online={false} />
                      <GhostBtn onClick={() => sendRequest({ userId: u.id })}>เพิ่ม</GhostBtn>
                    </li>
                  ))
                : null}
              {searchUsers && !searchUsers.length ? (
                <li className="friends-find-empty">ไม่พบผู้ใช้</li>
              ) : null}
            </ul>
          </div>
        </div>

        <div className="card friends-main">
          <div className="friends-tabs" role="tablist" aria-label="หมวดเพื่อน">
            {TABS.map((t) => {
              const n = counts[t.id] || 0;
              const on = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={
                    "friends-tab" + (on ? " on" : "") + (t.id === "incoming" && n ? " has-badge" : "")
                  }
                  role="tab"
                  aria-selected={on}
                  onClick={() => {
                    if (t.id === tab) return;
                    setTab(t.id);
                    setPage(0);
                  }}
                >
                  {t.label} <em>{n}</em>
                  {t.id === "friends" && onlineCount ? (
                    <span className="friends-tab-online">{onlineCount} ออนไลน์</span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="friends-list-bar">
            <input
              className="input"
              type="search"
              maxLength={64}
              placeholder="กรองในรายการ…"
              autoComplete="off"
              aria-label="กรองในรายการ"
              value={listQuery}
              onChange={(e) => {
                setListQuery(e.target.value || "");
                setPage(0);
              }}
            />
            <label className="friends-online-only" hidden={tab !== "friends"}>
              <input
                type="checkbox"
                checked={onlineOnly}
                onChange={(e) => {
                  setOnlineOnly(!!e.target.checked);
                  setPage(0);
                }}
              />
              <span>ออนไลน์เท่านั้น</span>
            </label>
            <span className="tiny muted">{metaText}</span>
          </div>
          <div className="friends-list-scroll">
            <ul className="list" id="friendsList">
              {slice.map((item, i) => {
                const u = itemUser(item) || {};
                return (
                  <li key={item.friendshipId != null ? item.friendshipId : u.id != null ? u.id : i}>
                    <UserMeta u={u} online={!!(u.id != null && onlineIds.has(u.id))} />
                    <div className="row-actions">{rowActions(item)}</div>
                  </li>
                );
              })}
            </ul>
            <p className={"tiny empty-line" + (slice.length ? " hidden" : "")}>
              {emptyText || "ยังไม่มีรายการ"}
            </p>
          </div>
          <div className="friends-pager" hidden={!showPager}>
            <button
              type="button"
              className="btn ghost sm"
              disabled={curPage <= 0}
              onClick={() => setPage(Math.max(0, curPage - 1))}
            >
              ก่อนหน้า
            </button>
            <span className="tiny muted">
              หน้า {curPage + 1}/{pages}
            </span>
            <button
              type="button"
              className="btn ghost sm"
              disabled={curPage >= pages - 1}
              onClick={() => setPage(Math.min(pages - 1, curPage + 1))}
            >
              ถัดไป
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function FriendsHead() {
  return (
    <section className="page-head">
      <div>
        <h2 style={{ margin: 0 }}>เพื่อน</h2>
        <p className="muted" style={{ margin: "6px 0 0" }}>
          รหัสเพื่อน · คำขอ · เพื่อนออนไลน์
        </p>
      </div>
    </section>
  );
}
