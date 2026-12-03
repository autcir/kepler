// What `@private/<name>` resolves to in a checkout without private/, such as the open-source export: no overlay values.
// The tsconfigs fall back to it through `paths` (which Convex's bundler follows too), the Vite builds and vitest
// through scripts/privateOverlay.ts.
export default {};
