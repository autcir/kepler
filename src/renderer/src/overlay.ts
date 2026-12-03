// The Mac's overlay (see shared/overlay), plus the agent's logo, which only this repo ships and the Vite glob finds only
// when this checkout has private/assets. The open-source export leaves private/ out, so the agent draws its neutral glyph.
export { overlay } from '../../shared/overlay';

/** The agent’s own logo from private/assets when this checkout has it. Without it, the agent draws the neutral agent glyph. */
export const agentLogo: string | undefined = Object.values(import.meta.glob<string>('../../../private/assets/agent.png', { eager: true, import: 'default' }))[0];
