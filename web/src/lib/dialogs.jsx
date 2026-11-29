// React port of public/js/ui/dialog.js — promise-based confirm / info dialogs.
// Rendered through a dedicated React root so views can `await confirmDialog(...)`.
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";

let host = null;
let root = null;
let activeResolve = null;

function ensureRoot() {
  if (!host || !host.isConnected) {
    host = document.getElementById("nvDialogHost");
    if (!host) {
      host = document.createElement("div");
      host.id = "nvDialogHost";
      document.body.appendChild(host);
    }
    root = createRoot(host);
  }
  return root;
}

function closeActive(result) {
  const resolve = activeResolve;
  activeResolve = null;
  if (root) root.render(null);
  if (typeof resolve === "function") resolve(result);
}

function Dialog({ title, children, confirmLabel, cancelLabel, danger, showCancel, cardClass, onClose }) {
  const okRef = useRef(null);
  const cancelRef = useRef(null);
  const overlayRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(false);
      } else if (e.key === "Enter" && document.activeElement === okRef.current) {
        e.preventDefault();
        onClose(true);
      }
    };
    document.addEventListener("keydown", onKey, true);
    (okRef.current || cancelRef.current || overlayRef.current)?.focus();
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const cardCls = ["nv-dialog-card", cardClass, danger ? "is-danger" : ""].filter(Boolean).join(" ");
  return (
    <div
      className="nv-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nvDialogTitle"
      ref={overlayRef}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(false);
      }}
    >
      <div className={cardCls}>
        {title ? (
          <h3 id="nvDialogTitle">{title}</h3>
        ) : (
          <h3 id="nvDialogTitle" className="sr-only">
            ยืนยัน
          </h3>
        )}
        <div className="nv-dialog-body">{children}</div>
        <div className="nv-dialog-actions">
          {showCancel ? (
            <button type="button" className="btn ghost" ref={cancelRef} onClick={() => onClose(false)}>
              {cancelLabel}
            </button>
          ) : null}
          <button
            type="button"
            className={"btn" + (danger ? " danger" : "")}
            ref={okRef}
            onClick={() => onClose(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function showDialog({
  title = "",
  body = null,
  confirmLabel = "ตกลง",
  cancelLabel = "ยกเลิก",
  danger = false,
  showCancel = true,
  cardClass = ""
} = {}) {
  return new Promise((resolve) => {
    closeActive(false);
    const r = ensureRoot();
    activeResolve = resolve;
    r.render(
      <Dialog
        title={title}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        danger={danger}
        showCancel={showCancel}
        cardClass={cardClass}
        onClose={closeActive}
      >
        {body}
      </Dialog>
    );
  });
}

/** Centered confirm popup. Resolves true/false. */
export function confirmDialog(message, opts = {}) {
  const text = String(message || "").trim();
  return showDialog({
    title: opts.title != null ? String(opts.title) : "ยืนยัน",
    body: <p className="nv-dialog-msg">{text}</p>,
    confirmLabel: opts.confirmLabel || "ตกลง",
    cancelLabel: opts.cancelLabel || "ยกเลิก",
    danger: !!opts.danger,
    showCancel: opts.showCancel !== false
  });
}

export function openDetailsDialog({ title = "รายละเอียด", body = null, closeLabel = "ปิด" } = {}) {
  return showDialog({ title, body, confirmLabel: closeLabel, showCancel: false, danger: false });
}

function ItemDetailsBody({ item }) {
  const short = String((item && item.description) || "").trim();
  const details = String((item && item.details) || "").trim();
  const lines = details
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return (
    <>
      {item && item.imageUrl ? (
        <div className="nv-dialog-item-thumb">
          <img src={String(item.imageUrl)} alt="" decoding="async" />
        </div>
      ) : null}
      {item && item.name ? (
        <p className="nv-dialog-item-name">
          <b>{item.name}</b>
        </p>
      ) : null}
      {short ? <p className="nv-dialog-msg">{short}</p> : null}
      {lines.length ? (
        <ul className="nv-dialog-list">
          {lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="nv-dialog-msg muted">ไม่มีรายละเอียดเพิ่มเติม</p>
      )}
    </>
  );
}

export async function openItemDetailsDialog(item) {
  if (!item) return false;
  return openDetailsDialog({
    title: "รายละเอียดไอเทม",
    body: <ItemDetailsBody item={item} />,
    closeLabel: "ปิด"
  });
}

/** Centered red-border popup when shop pts are not enough. */
export function alertInsufficientPts(opts = {}) {
  const have = Math.max(0, Math.floor(Number(opts.have != null ? opts.have : opts.shopPts) || 0));
  const need = Math.max(0, Math.floor(Number(opts.need) || 0));
  const short = need > have ? need - have : 0;
  const body = (
    <>
      <p className="nv-dialog-msg">
        {need ? (
          <>
            ต้องการ <b>{need}</b> pts
          </>
        ) : (
          "pts ไม่พอสำหรับรายการนี้"
        )}
      </p>
      <p className="nv-dialog-msg">
        คุณมี <b>{have}</b> pts
      </p>
      {short ? (
        <p className="nv-dialog-msg">
          ขาดอีก <b>{short}</b> pts
        </p>
      ) : null}
    </>
  );
  return showDialog({
    title: "pts ไม่พอ",
    body,
    confirmLabel: opts.closeLabel || "ปิด",
    showCancel: false,
    danger: true,
    cardClass: "is-danger"
  });
}
