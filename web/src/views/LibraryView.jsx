import { useEffect, useMemo, useRef, useState } from "react";
import { api, playUrl } from "../lib/api.js";
import { isElevatedAdmin } from "../lib/session.js";

// Offline catalog used when /api/v1/games/catalog is unavailable.
const FALLBACK = [
  {
    id: "secret",
    name: "หาเลข",
    nameEn: "Don't Get The Secret",
    category: "numbers",
    categoryLabel: "ตัวเลข",
    maxPlayers: 12,
    description: "ห้ามโดนเลขลับ — ทายช่วงและหลบเลขที่ถูกสุ่มไว้",
    howTo: "ตั้งช่วงตัวเลข แล้วผลัดกันเลือกเลข ใครโดนเลขลับจะแพ้รอบนั้น",
    popular: true
  },
  {
    id: "wheel",
    name: "วงล้อ",
    nameEn: "Number Wheel",
    category: "wheel",
    categoryLabel: "วงล้อ",
    maxPlayers: 12,
    description: "หมุนวงล้อสุ่มเลข ใครโดนเลขของตัวเองจะออกจากเกม",
    howTo: "หมุนวงล้อทีละครั้ง ถ้าวงล้อชี้เลขของคุณจะตกรอบ",
    popular: true
  },
  {
    id: "snake",
    name: "บันไดงู",
    nameEn: "Snake & Ladders",
    category: "board",
    categoryLabel: "กระดาน",
    maxPlayers: 6,
    description: "ทอยลูกเต๋า ปีนบันได เลี่ยงงู — ใครถึงช่อง 100 ก่อนชนะ",
    howTo:
      "ผลัดกันทอยลูกเต๋า เดินตามกระดาน เจอบันไดขึ้น เจองูลง ต้องทอยพอดีถึง 100 — เปิดเล่นอัตโนมัติได้ สูงสุด 6 คน",
    popular: true,
    beta: true
  },
  {
    id: "imposter",
    name: "Imposter",
    nameEn: "Find the Imposter",
    category: "social",
    categoryLabel: "สืบหา",
    maxPlayers: 8,
    description: "หาคนที่เป็น Imposter — คุย โหวต และจับคนร้ายก่อนสายเกินแก้",
    howTo:
      "ผู้เล่น 4–8 คน จั่วการ์ดปิดตาทีละคน ได้บทบาททีมปกติหรือ Imposter\nทีมปกติเห็นคำศัพท์ Imposter ไม่เห็นคำ หรือเห็นแค่หมวด ถ้าโฮสต์เปิดไว้\nจากนั้นให้คำใบ้ทีละคน วนจากคนแรกถึงคนท้ายตามจำนวนรอบที่ตั้ง ห้ามพิมพ์คำศัพท์ตรงๆ ข้ามตาได้\nครบรอบแล้วคุยในแชทช่วง Discussion แล้วโหวตครั้งเดียว โหวตตัวเองไม่ได้\nโหวตผิด โหวตเสมอ หรือ Imposter เหลือเท่ากับหรือมากกว่าทีมปกติ ฝ่าย Imposter ชนะ\nจับ Imposter คนสุดท้ายได้ ต้องทายคำใน 30 วินาที ทายถูก Imposter ชนะ ทายผิดหรือหมดเวลาทีมปกติชนะ\nถ้ายังเหลือ Imposter อีกคน จะเริ่มให้คำใบ้รอบใหม่\nการ์ดนางฟ้าใช้ในเกมนี้ไม่ได้",
    popular: false,
    comingSoon: true
  },
  {
    id: "race2048",
    name: "2048 Race",
    nameEn: "2048 Race",
    category: "puzzle",
    categoryLabel: "พัซเซิล",
    maxPlayers: 8,
    description: "แข่งรวมเลขแบบ 2048 — ใครถึงเป้าก่อนหรือได้คะแนนสูงสุดชนะ",
    howTo: "รายละเอียดกติกาจะเปิดพร้อมตัวเกม",
    popular: false,
    comingSoon: true
  },
  {
    id: "cardmemory",
    name: "Card Memory",
    nameEn: "Card Memory",
    category: "memory",
    categoryLabel: "ความจำ",
    maxPlayers: 8,
    description: "พลิกไพ่จับคู่ — จำตำแหน่งให้แม่น ใครจับคู่ได้มากสุดชนะ",
    howTo:
      "ผู้เล่น 2–8 คน เปิดการ์ดทีละ 2 ใบ จำตำแหน่งแล้วจับคู่ภาพที่เหมือนกัน\nจับคู่ถูกได้คะแนน จับคู่ผิดการ์ดจะคว่ำกลับแล้วเปลี่ยนเทิร์น\nโฮสต์เลือกขนาดกระดาน เวลาต่อเทิร์น คะแนนต่อคู่ และกติกาเปลี่ยนเทิร์นได้\nจับคู่ครบแล้วคนคะแนนสูงสุดชนะ",
    popular: false,
    comingSoon: true
  },
  {
    id: "werewolf",
    name: "Werewolf",
    nameEn: "Werewolf",
    category: "social",
    categoryLabel: "สืบหา",
    maxPlayers: 8,
    description: "หมู่บ้านแห่งความลับ — หาหมาป่าก่อนที่หมู่บ้านจะพัง",
    howTo:
      "ผู้เล่น 5–8 คน ได้บทบาทลับ: หมาป่า ชาวบ้าน ผู้หยั่งรู้ แม่มด ผู้พิทักษ์ นักล่า\nกลางคืนใช้ความสามารถตามบทบาท กลางวันคุยและโหวตกำจัดผู้ต้องสงสัย\nฝ่ายหมู่บ้านชนะเมื่อหมาป่าถูกกำจัดครบ ฝ่ายหมาป่าชนะเมื่อจำนวนหมาป่าไม่น้อยกว่าฝ่ายตรงข้าม\nการ์ดนางฟ้าใช้ในเกมนี้ไม่ได้",
    popular: false,
    comingSoon: true
  }
];

const CREATE_MODES = ["secret", "wheel", "snake", "imposter", "cardmemory", "werewolf"];

function Thumb({ id }) {
  if (id === "secret") return "🔢";
  if (id === "wheel") return "🎡";
  if (id === "snake") return "🐍";
  if (id === "imposter") return "🕵️";
  if (id === "race2048") return "🏁";
  if (id === "cardmemory") return "🃏";
  if (id === "werewolf") {
    return <img src="/images/werewolf/werewolf.png" alt="" width="72" height="72" decoding="async" />;
  }
  return "🎮";
}

/** Create preference only — does NOT drive the "เล่นล่าสุด" badge. */
function rememberCreateCat(id) {
  const mode = CREATE_MODES.includes(id) ? id : "";
  if (!mode) return;
  try {
    let uid = "guest";
    try {
      uid = (window.__nvUserId && String(window.__nvUserId)) || "guest";
    } catch {
      uid = "guest";
    }
    localStorage.setItem("nv-create-cat:" + uid, mode);
  } catch {
    /* storage unavailable */
  }
}

export default function LibraryView({ user, openCreate, lastPlayedMode }) {
  const [games, setGames] = useState(null);
  const [q, setQ] = useState("");
  const [detailId, setDetailId] = useState("");
  const detailRef = useRef(null);

  const admin = isElevatedAdmin(user);
  // Badge is per-account last finished game only
  const lastMode =
    user && user.accountType === "registered" && lastPlayedMode && CREATE_MODES.includes(lastPlayedMode)
      ? lastPlayedMode
      : "";

  useEffect(() => {
    try {
      if (user && user.id) window.__nvUserId = user.id;
    } catch {
      /* ignore */
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    api("/api/v1/games/catalog", { method: "GET" })
      .catch(() => ({ data: null }))
      .then((catRes) => {
        if (cancelled) return;
        setGames((catRes.data && catRes.data.games) || FALLBACK);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function canPlay(g) {
    if (!g) return false;
    if (typeof g.canPlay === "boolean") return g.canPlay;
    if (!g.comingSoon) return true;
    return admin;
  }

  function playLabel(g) {
    if (g && g.comingSoon && canPlay(g)) {
      if (admin) return "ทดสอบ (แอดมิน)";
      if (g.testInvite) return "ทดสอบ (เชิญ)";
      return "ทดสอบ";
    }
    return "เล่นเลย";
  }

  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    let out = (games || []).slice();
    if (qq) {
      out = out.filter((g) =>
        [g.name, g.nameEn, g.description, g.categoryLabel].join(" ").toLowerCase().includes(qq)
      );
    }
    if (lastMode) {
      out.sort((a, b) => Number(b.id === lastMode) - Number(a.id === lastMode));
    }
    return out;
  }, [games, q, lastMode]);

  function startPlay(id) {
    const g = (games || []).find((x) => x.id === id);
    if (!canPlay(g)) return;
    rememberCreateCat(id);
    if (openCreate) openCreate({ cat: id, lockCat: true });
    else location.href = playUrl({ create: "public", setup: { cat: id } });
  }

  const detail = detailId ? (games || []).find((x) => x.id === detailId) : null;

  useEffect(() => {
    if (detail && detailRef.current) {
      detailRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [detail]);

  function renderGrid() {
    if (!games) return <div className="loading">Loading…</div>;
    if (!list.length) return <div className="empty">ไม่พบเกมที่ตรงเงื่อนไข</div>;
    return list.map((g) => {
      const soon = !!g.comingSoon;
      const playable = canPlay(g);
      const soonTitle = soon
        ? g.testInvite
          ? "Coming Soon — คุณได้รับคำเชิญทดสอบ"
          : "Coming Soon — แอดมิน/ผู้ได้รับเชิญทดสอบได้"
        : undefined;
      return (
        <article
          key={g.id}
          className={"lib-card" + (g.id === lastMode ? " is-recent" : "") + (soon ? " is-soon" : "")}
          data-id={g.id}
        >
          <div className="lib-thumb">
            <Thumb id={g.id} />
          </div>
          <div className="lib-body">
            <div className="lib-top">
              <h3>{g.name}</h3>
              <div className="lib-pills">
                {soon ? <span className="pill soon">Coming Soon</span> : null}
                {g.beta ? <span className="pill warn">Beta</span> : null}
                {g.id === lastMode ? <span className="pill recent">เล่นล่าสุด</span> : null}
              </div>
            </div>
            <p className="muted">{g.description}</p>
            <div className="tiny">ผู้เล่นสูงสุด {g.maxPlayers || 12}</div>
            <div className="lib-actions">
              {playable ? (
                <button type="button" className="btn sm" title={soonTitle} onClick={() => startPlay(g.id)}>
                  {playLabel(g)}
                </button>
              ) : (
                <button type="button" className="btn sm" disabled title="ยังไม่เปิดเล่น">
                  เร็วๆ นี้
                </button>
              )}
              <button type="button" className="btn ghost sm" onClick={() => setDetailId(g.id)}>
                รายละเอียด
              </button>
            </div>
          </div>
        </article>
      );
    });
  }

  function renderDetail(g) {
    const soon = !!g.comingSoon;
    const playable = canPlay(g);
    let note = null;
    if (soon && playable && g.testInvite) {
      note = "Coming Soon — คุณได้รับคำเชิญทดสอบจากแอดมิน";
    } else if (soon && admin) {
      note = "Coming Soon — แอดมิน/ผู้ได้รับเชิญทดสอบได้ จนเอาติ๊กออกในหน้าจัดการเกม";
    } else if (soon) {
      note = "เกมนี้ยัง Coming Soon — ต้องได้รับคำเชิญทดสอบจากแอดมิน";
    }
    const createLabel =
      soon && admin
        ? "ทดสอบสร้างห้อง (แอดมิน)"
        : soon && g.testInvite
          ? "ทดสอบสร้างห้อง (เชิญ)"
          : "สร้างห้องเกมนี้";
    return (
      <>
        <h2 style={{ marginTop: 0 }}>
          {g.name}
          {soon ? (
            <>
              {" "}
              <span className="pill soon">Coming Soon</span>
            </>
          ) : null}
          {g.beta ? (
            <>
              {" "}
              <span className="pill warn">Beta</span>
            </>
          ) : null}
        </h2>
        <p className="muted">{g.description}</p>
        <h3>วิธีเล่น</h3>
        <p className="lib-howto">{g.howTo}</p>
        {note ? <p className="tiny">{note}</p> : null}
        <div className="lib-actions">
          {playable ? (
            <button type="button" className="btn" onClick={() => startPlay(g.id)}>
              {createLabel}
            </button>
          ) : (
            <button type="button" className="btn" disabled>
              เร็วๆ นี้
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <section className="page-head">
        <div>
          <h2 style={{ margin: 0 }}>Game Library</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            จุดรวมบอร์ดเกม — เลือกเกมกระดานแล้วสร้างห้อง
          </p>
        </div>
      </section>
      <div className="lib-toolbar">
        <input
          id="libSearch"
          type="search"
          placeholder="ค้นหาเกม…"
          aria-label="ค้นหาเกม"
          value={q}
          onChange={(e) => setQ(e.target.value || "")}
        />
      </div>
      <div className="lib-grid" id="libGrid">
        {renderGrid()}
      </div>
      <div className={"card" + (detail ? "" : " hidden")} id="libDetail" ref={detailRef}>
        {detail ? renderDetail(detail) : null}
      </div>
    </>
  );
}
