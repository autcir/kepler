// Deutsch: machine-translated first pass, awaiting review by a native speaker (see ../../REVIEW.md).
// Product names stay as they are: Kepler, Kepler Agent, Captain, Capy, Convex, Slack, Asana.
import type { Area } from '..';
import type en from '../en/time';

export default {
  'time.today': 'Heute',
  'time.tomorrow': 'Morgen',
  'time.yesterday': 'Gestern',
  'time.at': 'um {time}',
  'time.onAt': 'am {date} um {time}',
  'time.dayTime': '{date} · {time}',
  'time.h': '{h} Std.',
  'time.m': '{m} Min.',
  'time.hm': '{h} Std. {m} Min.',
  'time.now': 'jetzt',
  'time.ageM': '{n} Min.',
  'time.ageH': '{n} Std.',
  'time.ageD': '{n} T.',
  'time.justNow': 'gerade eben',
  'time.ago': 'vor {age}',
  // Leftovers that fell between the area batches; a first pass like the rest (../../REVIEW.md).
  'time.am': 'AM',
  'time.pm': 'PM',
  'time.amShort': 'am',
  'time.pmShort': 'pm',
  'time.noon': 'Mittag',
  'time.withPeriod': '{time} {period}',
  'time.withPeriodShort': '{time}{period}',
  'time.hourWithPeriod': '{hour} {period}',
  'time.hourWithPeriodShort': '{hour}{period}',
} satisfies Area<typeof en>;
