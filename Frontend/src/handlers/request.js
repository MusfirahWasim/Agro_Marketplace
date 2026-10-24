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

/**
 * FastAPI/pydantic validation errors (422) arrive as either
 *   { detail: "some string" }   or   { detail: [{ loc, msg, ... }, ...] }
 * and request() passes that straight through as `error`. Rendering an
 * array/object as a React child crashes the component, so write
 * endpoints (create/update forms) should use requestSafe() instead —
 * same { data, error } shape, but `error` is always a plain string.
 *
 * Additive: request() itself is unchanged, so existing handlers behave
 * exactly as before. consignment.js carries its own copy of this logic
 * and can be switched over to requestSafe whenever convenient.
 */
function normalizeError(error) {
  if (!error) return error;
  if (typeof error === "string") return error;

  const detail = error.detail ?? error;
  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return (
      detail
        .map((d) => {
          const field = Array.isArray(d?.loc) ? d.loc.at(-1) : d?.loc;
          return d?.msg ? (field ? `${field}: ${d.msg}` : d.msg) : null;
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
