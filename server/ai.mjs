// The AI behind "Read recipe", "Ask Claude for swaps", "Rewrite method", "Plan my prep" and reel imports.
// Two modes, same answers:
//   api     - ANTHROPIC_API_KEY is set: calls the Claude API with that key (how a published site would work).
//   account - no key: runs the `claude` command-line tool, which uses the Claude account signed in on this Mac.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';

export const MODE = process.env.RB_AI || (process.env.ANTHROPIC_API_KEY ? 'api' : 'account');
const API_MODEL = process.env.RB_MODEL || 'claude-opus-5-5';
const CLI_MODEL = process.env.RB_CLI_MODEL || 'sonnet';
const client = MODE === 'api' ? new Anthropic() : null;

export const describe = () => (MODE === 'api' ? { mode: 'api', label: 'Claude API', model: API_MODEL } : { mode: 'account', label: 'Claude account', model: CLI_MODEL });

const fail = (code, message) => Object.assign(new Error(message || code), { code });

// Pulls the first JSON object out of a reply (models sometimes wrap it in ```json fences)
export function parseJson(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) throw fail('invalid_json');
  try { return JSON.parse(s.slice(start, end + 1)); } catch { throw fail('invalid_json'); }
}

// prompt: string. images: absolute paths to JPEGs (reel frames). Returns parsed JSON.
export async function askJson(prompt, { images = [], signal } = {}) {
  const text = MODE === 'api' ? await viaApi(prompt, images, signal) : await viaAccount(prompt, images, signal);
  return parseJson(text);
}

async function viaApi(prompt, images, signal) {
  const content = [
    ...images.map((p) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: fs.readFileSync(p).toString('base64') } })),
    { type: 'text', text: images.length ? prompt.replace(/\{\{IMAGES\}\}/g, images.map((_, i) => 'image ' + (i + 1)).join(', ')) : prompt },
  ];
  try {
    const res = await client.beta.messages.create({
      model: API_MODEL,
      max_tokens: 16000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content }],
    }, { signal });
    if (res.stop_reason === 'refusal') throw fail('refused');
    return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  } catch (e) {
    if (e.code) throw e;
    if (e instanceof Anthropic.APIUserAbortError || signal?.aborted) throw fail('cancelled');
    if (e instanceof Anthropic.RateLimitError) throw fail('rate_limited');
    if (e instanceof Anthropic.AuthenticationError) throw fail('sampling_disabled', 'The API key was refused');
    if (e instanceof Anthropic.BadRequestError && /too long|too large/i.test(e.message)) throw fail('prompt_too_large');
    if (e instanceof Anthropic.APIError) throw fail('server_error', e.message);
    throw fail('server_error', e.message);
  }
}

// Runs `claude -p` with no tools except Read (only for reel frames), outside any project so no notes or memory load
function viaAccount(prompt, images, signal) {
  const dir = images.length ? images[0].replace(/\/[^/]*$/, '') : process.env.TMPDIR || '/tmp';
  const body = images.length ? prompt.replace(/\{\{IMAGES\}\}/g, images.map((p, i) => 'image ' + (i + 1) + ': ' + p).join('\n')) + '\n\nUse the Read tool to look at each image file listed above before answering.' : prompt;
  const args = ['-p', '--output-format', 'json', '--no-session-persistence', '--setting-sources', '', '--strict-mcp-config', '--disable-slash-commands', '--model', CLI_MODEL,
    ...(images.length ? ['--tools', 'Read', '--allowed-tools', 'Read', '--add-dir', dir] : ['--tools', ''])];
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.RB_CLAUDE_BIN || 'claude', args, { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const abort = () => { child.kill('SIGTERM'); reject(fail('cancelled')); };
    signal?.addEventListener('abort', abort, { once: true });
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => reject(fail('not_available', 'Could not run the claude command: ' + e.message)));
    child.on('close', (code) => {
      signal?.removeEventListener('abort', abort);
      if (signal?.aborted) return;
      let r;
      try { r = JSON.parse(out); } catch { return reject(fail(code ? 'session_expired' : 'invalid_json', (err || out).slice(0, 400))); }
      if (r.is_error) {
        const m = String(r.result || r.error || '');
        return reject(fail(/rate|limit/i.test(m) ? 'rate_limited' : /log ?in|auth/i.test(m) ? 'session_expired' : 'server_error', m.slice(0, 400)));
      }
      resolve(String(r.result || ''));
    });
    child.stdin.end(body);
  });
}
