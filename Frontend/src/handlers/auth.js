import api from "../api/api";
import { request, requestSafe } from "../api/request";

export async function signup(payload) {
  // payload: { name, email, phone, cnic, password }  (password min 8 chars)
  // Self-signup is ONLY for commission agents. The new account is inactive
  // until the admin approves it, so login is refused until then.
  // party_type / billing_address / shipping_address no longer exist.
  return requestSafe(api.post("/api/auth/signup", payload));
}

export async function login(payload) {
  // payload: { email, password }
  // Response: { access_token, refresh_token, token_type, user_id,
  //             role: "ADMIN" | "COMMISSION_AGENT", name }
  // Route on `role` (V1's party_type is gone). The role/name are kept in
  // localStorage too, because the backend has no get-my-profile endpoint
  // for the layout to call — see getStoredUser().
  const result = await request(api.post("/api/auth/login", payload));
  if (result.data) {
    localStorage.setItem("access_token", result.data.access_token);
    localStorage.setItem("refresh_token", result.data.refresh_token);
    localStorage.setItem(
      "user",
      JSON.stringify({
        user_id: result.data.user_id,
        role: result.data.role,
        name: result.data.name,
      })
    );
  }
  return result;
}

export async function refreshToken() {
  // Manual trigger only; api.js refreshes automatically on a 401.
  const refresh_token = localStorage.getItem("refresh_token");
  const result = await request(api.post("/api/auth/refresh", { refresh_token }));
  if (result.data) {
    localStorage.setItem("access_token", result.data.access_token);
    localStorage.setItem("refresh_token", result.data.refresh_token);
  }
  return result;
}

export function getStoredUser() {
  // { user_id, role, name } from the last login, or null
  try {
    return JSON.parse(localStorage.getItem("user"));
  } catch {
    return null;
  }
}

export function logout() {
  // No backend call — there's no token-revocation store, so logout just
  // clears local state.
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("user");
}

// forgotPassword / verifyOtp / resetPassword were removed: the backend
// dropped the OTP flow and has no replacement yet. Re-add them once a
// reset mechanism is decided.
