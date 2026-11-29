// Cosmetic helpers shared by DecorateView and ShopView.
import { useState } from "react";

export function usesSystemColor(item) {
  if (!item) return true;
  if (typeof item.useSystemColor === "boolean") return item.useSystemColor;
  if (item.meta && typeof item.meta.useSystemColor === "boolean") return item.meta.useSystemColor;
  return true;
}

export function usesSystemEffect(item) {
  if (!item) return true;
  if (typeof item.useSystemEffect === "boolean") return item.useSystemEffect;
  if (item.meta && typeof item.meta.useSystemEffect === "boolean") return item.meta.useSystemEffect;
  return true;
}

export function itemCssClass(item) {
  if (!item || !usesSystemEffect(item)) return "";
  return item.cssClass ? String(item.cssClass) : "";
}

export function itemImage(item) {
  if (!item) return "";
  if (item.imageUrl) return String(item.imageUrl);
  if (item.meta && item.meta.imageUrl) return String(item.meta.imageUrl);
  return "";
}

/** Frame / effect overlay image. `removeOnError` mirrors the shop's onerror="this.remove()". */
export function Media({ url, kind, removeOnError = false }) {
  const [failedUrl, setFailedUrl] = useState("");
  if (!url || failedUrl === url) return null;
  const cls = kind === "frame" ? "cosmetic-frame-media" : "cosmetic-effect-media";
  return (
    <img
      className={cls}
      src={url}
      alt=""
      decoding="async"
      onError={removeOnError ? () => setFailedUrl(url) : undefined}
    />
  );
}
