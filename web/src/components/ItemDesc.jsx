import { openItemDetailsDialog } from "../lib/dialogs.jsx";

/** Short blurb + button that opens the full item-details popup (itemDescHtml + wireItemDetailsButtons). */
export function ItemDesc({ item }) {
  const short = String((item && item.description) || "").trim();
  const details = String((item && item.details) || "").trim();
  if (!short && !details) return null;
  return (
    <>
      {short ? <p className="muted tiny item-desc-short">{short}</p> : null}
      {details ? (
        <button
          type="button"
          className="item-desc-more-btn"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openItemDetailsDialog(item);
          }}
        >
          รายละเอียดเพิ่มเติม
        </button>
      ) : null}
    </>
  );
}
