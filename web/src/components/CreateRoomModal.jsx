// React port of #createModal (app.html) + openCreateModal / createRoomFromModal (dashboard/app.js).
import { useEffect, useState } from "react";
import { api, playUrl } from "../lib/api.js";

const CATS = [
  { id: "secret", ico: "🔢", label: "หาเลข" },
  { id: "wheel", ico: "🎡", label: "วงล้อ" },
  { id: "snake", ico: "🐍", label: "บันไดงู" },
  { id: "imposter", ico: "🕵️", label: "Imposter" },
  { id: "cardmemory", ico: "🃏", label: "Memory" },
  { id: "werewolf", ico: "🐺", label: "Werewolf" }
];
const CAT_IDS = CATS.map((c) => c.id);

function normalizeCat(cat) {
  return CAT_IDS.includes(cat) ? cat : "secret";
}

function createCatKey(user) {
  const id = user && user.id ? String(user.id) : "guest";
  return "nv-create-cat:" + id;
}
function readCreateCat(user) {
  try {
    return localStorage.getItem(createCatKey(user)) || localStorage.getItem("nv-last-game") || "secret";
  } catch {
    return "secret";
  }
}
function writeCreateCat(user, cat) {
  try {
    localStorage.setItem(createCatKey(user), cat);
  } catch {
    /* ignore */
  }
}

/**
 * Props:
 *  - open / onClose
 *  - user: current user (display name fallback + per-user last-category key)
 *  - initialCat: preselected game (else remembered choice, else "secret")
 *  - lockCat: hide the game picker (opened from a specific game card / ?cat=)
 */
export default function CreateRoomModal({ open, onClose, user, initialCat, lockCat = false }) {
  const [cat, setCat] = useState("secret");
  const [vis, setVis] = useState("public");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // Reset on each open (vanilla openCreateModal).
  useEffect(() => {
    if (!open) return;
    setMsg("");
    setBusy(false);
    setCat(normalizeCat(initialCat || readCreateCat(user) || "secret"));
    // name / visibility keep their last values like the vanilla inputs did
  }, [open, initialCat]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  function close() {
    if (typeof onClose === "function") onClose();
  }

  async function submit() {
    if (busy) return;
    const display =
      name.trim() || (user && (user.displayName || user.username)) || "Player";
    const chosen = normalizeCat(cat);
    writeCreateCat(user, chosen);
    const body = {
      visibility: vis || "public",
      title: name.trim(),
      displayName: display,
      setup: { cat: chosen }
    };
    setMsg("กำลังสร้าง…");
    setBusy(true);
    const { res, data } = await api("/api/v1/rooms", { method: "POST", body: JSON.stringify(body) });
    if (!res.ok || !data || !data.code) {
      if (data && data.error === "coming_soon") {
        setBusy(false);
        setMsg(data.message || "เกมนี้ Coming Soon — ต้องได้รับคำเชิญทดสอบจากแอดมิน");
        return;
      }
      // Fallback (same as vanilla): let /play create it.
      location.href = playUrl({ create: body.visibility, name: display, setup: body.setup });
      return;
    }
    if (data.token) localStorage.setItem("dpn-token", data.token);
    localStorage.setItem("dpn-name", display);
    location.href = playUrl({ code: data.code, name: display });
  }

  return (
    <div
      id="createModal"
      className="modal"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-card">
        <h3>สร้างห้อง</h3>
        <p className="muted" id="crHint">
          {lockCat ? "ตั้งชื่อห้องบอร์ดเกม แล้วเข้าล็อบบี้" : "เลือกเกมกระดาน ตั้งชื่อห้อง แล้วเข้าล็อบบี้"}
        </p>
        <div className="form-grid">
          <label id="crCatField" className={lockCat ? "hidden" : ""}>
            เกม
            <div className="vis-toggle game-pick-toggle" id="crCatToggle" role="group" aria-label="เลือกเกม">
              {CATS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={"vis-opt" + (cat === c.id ? " on" : "")}
                  data-cat={c.id}
                  onClick={() => setCat(c.id)}
                >
                  <span className="cr-game-ico" aria-hidden="true">
                    {c.ico}
                  </span>
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </label>
          <label>
            ชื่อห้อง
            <input
              id="crName"
              maxLength={32}
              placeholder="ห้องของฉัน"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
            />
          </label>
          <label>
            การมองเห็น
            <div className="vis-toggle" id="crVisToggle" role="group" aria-label="การมองเห็น">
              <button type="button" className={"vis-opt" + (vis === "public" ? " on" : "")} data-vis="public" onClick={() => setVis("public")}>
                Public
              </button>
              <button type="button" className={"vis-opt" + (vis === "private" ? " on" : "")} data-vis="private" onClick={() => setVis("private")}>
                Private
              </button>
            </div>
          </label>
        </div>
        <p className="msg" id="crMsg">
          {msg}
        </p>
        <div className="modal-actions">
          <button type="button" className="btn ghost" id="crCancel" onClick={close}>
            ยกเลิก
          </button>
          <button type="button" className="btn" id="crSubmit" onClick={submit} disabled={busy}>
            เข้าล็อบบี้
          </button>
        </div>
      </div>
    </div>
  );
}
