// Shared pieces for the Ranking view and the Overview "Top Weekly" card.

const pad2 = (n) => String(n).padStart(2, "0");

export function RankAvatar({ row, size }) {
  const cls = size === "lg" ? "rank-av lg" : "rank-av";
  if (row && row.avatarUrl) {
    return <img className={cls} src={row.avatarUrl} alt="" referrerPolicy="no-referrer" />;
  }
  const ch = ((row && row.displayName) || "?").slice(0, 1).toUpperCase();
  return <div className={cls + " ph"}>{ch}</div>;
}

export function metricValue(row, sort) {
  if (sort === "wins") return String(row.gamesWon || 0);
  if (sort === "winRate") return (row.winRate || 0) + "%";
  if (sort === "games") return String(row.totalGames || 0);
  return String(row.totalPoints || 0);
}

export function metricLabel(sort) {
  if (sort === "wins") return "ชนะ";
  if (sort === "winRate") return "Win rate";
  if (sort === "games") return "เกม";
  return "แต้ม";
}

export function CountdownBox({ parts, hidden, id }) {
  return (
    <div className={"rank-cal-cd" + (hidden ? " hidden" : "")} id={id} aria-label="นับถอยหลัง">
      <div className="rank-cal-unit">
        <b>{pad2(parts.d)}</b>
        <span>วัน</span>
      </div>
      <div className="rank-cal-unit">
        <b>{pad2(parts.h)}</b>
        <span>ชม</span>
      </div>
      <div className="rank-cal-unit">
        <b>{pad2(parts.m)}</b>
        <span>นาที</span>
      </div>
      <div className="rank-cal-unit">
        <b>{pad2(parts.s)}</b>
        <span>วิ</span>
      </div>
    </div>
  );
}

export function RankRow({ row, sort, meId }) {
  const mine = !!(meId && row.userId === meId);
  return (
    <div className={"rank-row" + (mine ? " is-me" : "")}>
      <span className="rank-pos">#{row.rank != null ? row.rank : "—"}</span>
      <RankAvatar row={row} />
      <span className="rank-meta">
        <span className="rank-name">
          {row.displayName || "ผู้เล่น"}
          {mine ? (
            <>
              {" "}
              <span className="rank-you">คุณ</span>
            </>
          ) : null}
        </span>
        <span className="rank-sub">
          {row.totalGames || 0} เกม · {row.gamesWon || 0} ชนะ · {row.winRate || 0}%
        </span>
      </span>
      <span className="rank-score">
        <b>{metricValue(row, sort)}</b>
        <span className="tiny">{metricLabel(sort)}</span>
      </span>
    </div>
  );
}

function PodiumSlot({ row, place, sort, meId }) {
  const placeClass = place === 1 ? "gold" : place === 2 ? "silver" : "bronze";
  if (!row) {
    return (
      <div className={`podium-slot ${placeClass} empty`}>
        <div className="podium-medal">#{place}</div>
        <div className="rank-av lg ph">?</div>
        <div className="podium-name">—</div>
        <div className="podium-score">ยังว่าง</div>
      </div>
    );
  }
  const mine = !!(meId && row.userId === meId);
  return (
    <div className={`podium-slot ${placeClass}${mine ? " is-me" : ""}`}>
      <div className="podium-medal">#{place}</div>
      <RankAvatar row={row} size="lg" />
      <div className="podium-name">
        {row.displayName || "ผู้เล่น"}
        {mine ? (
          <>
            {" "}
            <span className="rank-you">คุณ</span>
          </>
        ) : null}
      </div>
      <div className="podium-score">
        <b>{metricValue(row, sort)}</b> {metricLabel(sort)}
      </div>
      <div className="podium-sub">
        {row.gamesWon || 0} ชนะ · {row.totalGames || 0} เกม
      </div>
    </div>
  );
}

/** Visual order: 2 (left) · 1 (center) · 3 (right). */
export function Podium({ rows, sort = "points", meId, label = "Top 3" }) {
  const top1 = rows.find((r) => r.rank === 1) || rows[0] || null;
  const top2 = rows.find((r) => r.rank === 2) || rows[1] || null;
  const top3 = rows.find((r) => r.rank === 3) || rows[2] || null;
  return (
    <div className="podium" aria-label={label}>
      <PodiumSlot row={top2} place={2} sort={sort} meId={meId} />
      <PodiumSlot row={top1} place={1} sort={sort} meId={meId} />
      <PodiumSlot row={top3} place={3} sort={sort} meId={meId} />
    </div>
  );
}
