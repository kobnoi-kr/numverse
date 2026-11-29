import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { isElevatedAdmin, logout } from "../lib/session.js";

const DEFAULT_SETTINGS = { language: "th", theme: "dark", preferences: {} };

function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error("invalid_file"));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode_failed"));
      img.onload = () => {
        const size = 96;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        if (dataUrl.length > 24000) return reject(new Error("too_large"));
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function deviceLabel(ua) {
  const s = String(ua || "");
  if (/Edg\//i.test(s)) return "Microsoft Edge";
  if (/Chrome\//i.test(s) && !/Edg\//i.test(s)) return "Chrome";
  if (/Firefox\//i.test(s)) return "Firefox";
  if (/Safari\//i.test(s) && !/Chrome\//i.test(s)) return "Safari";
  return "เบราว์เซอร์";
}

function osLabel(ua) {
  const s = String(ua || "");
  if (/Windows/i.test(s)) return "Windows";
  if (/Android/i.test(s)) return "Android";
  if (/iPhone|iPad|iOS/i.test(s)) return "iOS";
  if (/Mac OS/i.test(s)) return "macOS";
  if (/Linux/i.test(s)) return "Linux";
  return "อุปกรณ์";
}

const UNLINK_ERRORS = {
  last_provider: "ถอดไม่ได้ — นี่คือวิธีล็อกอินสุดท้าย",
  provider_not_linked: "ยังไม่ได้เชื่อม",
  cannot_unlink: "ถอดการเชื่อมไม่สำเร็จ"
};

const PROFILE_ERRORS = {
  invalid_gender: "เพศไม่ถูกต้อง",
  invalid_age: "อายุต้องเป็นตัวเลข 1–120"
};

/** Message from OAuth redirect (?linked= / ?error=), read once. */
function initialMessage() {
  const q = new URLSearchParams(location.search);
  const linkedParam = q.get("linked");
  const err = q.get("error");
  if (linkedParam) return { text: "เชื่อม " + linkedParam + " แล้ว", ok: true };
  if (err) {
    return {
      text: err === "provider_already_linked" ? "บัญชีนี้ถูกผูกกับโปรไฟล์อื่นแล้ว" : err,
      ok: false
    };
  }
  return { text: "", ok: false };
}

function Switch({ label, checked, onChange }) {
  return (
    <label className="switch-row">
      <span>{label}</span>
      <input
        type="checkbox"
        className="switch-input"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="switch-ui" aria-hidden="true" />
    </label>
  );
}

function Msg({ m, id }) {
  return (
    <p className={"msg" + (m.ok ? " ok" : "")} id={id}>
      {m.text}
    </p>
  );
}

function PrivacyCard({ pref }) {
  const [stats, setStats] = useState(pref.publicStats !== false);
  const [history, setHistory] = useState(!!pref.publicHistory);
  const [invites, setInvites] = useState(pref.allowInvites !== false);
  const [msg, setMsg] = useState({ text: "", ok: false });

  async function submit(e) {
    e.preventDefault();
    const { res, data } = await api("/api/v1/settings", {
      method: "PATCH",
      body: JSON.stringify({
        preferences: { publicStats: stats, publicHistory: history, allowInvites: invites }
      })
    });
    setMsg({ text: res.ok ? "บันทึกแล้ว" : (data && data.error) || "failed", ok: res.ok });
  }

  return (
    <div className="card">
      <h3>ความเป็นส่วนตัว</h3>
      <form id="privForm" className="switch-stack" onSubmit={submit}>
        <Switch label="เปิดสถิติสาธารณะ" checked={stats} onChange={setStats} />
        <Switch label="เปิดประวัติการเล่นสาธารณะ" checked={history} onChange={setHistory} />
        <Switch label="รับคำเชิญเข้าห้อง" checked={invites} onChange={setInvites} />
        <button className="btn ghost" type="submit">
          บันทึกความเป็นส่วนตัว
        </button>
      </form>
      <Msg m={msg} id="privMsg" />
    </div>
  );
}

const NOTIF_FIELDS = [
  ["shop_pts", "ได้ pts เมื่อชนะ"],
  ["game_finished", "เกมจบ"],
  ["level_up", "ขึ้นเลเวล"],
  ["room_invitation", "เชิญเข้าห้อง"],
  ["ranking_reward", "รางวัล Ranking"],
  ["announcement", "ประกาศทั่วไป"],
  ["admin", "แอดมิน / ของระบบ"]
];

function NotifCard({ notif }) {
  const [vals, setVals] = useState(() =>
    Object.fromEntries(NOTIF_FIELDS.map(([k]) => [k, notif[k] !== false]))
  );
  const [msg, setMsg] = useState({ text: "", ok: false });

  async function submit(e) {
    e.preventDefault();
    const { res, data } = await api("/api/v1/settings", {
      method: "PATCH",
      body: JSON.stringify({ preferences: { notifications: vals } })
    });
    setMsg({ text: res.ok ? "บันทึกแล้ว" : (data && data.error) || "failed", ok: res.ok });
  }

  return (
    <div className="card">
      <h3>การแจ้งเตือน</h3>
      <p className="tiny muted" style={{ margin: "0 0 8px" }}>
        เลือกรับข้อความในกระดิ่ง / ป็อปอัป
      </p>
      <form id="notifPrefForm" className="switch-stack compact" onSubmit={submit}>
        {NOTIF_FIELDS.map(([key, label]) => (
          <Switch
            key={key}
            label={label}
            checked={vals[key]}
            onChange={(v) => setVals((s) => ({ ...s, [key]: v }))}
          />
        ))}
        <button className="btn ghost sm" type="submit" style={{ gridColumn: "1/-1" }}>
          บันทึกการแจ้งเตือน
        </button>
      </form>
      <Msg m={msg} id="notifPrefMsg" />
    </div>
  );
}

function DeleteModal({ onCancel, onConfirm }) {
  return (
    <div
      id="deleteModal"
      className="modal"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="modal-card">
        <h3>ลบบัญชี?</h3>
        <p className="muted">การลบไม่สามารถย้อนกลับได้</p>
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onCancel}>
            ยกเลิก
          </button>
          <button type="button" className="btn" style={{ background: "#b91c1c" }} onClick={onConfirm}>
            ยืนยันลบ
          </button>
        </div>
      </div>
    </div>
  );
}

function ProfileBody({ user, onSaved, settings, providers, sessions, reload }) {
  const u = user || {};
  const guest = u.accountType === "guest";
  const pref = settings.preferences || {};
  const notif = pref.notifications || {};
  const linked = new Set(providers.map((p) => p.provider));

  const [name, setName] = useState(u.displayName || "");
  const [gender, setGender] = useState(u.gender || "");
  const [age, setAge] = useState(u.age != null ? String(u.age) : "");
  // undefined = untouched, null = cleared, string = new data URL
  const [pendingAvatar, setPendingAvatar] = useState(undefined);
  const [msg, setMsg] = useState(initialMessage);
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    // Clean the OAuth params out of the URL once the message has been captured.
    const q = new URLSearchParams(location.search);
    if (q.get("linked") || q.get("error")) {
      history.replaceState({}, "", location.pathname + location.hash);
    }
  }, []);

  const previewUrl = pendingAvatar === undefined ? u.avatarUrl : pendingAvatar;
  const previewLetter = (pendingAvatar === undefined ? u.displayName || "?" : name || "?")
    .slice(0, 1)
    .toUpperCase();

  async function onPickAvatar(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPendingAvatar(await resizeImageFile(file));
      setMsg({ text: "เลือกรูปแล้ว — กดบันทึกโปรไฟล์", ok: true });
    } catch {
      setMsg({ text: "อัปโหลดรูปไม่สำเร็จ", ok: false });
    }
  }

  async function saveProfile(e) {
    e.preventDefault();
    const ageRaw = age.trim();
    const body = {
      displayName: name.trim(),
      gender: gender || null,
      age: ageRaw === "" ? null : Number(ageRaw)
    };
    if (pendingAvatar !== undefined) body.avatarUrl = pendingAvatar;
    const { res, data } = await api("/api/v1/account/profile", {
      method: "PATCH",
      body: JSON.stringify(body)
    });
    setMsg({
      text: res.ok
        ? "บันทึกแล้ว"
        : PROFILE_ERRORS[data && data.error] || (data && data.error) || "บันทึกไม่สำเร็จ",
      ok: res.ok
    });
    if (res.ok && onSaved && data && data.user) onSaved(data.user);
  }

  async function unlink(provider) {
    const r = await api("/api/v1/account/unlink/" + provider, { method: "DELETE" });
    setMsg({
      text: r.res.ok
        ? "ยกเลิกแล้ว"
        : UNLINK_ERRORS[r.data && r.data.error] || (r.data && r.data.error) || "ล้มเหลว",
      ok: r.res.ok
    });
    if (r.res.ok) reload();
  }

  async function revokeSession(id) {
    await api("/api/v1/account/sessions/" + id, { method: "DELETE" });
    reload();
  }

  async function deleteAccount() {
    const { res, data } = await api("/api/v1/account/delete", { method: "DELETE" });
    if (res.ok) {
      location.href = "/";
      return;
    }
    setShowDelete(false);
    setMsg({ text: (data && data.error) || "ลบบัญชีไม่สำเร็จ", ok: false });
  }

  return (
    <>
      <div className="content-grid">
        <div className="card">
          <h2>โปรไฟล์</h2>
          <p className="tiny">{(u.roles || []).join(" · ") || u.accountType || "guest"}</p>
          <div className="avatar-edit">
            <div id="pfAvatarPreview" className="avatar-preview-lg">
              {previewUrl ? <img src={previewUrl} alt="" referrerPolicy="no-referrer" /> : previewLetter}
            </div>
            <div className="row-actions">
              <label className="btn ghost sm">
                เลือกรูป
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={onPickAvatar}
                />
              </label>
              <button type="button" className="btn ghost sm" onClick={() => setPendingAvatar(null)}>
                ลบรูป
              </button>
            </div>
          </div>
          <form id="profileForm" className="form-grid" onSubmit={saveProfile}>
            <label>
              Display Name
              <input maxLength={64} value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              Username
              <input value={u.username || ""} disabled readOnly />
            </label>
            <p className="tiny muted" style={{ margin: 0 }}>
              Username แยกจาก Display name — เปลี่ยนได้ที่ <a href="#shop">Shop</a> (300 pts)
              และไม่ถูกเขียนทับตอนล็อกอิน
            </p>
            <label>
              เพศ
              <select value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">—</option>
                <option value="male">ชาย</option>
                <option value="female">หญิง</option>
                <option value="lgbtq">LGBTQ+</option>
              </select>
            </label>
            <label>
              อายุ
              <input
                type="number"
                min="1"
                max="120"
                inputMode="numeric"
                placeholder="—"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </label>
            <p className="tiny muted" style={{ margin: 0 }}>
              เพศและอายุไม่บังคับ — แสดงในล็อบบี้และโปรไฟล์การ์ด
            </p>
            <button className="btn" type="submit">
              บันทึกโปรไฟล์
            </button>
          </form>
          <Msg m={msg} id="pfMsg" />
          {guest ? (
            <div className="guest-upgrade">
              <p className="muted">ผูกบัญชีเพื่อเก็บเพื่อนและสถิติ</p>
              <div className="oauth-row">
                <a className="btn ghost sm" href="/api/v1/auth/google">
                  Google
                </a>
                <a className="btn ghost sm" href="/api/v1/auth/discord">
                  Discord
                </a>
              </div>
            </div>
          ) : null}
        </div>

        <div className="panel-right">
          <div className="card">
            <h3>เชื่อมต่อบัญชี</h3>
            <ul className="list" id="pfProviders">
              {providers.length ? (
                providers.map((p) => (
                  <li className="provider-row" key={p.provider}>
                    <div className="provider-meta grow">
                      <div className="provider-name">{p.provider}</div>
                      {p.providerEmail ? <div className="tiny provider-email">{p.providerEmail}</div> : null}
                    </div>
                    <button
                      type="button"
                      className="btn ghost sm provider-unlink"
                      onClick={() => unlink(p.provider)}
                    >
                      ยกเลิกเชื่อม
                    </button>
                  </li>
                ))
              ) : (
                <li>
                  <span className="tiny">ยังไม่ได้เชื่อมบัญชี</span>
                </li>
              )}
            </ul>
            <div className="row-actions" id="pfLinkRow" style={{ marginTop: 10 }}>
              {!guest && !linked.has("google") ? (
                <a className="btn ghost sm" href="/api/v1/auth/link/google">
                  เชื่อม Google
                </a>
              ) : null}
              {!guest && !linked.has("discord") ? (
                <a className="btn ghost sm" href="/api/v1/auth/link/discord">
                  เชื่อม Discord
                </a>
              ) : null}
            </div>
            {isElevatedAdmin(u) ? (
              <a className="btn block" style={{ marginTop: 10 }} href="/admin">
                Admin Dashboard
              </a>
            ) : null}
          </div>

          <PrivacyCard pref={pref} />
          <NotifCard notif={notif} />

          <div className="card">
            <h3>Sessions</h3>
            <ul className="list session-list" id="pfSessions">
              {sessions.length ? (
                sessions.map((s) => (
                  <li className={"session-row" + (s.current ? " current" : "")} key={s.id}>
                    <div className="session-main grow">
                      <div className="session-title-row">
                        <span className="session-title">
                          {deviceLabel(s.userAgent) + " · " + osLabel(s.userAgent)}
                        </span>
                        {s.current ? <span className="session-badge">เครื่องนี้</span> : null}
                      </div>
                      <div className="tiny session-sub">
                        {s.ipAddress || "—"} · {new Date(s.lastSeenAt).toLocaleString()}
                      </div>
                    </div>
                    {!s.current ? (
                      <button type="button" className="btn ghost sm" onClick={() => revokeSession(s.id)}>
                        ยกเลิก
                      </button>
                    ) : null}
                  </li>
                ))
              ) : (
                <li>
                  <span className="tiny">ไม่มี session</span>
                </li>
              )}
            </ul>
            <button
              type="button"
              className="btn ghost block"
              style={{ marginTop: 10 }}
              onClick={() => logout()}
            >
              Logout
            </button>
            <button
              type="button"
              className="btn ghost block"
              style={{ marginTop: 8 }}
              onClick={async () => {
                await api("/api/v1/auth/logout-all", { method: "POST", body: "{}" });
                location.href = "/login";
              }}
            >
              Logout ทุกอุปกรณ์
            </button>
            <button
              type="button"
              className="btn ghost block danger-outline"
              style={{ marginTop: 8 }}
              onClick={() => setShowDelete(true)}
            >
              ลบบัญชี
            </button>
          </div>
        </div>
      </div>
      {showDelete ? <DeleteModal onCancel={() => setShowDelete(false)} onConfirm={deleteAccount} /> : null}
    </>
  );
}

export default function ProfileView({ user, onSaved }) {
  const [data, setData] = useState(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const failed = { res: { ok: false }, data: null };
    const [settingsRes, providersRes, sessRes] = await Promise.all([
      api("/api/v1/settings", { method: "GET" }).catch(() => failed),
      api("/api/v1/account/providers", { method: "GET" }).catch(() => failed),
      api("/api/v1/account/sessions", { method: "GET" }).catch(() => failed)
    ]);
    if (!alive.current) return;
    setData({
      settings: (settingsRes.data && settingsRes.data.settings) || DEFAULT_SETTINGS,
      providers: ((providersRes.data && providersRes.data.providers) || []).filter(
        (p) => p && (p.provider === "google" || p.provider === "discord")
      ),
      sessions: (sessRes.data && sessRes.data.sessions) || []
    });
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  if (!data) {
    return (
      <div className="card">
        <div className="loading">Loading…</div>
      </div>
    );
  }
  return <ProfileBody user={user} onSaved={onSaved} {...data} reload={load} />;
}
