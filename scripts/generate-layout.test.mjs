import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const preload = `
  import assert from 'node:assert/strict';
  const layout = { hall: { width: 10, depth: 5, height: 3 }, objects: [
    { type: 'table', x: 5, y: 0, z: -2.5, width: 2, depth: 1, height: .75, rotation: 45 },
  ] };
  let uploads = 0;
  globalThis.fetch = async (url, request) => {
    if (url.includes('googleapis.com')) {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
      assert.equal(request.headers['x-goog-api-key'], process.env.MOCK_GEMINI_KEY || 'fake-gemini-key');
      const body = JSON.parse(request.body);
      assert.equal(body.generationConfig.responseJsonSchema.type, 'object');
      assert.equal(body.contents[0].parts.at(-1).inlineData.mimeType, 'image/jpeg');
      if (process.env.MOCK_GEMINI_FAIL) return new Response(null, { status: 503 });
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(layout) }] } }] });
    }
    assert.equal(request.headers.Authorization, 'Bearer fake-devin-key');
    if (url === 'https://api.devin.ai/v3/self') {
      assert.ok(!process.env.DEVIN_ORG_ID, 'An explicit org must bypass self lookup');
      return Response.json({ org_id: 'org-example' });
    }
    const org = process.env.DEVIN_ORG_ID || 'org-example';
    assert.ok(url.startsWith('https://api.devin.ai/v3/organizations/' + org + '/'));
    if (url.endsWith('/attachments')) {
      assert.equal(request.method, 'POST');
      const file = request.body.get('file');
      assert.equal(file.type, 'image/jpeg');
      assert.ok(file.size > 0);
      return Response.json({
        attachment_id: 'attachment-' + ++uploads,
        name: file.name,
        url: 'https://app.devin.ai/attachments/example/' + uploads,
      });
    }
    if (url.endsWith('/sessions')) {
      assert.equal(request.method, 'POST');
      const body = JSON.parse(request.body);
      assert.equal(body.structured_output_schema.type, 'object');
      assert.ok(body.prompt.includes('91 square metres'));
      assert.deepEqual(body.attachment_urls, ['https://app.devin.ai/attachments/example/1', 'https://app.devin.ai/attachments/example/2']);
      assert.ok(body.prompt.includes('Orbit frame 1: ' + body.attachment_urls[0]));
      assert.ok(body.prompt.includes('Floor plan: ' + body.attachment_urls[1]));
      return Response.json({ session_id: 'devin_example', url: 'https://app.devin.ai/sessions/devin_example' });
    }
    assert.ok(url.endsWith('/sessions/devin_example'));
    return Response.json(process.env.MOCK_BLOCKED
      ? { status: 'running', status_detail: 'waiting_for_user' }
      : { status: 'running', status_detail: 'finished', structured_output: layout });
  };
`;
const mock = `data:text/javascript;base64,${Buffer.from(preload).toString('base64')}`;
const plan = 'public/event-space-plan.jpg';

function run(args, env = {}) {
  return spawnSync(process.execPath, ['--import', mock, 'scripts/generate-layout.mjs', ...args], {
    encoding: 'utf8',
    env: {
      ...process.env, DEVIN_API_KEY: 'fake-devin-key', DEVIN_ORG_ID: '', GEMINI_API_KEY: 'fake-gemini-key',
      SHELFSCAN_GEMINI_API_KEY: '', MOCK_GEMINI_KEY: '', MOCK_BLOCKED: '', MOCK_GEMINI_FAIL: '', ...env,
    },
    timeout: 5_000,
  });
}

describe('layout generation CLI', () => {
  it('uses Devin without a Gemini key, attaches the inputs, and writes validated, area-scaled JSON', () => {
    const result = run(['--floor-plan', plan, '--area', '91', plan], { GEMINI_API_KEY: '' });
    expect(result.stderr).toContain('Devin layout session: https://app.devin.ai/sessions/devin_example');
    expect(result.status).toBe(0);
    const layout = JSON.parse(result.stdout);
    expect(layout.hall.width * layout.hall.depth).toBeCloseTo(91);
    expect(layout.objects[0].x).toBeLessThan(layout.hall.width / 2);
    expect(layout.objects[0].z).toBeGreaterThan(-layout.hall.depth / 2);
  });

  it('stops when Devin is blocked without a layout', () => {
    const result = run(['--backend', 'devin', '--floor-plan', plan, '--area', '91', plan], {
      DEVIN_ORG_ID: 'org-explicit', MOCK_BLOCKED: '1',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Devin session waiting_for_user without a valid layout.');
    expect(result.stdout).toBe('');
  });

  it.each([['explicitly', ['--backend', 'gemini'], {}], ['with both keys by default', [], {}]])(
    'uses Gemini %s', (_label, args, env) => {
      const result = run([...args, '--floor-plan', plan], env);
      expect(result.stdout).toContain('"objects"');
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
    },
  );

  it.each(['fake-gemini-key', ''])('uses the Shelfscan key with the legacy key set to %j', legacyKey => {
    const result = run(['--floor-plan', plan], {
      GEMINI_API_KEY: legacyKey, SHELFSCAN_GEMINI_API_KEY: 'fake-shelfscan-key', MOCK_GEMINI_KEY: 'fake-shelfscan-key',
    });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('"objects"');
  });

  it('reports the key options when Gemini is explicitly selected without a key', () => {
    const result = run(['--backend', 'gemini', '--floor-plan', plan], { GEMINI_API_KEY: '' });
    expect(result.stderr.trim()).toBe('Set SHELFSCAN_GEMINI_API_KEY or GEMINI_API_KEY in the shell.');
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
  });

  it('falls back to Devin if Gemini fails in automatic mode', () => {
    const result = run(['--floor-plan', plan, '--area', '91', plan], { MOCK_GEMINI_FAIL: '1' });
    expect(result.stderr).toContain('Gemini layout generation failed; falling back to Devin.');
    expect(result.stderr).toContain('Devin layout session: https://app.devin.ai/sessions/devin_example');
    expect(result.status).toBe(0);
  });

  it('does not fall back when Gemini is explicitly selected', () => {
    const result = run(['--backend', 'gemini', '--floor-plan', plan], { MOCK_GEMINI_FAIL: '1' });
    expect(result.stderr.trim()).toBe('Gemini layout request failed (HTTP 503).');
    expect(result.status).toBe(1);
  });
});
