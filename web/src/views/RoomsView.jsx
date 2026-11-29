import { useEffect, useRef, useState } from "react";
import { api, playUrl } from "../lib/api.js";
import { modeLabel } from "../lib/modes.js";
import { isElevatedAdmin } from "../lib/session.js";

function StatusPill({ room }) {
  if (!room.joinable && room.phase === "lobby") return <span className="pill bad">เต็ม</span>;
  if (room.phase === "lobby") return <span className="pill ok">รอผู้เล่น</span>;
  if (room.phase === "over") return <span className="pill">จบแล้ว</span>;
  return <span className="pill busy">กำลังเล่น</span>;
}

function cleanCode(v) {
  return String(v || "").replace(/\D/g, "").slice(0, 6);
}

function goJoin(rawCode, setMsg) {
  const code = cleanCode(rawCode);
  if (!/^\d{6}$/.test(code)) {
    setMsg("ใส่รหัส 6 หลัก");
    return;
  }
  const name = localStorage.getItem("dpn-name") || "";
  location.href = playUrl({ code, name });
}

/** Private-room code prompt (was ensureJoinCodeModal / openPrivateJoinModal). */
function JoinCodeModal({ title, onClose }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div
      id="dashJoinModal"
      className="modal"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <h3>เข้าห้องส่วนตัว</h3>
        <p className="muted" id="dashJoinHint">
          {title ? `ห้อง “${title}” ล็อกอยู่ · ใส่รหัส 6 หลัก` : "ใส่รหัสห้อง 6 หลักเพื่อเข้าห้องส่วนตัว"}
        </p>
        <form
          id="dashJoinForm"
          className="form-grid"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            goJoin(code, setMsg);
          }}
        >
          <label>
            รหัสห้อง
            <input
              id="dashJoinCode"
              className="input"
              inputMode="numeric"
              maxLength={6}
              placeholder="เช่น 123456"
              aria-label="รหัสห้อง"
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <p className="msg" id="dashJoinMsg">
            {msg}
          </p>
          <div className="modal-actions">
            <button type="button" className="btn ghost" onClick={onClose}>
              ยกเลิก
            </button>
            <button type="submit" className="btn">
              เข้าห้อง
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LiveRoomCard({ r, staff, copied, onPrivateJoin, onCopy }) {
  const priv = r.visibility === "private";
  const hasCode = /^\d{6}$/.test(String(r.code || ""));
  const adminBypass = staff && priv && hasCode;
  const codeLabel = priv ? (adminBypass ? "🔒 " + r.code + " · แอดมิน" : "🔒 ล็อก") : r.code || "—";
  const title = r.title || "Room";

  let actions;
  if (r.joinable) {
    if (priv && !adminBypass) {
      actions = (
        <button type="button" className="btn sm" onClick={() => onPrivateJoin(title)}>
          ใส่รหัส
        </button>
      );
    } else if (hasCode) {
      actions = (
        <>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              location.href = playUrl({ code: r.code });
            }}
          >
            เข้าร่วม
          </button>{" "}
          <button type="button" className="btn ghost sm" onClick={() => onCopy(r.code)}>
            {copied || "คัดลอกรหัส"}
          </button>
        </>
      );
    } else {
      actions = (
        <button type="button" className="btn sm" onClick={() => onPrivateJoin(title)}>
          ใส่รหัส
        </button>
      );
    }
  } else if (r.phase !== "lobby" && r.phase !== "over") {
    if (hasCode) {
      actions = (
        <a className={"btn " + (adminBypass ? "sm" : "ghost sm")} href={playUrl({ code: r.code, watch: true })}>
          {adminBypass ? "เข้าชม" : "ดูสด"}
        </a>
      );
    } else {
      actions = (
        <button type="button" className="btn ghost sm" disabled>
          ส่วนตัว
        </button>
      );
    }
  } else {
    actions = (
      <button type="button" className="btn sm" disabled>
        เต็ม
      </button>
    );
  }

  return (
    <article className="room-card">
      <div className="room-card-top">
        <div className="room-card-title">
          <b>{title}</b>
          <div className="tiny">
            {codeLabel} · {priv ? "Private" : "Public"}
          </div>
        </div>
        <StatusPill room={r} />
      </div>
      <div className="room-card-meta">
        <span>
          <em>โฮสต์</em> {r.host || "—"}
        </span>
        <span>
          <em>ผู้เล่น</em> {r.count}/{r.max}
        </span>
        <span>
          <em>เกม</em> {modeLabel(r.cat)}
        </span>
      </div>
      <div className="room-card-actions">{actions}</div>
    </article>
  );
}

export default function RoomsView({ user, openCreate }) {
  const staff = isElevatedAdmin(user);
  const [joinCode, setJoinCode] = useState("");
  const [joinMsg, setJoinMsg] = useState("");
  const [modal, setModal] = useState(null); // { title } | null
  const [copied, setCopied] = useState({}); // code -> button label
  const [state, setState] = useState({ loading: true, live: [], created: [] });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const failed = { res: { ok: false }, data: null };
      const mine = await api("/api/v1/rooms/mine", { method: "GET" }).catch(() => failed);
      const pub = await api("/api/v1/rooms/public", { method: "GET" }).catch(() => failed);
      if (cancelled) return;
      let live = (mine.data && mine.data.live) || [];
      if (!live.length && pub.res.ok) {
        live = ((pub.data && pub.data.rooms) || []).filter((r) => r.visibility === "public");
      }
      setState({ loading: false, live, created: (mine.data && mine.data.created) || [] });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function copyLink(code) {
    const link = location.origin + playUrl({ code });
    let label;
    try {
      await navigator.clipboard.writeText(link);
      label = "คัดลอกแล้ว";
    } catch {
      label = code;
    }
    setCopied((c) => ({ ...c, [code]: label }));
  }

  const create = () => openCreate && openCreate();

  function renderLive() {
    if (state.loading) return <div className="loading">Loading…</div>;
    if (!state.live.length) {
      return (
        <div className="empty">
          ยังไม่มีห้องออนไลน์{" "}
          <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={create}>
            สร้างห้อง
          </button>
        </div>
      );
    }
    return (
      <div className="room-card-list">
        {state.live.map((r, i) => (
          <LiveRoomCard
            key={r.id != null ? r.id : (r.code || "room") + ":" + i}
            r={r}
            staff={staff}
            copied={copied[r.code]}
            onPrivateJoin={(title) => setModal({ title })}
            onCopy={copyLink}
          />
        ))}
      </div>
    );
  }

  function renderPast() {
    if (state.loading) return <div className="loading">Loading…</div>;
    if (!state.created.length) {
      return (
        <div className="card empty">
          ยังไม่มีประวัติเกม
          <br />
          <span className="tiny">สร้างห้องแล้วเล่นจนจบอย่างน้อย 1 รอบ ถึงจะมีประวัติ</span>
        </div>
      );
    }
    return (
      <div className="history-card-grid">
        {state.created.map((g, i) => (
          <article className="history-card" key={g.id != null ? g.id : (g.code || "g") + ":" + i}>
            <div className="room-card-top">
              <div className="room-card-title">
                <b>{g.title}</b>
                <div className="tiny">
                  {g.code} · {g.visibility === "private" ? "Private" : "Public"}
                </div>
              </div>
              <span className="history-mode">{modeLabel(g.gameMode)}</span>
            </div>
            <div className="room-card-meta">
              <span>
                <em>ผู้เล่น</em> {g.playerCount}
              </span>
              <span>
                <em>เมื่อ</em> {g.endedAt ? new Date(g.endedAt).toLocaleString("th-TH") : "—"}
              </span>
            </div>
            <div className="room-card-actions">
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => openCreate && openCreate({ cat: g.gameMode })}
              >
                สร้างใหม่
              </button>
            </div>
          </article>
        ))}
      </div>
    );
  }

  return (
    <>
      <section className="page-head">
        <div>
          <h2 style={{ margin: 0 }}>My Rooms</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            ห้องเล่นบอร์ดเกม — สร้าง เชิญเพื่อน หรือเข้าด้วยรหัส
          </p>
        </div>
        <button type="button" className="btn" id="roomsCreate" onClick={create}>
          สร้างห้อง
        </button>
      </section>

      <div className="card join-card">
        <h3 style={{ marginTop: 0 }}>เข้าร่วมด้วย Room Code</h3>
        <form
          id="joinForm"
          className="join-row"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            goJoin(joinCode, setJoinMsg);
          }}
        >
          <input
            id="joinCode"
            inputMode="numeric"
            maxLength={6}
            placeholder="รหัส 6 หลัก"
            aria-label="รหัสห้อง"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
          />
          <button className="btn" type="submit">
            เข้าห้อง
          </button>
        </form>
        <p className="msg" id="joinMsg">
          {joinMsg}
        </p>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>ห้องที่กำลังเปิด</h3>
        <div id="liveRooms">{renderLive()}</div>
      </div>

      <section style={{ marginTop: 4 }}>
        <div className="page-head" style={{ marginBottom: 10 }}>
          <div>
            <h3 style={{ margin: 0 }}>ประวัติเกม</h3>
            <p className="muted tiny" style={{ margin: "6px 0 0" }}>
              ห้องที่คุณสร้างแล้วเล่นจบ — เก็บ 30 วัน (สร้างแล้วลบ/ออกโดยยังไม่จบจะไม่ขึ้นที่นี่)
            </p>
          </div>
        </div>
        <div id="pastRooms">{renderPast()}</div>
      </section>

      {modal ? <JoinCodeModal title={modal.title} onClose={() => setModal(null)} /> : null}
    </>
  );
}
