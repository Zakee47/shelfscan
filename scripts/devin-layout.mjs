import { setTimeout as delay } from 'node:timers/promises';
import { parseHallLayout } from '../src/layout.ts';

const api = 'https://api.devin.ai/v3';
const stopped = new Set(['exit', 'error', 'suspended']);
const stoppedDetails = new Set(['finished', 'waiting_for_user', 'waiting_for_approval']);

export async function estimateWithDevin({ apiKey, orgId, prompt, frames, floorPlan, schema }) {
  const headers = { Authorization: `Bearer ${apiKey}` };
  async function request(path, operation, options = {}) {
    const response = await fetch(api + path, { ...options, headers: { ...headers, ...options.headers } });
    if (!response.ok) throw new Error(`Devin ${operation} failed (HTTP ${response.status}).`);
    return response;
  }

  if (!orgId) {
    const identity = await request('/self', 'key lookup', { signal: AbortSignal.timeout(30_000) });
    orgId = (await identity.json()).org_id;
  }
  if (typeof orgId !== 'string' || !/^org-[\w-]+$/.test(orgId))
    throw new Error('Set DEVIN_ORG_ID to an organization ID from Settings > Devin API.');
  const organization = `/organizations/${encodeURIComponent(orgId)}`;

  async function attach(image, label) {
    const body = new FormData();
    body.append('file', new Blob([image.data], { type: image.mimeType }), image.name);
    const response = await request(`${organization}/attachments`, 'attachment upload', {
      method: 'POST', body, signal: AbortSignal.timeout(30_000),
    });
    const { url } = await response.json();
    if (typeof url !== 'string' || !/^https:\/\/[^\s"]+$/.test(url))
      throw new Error('Devin attachment upload did not return an HTTPS URL.');
    return { label, url };
  }

  const attachments = await Promise.all([
    ...frames.map((image, index) => attach(image, `Orbit frame ${index + 1}`)),
    ...(floorPlan ? [attach(floorPlan, 'Floor plan')] : []),
  ]);
  const response = await request(`${organization}/sessions`, 'session creation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Estimate Shelfscan hall layout from images',
      prompt: [
        prompt, 'Analyze only the attached images. Set structured output to the completed layout JSON, not a message or a file.',
        ...attachments.map(({ label, url }) => `${label}: ${url}`),
      ].join('\n\n'),
      attachment_urls: attachments.map(({ url }) => url),
      structured_output_schema: schema,
      knowledge_ids: [],
      secret_ids: [],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const { session_id: id, url } = await response.json();
  if (typeof id !== 'string' || !id || typeof url !== 'string' || !url)
    throw new Error('Devin session creation did not return a session ID and URL.');
  console.error(`Devin layout session: ${url}`);

  const signal = AbortSignal.timeout(15 * 60_000);
  try {
    while (!signal.aborted) {
      const status = await request(`${organization}/sessions/${encodeURIComponent(id)}`, 'session lookup', {
        signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
      });
      const { status: state, status_detail: detail, structured_output: output } = await status.json();
      let invalid;
      if (output != null) {
        try { return parseHallLayout(typeof output === 'string' ? JSON.parse(output) : output); }
        catch (error) { invalid = error.message; }
      }
      if (stopped.has(state) || stoppedDetails.has(detail))
        throw new Error(`Devin session ${detail ?? state} without a valid layout${invalid ? `: ${invalid}` : '.'}`);
      await delay(5_000, undefined, { signal });
    }
  } catch (error) {
    if (!signal.aborted) throw error;
  }
  throw new Error('Timed out after 15 minutes waiting for the Devin layout session.');
}
