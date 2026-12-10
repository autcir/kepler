// @vitest-environment node
// The composer must offer only the models the selected CLI runs, and drop a stale selection when the CLI changes.
import { describe, expect, it } from 'vitest';
import { modelChoiceAccepts, modelChoiceAfterCliChange, modelChoicesForCli, type RouteLike } from './modelChoices';
import type { HerdrCliProfile } from '../../../shared/commandCenter';

function profile(overrides: Partial<HerdrCliProfile>): HerdrCliProfile {
  return {
    id: 'test-cli',
    name: 'Test CLI',
    binary: 'test-cli',
    supportTier: 'terminal_state_only',
    supportsSessionResume: false,
    recommendedVerticalIds: [],
    defaultCapabilities: [],
    notes: '',
    ...overrides,
  };
}

const claude = profile({
  id: 'claude-code',
  name: 'Claude Code',
  models: ['sonnet', 'opus', 'haiku'],
  modelFlag: { flag: '--model', style: 'space' },
});

const opencode = profile({
  id: 'opencode',
  name: 'OpenCode',
  models: [],
  modelsOpen: true,
  modelFlag: { flag: '-m', style: 'space' },
});

const copilot = profile({
  id: 'github-copilot-cli',
  name: 'GitHub Copilot CLI',
  models: [],
});

const routes: RouteLike[] = [
  {
    id: 'route-gemini',
    name: 'Gemini 4 Hydrogen',
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    role: 'reasoning',
    enabled: true,
  },
  {
    id: 'route-opus',
    name: 'Opus via gateway',
    provider: 'anthropic',
    modelId: 'opus',
    role: 'high-complexity',
    enabled: true,
  },
  {
    id: 'route-off',
    name: 'Disabled route',
    provider: 'anthropic',
    modelId: 'sonnet',
    role: 'standard',
    enabled: false,
  },
];

describe('model choices for the selected CLI', () => {
  it('offers the fixed list of Claude Code plus Auto, never a Gemini route', () => {
    const choices = modelChoicesForCli(claude, routes);
    expect(choices.mode).toBe('cli-models');
    expect(choices.choices.map((choice) => choice.id)).toEqual(['auto', 'sonnet', 'opus', 'haiku']);
    expect(choices.choices.some((choice) => choice.id === 'gemini-4-hydrogen')).toBe(false);
  });

  it('keeps the configured route id when a route runs the same model id', () => {
    const choices = modelChoicesForCli(claude, routes);
    const opus = choices.choices.find((choice) => choice.id === 'opus');
    expect(opus?.routeId).toBe('route-opus');
    expect(opus?.provider).toBe('anthropic');
    // A disabled route never contributes a routeId.
    const sonnet = choices.choices.find((choice) => choice.id === 'sonnet');
    expect(sonnet?.routeId).toBeUndefined();
    expect(sonnet?.provider).toBe('Claude Code');
  });

  it('matches a bare CLI alias to the exact model a route names', () => {
    const anthropicRoute: RouteLike = {
      id: 'route-sonnet',
      name: 'Claude Sonnet 5',
      provider: 'anthropic',
      modelId: 'claude-sonnet-5',
      enabled: true,
    };
    const choices = modelChoicesForCli(claude, [anthropicRoute]);
    const sonnet = choices.choices.find((choice) => choice.routeId === 'route-sonnet');
    expect(sonnet?.id).toBe('claude-sonnet-5');
    expect(sonnet?.label).toBe('Claude Sonnet 5');
    // Opus has no route here, so it stays the bare CLI alias and Auto is still available.
    expect(choices.choices.find((choice) => choice.id === 'haiku')?.routeId).toBeUndefined();
    expect(choices.choices.some((choice) => choice.id === 'auto')).toBe(true);
  });

  it('keeps Auto selected when a CLI change would otherwise pick an unroutable model', () => {
    const claudeChoices = modelChoicesForCli(claude, routes);
    expect(modelChoiceAfterCliChange(claudeChoices, 'auto')).toEqual({ id: 'auto', routeId: undefined });
  });

  it('offers the enabled routes for a CLI with an open model list', () => {
    const choices = modelChoicesForCli(opencode, routes);
    expect(choices.mode).toBe('open-models');
    expect(choices.choices.map((choice) => choice.id)).toEqual(['gemini-4-hydrogen', 'opus']);
    expect(choices.needsRoute).toBe(false);
  });

  it('asks for a route when an open-list CLI has none', () => {
    const choices = modelChoicesForCli(opencode, []);
    expect(choices.mode).toBe('open-models');
    expect(choices.choices).toEqual([]);
    expect(choices.needsRoute).toBe(true);
    expect(choices.note).toContain('Models & Keys');
  });

  it('shows no model picker for a CLI that selects its own model', () => {
    const choices = modelChoicesForCli(copilot, routes);
    expect(choices.mode).toBe('own-picker');
    expect(choices.choices).toEqual([]);
    expect(modelChoiceAccepts(choices, 'sonnet')).toBe(false);
    expect(modelChoiceAccepts(choices, undefined)).toBe(true);
  });

  it('falls back to the old list only while the catalog is still loading', () => {
    const choices = modelChoicesForCli(undefined, routes);
    expect(choices.mode).toBe('all-routes');
    expect(choices.choices.some((choice) => choice.id === 'route-gemini' || choice.id === 'gemini-4-hydrogen')).toBe(true);
  });

  it('drops a selection the new CLI cannot run', () => {
    const claudeChoices = modelChoicesForCli(claude, routes);
    const opencodeChoices = modelChoicesForCli(opencode, routes);
    expect(modelChoiceAccepts(claudeChoices, 'opus')).toBe(true);
    expect(modelChoiceAccepts(opencodeChoices, 'opus')).toBe(true);
    // "haiku" is a Claude id; OpenCode has no route for it, so it must not survive the switch.
    expect(modelChoiceAccepts(opencodeChoices, 'haiku')).toBe(false);
  });

  it('selects the first model of the new CLI when the old one does not survive', () => {
    const opencodeChoices = modelChoicesForCli(opencode, routes);
    expect(modelChoiceAfterCliChange(opencodeChoices, 'haiku')).toEqual({
      id: 'gemini-4-hydrogen',
      routeId: 'route-gemini',
    });
    // A model both CLIs run stays selected.
    expect(modelChoiceAfterCliChange(opencodeChoices, 'opus')).toEqual({ id: 'opus', routeId: 'route-opus' });
    // A CLI with no model choice leaves nothing selected, so the request sends no model.
    expect(modelChoiceAfterCliChange(modelChoicesForCli(copilot, routes), 'opus')).toBeNull();
  });
});
