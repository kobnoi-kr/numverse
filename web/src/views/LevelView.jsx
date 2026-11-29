import { useEffect, useState } from "react";
import { api } from "../lib/api.js";

const PAGE_SIZE = 10;

function pageOfLevel(tiers, level) {
  const idx = Math.max(0, (tiers || []).findIndex((t) => t.level === level));
  return Math.floor(idx / PAGE_SIZE) + 1;
}

function Head() {
  return (
    <section className="page-head">
      <div>
        <h2 style={{ margin: 0 }}>Level</h2>
        <p className="muted" style={{ margin: "6px 0 0" }}>
          ดูเลเวล · ยศ · EXP ไปขั้นถัดไป
        </p>
      </div>
    </section>
  );
}

function LevelBody({ p }) {
  const tiers = Array.isArray(p.tiers) ? p.tiers : [];
  const totalPages = Math.max(1, Math.ceil(tiers.length / PAGE_SIZE));
  const [page, setPage] = useState(() => Math.min(totalPages, Math.max(1, pageOfLevel(tiers, p.level))));

  const nextLabel = p.maxed ? "ถึงเลเวลสูงสุดแล้ว" : `ไป Level ${p.nextLevel} · ${p.nextTitle || ""}`;
  const barWidth = p.maxed ? 100 : Math.max(0, Math.min(100, Number(p.progressPct) || 0));
  const expText = p.maxed ? `${p.exp} EXP รวม` : `${p.currentExp} / ${p.nextExp} EXP`;
  const rewards = p.rewards || {};

  const start = (page - 1) * PAGE_SIZE;
  const slice = tiers.slice(start, start + PAGE_SIZE);
  const from = start + 1;
  const to = Math.min(tiers.length, start + PAGE_SIZE);

  return (
    <>
      <div className="card level-hero">
        <div className="level-hero-top">
          <div className="level-badge" style={{ "--lv-color": p.color }}>
            <span className="tiny">LEVEL</span>
            <b>{p.level}</b>
          </div>
          <div className="level-hero-meta">
            <div className="level-title-pill" style={{ borderColor: p.color, color: p.color }}>
              {p.title}
            </div>
            <p className="muted" style={{ margin: "8px 0 0" }}>
              {nextLabel}
            </p>
          </div>
        </div>
        <div className="level-bar-wrap">
          <div className="level-bar-labels">
            <span>EXP</span>
            <span>{expText}</span>
          </div>
          <div className="level-bar" aria-hidden="true">
            <div className="level-bar-fill" style={{ width: `${barWidth}%`, background: p.color }} />
          </div>
        </div>
        <p className="tiny muted" style={{ margin: "12px 0 0" }}>
          ได้ EXP จากการเล่นจบเกม · เล่น +{rewards.expPlay} · ชนะ +{rewards.expWin}
        </p>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div
          className="row-between"
          style={{ alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}
        >
          <h3 style={{ margin: 0 }}>ตารางยศ</h3>
          <span className="tiny muted">หน้าละ {PAGE_SIZE} เลเวล</span>
        </div>
        <div className="level-tier-list" id="levelTierList">
          {slice.map((t) => (
            <div
              key={t.level}
              className={"level-tier" + (t.level === p.level ? " on" : "")}
              style={{ "--lv-color": t.color }}
            >
              <span className="level-tier-lv">Lv.{t.level}</span>
              <span className="level-tier-title" style={{ color: t.color }}>
                {t.title}
              </span>
              <span className="tiny muted">{t.exp} EXP</span>
            </div>
          ))}
        </div>
        <div className={"level-pager" + (totalPages <= 1 ? " hidden" : "")} id="levelPager">
          {totalPages > 1 ? (
            <>
              <button
                type="button"
                className="btn ghost sm"
                disabled={page <= 1}
                onClick={() => setPage((n) => Math.max(1, n - 1))}
              >
                ก่อนหน้า
              </button>
              <span className="tiny">
                หน้า {page}/{totalPages} · Lv.{from}–{to}
              </span>
              <button
                type="button"
                className="btn ghost sm"
                disabled={page >= totalPages}
                onClick={() => setPage((n) => Math.min(totalPages, n + 1))}
              >
                ถัดไป
              </button>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}

export default function LevelView({ user }) {
  const guest = !user || user.accountType === "guest";
  const [state, setState] = useState({ status: "loading", progress: null });

  useEffect(() => {
    if (guest) return undefined;
    let cancelled = false;
    setState({ status: "loading", progress: null });
    api("/api/v1/levels/me", { method: "GET" })
      .catch(() => ({ res: { ok: false }, data: null }))
      .then(({ res, data }) => {
        if (cancelled) return;
        if (!res.ok || !data || !data.progress) setState({ status: "error", progress: null });
        else setState({ status: "ready", progress: data.progress });
      });
    return () => {
      cancelled = true;
    };
  }, [guest]);

  let body;
  if (guest) {
    body = <div className="card empty">เข้าสู่ระบบด้วยบัญชีจริงเพื่อเก็บ Level / EXP</div>;
  } else if (state.status === "loading") {
    body = (
      <div id="levelRoot">
        <div className="card">
          <div className="loading">Loading…</div>
        </div>
      </div>
    );
  } else if (state.status === "error") {
    body = (
      <div id="levelRoot">
        <div className="card empty">โหลด Level ไม่สำเร็จ</div>
      </div>
    );
  } else {
    body = (
      <div id="levelRoot">
        <LevelBody p={state.progress} />
      </div>
    );
  }

  return (
    <>
      <Head />
      {body}
    </>
  );
}
