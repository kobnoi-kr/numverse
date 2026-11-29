import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { ItemDesc } from "../components/ItemDesc.jsx";

function ItemThumb({ item }) {
  const url = item && item.imageUrl ? String(item.imageUrl) : "";
  return url ? (
    <img className="inv-card-img" src={url} alt={item.name} decoding="async" loading="lazy" />
  ) : (
    <div className="inv-card-img inv-card-fallback" aria-hidden="true">
      ?
    </div>
  );
}

export default function InventoryView({ user }) {
  const guest = !user || user.accountType === "guest";
  const [state, setState] = useState({ status: "loading", items: [] });

  useEffect(() => {
    if (guest) return undefined;
    let cancelled = false;
    setState({ status: "loading", items: [] });
    api("/api/v1/inventory/me", { method: "GET" })
      .catch(() => ({ res: { ok: false }, data: null }))
      .then(({ res, data }) => {
        if (cancelled) return;
        if (!res.ok || !data) setState({ status: "error", items: [] });
        else setState({ status: "ready", items: Array.isArray(data.items) ? data.items : [] });
      });
    return () => {
      cancelled = true;
    };
  }, [guest]);

  let body;
  if (guest) {
    body = <div className="card empty">เข้าสู่ระบบด้วยบัญชีจริงเพื่อใช้กระเป๋าไอเทม</div>;
  } else if (state.status === "loading") {
    body = (
      <div id="invBody">
        <div className="loading">Loading…</div>
      </div>
    );
  } else if (state.status === "error") {
    body = (
      <div id="invBody">
        <div className="card empty">โหลดกระเป๋าไม่ได้</div>
      </div>
    );
  } else if (!state.items.length) {
    body = (
      <div id="invBody">
        <div className="card empty">
          ยังไม่มีไอเทม — ซื้อได้ที่ <a href="#shop">Shop</a>
        </div>
      </div>
    );
  } else {
    body = (
      <div id="invBody">
        <div className="inv-grid">
          {state.items.map((it, i) => (
            <article className="card inv-card" key={it.id != null ? it.id : i}>
              <div className="inv-card-thumb">
                <ItemThumb item={it} />
                <span className="inv-qty">×{Number(it.quantity) || 0}</span>
              </div>
              <b>{it.name}</b>
              <ItemDesc item={it} />
            </article>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="page-head">
        <div>
          <h2 style={{ margin: 0 }}>กระเป๋า</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            ไอเทมช่วยเล่นที่คุณมี
          </p>
        </div>
        <a className="btn ghost sm" href="#shop">
          ไปร้านค้า
        </a>
      </section>
      {body}
    </>
  );
}
