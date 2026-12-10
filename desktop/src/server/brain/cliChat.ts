/**
 * The chat, run by the real Claude Code CLI instead of an HTTP key.
 *
 * Herdr runs the CLIs the user is logged into; this is the same idea for one turn: the prompt goes to
 * `claude -p` over stdin, the subscription pays for it, and the streamed text comes back as it is
 * written. No API key is read or needed, and any key in the environment is removed so the CLI cannot
 * silently bill it instead of the subscription.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** A model name the Claude Code CLI accepts on --model. */
export const CLAUDE_CLI_MODELS = new Set(['sonnet', 'opus', 'haiku']);

/** True when this pair is a chat Claude Code can answer itself, with the user's own login. */
export function runsOnClaudeSubscription(cliId: string | undefined, modelId: string): boolean {
  return cliId === 'claude-code' && CLAUDE_CLI_MODELS.has(modelId);
}

const CLAUDE_CANDIDATES = [
  join(homedir(), '.local/state/omarchy/agent-accounts/bin/claude'),
  join(homedir(), '.local/bin/claude'),
  '/usr/local/bin/claude',
  '/usr/bin/claude',
];

/** The CLI path to run: the first that exists, else the bare name so PATH can resolve it. */
export function claudeBinary(): string {
  return CLAUDE_CANDIDATES.find((candidate) => existsSync(candidate)) ?? 'claude';
}

export interface CliChatInput {
  prompt: string;
  /** sonnet, opus or haiku, already validated by the caller. */
  model: string;
  cwd: string;
  onDelta: (text: string) => void;
  onNote: (text: string) => void;
  timeoutMs?: number;
}

export interface CliChatResult {
  text: string;
  /** The exact model the CLI reports, e.g. claude-sonnet-5-5. */
  model: string;
  costUsd?: number;
  durationMs: number;
}

interface StreamEvent {
  type?: string;
  subtype?: string;
  model?: string;
  result?: string;
  is_error?: boolean;
  session_id?: string;
  total_cost_usd?: number;
  duration_ms?: number;
  modelUsage?: Record<string, unknown>;
  message?: { content?: Array<{ type?: string; text?: string }> };
  event?: {
    type?: string;
    delta?: { type?: string; text?: string };
  };
}

export function runClaudeSubscription(input: CliChatInput): Promise<CliChatResult> {
  const startedAt = Date.now();
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--include-partial-messages',
    '--verbose',
    '--model',
    input.model,
  ];
  const env = { ...process.env };
  // The subscription is the point: a key in the environment would be used instead and billed.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.CLAUDE_CODE_API_KEY;

  return new Promise((resolve, reject) => {
    const child = spawn(claudeBinary(), args, {
      cwd: existsSync(input.cwd) ? input.cwd : homedir(),
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let text = '';
    let finalText = '';
    let model = input.model;
    let costUsd: number | undefined;
    let durationMs = 0;
    let stderr = '';
    let settled = false;
    let buffer = '';

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else {
        resolve({
          text: text.trim() || finalText.trim(),
          model,
          costUsd,
          durationMs: durationMs || Math.max(1, Date.now() - startedAt),
        });
      }
    };

    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      finish(new Error(`Claude Code did not finish within ${Math.round((input.timeoutMs ?? 180_000) / 1000)} seconds.`));
    }, input.timeoutMs ?? 180_000);

    child.on('error', (error) => {
      clearTimeout(timer);
      finish(
        error.message.includes('ENOENT')
          ? new Error('Claude Code is not installed on this machine: install it and sign in with your subscription.')
          : error,
      );
    });

    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('{')) continue;
        let event: StreamEvent;
        try {
          event = JSON.parse(trimmed) as StreamEvent;
        } catch {
          continue;
        }
        if (event.type === 'system' && event.subtype === 'init' && event.model) {
          model = event.model;
          input.onNote(`Claude Code answers with ${event.model} on your subscription.`);
        } else if (
          event.type === 'stream_event' &&
          event.event?.type === 'content_block_delta' &&
          event.event.delta?.type === 'text_delta' &&
          event.event.delta.text
        ) {
          text += event.event.delta.text;
          input.onDelta(event.event.delta.text);
        } else if (event.type === 'assistant') {
          const blocks = event.message?.content ?? [];
          const assistantText = blocks
            .filter((block) => block.type === 'text' && block.text)
            .map((block) => block.text)
            .join('');
          if (assistantText) finalText = assistantText;
        } else if (event.type === 'result') {
          durationMs = event.duration_ms ?? durationMs;
          costUsd = event.total_cost_usd;
          const reported = Object.keys(event.modelUsage ?? {})[0];
          if (reported) model = reported;
          if (event.is_error) {
            finish(new Error(event.result || 'Claude Code returned an error.'));
          } else if (event.result && !text && !finalText) {
            finalText = event.result;
          }
        }
      }
    });

    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-4000);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (!settled) {
        if (code !== 0 && !text.trim() && !finalText.trim()) {
          const firstLine = stderr.split('\n').map((line) => line.trim()).find(Boolean);
          finish(new Error(firstLine || `Claude Code exited with code ${code}.`));
          return;
        }
        finish();
      }
    });

    child.stdin?.end(input.prompt);
  });
}
