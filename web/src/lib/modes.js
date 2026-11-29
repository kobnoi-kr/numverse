// Shared game-mode helpers (from overview.js / rooms.js).

export function modeLabel(mode) {
  if (mode === "wheel") return "วงล้อ";
  if (mode === "snake") return "บันไดงู";
  if (mode === "imposter") return "Imposter";
  if (mode === "cardmemory") return "Memory Card";
  if (mode === "werewolf") return "Werewolf";
  return "หาเลข";
}

export function modeCat(mode) {
  if (
    mode === "wheel" ||
    mode === "snake" ||
    mode === "imposter" ||
    mode === "cardmemory" ||
    mode === "werewolf"
  ) {
    return mode;
  }
  return "secret";
}
