// Read-only checks against a real Supabase project; never provision users or change data.
import assert from "node:assert/strict";

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert(
  url && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url),
  "Expected a Supabase HTTPS URL",
);
assert(
  key?.startsWith("sb_publishable_"),
  "A public publishable key is required",
);
const headers = { apikey: key, "Content-Type": "application/json" };
let passed = 0;
async function expectDenied(path, options = {}) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json();
  assert.equal(
    response.status,
    401,
    `Expected anonymous denial: ${path} (${response.status})`,
  );
  assert.equal(
    body.code,
    "42501",
    `Expected database permission denial: ${path}`,
  );
  console.log(`PASS anonymous access denied: ${path.split("?")[0]}`);
  passed++;
}
for (const table of [
  "career_departments",
  "career_memberships",
  "career_drafts",
  "career_criteria_versions",
  "career_submissions",
]) {
  await expectDenied(`${table}?select=*&limit=1`);
}
for (const [name, body] of [
  ["career_enroll_google_student", {}],
  ["career_list_members", { p_after: null }],
  [
    "career_update_member",
    {
      p_user_id: null,
      p_role: "student",
      p_active: false,
      p_expected_version: 0,
    },
  ],
  ["career_save_draft", { p_career: {}, p_expected_revision: 0 }],
  ["career_publish_criteria", { p_metrics: [], p_expected_id: null }],
  [
    "career_submit_snapshot",
    {
      p_semester: "2026-2",
      p_consent: false,
      p_request_id: null,
      p_expected_revision: 0,
      p_expected_criteria: null,
    },
  ],
]) {
  await expectDenied(`rpc/${name}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
console.log(
  `${passed} live anonymous-access checks passed. Authenticated roles and login are NOT covered.`,
);
