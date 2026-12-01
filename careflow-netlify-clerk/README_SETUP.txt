CAREFLOW HOSPITAL DASHBOARD — CLERK + NETLIFY FUNCTIONS

Files:
- index.html
- netlify/functions/dashboard.mjs
- package.json
- netlify.toml

IMPORTANT:
1. The Clerk publishable key in index.html is a PUBLIC key from your previously supplied Clerk development instance.
2. The Clerk Secret Key and n8n API key are NOT included in this package.
3. Rotate the previously exposed Clerk Secret Key and n8n API key before use.
4. This package is an integration starter. Confirm the n8n request body matches your active workflow before relying on real data.
5. The dashboard still contains clearly labelled demo figures. The function's raw overview response is displayed for connection testing; it does not automatically replace the sample dashboard cards/tables.

CLERK SETUP:
- Clerk application domain / allowed origin must include:
  https://heroic-palmier-675453.netlify.app
- The current HTML uses the development publishable key already supplied earlier.
- For a public production launch, create/use a Clerk production instance and replace the public key and Frontend API CDN host in index.html with the production values from Clerk.
- Create staff users in Clerk.
- For each staff user, set PRIVATE metadata:
  Admin:
    {"role":"ADMIN"}
  Reception:
    {"role":"RECEPTION"}
  Doctor:
    {"role":"DOCTOR","doctorName":"Dr. Meera"}
- doctorName must match the exact doctor name stored in your n8n appointment records.
- Do not let public sign-ups automatically gain a role. Users without an assigned role receive HTTP 403.

NETLIFY ENVIRONMENT VARIABLES:
CLERK_SECRET_KEY = your newly rotated Clerk Secret Key
N8N_DASHBOARD_API_URL = https://weoirukgdjvnf.app.n8n.cloud/webhook/hospital-dashboard-api
N8N_DASHBOARD_API_KEY = your newly rotated n8n Header Auth key

Deploy:
- Netlify Functions need to be deployed with the project source and dependencies. A plain static drag-and-drop deployment of only index.html is not sufficient.
- Recommended: push this folder to a private GitHub repository and connect the repository to the existing Netlify site, or deploy using Netlify CLI.
- Netlify site build settings: Build command blank; Publish directory "."; functions directory "netlify/functions".
- Add environment variables in Site configuration > Environment variables, then trigger a new deploy.

API:
- Browser calls POST /.netlify/functions/dashboard with Authorization: Bearer <Clerk session token>.
- Function verifies the Clerk token, loads private metadata server-side, enforces role/action permissions, and forwards {"action":"...","actor":{...}} to n8n using X-Hospital-API-Key.
- Allowed actions: dashboard.overview, analytics.get, appointments.list, doctors.list, notifications.list.
- No appointment create/reschedule/cancel actions are enabled by this function.

TEST:
1. Sign in with a Clerk staff account.
2. Confirm the user has private metadata role ADMIN, RECEPTION, or DOCTOR.
3. Open browser DevTools > Network and inspect POST /.netlify/functions/dashboard.
4. A 200 response means the proxy reached n8n. A 401 means authentication/token setup; 403 means role/permission; 502 means n8n connectivity or API failure.
5. Review Netlify Function logs for server-side errors. Never paste secret keys into browser code or chat.
