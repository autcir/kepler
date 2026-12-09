import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  BUILTIN_DYNAMIC_MODELS,
  CURATED_MCP_CATALOG,
  CURATED_PLUGIN_CATALOG,
  buildDynamicContextInjectionBlock,
  dedupeNewInsightsForMemory,
  filterCatalogItems,
  mapInsightCategoryToMemoryType,
} from './storeCatalog';

test('curated catalogs contain unique slugs and required developer metadata', () => {
  const mcpSlugs = new Set(CURATED_MCP_CATALOG.map((item) => item.slug));
  assert.equal(mcpSlugs.size, CURATED_MCP_CATALOG.length);
  assert.ok(CURATED_MCP_CATALOG.length >= 8);

  const pluginSlugs = new Set(CURATED_PLUGIN_CATALOG.map((item) => item.slug));
  assert.equal(pluginSlugs.size, CURATED_PLUGIN_CATALOG.length);
  assert.ok(CURATED_PLUGIN_CATALOG.length >= 8);

  assert.ok(BUILTIN_DYNAMIC_MODELS.some((m) => m.id === 'gemini-4-hydrogen'));
  assert.ok(BUILTIN_DYNAMIC_MODELS.some((m) => m.id === 'gemini-3.1-flash-lite'));
});

test('filterCatalogItems matches query across name, category, and description', () => {
  const browserMcps = filterCatalogItems(CURATED_MCP_CATALOG, 'playwright');
  assert.ok(browserMcps.length >= 1);
  assert.ok(browserMcps.some((m) => m.name.toLowerCase().includes('playwright')));

  const byCategory = filterCatalogItems(CURATED_PLUGIN_CATALOG, '', 'testing');
  assert.ok(byCategory.length >= 1);
  assert.ok(byCategory.every((p) => p.category === 'testing'));
});

test('mapInsightCategoryToMemoryType maps repo-study categories to Central Brain memory types', () => {
  assert.equal(mapInsightCategoryToMemoryType('best_practice'), 'best_practice');
  assert.equal(mapInsightCategoryToMemoryType('lesson'), 'lesson_learned');
  assert.equal(mapInsightCategoryToMemoryType('security'), 'security_guardrail');
  assert.equal(mapInsightCategoryToMemoryType('architecture'), 'architecture');
});

test('dedupeNewInsightsForMemory filters out already-ingested titles case-insensitively', () => {
  const insights = [
    {
      id: 'ins-1',
      category: 'best_practice' as const,
      title: 'Strict TypeScript Boundary Checks',
      detail: 'Enforce strict mode.',
      evidencePaths: ['tsconfig.json'],
      confidence: 0.9,
    },
    {
      id: 'ins-2',
      category: 'security' as const,
      title: 'SSRF DNS Validation',
      detail: 'Block private IP literals.',
      evidencePaths: ['src/server/net.ts'],
      confidence: 0.95,
    },
  ];
  const fresh = dedupeNewInsightsForMemory(insights, new Set(['strict typescript boundary checks']));
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].id, 'ins-2');
});

test('buildDynamicContextInjectionBlock renders active skills, MCPs, plugins, and lessons', () => {
  const block = buildDynamicContextInjectionBlock({
    skills: [{ slug: 'pr-diff-auditor', name: 'PR Diff Auditor', description: 'Checks regressions.' }],
    mcps: [{ slug: 'github-mcp', name: 'GitHub MCP', transport: 'http', tools: ['list_prs', 'create_review'] }],
    plugins: [
      {
        slug: 'vitest-runner',
        name: 'Vitest Runner',
        capabilities: ['vitest', 'coverage'],
        description: 'Runs focused unit tests.',
      },
    ],
    bestPractices: [
      { type: 'best_practice', title: 'Keep routes thin', content: 'Validate inputs at boundary.' },
      { type: 'lesson_learned', title: 'Avoid duplicate exports', content: 'Run tsc before build.' },
    ],
  });

  // The section titles the code writes today; the test asserted an older, shouted format.
  assert.ok(block.includes('Active Specialist Skills'));
  assert.ok(block.includes('pr-diff-auditor'));
  assert.ok(block.includes('Connected MCP Tool Servers'));
  assert.ok(block.includes('GitHub MCP'));
  assert.ok(block.includes('Active IDE Plugins'));
  assert.ok(block.includes('Vitest Runner'));
  assert.ok(block.includes('Repository Best Practices & Lessons Learned'));
  assert.ok(block.includes('Keep routes thin'));
});
