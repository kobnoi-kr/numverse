import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { alertInsufficientPts, confirmDialog } from "../lib/dialogs.jsx";
import { ItemDesc } from "../components/ItemDesc.jsx";
import { Media, itemImage, usesSystemColor, usesSystemEffect } from "../lib/cosmetics.jsx";

const KIND_LABEL = { frame: "กรอบ", effect: "เอฟเฟกต์", service: "บริการ", helper: "ไอเทม" };

const KIND_TABS = [
  { id: "all", label: "ทั้งหมด" },
  { id: "frame", label: "กรอบ" },
  { id: "effect", label: "เอฟเฟกต์" },
  { id: "helper", label: "ไอเทม" },
  { id: "service", label: "บริการ" }
];

const TIERS = [
  { id: "all", label: "ทั้งหมด" },
  { id: "common", label: "Common" },
  { id: "uncommon", label: "Uncommon" },
  { id: "rare", label: "Rare" },
  { id: "epic", label: "Epic" },
  { id: "legendary", label: "Legendary" }
];

const BUY_ERRORS = {
  max_quantity: "มีไอเทมนี้ครบจำนวนสูงสุดแล้ว",
  already_owned: "มีของชิ้นนี้อยู่แล้ว",
  registered_required: "ต้องเข้าสู่ระบบด้วยบัญชีจริง",
  shop_disabled: "Shop ปิดอยู่"
};

const RENAME_ERRORS = {
  username_taken: "Username นี้มีคนใช้แล้ว",
  same_username: "เป็น username เดิมอยู่แล้ว",
  invalid_username: "Username ไม่ถูกต้อง",
  shop_disabled: "Shop ปิดอยู่"
};

function itemColor(item) {
  if (!item) return "#94a3b8";
  if (!usesSystemColor(item)) return "#94a3b8";
  if (item.meta && item.meta.color) return String(item.meta.color);
  if (String(item.cssClass || "").startsWith("frame-")) return "#fbbf24";
  if (String(item.cssClass || "").startsWith("effect-")) return "#a78bfa";
  return "#94a3b8";
}

function effectCls(item) {
  return usesSystemEffect(item) && item.cssClass ? " " + item.cssClass : "";
}

function HelperThumb({ item }) {
  const url = item && item.imageUrl ? String(item.imageUrl) : "";
  return url ? (
    <img className="shop-helper-img" src={url} alt={item.name} decoding="async" loading="lazy" />
  ) : (
    <div className="shop-helper-img shop-helper-fallback" aria-hidden="true">
      ?
    </div>
  );
}

function CosmeticThumb({ item, letter }) {
  const color = itemColor(item);
  const cls = effectCls(item);
  const img = itemImage(item);
  const L = letter || "N";
  if (item.kind === "frame") {
    return (
      <div className={"dec-card-thumb" + cls + (img ? " has-media" : "")} style={{ "--dec-accent": color }}>
        <Media url={img} kind="frame" removeOnError />
        <div className="dec-av-core">
          <span className="dec-av-letter">{L}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="dec-effect-shell">
      <div className={"dec-av-core" + cls + (img ? " has-media" : "")} style={{ "--dec-accent": color }}>
        <Media url={img} kind="effect" removeOnError />
        <span className="dec-av-letter">{L}</span>
      </div>
    </div>
  );
}

function ServiceThumb() {
  return (
    <div className="dec-card-thumb shop-service-thumb" style={{ "--dec-accent": "#60a5fa" }}>
      <div className="dec-av-core">
        <span className="dec-av-letter">@</span>
      </div>
    </div>
  );
}

function PreviewCard({ item, user }) {
  const name = (user && (user.displayName || user.username)) || "ผู้เล่น";
  const letter = String(name).slice(0, 1).toUpperCase();
  const color = itemColor(item);
  const cls = effectCls(item);
  const img = itemImage(item);
  if (item.kind === "effect") {
    return (
      <div className="shop-preview-stage">
        <div className="dec-effect-shell dec-preview-av">
          <div className={"dec-av-core" + cls + (img ? " has-media" : "")} style={{ "--dec-accent": color }}>
            <Media url={img} kind="effect" removeOnError />
            <span className="dec-av-letter">{letter}</span>
          </div>
        </div>
        <p className="tiny muted">พรีวิวเอฟเฟกต์บนโปรไฟล์</p>
      </div>
    );
  }
  return (
    <div className="shop-preview-stage">
      <div
        className={"dec-preview-card dec-profile-card" + cls + (img ? " has-media" : "")}
        style={{ "--dec-accent": color }}
      >
        <Media url={img} kind="frame" removeOnError />
        <div className="dec-preview-head">
          <div className="dec-effect-shell dec-preview-av">
            <div className="dec-av-core">
              <span className="dec-av-letter">{letter}</span>
            </div>
          </div>
          <div className="dec-preview-id">
            <b className="dec-preview-name">{name}</b>
            <span className="dec-preview-user">@{(user && user.username) || "player"}</span>
          </div>
        </div>
        <p className="tiny muted" style={{ margin: "12px 0 0" }}>
          พรีวิวกรอบบนการ์ดโปรไฟล์
        </p>
      </div>
    </div>
  );
}

const price = (it) => (it.shopPrice != null ? it.shopPrice + " pts" : "—");

export default function ShopView({ user, onSaved }) {
  const guest = !user || user.accountType === "guest";

  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [kindFilter, setKindFilter] = useState("all");
  const [tierFilter, setTierFilter] = useState("all");
  const [items, setItems] = useState([]);
  const [services, setServices] = useState([]);
  const [helpers, setHelpers] = useState([]);
  const [owned, setOwned] = useState(() => new Set());
  const [shopPts, setShopPts] = useState((user && user.shopPts) || 0);
  const [enabled, setEnabled] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [msg, setMsgState] = useState({ text: "", ok: false });
  const [busy, setBusy] = useState(false);
  const [newUsername, setNewUsername] = useState("");

  const alive = useRef(true);
  const setMsg = (text, ok) => setMsgState({ text: text || "", ok: !!ok });

  useEffect(() => {
    alive.current = true;
    (async () => {
      let out;
      try {
        out = await api("/api/v1/shop/catalog", { method: "GET" });
      } catch {
        out = { res: { ok: false }, data: null };
      }
      if (!alive.current) return;
      const { res, data } = out;
      if (!res.ok || !data) {
        setStatus("error");
        return;
      }
      const nextItems = Array.isArray(data.items) ? data.items : [];
      const nextServices = Array.isArray(data.services) ? data.services : [];
      const nextHelpers = Array.isArray(data.helpers) ? data.helpers : [];
      setEnabled(data.enabled !== false && !data.comingSoon);
      setItems(nextItems);
      setServices(nextServices);
      setHelpers(nextHelpers);
      setOwned(new Set(Array.isArray(data.ownedIds) ? data.ownedIds : []));
      if (data.shopPts != null) {
        setShopPts(data.shopPts);
        if (!user || user.shopPts !== data.shopPts) publishUser({ shopPts: data.shopPts });
      }
      const first = nextItems.concat(nextHelpers, nextServices)[0];
      if (first) setSelectedId(first.id);
      setStatus("ready");
    })();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The vanilla view mutated `user` and called paintUser(); hand changes up via onSaved instead.
  function publishUser(patch) {
    if (typeof onSaved === "function" && user) onSaved({ ...user, ...patch });
  }

  const catalog = items.concat(helpers, services);
  const list = catalog.filter((it) => {
    if (kindFilter !== "all" && it.kind !== kindFilter) return false;
    if (it.kind === "service" || it.kind === "helper") return true;
    if (tierFilter !== "all" && (it.tier || "common") !== tierFilter) return false;
    return true;
  });
  const sel = catalog.find((x) => x.id === selectedId) || list[0] || null;

  async function buy() {
    if (!sel) return;
    if (!(await confirmDialog(`ซื้อ「${sel.name}」ราคา ${sel.shopPrice} pts?`))) return;
    setBusy(true);
    const isHelper = sel.kind === "helper";
    const { res, data } = await api(isHelper ? "/api/v1/inventory/buy" : "/api/v1/shop/buy", {
      method: "POST",
      body: JSON.stringify(isHelper ? { itemId: sel.id } : { cosmeticId: sel.id })
    });
    if (!alive.current) return;
    if (!res.ok) {
      const err = (data && data.error) || "";
      if (err === "insufficient_pts") {
        await alertInsufficientPts({
          need: sel.shopPrice,
          have: data && data.shopPts != null ? data.shopPts : shopPts
        });
        if (alive.current) setBusy(false);
        return;
      }
      setMsg(BUY_ERRORS[err] || "ซื้อไม่สำเร็จ", false);
      setBusy(false);
      return;
    }
    const nextPts = data && data.shopPts != null ? data.shopPts : shopPts - (sel.shopPrice || 0);
    setShopPts(nextPts);
    publishUser({ shopPts: nextPts });
    if (isHelper) {
      const qty = data && data.quantity != null ? data.quantity : (Number(sel.quantity) || 0) + 1;
      setHelpers((hs) => hs.map((h) => (h.id === sel.id ? { ...h, quantity: qty } : h)));
      setMsg("ซื้อสำเร็จ — ไอเทมอยู่ในเมนู กระเป๋า", true);
    } else {
      setOwned((s) => new Set(s).add(sel.id));
      setMsg("ซื้อสำเร็จ — ไปสวมใส่ได้ที่เมนู ตกแต่ง", true);
    }
    setBusy(false);
  }

  async function rename() {
    if (!sel) return;
    const next = String(newUsername || "").trim();
    if (!/^[a-zA-Z0-9._-]{2,64}$/.test(next)) {
      setMsg("Username ใช้ได้แค่ a–z 0–9 . _ - และยาว 2–64 ตัว", false);
      return;
    }
    if (!(await confirmDialog(`จ่าย ${sel.shopPrice} pts เพื่อเปลี่ยนเป็น @${next}?`))) return;
    setBusy(true);
    const { res, data } = await api("/api/v1/shop/username", {
      method: "POST",
      body: JSON.stringify({ username: next })
    });
    if (!alive.current) return;
    if (!res.ok) {
      const err = (data && data.error) || "";
      if (err === "insufficient_pts") {
        await alertInsufficientPts({
          need: sel.shopPrice,
          have: data && data.shopPts != null ? data.shopPts : shopPts
        });
        if (alive.current) setBusy(false);
        return;
      }
      setMsg(RENAME_ERRORS[err] || "เปลี่ยนไม่สำเร็จ", false);
      setBusy(false);
      return;
    }
    const nextPts = data.shopPts != null ? data.shopPts : shopPts - (sel.shopPrice || 0);
    setShopPts(nextPts);
    if (data.user) {
      if (typeof onSaved === "function") {
        onSaved({ ...user, ...data.user, username: data.user.username, shopPts: nextPts });
      }
    } else {
      publishUser({ username: data.username || next, shopPts: nextPts });
    }
    setMsg("เปลี่ยน username เป็น @" + (data.username || next) + " แล้ว (ถาวร)", true);
    setNewUsername("");
    setBusy(false);
  }

  function renderPreview() {
    if (!sel) return <p className="empty">เลือกสินค้าเพื่อดูพรีวิว</p>;

    if (sel.kind === "service" && sel.id === "service.username") {
      return (
        <div className="shop-preview-meta">
          <span className="shop-tier-pill tier-rare">บริการ</span>
          <b>{sel.name}</b>
          <p className="muted tiny" style={{ margin: "6px 0 0" }}>
            {sel.description || ""}
          </p>
          <p className="tiny muted" style={{ margin: "8px 0 0" }}>
            ตอนนี้: <b>@{(user && user.username) || "—"}</b>
          </p>
          <p className="shop-preview-price">{price(sel)}</p>
          {guest ? (
            <p className="tiny muted">เข้าสู่ระบบด้วยบัญชีจริงเพื่อใช้บริการ</p>
          ) : (
            <>
              <label className="tiny" style={{ display: "block", marginTop: 10 }}>
                Username ใหม่
                <input
                  className="input"
                  id="shopUsernameInput"
                  maxLength={64}
                  placeholder="เช่น kim_01"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                />
              </label>
              <p className="tiny muted" style={{ margin: "6px 0 0" }}>
                ใช้ a–z, 0–9, . _ - · ยาว 2–64 ตัว · เปลี่ยนแล้วไม่โรลแบค
              </p>
              <div className="shop-preview-actions" style={{ marginTop: 12 }}>
                <button type="button" className="btn" id="shopRenameBtn" disabled={busy} onClick={rename}>
                  จ่าย {sel.shopPrice} pts แล้วเปลี่ยน
                </button>
              </div>
            </>
          )}
        </div>
      );
    }

    if (sel.kind === "helper") {
      return (
        <>
          <div className="shop-preview-stage">
            <HelperThumb item={sel} />
          </div>
          <div className="shop-preview-meta">
            <span className="shop-tier-pill tier-rare">ไอเทม</span>
            <b>{sel.name}</b>
            <ItemDesc item={sel} />
            <p className="tiny muted" style={{ margin: "8px 0 0" }}>
              ในกระเป๋า: <b>×{Number(sel.quantity) || 0}</b>
            </p>
            <p className="shop-preview-price">{price(sel)}</p>
          </div>
          <div className="shop-preview-actions">
            {guest ? (
              <p className="tiny muted">เข้าสู่ระบบด้วยบัญชีจริงเพื่อซื้อ</p>
            ) : (
              <>
                <button type="button" className="btn" id="shopBuyBtn" disabled={busy} onClick={buy}>
                  ซื้อ {sel.shopPrice != null ? sel.shopPrice + " pts" : ""}
                </button>{" "}
                <a className="btn ghost" href="#inventory">
                  ดูกระเป๋า
                </a>
              </>
            )}
          </div>
        </>
      );
    }

    return (
      <>
        <PreviewCard item={sel} user={user} />
        <div className="shop-preview-meta">
          <span className={"shop-tier-pill tier-" + (sel.tier || "common")}>
            {sel.tierLabel || sel.tier || "Common"}
          </span>
          <b>{sel.name}</b>
          <p className="muted tiny" style={{ margin: "6px 0 0" }}>
            {sel.description || ""}
          </p>
          <p className="shop-preview-price">{price(sel)}</p>
        </div>
        <div className="shop-preview-actions">
          {guest ? (
            <p className="tiny muted">เข้าสู่ระบบด้วยบัญชีจริงเพื่อซื้อ</p>
          ) : owned.has(sel.id) ? (
            <>
              <button type="button" className="btn" disabled>
                มีในคลังแล้ว
              </button>{" "}
              <a className="btn ghost" href="#decorate">
                ไปตกแต่ง
              </a>
            </>
          ) : (
            <button type="button" className="btn" id="shopBuyBtn" disabled={busy} onClick={buy}>
              ซื้อ {sel.shopPrice != null ? sel.shopPrice + " pts" : ""}
            </button>
          )}
        </div>
      </>
    );
  }

  function renderBody() {
    if (status === "loading") return <div className="loading">Loading…</div>;
    if (status === "error") return <div className="empty">โหลด Shop ไม่ได้</div>;

    if (!enabled) {
      const isAdmin = !!(user && (user.role === "SUPER_ADMIN" || user.role === "ADMIN"));
      return (
        <div className="card shop-soon">
          <h3 style={{ marginTop: 0 }}>Shop ปิดชั่วคราว</h3>
          <p className="muted" style={{ margin: 0 }}>
            แอดมินยังไม่เปิดขาย — กลับมาดูใหม่ภายหลัง
          </p>
          {isAdmin ? (
            <p className="tiny" style={{ margin: "12px 0 0" }}>
              เปิดได้ที่ <a href="/admin#shop">Admin → Shop</a> แล้วกด「เปิด Shop ตอนนี้」หรือติ๊ก「เปิดระบบ Shop /
              ให้ pts」แล้วบันทึก
            </p>
          ) : null}
        </div>
      );
    }

    const letter = ((user && (user.displayName || user.username)) || "N").slice(0, 1);
    return (
      <div className="shop-layout">
        <div className="card shop-catalog-card">
          <div className="shop-filters">
            <div className="shop-tabs" role="tablist" aria-label="ประเภท">
              {KIND_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={"shop-tab" + (kindFilter === t.id ? " on" : "")}
                  onClick={() => setKindFilter(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="shop-tier-tabs" role="tablist" aria-label="Tier">
              {TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={"shop-tier-tab tier-" + t.id + (tierFilter === t.id ? " on" : "")}
                  onClick={() => setTierFilter(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          {list.length ? (
            <div className="shop-grid">
              {list.map((it) => {
                const isService = it.kind === "service";
                const isHelper = it.kind === "helper";
                const isOwned = !isService && !isHelper && owned.has(it.id);
                const on = !!sel && sel.id === it.id;
                const tierId = isHelper ? "rare" : it.tier || "common";
                return (
                  <button
                    key={it.id}
                    type="button"
                    className={"shop-card tier-" + tierId + (on ? " on" : "") + (isOwned ? " owned" : "")}
                    onClick={() => setSelectedId(it.id)}
                  >
                    {isService ? (
                      <ServiceThumb />
                    ) : isHelper ? (
                      <div className="shop-card-thumb">
                        <HelperThumb item={it} />
                      </div>
                    ) : (
                      <div className="shop-card-thumb">
                        <CosmeticThumb item={it} letter={letter} />
                      </div>
                    )}
                    <span className={"shop-tier-pill tier-" + tierId}>
                      {isService ? "บริการ" : isHelper ? "ไอเทม" : it.tierLabel || it.tier || "Common"}
                    </span>
                    <span className="tiny">{KIND_LABEL[it.kind] || it.kind}</span>
                    <b>{it.name}</b>
                    <span className="shop-price">{price(it)}</span>
                    {isOwned ? <span className="shop-owned-tag">มีแล้ว</span> : null}
                    {isHelper && Number(it.quantity) > 0 ? (
                      <span className="shop-owned-tag">มี ×{Number(it.quantity)}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="empty">ยังไม่มีสินค้าในหมวดนี้</p>
          )}
        </div>
        <div className="card shop-preview-card">
          <h3 style={{ marginTop: 0 }}>พรีวิว</h3>
          {renderPreview()}
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="page-head">
        <div>
          <h2 style={{ margin: 0 }}>Shop</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            ซื้อกรอบ · เอฟเฟกต์ · ไอเทมช่วยเล่น · เปลี่ยน username ด้วย pts
          </p>
        </div>
        <div className="shop-balance" id="shopBalance" title="คะแนน Shop">
          {Number(shopPts) || 0} pts
        </div>
      </section>
      <p className={"msg" + (msg.ok ? " ok" : "")} id="shopMsg">
        {msg.text}
      </p>
      <div id="shopBody">{renderBody()}</div>
    </>
  );
}
