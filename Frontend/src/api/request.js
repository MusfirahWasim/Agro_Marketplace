/**
 * Wraps an axios call into a consistent { data, error } shape, so
 * components never need try/catch — they just check result.error.
 * On failure, data is null and error is a human-readable message
 * (pulled from FastAPI's `detail` field when present).
 *
 * Shared by every file in src/handlers/ — this is the single place
 * this logic lives, so all handlers behave identically on failure.
 */
export async function request(promise) {
  try {
    const response = await promise;
    return { data: response.data, error: null };
  } catch (err) {
    const message =
      err.response?.data?.detail || err.message || "Something went wrong";
    return { data: null, error: message };
  }
}

function normalizeError(error) {
  if (!error) return error;
  if (typeof error === "string") return error;

  const detail = error.detail ?? error;
  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return (
      detail
        .map((item) => {
          const field = Array.isArray(item?.loc) ? item.loc.at(-1) : item?.loc;
          return item?.msg ? (field ? `${field}: ${item.msg}` : item.msg) : null;
        })
        .filter(Boolean)
        .join("; ") || "Request failed validation."
    );
  }

  if (typeof detail === "object" && typeof detail.msg === "string") {
    return detail.msg;
  }

  return "Something went wrong. Please try again.";
}

export async function requestSafe(promise) {
  const { data, error } = await request(promise);
  return { data, error: normalizeError(error) };
}
