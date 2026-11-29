import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { modeCat, modeLabel } from "../lib/modes.js";
import { useCountdown } from "../lib/useCountdown.js";
import { CountdownBox, Podium } from "../components/RankParts.jsx";

const failed = () => ({ res: { ok: false }, data: null });
const safe = (p) => p.catch(failed);

function StatsSkeleton() {
  const labels = ["เกมที่เล่น", "ชั่วโมงเล่น", "ห้องที่สร้าง", "แต้มรวม"];
  return (
    <>
      {labels.map((l) => (
        <div className="stat" key={l}>
          <div className="label">{l}</div>
          <div className="value skeleton" style={{ height: 28, width: "40%" }} />
        </div>
      ))}
    </>
  );
}

export default function OverviewView({ user, openCreate, openRooms, summaryData }) {
  const name = (user && (user.displayName || user.username)) || "Player";
  const guest = !user || user.accountType === "guest";

  const [loaded, setLoaded] = useState(false);
  const [summary, setSummary] = useState(null);
  const [lb, setLb] = useState(null); // { res, data }
  const [items, setItems] = useState([]);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    (async () => {
      const [summaryRes, lbRes, actRes] = await Promise.all([
        summaryData
          ? Promise.resolve({ res: { ok: true }, data: summaryData })
          : safe(api("/api/v1/dashboard/summary", { method: "GET" })),
        guest
          ? Promise.resolve({ res: { ok: true }, data: { rows: [] } })
          : safe(api("/api/v1/leaderboard/weekly?sort=points&limit=3", { method: "GET" })),
        safe(api("/api/v1/dashboard/activity", { method: "GET" }))
      ]);
      if (cancelled) return;
      setSummary(summaryRes.data || null);
      setLb(lbRes);
      setItems((actRes.data && actRes.data.items) || []);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [guest, summaryData]);

  const resetsAt = !guest && lb && lb.data ? lb.data.resetsAt : null;
  const cd = useCountdown(resetsAt);

  const stats = (summary && summary.stats) || {};
  const lastGame = summary && summary.lastGame;

  const goRooms = () => {
    if (openRooms) openRooms();
    else location.hash = "#rooms";
  };

  function renderTop() {
    if (guest) return <div className="empty">เข้าสู่ระบบเพื่อดู Ranking</div>;
    if (!loaded) return <div className="loading">Loading…</div>;
    const rows = (lb && lb.data && lb.data.rows) || [];
    if (!lb.res.ok) return <div className="empty">โหลด Top ไม่ได้</div>;
    if (!rows.length) return <div className="empty">ยังไม่มี Top 3 สัปดาห์นี้</div>;
    return <Podium rows={rows} sort="points" label="Top 3 Weekly" />;
  }

  function renderLast() {
    if (!loaded) return <div className="loading">Loading…</div>;
    if (!lastGame) {
      return (
        <div className="empty">
          ยังไม่มีเกมล่าสุด{" "}
          <button
            type="button"
            className="btn sm"
            style={{ marginTop: 10 }}
            onClick={() => openCreate && openCreate()}
          >
            สร้างห้อง
          </button>
        </div>
      );
    }
    return (
      <>
        <div className="list">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <div>
              <b>{lastGame.roomName || "Room"}</b>
              <div className="tiny">
                {modeLabel(lastGame.gameMode)} · {lastGame.won ? "ชนะ" : "เล่น"} · {lastGame.points || 0} pts
              </div>
            </div>
            <span className="tiny">
              {lastGame.endedAt ? new Date(lastGame.endedAt).toLocaleString() : ""}
            </span>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn sm"
            onClick={() => openCreate && openCreate({ cat: modeCat(lastGame.gameMode) })}
          >
            เล่นเกมนี้อีก
          </button>
        </div>
      </>
    );
  }

  function renderActivity() {
    if (!loaded) {
      return (
        <>
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </>
      );
    }
    if (!items.length) return <div className="empty">ประวัติจะโชว์หลังจบเกมแรก</div>;
    return (
      <ul className="list">
        {items.map((it, i) => (
          <li key={it.id != null ? it.id : i}>
            <div className="grow">
              <b>{it.title}</b>
              <div className="tiny">{it.subtitle || ""}</div>
            </div>
            <span className="tiny">{it.when || ""}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <section className="welcome">
        <img className="welcome-mark" src="/images/numverse.png" alt="" aria-hidden="true" />
        <div className="welcome-copy">
          <p className="big">{guest ? "ยินดีต้อนรับ!" : "สวัสดี, " + name}</p>
          <p className="muted">
            {guest ? "เริ่มเล่นได้เลย หรือผูกบัญชีเพื่อเก็บสถิติ" : "พร้อมท้าเพื่อนอีกเกมไหม?"}
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn" onClick={goRooms}>
            ไปที่ห้องของฉัน
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              location.hash = "#library";
            }}
          >
            คลังเกม
          </button>
        </div>
      </section>

      <div className="stats-row" id="ovStats">
        {!loaded ? (
          <StatsSkeleton />
        ) : (
          <>
            <div className="stat">
              <div className="label">เกมที่เล่น</div>
              <div className="value">{stats.totalGames || 0}</div>
            </div>
            <div className="stat">
              <div className="label">ชั่วโมงเล่น</div>
              <div className="value">
                {stats.playHours != null
                  ? stats.playHours
                  : Math.round(((stats.playTimeSec || 0) / 3600) * 10) / 10}
              </div>
            </div>
            <div className="stat">
              <div className="label">ห้องที่สร้าง</div>
              <div className="value">{stats.roomsCreated || 0}</div>
            </div>
            <div className="stat">
              <div className="label">แต้มรวม</div>
              <div className="value">{stats.totalPoints || 0}</div>
            </div>
          </>
        )}
      </div>

      <div className="card ov-top-weekly" style={{ marginBottom: 18 }}>
        <a className="btn ghost sm ov-top-all" href="#ranking">
          ดูทั้งหมด
        </a>
        <div className="rank-podium-wrap">
          <h2 className="ov-top-title">Top Weekly</h2>
          <CountdownBox id="ovRankCd" parts={cd} hidden={guest} />
          <div id="ovTopRank">{renderTop()}</div>
        </div>
      </div>

      <div className="content-grid">
        <div className="card">
          <h2>เกมที่เล่นล่าสุด</h2>
          <div id="ovLast">{renderLast()}</div>
        </div>
        <div className="card">
          <h2>ประวัติล่าสุด</h2>
          <div id="ovActivity">{renderActivity()}</div>
        </div>
      </div>
    </>
  );
}
