import api from "../api/api";
import { requestSafe } from "../api/request";

// Shared product catalog — one list for every agent, no agent_id on the
// row (products.name is globally unique). Every endpoint here is
// agent-only; an admin token gets a 403.
//
// Note: collection routes are declared WITHOUT a trailing slash on the
// backend ("/api/products", not "/api/products/").

export async function createProduct(payload) {
  // AgentProducts.jsx — add-product form
  // payload: { name, category, unit, description }
  // unit: "kg" | "bag" | "crate" | "dozen" | "ton" | "maund"  (default "kg")
  // category defaults to "Uncategorized" server-side; description optional
  // 400 "A product with this name already exists" on a duplicate name
  return requestSafe(api.post("/api/products", payload));
}

export async function listProducts({
  category,
  activeOnly = true,
  skip = 0,
  limit = 100,
} = {}) {
  // AgentProducts.jsx catalog + the product picker in the supplier-intake
  // flow. activeOnly=true hides deactivated products (the backend default);
  // pass activeOnly: false for the management table so the
  // deactivate/reactivate toggle can show both states.
  // Each row: { product_id, name, category, unit, description,
  //             active_status, created_at }
  // (no linked_lots count — the mock UI has one, the API doesn't)
  return requestSafe(
    api.get("/api/products", {
      params: { category, active_only: activeOnly, skip, limit },
    })
  );
}

export async function listCategories() {
  // distinct categories currently in use — filter dropdown
  return requestSafe(api.get("/api/products/categories"));
}

export async function getProduct(productId) {
  return requestSafe(api.get(`/api/products/${productId}`));
}

export async function updateProduct(productId, payload) {
  // payload: { name, category, unit, description, active_status } — all optional
  // No ownership check on the backend: any agent can edit any product.
  return requestSafe(api.patch(`/api/products/${productId}`, payload));
}

export async function setProductActive(productId, active) {
  // AgentProducts.jsx toggleActive — products are deactivated, never deleted
  return updateProduct(productId, { active_status: Boolean(active) });
}
