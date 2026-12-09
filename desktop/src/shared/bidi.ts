// Which way a message reads, from its first letter (Unicode's rules P2 and P3), the way dir="auto" decides it on the Mac.
// iOS already sets each Text right to left from its content; the phone asks this only to put a list item's bullet on the right.
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;

export const isRtl = (text: string): boolean => RTL.test(/\p{L}/u.exec(text)?.[0] ?? '');
