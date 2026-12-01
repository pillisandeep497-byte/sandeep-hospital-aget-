import { createClerkClient, verifyToken } from "@clerk/backend";

const ALLOWED_ACTIONS = new Set([
  "dashboard.overview",
  "analytics.get",
  "appointments.list",
  "doctors.list",
  "notifications.list",
]);

const ROLE_ACTIONS = {
  ADMIN: ALLOWED_ACTIONS,
  RECEPTION: new Set([
    "dashboard.overview",
    "analytics.get",
    "appointments.list",
    "doctors.list",
    "notifications.list",
  ]),
  DOCTOR: new Set([
    "dashboard.overview",
    "appointments.list",
  ]),
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export default async (request) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  const clerkSecretKey = process.env.CLERK_SECRET_KEY;
  const n8nUrl = process.env.N8N_DASHBOARD_API_URL;
  const n8nApiKey = process.env.N8N_DASHBOARD_API_KEY;

  if (!clerkSecretKey || !n8nUrl || !n8nApiKey) {
    console.error("Missing required server environment variables.");
    return json({ error: "Server configuration is incomplete." }, 500);
  }

  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return json({ error: "Sign in is required." }, 401);
  }

  let claims;
  try {
    const requestOrigin = new URL(request.url).origin;
    claims = await verifyToken(match[1], {
      secretKey: clerkSecretKey,
      authorizedParties: [requestOrigin],
    });
  } catch (error) {
    console.warn("Clerk token verification failed:", error?.message || "unknown");
    return json({ error: "Your sign-in session is invalid or expired. Sign in again." }, 401);
  }

  if (!claims?.sub) {
    return json({ error: "The verified session has no user ID." }, 401);
  }

  let clerk;
  let user;
  try {
    clerk = createClerkClient({ secretKey: clerkSecretKey });
    user = await clerk.users.getUser(claims.sub);
  } catch (error) {
    console.error("Unable to load Clerk user metadata:", error?.message || "unknown");
    return json({ error: "Could not load your staff account." }, 500);
  }

  const privateMetadata = user.privateMetadata || {};
  const role = String(privateMetadata.role || "").toUpperCase();
  const doctorName = typeof privateMetadata.doctorName === "string"
    ? privateMetadata.doctorName.trim()
    : "";

  if (!ROLE_ACTIONS[role]) {
    return json({
      error: "Your account has no authorized hospital role. Ask the hospital administrator to assign ADMIN, RECEPTION, or DOCTOR.",
    }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const action = typeof body?.action === "string" ? body.action : "";
  if (!ALLOWED_ACTIONS.has(action)) {
    return json({ error: "Unsupported dashboard action." }, 400);
  }

  if (!ROLE_ACTIONS[role].has(action)) {
    return json({ error: "Your hospital role does not have permission for this action." }, 403);
  }

  if (role === "DOCTOR" && !doctorName) {
    return json({ error: "Your doctor account is missing doctorName in Clerk private metadata." }, 403);
  }

  const actor = {
    role,
    userId: user.id,
    ...(role === "DOCTOR" ? { doctorName } : {}),
  };

  try {
    const upstream = await fetch(n8nUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hospital-API-Key": n8nApiKey,
      },
      body: JSON.stringify({ action, actor }),
      signal: AbortSignal.timeout(20000),
    });

    const upstreamText = await upstream.text();
    let upstreamData;
    try {
      upstreamData = JSON.parse(upstreamText);
    } catch {
      upstreamData = { response: upstreamText };
    }

    if (!upstream.ok) {
      console.error("n8n dashboard API returned HTTP", upstream.status);
      return json({ error: "The hospital data service returned an error.", upstreamStatus: upstream.status }, 502);
    }

    return json({ ok: true, action, data: upstreamData });
  } catch (error) {
    console.error("n8n dashboard API request failed:", error?.message || "unknown");
    return json({ error: "Could not reach the hospital data service." }, 502);
  }
};
