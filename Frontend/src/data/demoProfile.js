import { getStoredUser } from "../handlers/auth";

function profileKey(userId) {
  return `aisamms_demo_profile_${userId}`;
}

export function loadDemoProfile() {
  const user = getStoredUser();
  if (!user) throw new Error("Sign in again to load your profile.");

  const savedProfile = localStorage.getItem(profileKey(user.user_id));
  if (savedProfile) return JSON.parse(savedProfile);

  return {
    name: user.name ?? "",
    email: "",
    phone: "",
    billing_address: "",
    shipping_address: "",
    role: user.role,
    active_status: true,
    created_at: new Date().toISOString(),
    credit_limit: 0,
  };
}

export function saveDemoProfile(profile) {
  const user = getStoredUser();
  if (!user) throw new Error("Sign in again to save your profile.");

  const updatedProfile = { ...profile, role: user.role };
  localStorage.setItem(profileKey(user.user_id), JSON.stringify(updatedProfile));
  localStorage.setItem("user", JSON.stringify({ ...user, name: updatedProfile.name }));
  return updatedProfile;
}
