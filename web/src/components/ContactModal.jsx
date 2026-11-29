// React port of public/js/dashboard/contact-form.js (+ contact-image.js via lib/contactImage.js).
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { compressContactImage } from "../lib/contactImage.js";

/** Props: open, onClose, user (reserved; the API identifies the sender via session). */
export default function ContactModal({ open, onClose }) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [image, setImage] = useState(null); // compressed data URL
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const textRef = useRef(null);
  const closeTimer = useRef(null);

  function clearImage() {
    setImage(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  // Reset every time it opens (vanilla open()).
  useEffect(() => {
    if (!open) return undefined;
    setMsg("");
    clearImage();
    const raf = requestAnimationFrame(() => textRef.current && textRef.current.focus());
    return () => cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (!open) return null;

  function close() {
    clearTimeout(closeTimer.current);
    clearImage();
    if (typeof onClose === "function") onClose();
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) {
      clearImage();
      return;
    }
    setMsg("กำลังเตรียมรูป…");
    try {
      setImage(await compressContactImage(file));
      setMsg("");
    } catch (err) {
      clearImage();
      setMsg(
        err && err.message === "too_large"
          ? "รูปใหญ่เกินไป ลองเลือกรูปที่เล็กกว่า"
          : "ใช้ไฟล์รูปภาพเท่านั้น (PNG/JPG/WebP)"
      );
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const subj = subject.trim();
    const text = message.trim();
    if (text.length < 5 && !image) {
      setMsg("พิมพ์ข้อความอย่างน้อย 5 ตัวอักษร หรือแนบรูป");
      return;
    }
    setMsg("กำลังส่ง…");
    setBusy(true);
    const payload = { subject: subj, message: text };
    if (image) payload.imageData = image;
    const r = await api("/api/v1/contact", { method: "POST", body: JSON.stringify(payload) });
    setBusy(false);
    if (!r.res.ok) {
      setMsg(
        r.res.status === 429
          ? "ส่งบ่อยเกินไป ลองใหม่ภายหลัง"
          : r.res.status === 413
            ? "ไฟล์ใหญ่เกินไป"
            : (r.data && r.data.error) || "ส่งไม่สำเร็จ"
      );
      return;
    }
    setMsg("ส่งแล้ว");
    setSubject("");
    setMessage("");
    clearImage();
    closeTimer.current = setTimeout(close, 800);
  }

  return (
    <div
      id="contactModal"
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contactTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-card">
        <h3 id="contactTitle">ติดต่อแอดมิน</h3>
        <p className="muted">ส่งข้อความถึงทีมแอดมิน — จะไปโชว์ใน Admin Dashboard</p>
        <form id="contactForm" className="form-grid" autoComplete="off" onSubmit={onSubmit}>
          <label>
            หัวข้อ
            <input
              className="input"
              id="contactSubject"
              maxLength={128}
              placeholder="เช่น ปัญหาห้อง / ถูกแบนผิด"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <label>
            ข้อความ
            <textarea
              className="input"
              id="contactMessage"
              ref={textRef}
              rows={5}
              maxLength={2000}
              placeholder="อธิบายรายละเอียด…"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <label>
            แนบรูป (ถ้ามี)
            <input
              className="input"
              id="contactImage"
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={onFile}
            />
          </label>
          <img
            id="contactImagePreview"
            className={"contact-image-preview" + (image ? " on" : "")}
            alt="ตัวอย่างรูป"
            {...(image ? { src: image } : {})}
          />
          <p className="msg" id="contactMsg">
            {msg}
          </p>
          <div className="modal-actions">
            <button type="button" className="btn ghost" id="contactCancel" onClick={close}>
              ยกเลิก
            </button>
            <button type="submit" className="btn" disabled={busy}>
              ส่งข้อความ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
