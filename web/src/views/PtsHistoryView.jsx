import { useEffect, useState } from "react";
import { api } from "../lib/api.js";

const KIND_LABELS = {
  win: "ได้รับจากชนะเกม",
  admin_grant: "แอดมินเพิ่มให้",
  buy_helper: "ซื้อไอเทม",
  buy_cosmetic: "ซื้อของตกแต่ง",
  buy_username: "เปลี่ยน username"
};

function kindLabel(kind) {
  return KIND_LABELS[kind] || kind || "อื่นๆ";
}

function formatWhen(iso) {
  try {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return "—";
    return d.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return "—";
  }
}

export default function PtsHistoryView({ user }) {
  const guest = !user || user.accountType === "guest";
  const [state, setState] = useState({ status: "loading", rows: [], shopPts: null });

  useEffect(() => {
    if (guest) return undefined;
    let cancelled = false;
    setState({ status: "loading", rows: [], shopPts: null });
    api("/api/v1/shop/pts-history?limit=80", { method: "GET" })
      .catch(() => ({ res: { ok: false }, data: null }))
      .then(({ res, data }) => {
        if (cancelled) return;
        if (!res.ok || !data) {
          setState({ status: "error", rows: [], shopPts: null });
          return;
        }
        setState({
          status: "ready",
          rows: Array.isArray(data.rows) ? data.rows : [],
          shopPts: data.shopPts != null ? data.shopPts : (user && user.shopPts) || 0
        });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest]);

  let body;
  if (guest) {
    body = <div className="empty">เข้าสู่ระบบด้วยบัญชีจริงเพื่อดูประวัติ pts</div>;
  } else if (state.status === "loading") {
    body = <div className="loading">Loading…</div>;
  } else if (state.status === "error") {
    body = <div className="empty">โหลดประวัติไม่สำเร็จ</div>;
  } else if (!state.rows.length) {
    body = <div className="empty">ยังไม่มีประวัติ pts — ชนะเกมหรือซื้อของใน Shop เพื่อเริ่มบันทึก</div>;
  } else {
    body = (
      <div className="card pts-hist-card">
        <ul className="pts-hist-list">
          {state.rows.map((row, i) => {
            const delta = Number(row.delta) || 0;
            const gain = delta > 0;
            return (
              <li
                key={row.id != null ? row.id : i}
                className={"pts-hist-row " + (gain ? "is-gain" : "is-spend")}
              >
                <div className="pts-hist-main">
                  <b>{row.title || kindLabel(row.kind)}</b>
                  <span className="tiny muted">
                    {kindLabel(row.kind)} · {formatWhen(row.createdAt)}
                  </span>
                </div>
                <div className="pts-hist-amt">
                  <b className="pts-delta">
                    {gain ? "+" : ""}
                    {delta}
                  </b>
                  <span className="tiny muted">เหลือ {Number(row.balance) || 0}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2 style={{ margin: 0 }}>ประวัติ pts</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            บันทึกการได้รับ · การซื้อ · และการเพิ่มจากแอดมิน
          </p>
        </div>
        <div className="shop-balance" id="ptsHistBalance" title="คะแนน Shop">
          {Number(state.shopPts) || 0} pts
        </div>
      </div>
      <div id="ptsHistBody">{body}</div>
    </>
  );
}
