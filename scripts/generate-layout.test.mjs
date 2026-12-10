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
      assert.equal(request.headers['x-goog-api-key'], 'fake-gemini-key');
      const body = JSON.parse(request.body);
      assert.equal(body.generationConfig.responseJsonSchema.type, 'object');
      assert.equal(body.contents[0].parts.at(-1).inlineData.mimeType, 'image/jpeg');
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(layout) }] } }] });
    }
    assert.equal(request.headers.Authorization, 'Bearer fake-devin-key');
    if (url.endsWith('/attachments')) {
      assert.equal(request.method, 'POST');
      const file = request.body.get('file');
      assert.equal(file.type, 'image/jpeg');
      assert.ok(file.size > 0);
      const attachment = 'https://app.devin.ai/attachments/example/' + ++uploads;
      return uploads === 1 ? Response.json(attachment) : new Response(attachment);
    }
    if (url.endsWith('/sessions')) {
      assert.equal(request.method, 'POST');
      const body = JSON.parse(request.body);
      assert.equal(body.structured_output_schema.type, 'object');
      assert.ok(body.prompt.includes('91 square metres'));
      assert.ok(body.prompt.includes('Orbit frame 1:\\nATTACHMENT:"https://app.devin.ai/attachments/example/1"'));
      assert.ok(body.prompt.includes('Floor plan:\\nATTACHMENT:"https://app.devin.ai/attachments/example/2"'));
      return Response.json({ session_id: 'devin_example', url: 'https://app.devin.ai/sessions/devin_example' });
    }
    assert.ok(url.endsWith('/sessions/devin_example'));
    return Response.json(process.env.MOCK_BLOCKED
      ? { status_enum: 'blocked' }
      : { status_enum: 'finished', structured_output: JSON.stringify(layout) });
  };
`;
const mock = `data:text/javascript;base64,${Buffer.from(preload).toString('base64')}`;
const plan = 'public/event-space-plan.jpg';

function run(args, env = {}) {
  return spawnSync(process.execPath, ['--import', mock, 'scripts/generate-layout.mjs', ...args], {
    encoding: 'utf8',
    env: { ...process.env, DEVIN_API_KEY: 'fake-devin-key', GEMINI_API_KEY: 'fake-gemini-key', MOCK_BLOCKED: '', ...env },
    timeout: 5_000,
  });
}

describe('layout generation CLI', () => {
  it('defaults to Devin, attaches the inputs, and writes validated, area-scaled JSON', () => {
    const result = run(['--floor-plan', plan, '--area', '91', plan]);
    expect(result.stderr).toContain('Devin layout session: https://app.devin.ai/sessions/devin_example');
    expect(result.status).toBe(0);
    const layout = JSON.parse(result.stdout);
    expect(layout.hall.width * layout.hall.depth).toBeCloseTo(91);
    expect(layout.objects[0].x).toBeLessThan(layout.hall.width / 2);
    expect(layout.objects[0].z).toBeGreaterThan(-layout.hall.depth / 2);
  });

  it('stops when Devin is blocked without a layout', () => {
    const result = run(['--backend', 'devin', '--floor-plan', plan, '--area', '91', plan], { MOCK_BLOCKED: '1' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Devin session blocked without a valid layout.');
    expect(result.stdout).toBe('');
  });

  it.each([['explicitly', ['--backend', 'gemini'], {}], ['without a Devin key', [], { DEVIN_API_KEY: '' }]])(
    'uses Gemini %s', (_label, args, env) => {
      const result = run([...args, '--floor-plan', plan], env);
      expect(result.stdout).toContain('"objects"');
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
    },
  );
});
