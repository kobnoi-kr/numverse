// React port of public/js/dashboard/notifications.js.
//
// The notification list lives in a tiny module-level store so App can:
//   - call refreshNotifications() from WS handlers even before the panel is opened
//   - call onNotificationPush(msg) for toast / ping side effects
//   - read the unread flag for the topbar dot via useNotificationsUnread()
//
// Keep <NotificationsPanel/> mounted (it renders with `hidden` when !open, like the
// vanilla #notifPanel) so the initial fetch / dot works at boot.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api } from "../lib/api.js";
import { confirmDialog } from "../lib/dialogs.jsx";
import { isAdminNotifMuted, playAdminNotifPing, toggleAdminNotifMuted } from "../lib/sfx.js";
import { showSystemToast } from "../lib/toasts.js";

export const NOTIF_CATS = [
  { id: "all", label: "ทั้งหมด" },
  { id: "announce", label: "ประกาศ" },
  { id: "invite", label: "เชิญห้อง" },
  { id: "game", label: "เกม" },
  { id: "friend", label: "เพื่อน" },
  { id: "other", label: "แอดมิน/อื่นๆ" }
];

/* ---------------------------------------------------------------- store */

let snapshot = { items: [], error: false, loaded: false, unread: 0 };
const listeners = new Set();

function setSnapshot(patch) {
  const next = Object.assign({}, snapshot, patch);
  next.unread = next.items.filter((n) => !n.readAt).length;
  snapshot = next;
  for (const fn of listeners) fn();
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getSnapshot() {
  return snapshot;
}

/** Fetch list from API. Safe to call any time (WS push, open, after mutations). */
export async function refreshNotifications() {
  const { res, data } = await api("/api/v1/notifications", { method: "GET" });
  if (!res.ok) {
    setSnapshot({ items: [], error: true, loaded: true });
    return [];
  }
  const items = (data && data.items) || [];
  setSnapshot({ items, error: false, loaded: true });
  return items;
}

/** Live WS (`notification:new`): toast + ping for reward / admin messages. Call before refreshNotifications(). */
export function onNotificationPush(msg) {
  const type = msg ? String(msg.type || "") : "";
  if (type === "shop_pts") {
    const gain = msg.gain != null ? msg.gain : null;
    showSystemToast({
      id: msg.notificationId ? "shop-pts-" + msg.notificationId : undefined,
      kicker: "Shop pts",
      title: msg.title || (gain != null ? "ได้รับ " + gain + " pts" : "ได้รับ pts"),
      body: msg.body || "ชนะเกมแล้ว ได้ pts สำหรับ Shop",
      kind: "info"
    });
    return;
  }
  if (type === "level_up") {
    showSystemToast({
      id: msg.notificationId ? "level-" + msg.notificationId : undefined,
      kicker: "Level up",
      title: msg.title || "ขึ้นเลเวลแล้ว!",
      body: msg.body || "",
      kind: "info"
    });
    return;
  }
  if (type === "admin_reply" || type === "ranking_reward" || type === "system_grant") {
    playAdminNotifPing();
  }
}

/** Hook for the topbar badge dot (#notifDot): true when any unread item. */
export function useNotificationsUnread() {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return snap.unread > 0;
}

/* -------------------------------------------------------------- helpers */

function when(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    if (diff < 60_000) return "เมื่อสักครู่";
    if (diff < 3_600_000) return Math.floor(diff / 60_000) + " นาทีที่แล้ว";
    if (diff < 86_400_000) return Math.floor(diff / 3_600_000) + " ชม.ที่แล้ว";
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

function catOf(n) {
  const type = String(n.type || "");
  if (type === "announcement") return "announce";
  if (type === "room_invitation") return "invite";
  if (type === "game_finished" || type === "shop_pts" || type === "level_up") return "game";
  if (type === "friend_request" || type === "friend") return "friend";
  return "other";
}

function notifMeta(n) {
  const type = String(n.type || "");
  const kind = n.payload && n.payload.kind ? String(n.payload.kind) : "";
  if (type === "admin_reply") return { label: "แอดมินตอบ", cls: "notif-admin", icon: "A", detail: true };
  if (type === "system_grant") return { label: "จากระบบ", cls: "notif-admin", icon: "S", detail: true };
  if (type === "ranking_reward") return { label: "รางวัล", cls: "notif-admin notif-reward", icon: "★", detail: true };
  if (type === "level_up") return { label: "Level up", cls: "notif-admin notif-reward", icon: "↑", detail: true };
  if (type === "shop_pts") return { label: "Shop pts", cls: "notif-admin notif-reward", icon: "P", detail: true };
  if (type === "announcement") {
    if (kind === "warning") return { label: "เตือน", cls: "notif-warning", icon: "!", detail: true };
    if (kind === "danger") return { label: "ถึงคุณ", cls: "notif-danger", icon: "!", detail: true };
    if (kind === "alert") return { label: "เตือนถึงคุณ", cls: "notif-alert", icon: "!!", detail: true };
    return { label: "ประกาศ", cls: "notif-info", icon: "i", detail: true };
  }
  if (type === "room_invitation") return { label: "เชิญห้อง", cls: "notif-invite", icon: "R" };
  if (type === "game_finished") return { label: "จบเกม", cls: "notif-game", icon: "G" };
  if (type === "friend_request" || type === "friend") return { label: "เพื่อน", cls: "notif-friend", icon: "F" };
  return { label: "แจ้งเตือน", cls: "notif-default", icon: "N" };
}

/* ---------------------------------------------------------- detail modal */

function NotifDetailModal({ item, onClose }) {
  const meta = notifMeta(item);
  const full =
    (item.payload && (item.payload.fullBody || item.payload.reply || item.payload.message)) ||
    item.body ||
    "";
  const showLink = item.type === "ranking_reward" || item.type === "shop_pts";
  const href =
    (item.payload && item.payload.href) ||
    (item.type === "shop_pts" ? "/app#pts-history" : "/app#decorate");

  return (
    <div
      id="notifDetailModal"
      className="modal"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card notif-detail-card">
        <div className="row-between" style={{ alignItems: "flex-start", gap: 10 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p className="tiny" id="notifDetailPill" style={{ margin: "0 0 6px" }}>
              <span className="notif-pill">{meta.label}</span>
            </p>
            <h3 id="notifDetailTitle" style={{ margin: 0, overflowWrap: "anywhere" }}>
              {item.title || "รายละเอียด"}
            </h3>
          </div>
          <button type="button" className="btn ghost sm" id="notifDetailClose" onClick={onClose}>
            ปิด
          </button>
        </div>
        <p className="tiny muted" id="notifDetailWhen" style={{ margin: "8px 0 12px" }}>
          {when(item.createdAt)}
        </p>
        <div id="notifDetailBody" className="notif-detail-body">
          {String(full || "ไม่มีรายละเอียด")}
          {showLink ? (
            <>
              <br />
              <a
                className="btn sm"
                href={href}
                style={{ marginTop: 14, display: "inline-flex" }}
                onClick={onClose}
              >
                {item.type === "shop_pts" ? "ดูประวัติ pts" : "ไปที่ตกแต่ง"}
              </a>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- panel */

/**
 * Props:
 *  - open: boolean (controlled). Panel refreshes the list each time it opens.
 *  - onClose: () => void  (outside click)
 *  - user: current user (reserved; list is per-session so it is not needed to fetch)
 *  - ignoreSelector: extra selector whose clicks should NOT count as "outside"
 *    (defaults to the topbar button "#notifBtn" so the button can toggle `open` itself)
 */
export default function NotificationsPanel({ open, onClose, user, ignoreSelector = "#notifBtn" }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const items = snap.items;
  const [activeCat, setActiveCat] = useState("all");
  const [picked, setPicked] = useState(() => new Set());
  const [detail, setDetail] = useState(null);
  const [muted, setMuted] = useState(() => isAdminNotifMuted());
  const panelRef = useRef(null);

  // Initial fetch at boot so the topbar dot works; re-fetch on every open.
  useEffect(() => {
    refreshNotifications().catch(() => {});
  }, [user && user.id]);
  useEffect(() => {
    if (open) refreshNotifications().catch(() => {});
  }, [open]);

  // Outside click closes (ignores the toggle button, detail modal, confirm dialog).
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      const t = e.target;
      if (!t || t.isConnected === false) return; // detached after re-render
      if (panelRef.current && panelRef.current.contains(t)) return;
      if (ignoreSelector && t.closest && t.closest(ignoreSelector)) return;
      if (t.closest && (t.closest("#notifDetailModal") || t.closest(".nv-dialog"))) return;
      if (typeof onClose === "function") onClose();
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, [open, onClose, ignoreSelector]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(NOTIF_CATS.map((x) => [x.id, 0]));
    c.all = items.length;
    for (const n of items) c[catOf(n)] = (c[catOf(n)] || 0) + 1;
    return c;
  }, [items]);

  const visible = useMemo(
    () => (activeCat === "all" ? items : items.filter((n) => catOf(n) === activeCat)),
    [items, activeCat]
  );

  // Only selections that are still visible count.
  const selectedIds = useMemo(() => visible.filter((n) => picked.has(n.id)).map((n) => n.id), [visible, picked]);
  const allPicked = visible.length > 0 && selectedIds.length === visible.length;
  const somePicked = selectedIds.length > 0 && !allPicked;
  const selectAllRef = useRef(null);
  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = somePicked;
  }, [somePicked]);

  const catLabel = (NOTIF_CATS.find((c) => c.id === activeCat) || NOTIF_CATS[0]).label;

  const togglePick = useCallback((id, on) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  async function openItem(row) {
    const meta = notifMeta(row);
    if (meta.detail) setDetail(row);
    await api("/api/v1/notifications/" + row.id, {
      method: "PATCH",
      body: JSON.stringify({ read: true })
    });
    setSnapshot({
      items: snapshot.items.map((n) => (n.id === row.id ? Object.assign({}, n, { readAt: new Date().toISOString() }) : n))
    });
  }

  async function deleteOne(id) {
    await api("/api/v1/notifications/" + id, { method: "DELETE" });
    setSnapshot({ items: snapshot.items.filter((n) => n.id !== id) });
    togglePick(id, false);
  }

  async function markAll() {
    await api("/api/v1/notifications/read-all", { method: "POST", body: "{}" });
    refreshNotifications();
  }

  async function deleteAll() {
    if (!(await confirmDialog("ลบการแจ้งเตือนทั้งหมด?", { danger: true }))) return;
    await api("/api/v1/notifications/delete-all", { method: "POST", body: "{}" });
    setActiveCat("all");
    setPicked(new Set());
    refreshNotifications();
  }

  async function deleteSelected() {
    const ids = selectedIds;
    if (!ids.length) return;
    if (!(await confirmDialog(`ลบข้อความที่เลือก ${ids.length} รายการ?`, { danger: true }))) return;
    await api("/api/v1/notifications/delete-many", {
      method: "POST",
      body: JSON.stringify({ ids })
    });
    setPicked(new Set());
    refreshNotifications();
  }

  function emptyText() {
    if (snap.error && !items.length) return "โหลดการแจ้งเตือนไม่สำเร็จ";
    return items.length && activeCat !== "all" ? "ไม่มีรายการในหมวดนี้" : "ยังไม่มีการแจ้งเตือน";
  }

  return (
    <>
      <div
        id="notifPanel"
        ref={panelRef}
        className={"card notif-panel" + (open ? "" : " hidden")}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="notif-head">
          <div>
            <h3 className="notif-title">การแจ้งเตือน</h3>
            <p className="notif-sub" id="notifSub">
              {catLabel} · {visible.length} รายการ
            </p>
          </div>
          <div className="notif-head-actions">
            <button
              type="button"
              className={"btn ghost sm notif-sound-btn" + (muted ? " is-muted" : "")}
              id="notifSoundToggle"
              aria-pressed={muted ? "true" : "false"}
              title={muted ? "ปิดเสียงข้อความแอดมินอยู่ — กดเพื่อเปิด" : "เปิดเสียงข้อความแอดมิน — กดเพื่อปิด"}
              aria-label={muted ? "เปิดเสียงข้อความแอดมิน" : "ปิดเสียงข้อความแอดมิน"}
              onClick={(e) => {
                e.stopPropagation();
                toggleAdminNotifMuted();
                setMuted(isAdminNotifMuted());
              }}
            >
              <i className="fi fi-rr-bell" aria-hidden="true" />
            </button>
            <button type="button" className="btn ghost sm" id="notifMarkAll" onClick={markAll}>
              อ่านทั้งหมด
            </button>
            <button type="button" className="btn ghost sm danger-text" id="notifDeleteAll" onClick={deleteAll}>
              ลบทั้งหมด
            </button>
          </div>
        </div>

        <div className="notif-cats" id="notifCats" role="tablist" aria-label="หมวดหมู่การแจ้งเตือน">
          {NOTIF_CATS.map((c) => {
            const on = activeCat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                className={"notif-cat" + (on ? " on" : "")}
                data-cat={c.id}
                role="tab"
                aria-selected={on ? "true" : "false"}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveCat(c.id);
                }}
              >
                <span>{c.label}</span>
                <em>{counts[c.id] || 0}</em>
              </button>
            );
          })}
        </div>

        <div className={"notif-toolbar" + (visible.length ? "" : " hidden")} id="notifToolbar">
          <label className="notif-select-all">
            <input
              type="checkbox"
              id="notifSelectAll"
              ref={selectAllRef}
              aria-label="เลือกทั้งหมด"
              checked={allPicked}
              onChange={(e) => {
                e.stopPropagation();
                setPicked(e.target.checked ? new Set(visible.map((n) => n.id)) : new Set());
              }}
            />
            <span>เลือกทั้งหมด</span>
          </label>
          <button
            type="button"
            className={"btn sm" + (selectedIds.length ? "" : " hidden")}
            id="notifDeleteSelected"
            disabled={!selectedIds.length}
            onClick={deleteSelected}
          >
            {selectedIds.length ? `ลบที่เลือก (${selectedIds.length})` : "ลบที่เลือก"}
          </button>
        </div>

        <ul className="list notif-list" id="notifList">
          {visible.map((n) => {
            const meta = notifMeta(n);
            return (
              <li
                key={n.id}
                className={`notif-item ${n.readAt ? "is-read" : "unread"} ${meta.cls}${meta.detail ? " has-detail" : ""}`}
                data-id={n.id}
                data-cat={catOf(n)}
                data-detail={meta.detail ? "1" : "0"}
                onClick={(e) => {
                  e.stopPropagation();
                  openItem(n);
                }}
              >
                <label className="notif-check" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    data-pick={n.id}
                    aria-label="เลือกข้อความ"
                    checked={picked.has(n.id)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      e.stopPropagation();
                      togglePick(n.id, e.target.checked);
                    }}
                  />
                </label>
                <div className="notif-icon" aria-hidden="true">
                  {meta.icon}
                </div>
                <div className="grow">
                  <div className="notif-top">
                    <span className="notif-pill">{meta.label}</span>
                    <span className="notif-time">{when(n.createdAt)}</span>
                  </div>
                  <b className="notif-item-title">{n.title}</b>
                  <div className="notif-body">{n.body || ""}</div>
                </div>
                <button
                  type="button"
                  className="notif-x"
                  data-del={n.id}
                  aria-label="ลบ"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    deleteOne(n.id);
                  }}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
        <p className={"empty tiny notif-empty" + (visible.length ? " hidden" : "")} id="notifEmpty">
          {emptyText()}
        </p>
      </div>

      {detail ? <NotifDetailModal item={detail} onClose={() => setDetail(null)} /> : null}
    </>
  );
}
