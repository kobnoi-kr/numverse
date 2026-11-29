import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { Media, itemCssClass, itemImage, usesSystemColor } from "../lib/cosmetics.jsx";

const KIND_LABEL = { title: "ยศ", frame: "กรอบ", effect: "เอฟเฟกต์" };

const KIND_TABS = [
  { id: "all", label: "ทั้งหมด" },
  { id: "title", label: "ยศ" },
  { id: "frame", label: "กรอบ" },
  { id: "effect", label: "เอฟเฟกต์" }
];

const CSS_CLASS_COLORS = {
  "title-weekly-1": "#fbbf24",
  "title-monthly-1": "#fbbf24",
  "title-weekly-2": "#cbd5e1",
  "title-monthly-2": "#cbd5e1",
  "title-weekly-3": "#cd7f32",
  "title-monthly-3": "#cd7f32",
  "frame-gold": "#fbbf24",
  "frame-neon": "#22d3ee",
  "frame-ice": "#93c5fd",
  "frame-crimson": "#ef4444",
  "effect-sparkle": "#a78bfa",
  "effect-pulse": "#34d399",
  "effect-ring": "#60a5fa",
  "effect-flame": "#f97316"
};

function itemColor(item) {
  if (!item) return "#94a3b8";
  if (!usesSystemColor(item)) return "#94a3b8";
  if (item.meta && item.meta.color) return String(item.meta.color);
  return CSS_CLASS_COLORS[item.cssClass] || "#94a3b8";
}

function equippedTitlesList(eq) {
  if (eq && Array.isArray(eq.titles) && eq.titles.length) return eq.titles.filter(Boolean);
  const out = [];
  if (eq && eq.title) out.push(eq.title);
  if (eq && Array.isArray(eq.extraTitles)) {
    for (const t of eq.extraTitles) if (t) out.push(t);
  }
  return out;
}

function isTitleEquipped(eq, itemId) {
  return equippedTitlesList(eq).some((t) => t && t.id === itemId);
}

function isLevelTitleItem(item) {
  return !!(item && String(item.id || "").startsWith("title.level."));
}

function sourceLabel(item) {
  if (item.source === "level") return "ยศเลเวล";
  if (item.source === "ranking_weekly" || item.source === "ranking_monthly") return "Ranking · หมดอายุตามรอบ";
  if (item.source === "shop") return "Shop";
  if (item.source === "starter") return "เริ่มต้น";
  return item.source || "";
}

function expireLabel(item) {
  if (!item.expiresAt) return "";
  try {
    return (
      "ถึง " +
      new Date(item.expiresAt).toLocaleString("th-TH", {
        timeZone: "Asia/Bangkok",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      })
    );
  } catch {
    return "มีวันหมดอายุ";
  }
}

function Av({ user, letter }) {
  if (user && user.avatarUrl) {
    return <img className="dec-av-img" src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />;
  }
  return <span className="dec-av-letter">{letter || "?"}</span>;
}

function TitlePill({ item, sizeClass }) {
  const color = itemColor(item);
  const cls = ["dec-title-pill", sizeClass || "", item && item.cssClass ? item.cssClass : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={cls} style={{ "--title-color": color, borderColor: color, color }}>
      {(item && item.name) || "—"}
    </span>
  );
}

function Thumb({ item, user }) {
  const kind = item && item.kind;
  const color = itemColor(item);
  const letter = ((user && (user.displayName || user.username)) || "?").slice(0, 1).toUpperCase();
  const img = itemImage(item);
  if (kind === "title") return <TitlePill item={item} sizeClass="dec-title-pill-sm" />;
  if (kind === "frame") {
    const cls = itemCssClass(item);
    // กรอบ = การ์ดสี่เหลี่ยม (ไม่ใช่รอบรูป)
    return (
      <div
        className={"dec-card-thumb" + (cls ? " " + cls : "") + (img ? " has-media" : "")}
        style={{ "--dec-accent": color }}
      >
        <Media url={img} kind="frame" />
        <div className="dec-av-core">
          <Av user={user} letter={letter} />
        </div>
      </div>
    );
  }
  if (kind === "effect") {
    const cls = itemCssClass(item);
    return (
      <div className="dec-effect-shell">
        <div
          className={"dec-av-core" + (cls ? " " + cls : "") + (img ? " has-media" : "")}
          style={{ "--dec-accent": color }}
        >
          <Media url={img} kind="effect" />
          <Av user={user} letter={letter} />
        </div>
      </div>
    );
  }
  return <span className="tiny">—</span>;
}

function Preview({ user, eq }) {
  const name = (user && (user.displayName || user.username)) || "ผู้เล่น";
  const uname = user && user.username ? "@" + user.username : "@—";
  const letter = String(name).slice(0, 1).toUpperCase();
  const titles = equippedTitlesList(eq);
  const { frame, effect } = eq;
  const frameCls = itemCssClass(frame);
  const effectCls = itemCssClass(effect);
  const frameImg = itemImage(frame);
  const effectImg = itemImage(effect);
  return (
    <div
      className={
        "dec-preview-card dec-profile-card" + (frameCls ? " " + frameCls : "") + (frameImg ? " has-media" : "")
      }
      style={{ "--dec-accent": itemColor(frame) }}
    >
      <Media url={frameImg} kind="frame" />
      <div className="dec-preview-head">
        <div className="dec-effect-shell dec-preview-av">
          <div className={"dec-av-core" + (effectCls ? " " + effectCls : "") + (effectImg ? " has-media" : "")}>
            <Media url={effectImg} kind="effect" />
            <Av user={user} letter={letter} />
          </div>
        </div>
        <div className="dec-preview-id">
          <b className="dec-preview-name">{name}</b>
          <span className="dec-preview-user">{uname}</span>
          <div className="nv-pills dec-preview-pills">
            {titles.length ? (
              titles.map((t, i) => <TitlePill key={t.id != null ? t.id : i} item={t} sizeClass="dec-title-pill-md" />)
            ) : (
              <TitlePill item={null} sizeClass="dec-title-pill-md" />
            )}
          </div>
        </div>
      </div>
      <p className="tiny muted" style={{ margin: "12px 0 0" }}>
        พรีวิว — กรอบอยู่ที่การ์ด · เอฟเฟกต์อยู่ที่วงกลมโปรไฟล์
      </p>
    </div>
  );
}

function EquippedPanel({ eq, user }) {
  const titles = equippedTitlesList(eq);
  const maxExtra = (eq && eq.maxExtraTitles) || 4;
  const extraCount = titles.filter((t) => t && !isLevelTitleItem(t)).length;
  return (
    <>
      <div className="dec-eq-row">
        <div className="dec-eq-visual">
          {titles.length ? (
            <div className="dec-eq-titles">
              {titles.map((t, i) => (
                <Thumb key={t.id != null ? t.id : i} item={t} user={user} />
              ))}
            </div>
          ) : (
            <Thumb item={null} user={user} />
          )}
        </div>
        <div className="dec-eq-meta">
          <span className="tiny">
            ยศ{" "}
            <em className="muted">
              ตกแต่ง {extraCount}/{maxExtra}
            </em>
          </span>
          <b>{titles.length ? titles.map((t) => t.name).join(" · ") : "—"}</b>
        </div>
      </div>
      {["frame", "effect"].map((kind) => {
        const item = eq[kind];
        return (
          <div className="dec-eq-row" key={kind}>
            <div className="dec-eq-visual">
              <Thumb item={item} user={user} />
            </div>
            <div className="dec-eq-meta">
              <span className="tiny">{KIND_LABEL[kind]}</span>
              <b>{item ? item.name : "—"}</b>
            </div>
          </div>
        );
      })}
    </>
  );
}

export default function DecorateView({ user, onSaved }) {
  const guest = !user || user.accountType === "guest";

  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [owned, setOwned] = useState([]);
  const [equipped, setEquipped] = useState({});
  const [kindFilter, setKindFilter] = useState("all");
  const [msg, setMsgState] = useState({ text: "", ok: false });

  const equipSeq = useRef(0);
  const alive = useRef(true);
  const userRef = useRef(user);
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    userRef.current = user;
    onSavedRef.current = onSaved;
  });

  const setMsg = (text, ok) => setMsgState({ text: text || "", ok: !!ok });

  // The vanilla view mutated user.equipped; here we hand the new value up instead.
  const publishEquipped = useCallback((eq) => {
    const cb = onSavedRef.current;
    const u = userRef.current;
    if (typeof cb === "function" && u) cb({ ...u, equipped: eq });
  }, []);

  const load = useCallback(async () => {
    let out;
    try {
      out = await api("/api/v1/cosmetics/me", { method: "GET" });
    } catch {
      out = { res: { ok: false }, data: null };
    }
    if (!alive.current) return;
    const { res, data } = out;
    if (!res.ok || !data) {
      setStatus("error");
      return;
    }
    const eq = data.equipped || {};
    setOwned(Array.isArray(data.owned) ? data.owned : []);
    setEquipped(eq);
    setStatus("ready");
    publishEquipped(eq);
  }, [publishEquipped]);

  useEffect(() => {
    alive.current = true;
    if (!guest) load();
    return () => {
      alive.current = false;
    };
  }, [guest, load]);

  async function equip(item) {
    // Level titles are locked to max level — never equip/unequip from UI.
    if (item.kind === "title" && isLevelTitleItem(item)) {
      setMsg("ยศเลเวลล็อกตามเลเวลสูงสุด — ถอดหรือสลับไม่ได้", false);
      return;
    }
    // Frame/effect already on: no-op. Extra titles already on: toggle off via API.
    if (item.kind !== "title" && equipped[item.kind] && equipped[item.kind].id === item.id) return;

    equipSeq.current += 1;
    const seq = equipSeq.current;
    const wasOn = item.kind === "title" && isTitleEquipped(equipped, item.id) && !isLevelTitleItem(item);
    setMsg(wasOn ? "ถอดยศแล้ว" : "สวมใส่แล้ว", true);

    const r = await api("/api/v1/cosmetics/equip", {
      method: "POST",
      body: JSON.stringify({ cosmeticId: item.id })
    });
    if (!alive.current || seq !== equipSeq.current) return;
    if (r.res.ok && r.data) {
      const nextOwned = Array.isArray(r.data.owned) ? r.data.owned : owned;
      const nextEq = r.data.equipped || equipped;
      setOwned(nextOwned);
      setEquipped(nextEq);
      publishEquipped(nextEq);
      const nowOn = item.kind === "title" ? isTitleEquipped(nextEq, item.id) : true;
      setMsg(item.kind === "title" && !nowOn ? "ถอดยศแล้ว" : "สวมใส่แล้ว", true);
      return;
    }
    const err = (r.data && r.data.error) || "";
    setMsg(err === "title_slots_full" ? "สวมยศตกแต่งได้สูงสุด 4 ยศ (ไม่นับยศเลเวล)" : err || "ไม่สำเร็จ", false);
    await load();
  }

  const head = (
    <section className="page-head">
      <div>
        <h2 style={{ margin: 0 }}>ตกแต่งโปรไฟล์</h2>
        <p className="muted" style={{ margin: "6px 0 0" }}>
          ใส่ยศ · กรอบ · เอฟเฟกต์ — ยศเลเวล 1 ช่อง · ยศตกแต่งได้อีกสูงสุด 4
        </p>
      </div>
    </section>
  );

  if (guest) {
    return (
      <>
        {head}
        <div className="card empty">เข้าสู่ระบบด้วยบัญชีจริงเพื่อตกแต่งโปรไฟล์</div>
      </>
    );
  }

  const loading = status === "loading";
  const failed = status === "error";
  const eq = equipped || {};
  const countByKind = (kind) => (kind === "all" ? owned.length : owned.filter((x) => x.kind === kind).length);
  const filtered = kindFilter === "all" ? owned : owned.filter((x) => x.kind === kindFilter);

  function renderOwned() {
    if (loading) return <div className="loading">Loading…</div>;
    if (failed) return null;
    if (!owned.length) return <div className="empty">ยังไม่มีของตกแต่ง</div>;
    if (!filtered.length) {
      const label = KIND_LABEL[kindFilter] || "หมวดนี้";
      return <div className="empty">ยังไม่มี{label}ในคลัง</div>;
    }
    return filtered.map((item) => {
      const isOn =
        item.kind === "title" ? isTitleEquipped(eq, item.id) : !!(eq[item.kind] && eq[item.kind].id === item.id);
      const tier = String(item.tier || (item.meta && item.meta.tier) || "").toLowerCase();
      const showTier = (item.kind === "frame" || item.kind === "effect") && tier;
      const levelLocked = item.kind === "title" && isLevelTitleItem(item);
      const wearLabel = levelLocked
        ? isOn
          ? "ยศเลเวลสูงสุด"
          : "ยศเลเวล"
        : item.kind === "title" && isOn
          ? "ถอดยศ"
          : isOn
            ? "สวมอยู่"
            : "สวมใส่";
      const expire = expireLabel(item);
      return (
        <button
          key={item.id}
          type="button"
          className={"dec-inv-card" + (isOn ? " on" : "") + (levelLocked ? " locked" : "")}
          disabled={levelLocked}
          title={levelLocked ? "ยศเลเวลล็อกตามเลเวลสูงสุด ถอดไม่ได้" : undefined}
          onClick={() => equip(item)}
        >
          <div className="dec-inv-thumb">
            <Thumb item={item} user={user} />
          </div>
          <span className="tiny">{KIND_LABEL[item.kind] || item.kind}</span>
          {showTier ? <span className={"shop-tier-pill tier-" + tier}>{item.tierLabel || tier}</span> : null}
          <b>{item.name}</b>
          <span className="tiny muted">{sourceLabel(item)}</span>
          {expire ? <span className="tiny muted">{expire}</span> : null}
          <span className="dec-wear">{wearLabel}</span>
        </button>
      );
    });
  }

  return (
    <>
      {head}
      <p className={"msg" + (msg.ok ? " ok" : "")} id="decMsg">
        {msg.text}
      </p>
      <div className="dec-layout">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>ที่สวมอยู่</h3>
          <div id="decEquipped" className="dec-equipped">
            {loading ? (
              <div className="loading">Loading…</div>
            ) : failed ? (
              <div className="empty">โหลดไม่สำเร็จ</div>
            ) : (
              <EquippedPanel eq={eq} user={user} />
            )}
          </div>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>พรีวิวโปรไฟล์</h3>
          <div id="decPreview">
            {loading ? <div className="loading">Loading…</div> : failed ? null : <Preview user={user} eq={eq} />}
          </div>
        </div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>คลังของฉัน</h3>
        <p className="tiny muted" style={{ margin: "0 0 10px" }}>
          กดยศตกแต่งเพื่อสวม/ถอด (สูงสุด 4 ไม่นับยศเลเวล) · ยศเลเวลล็อกตามเลเวลสูงสุด ถอด/สลับไม่ได้
        </p>
        <div className="dec-kind-tabs" id="decKindTabs" role="tablist" aria-label="หมวดของตกแต่ง">
          {KIND_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={"dec-kind-tab" + (kindFilter === t.id ? " on" : "")}
              role="tab"
              aria-selected={kindFilter === t.id}
              onClick={() => setKindFilter(t.id)}
            >
              {t.label} <em>{countByKind(t.id)}</em>
            </button>
          ))}
        </div>
        <div id="decOwned" className="dec-inv-grid">
          {renderOwned()}
        </div>
      </div>
    </>
  );
}
