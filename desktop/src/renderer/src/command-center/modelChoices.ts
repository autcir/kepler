// Which models a CLI can really run. The Model Router must show the same list the spawned CLI accepts:
// a fixed list for CLIs that declare one, the configured routes for CLIs with an open list, and nothing
// for CLIs that pick a model themselves.
import type { HerdrCliProfile } from '../../../shared/commandCenter';
import { BUILTIN_DYNAMIC_MODELS } from '../../../shared/storeCatalog';

export interface RouteLike {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  role?: string;
  enabled: boolean;
}

export interface ModelChoice {
  id: string;
  label: string;
  provider: string;
  summary: string;
  routeId?: string;
}

export type ModelChoiceMode = 'cli-models' | 'open-models' | 'own-picker' | 'all-routes';

export interface ModelChoices {
  mode: ModelChoiceMode;
  choices: ModelChoice[];
  /** One sentence shown in the picker: why these models and not others. */
  note: string;
  /** True when the choice is empty only because no route is configured. */
  needsRoute: boolean;
}

function routeChoice(route: RouteLike): ModelChoice {
  return {
    id: route.modelId,
    label: route.name,
    provider: route.provider,
    summary: route.role ? `${route.modelId} · ${route.role}` : route.modelId,
    routeId: route.id,
  };
}

// A CLI offers its bare family aliases ("sonnet"), while a route names the exact API model
// ("claude-sonnet-5-5"). They are the same model, so the picker keeps the route and its key.
const CLI_MODEL_FAMILY = /^(sonnet|opus|haiku)$/i;

function routeForCliModel(
  id: string,
  byModelId: Map<string, RouteLike>,
  enabledRoutes: readonly RouteLike[],
): RouteLike | undefined {
  const exact = byModelId.get(id);
  if (exact) return exact;
  if (!CLI_MODEL_FAMILY.test(id)) return undefined;
  const family = `claude-${id.toLowerCase()}`;
  return enabledRoutes.find((route) => route.modelId.toLowerCase().startsWith(family));
}

export function modelChoicesForCli(profile: HerdrCliProfile | undefined, routes: readonly RouteLike[]): ModelChoices {
  const enabledRoutes = routes.filter((route) => route.enabled);

  // The catalog has not loaded yet: keep what the app had before, so nothing disappears while loading.
  if (!profile) {
    const builtins: ModelChoice[] = BUILTIN_DYNAMIC_MODELS.map((model) => ({
      id: model.id,
      label: model.label,
      provider: model.provider,
      summary: model.summary,
    }));
    const seen = new Set(builtins.map((builtin) => builtin.id));
    const extras = enabledRoutes.filter((route) => !seen.has(route.modelId)).map(routeChoice);
    return {
      mode: 'all-routes',
      choices: [...builtins, ...extras],
      note: 'CLI list not loaded yet.',
      needsRoute: false,
    };
  }

  // A CLI without a model flag runs whatever model its own configuration or picker selects.
  if (!profile.modelFlag) {
    return {
      mode: 'own-picker',
      choices: [],
      note: `${profile.name} selects its own model.`,
      needsRoute: false,
    };
  }

  const listed = profile.models ?? [];

  // A fixed list: only these ids run, so only these are offered, enriched by a route when one matches.
  if (listed.length > 0) {
    const byModelId = new Map(enabledRoutes.map((route) => [route.modelId, route]));
    // Auto is the house default and always answers: without it a CLI whose models have no route would
    // leave the composer with no model it can run at all.
    const choices: ModelChoice[] = [
      { id: 'auto', label: 'Auto (Bench)', provider: 'auto', summary: 'Built-in Kepler brain, no route needed' },
      ...listed.map((id) => {
        const route = routeForCliModel(id, byModelId, enabledRoutes);
        if (route) return routeChoice(route);
        return {
          id,
          label: id,
          provider: profile.name,
          summary: `${profile.name} · ${id}`,
        } satisfies ModelChoice;
      }),
    ];
    return {
      mode: 'cli-models',
      choices,
      note: `${profile.name} runs ${listed.length} model${listed.length === 1 ? '' : 's'}; Auto always answers with the Kepler brain.`,
      needsRoute: false,
    };
  }

  // An open list: the CLI validates the id itself, so the configured routes are what we can show.
  const choices = enabledRoutes.map(routeChoice);
  return {
    mode: 'open-models',
    choices,
    note:
      choices.length > 0
        ? `${profile.name} accepts a model id it knows: ${choices.length} route${choices.length === 1 ? '' : 's'} configured.`
        : `No route configured for ${profile.name}. Add one in Models & Keys.`,
    needsRoute: choices.length === 0,
  };
}

/** True when the given model id is one of the choices, so the composer never keeps an obsolete selection. */
export function modelChoiceAccepts(choices: ModelChoices, modelId?: string | null): boolean {
  if (choices.mode === 'own-picker') return !modelId;
  if (!modelId) return true;
  return choices.choices.some((choice) => choice.id === modelId);
}

/**
 * What to select after the CLI changed: the current model when the new CLI runs it, else the CLI's
 * first model, else nothing. The composer then shows exactly what the next request will send.
 */
export function modelChoiceAfterCliChange(
  choices: ModelChoices,
  currentModelId?: string | null,
): { id: string; routeId?: string } | null {
  if (modelChoiceAccepts(choices, currentModelId) && currentModelId) {
    const current = choices.choices.find((choice) => choice.id === currentModelId);
    return current ? { id: current.id, routeId: current.routeId } : null;
  }
  const first = choices.choices[0];
  return first ? { id: first.id, routeId: first.routeId } : null;
}
