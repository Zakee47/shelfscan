import { setTimeout as delay } from 'node:timers/promises';
import { parseHallLayout } from '../src/layout.ts';

const api = 'https://api.devin.ai/v1';
const stopped = new Set(['blocked', 'expired', 'finished', 'suspended', 'terminated']);

export async function estimateWithDevin({ apiKey, prompt, frames, floorPlan, schema }) {
  const headers = { Authorization: `Bearer ${apiKey}` };
  async function request(path, operation, options = {}) {
    const response = await fetch(api + path, { ...options, headers: { ...headers, ...options.headers } });
    if (!response.ok) throw new Error(`Devin ${operation} failed (HTTP ${response.status}).`);
    return response;
  }

  async function attach(image, label) {
    const body = new FormData();
    body.append('file', new Blob([image.data], { type: image.mimeType }), image.name);
    const response = await request('/attachments', 'attachment upload', {
      method: 'POST', body, signal: AbortSignal.timeout(30_000),
    });
    const raw = (await response.text()).trim();
    const url = raw.startsWith('"') ? JSON.parse(raw) : raw;
    if (typeof url !== 'string' || !/^https:\/\/[^\s"]+$/.test(url))
      throw new Error('Devin attachment upload did not return an HTTPS URL.');
    return `${label}:\nATTACHMENT:"${url}"`;
  }

  const attachments = await Promise.all([
    ...frames.map((image, index) => attach(image, `Orbit frame ${index + 1}`)),
    ...(floorPlan ? [attach(floorPlan, 'Floor plan')] : []),
  ]);
  const response = await request('/sessions', 'session creation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Estimate Shelfscan hall layout from images',
      prompt: [prompt, 'Analyze only the attached images. Set structured output to the completed layout JSON, not a message or a file.', ...attachments].join('\n\n'),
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
      const status = await request(`/sessions/${encodeURIComponent(id)}`, 'session lookup', {
        signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
      });
      const { status_enum, status: rawStatus, structured_output: output } = await status.json();
      const state = status_enum ?? rawStatus;
      let invalid;
      if (output != null) {
        try { return parseHallLayout(typeof output === 'string' ? JSON.parse(output) : output); }
        catch (error) { invalid = error.message; }
      }
      if (stopped.has(state))
        throw new Error(`Devin session ${state} without a valid layout${invalid ? `: ${invalid}` : '.'}`);
      await delay(5_000, undefined, { signal });
    }
  } catch (error) {
    if (!signal.aborted) throw error;
  }
  throw new Error('Timed out after 15 minutes waiting for the Devin layout session.');
}
