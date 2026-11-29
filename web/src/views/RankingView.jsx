import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useCountdown } from "../lib/useCountdown.js";
import { CountdownBox, Podium, RankRow } from "../components/RankParts.jsx";

const SORTS = [
  { id: "points", label: "แต้ม" },
  { id: "wins", label: "ชนะ" },
  { id: "winRate", label: "Win rate" },
  { id: "games", label: "เกม" }
];

export default function RankingView({ user }) {
  const registered = !!(user && user.accountType === "registered");
  const meId = user && user.id;

  const [period, setPeriod] = useState("weekly");
  const [sort, setSort] = useState("points");
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", rows: [], me: null });
  const [resetsAt, setResetsAt] = useState(null);

  // Reload when the countdown reaches the reset time.
  const onExpire = useCallback(() => setReloadKey((k) => k + 1), []);
  const cd = useCountdown(registered ? resetsAt : null, onExpire);

  useEffect(() => {
    if (!registered) return undefined;
    let cancelled = false;
    setState({ status: "loading", rows: [], me: null });
    (async () => {
      const qs = new URLSearchParams({ sort, limit: "50" });
      let out;
      try {
        out = await api(`/api/v1/leaderboard/${period}?${qs}`, { method: "GET" });
      } catch {
        out = { res: { ok: false }, data: null };
      }
      if (cancelled) return;
      const { res, data } = out;
      if (!res.ok || !data) {
        setState({ status: "error", rows: [], me: null });
        return;
      }
      setResetsAt(data.resetsAt || null);
      setState({ status: "ready", rows: data.rows || [], me: data.me || null });
    })();
    return () => {
      cancelled = true;
    };
  }, [registered, period, sort, reloadKey]);

  const head = (
    <div className="page-head">
      <div>
        <h2 style={{ margin: 0 }}>Ranking</h2>
        <p className="muted" style={{ margin: "6px 0 0" }}>
          จัดอันดับท็อปแรงค์ · ตามเวลาไทย
        </p>
      </div>
    </div>
  );

  if (!registered) {
    return (
      <>
        {head}
        <div className="card empty">
          เข้าสู่ระบบด้วยบัญชีจริงเพื่อดู Ranking
          <br />
          <a className="btn sm" href="#profile" style={{ marginTop: 12, display: "inline-flex" }}>
            ไปที่ Profile
          </a>
        </div>
      </>
    );
  }

  const { status, rows, me } = state;
  const top = rows.filter((r) => r.rank >= 1 && r.rank <= 3);
  const rest = rows.filter((r) => r.rank > 3);

  let podiumBody = null;
  if (status === "loading") podiumBody = <div className="loading">Loading…</div>;
  else if (status === "ready") {
    podiumBody = top.length ? (
      <Podium rows={top} sort={sort} meId={meId} label="Top 3" />
    ) : (
      <div className="card empty">ยังไม่มี Top 3 ในช่วงนี้ — เล่นเกมจนจบเพื่อขึ้นโพเดียม</div>
    );
  }

  let listBody;
  if (status === "loading") listBody = <div className="loading">Loading…</div>;
  else if (status === "error") listBody = <div className="empty">โหลด Ranking ไม่ได้</div>;
  else if (!rest.length) {
    listBody = top.length ? (
      <div className="empty tiny" style={{ margin: 0 }}>
        ยังไม่มีอันดับ 4 ลงไป
      </div>
    ) : (
      <div className="empty">ยังไม่มีสถิติในช่วงนี้</div>
    );
  } else {
    listBody = (
      <div className="rank-list">
        {rest.map((r, i) => (
          <RankRow key={r.userId != null ? r.userId : i} row={r} sort={sort} meId={meId} />
        ))}
      </div>
    );
  }

  let meBody = null;
  if (status === "ready" && me) {
    if (me.rank != null && me.rank > rows.length) {
      meBody = (
        <>
          <div className="rank-me-label">อันดับของคุณ</div>
          <RankRow row={me} sort={sort} meId={meId} />
        </>
      );
    } else if (me.rank == null) {
      meBody = (
        <div className="empty tiny" style={{ margin: 0, padding: "8px 0" }}>
          คุณยังไม่มีเกมในช่วงนี้
        </div>
      );
    }
  }

  return (
    <>
      {head}
      <div className="rank-controls">
        <div className="rank-tabs" role="tablist" aria-label="ช่วงเวลา">
          <button
            type="button"
            className={"rank-tab" + (period === "weekly" ? " on" : "")}
            onClick={() => setPeriod("weekly")}
          >
            Weekly
          </button>
          <button
            type="button"
            className={"rank-tab" + (period === "monthly" ? " on" : "")}
            onClick={() => setPeriod("monthly")}
          >
            Monthly
          </button>
        </div>
        <div className="rank-sorts" role="group" aria-label="จัดด้วย">
          {SORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={"rank-chip" + (sort === s.id ? " on" : "")}
              onClick={() => setSort(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="rank-podium-wrap">
        <CountdownBox id="rankCooldown" parts={cd} />
        <div id="rankPodium">{podiumBody}</div>
      </div>
      <div className="card rank-card">
        <div className="rank-rest-label">อันดับ 4 ลงไป</div>
        <div id="rankList">{listBody}</div>
        <div id="rankMe" className={"rank-me" + (meBody ? "" : " hidden")}>
          {meBody}
        </div>
      </div>
    </>
  );
}
