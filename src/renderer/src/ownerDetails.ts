// The owner's name and email, saved on the deployment (convex/account.ts setDetails) by first run's About you step and
// by Add email in Settings › Profile. account.me brings them back to the switcher and Settings on every device.
import { api } from '../../../convex/_generated/api';
import { emailAddress } from '../../shared/accounts';
import { t } from '../../shared/i18n';
import { getClient } from './data';

/** Why typed text can't be the email, or null when it can. Nothing typed is no email, which only an optional field takes. */
export const emailProblem = (text: string, optional: boolean): string | null => (emailAddress(text) || (optional && !text.trim()) ? null : t('settings.profile.badEmail'));

/** Saves what was given, trimmed (and the email lowercased); a field left out or empty stays as it is. */
export async function saveOwner(details: { name?: string; email?: string }): Promise<void> {
  const client = getClient();
  if (!client) throw new Error(t('shell.signIn.unreachable'));
  const name = details.name?.trim(), email = details.email?.trim() ? emailAddress(details.email) : null;
  await client.mutation(api.account.setDetails, { ...(name ? { name } : {}), ...(email ? { email } : {}) });
}
