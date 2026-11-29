import { api } from "./api.js";

/** Same as shell.js logout(): POST logout then go home. */
export async function logout() {
  await api("/api/v1/auth/logout", { method: "POST", body: "{}" });
  location.href = "/";
}

/** admin / super_admin / moderator (library, rooms, profile all used this check). */
export function isElevatedAdmin(user) {
  const roles = (user && user.roles) || [];
  return roles.includes("admin") || roles.includes("super_admin") || roles.includes("moderator");
}
