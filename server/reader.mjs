// Chooses how screenshots are read, from the server's environment:
//   1. Claude, when ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN) is set;
//   2. an OpenRouter vision model, when OPENROUTER_API_KEY and OPENROUTER_MODEL are set
//      (free models available);
//   3. otherwise none: the web page reads screenshots on the device instead.
import Anthropic from '@anthropic-ai/sdk';
import { extractFacts, MODEL as CLAUDE_MODEL } from './extract.mjs';
import { extractFactsOpenRouter } from './extract-openrouter.mjs';

export function createReader(env = process.env, { fetchImpl } = {}) {
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) {
    const client = new Anthropic();
    return { provider: 'claude', model: CLAUDE_MODEL, read: input => extractFacts(client, input) };
  }
  if (env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL) {
    const options = { apiKey: env.OPENROUTER_API_KEY, model: env.OPENROUTER_MODEL, referer: env.RENDER_EXTERNAL_URL || env.PUBLIC_URL, fetchImpl };
    return { provider: 'openrouter', model: env.OPENROUTER_MODEL, read: input => extractFactsOpenRouter(input, options) };
  }
  if (env.OPENROUTER_API_KEY) console.warn('OPENROUTER_API_KEY is set but OPENROUTER_MODEL is not: choose a vision model on openrouter.ai/models.');
  return { provider: null, model: null, read: null };
}
