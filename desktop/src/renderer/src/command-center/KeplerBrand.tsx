// Kepler brand assets: the supplied mark and wordmark as inline vectors. The mark keeps the
// palette of the sheet, the wordmark takes its colour from the surrounding text.
import type { ReactElement } from 'react';

export function KeplerMark({ size = 32, className }: { size?: number; className?: string }): ReactElement {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Kepler"
      style={{ display: 'block', flexShrink: 0 }}
    >
<defs>
    <linearGradient id="mainGrad" x1="15%" y1="15%" x2="85%" y2="85%">
      <stop offset="0%" stopColor="#38bdf8" />
      <stop offset="50%" stopColor="#818cf8" />
      <stop offset="100%" stopColor="#c084fc" />
    </linearGradient>

    <linearGradient id="ringGrad" x1="10%" y1="70%" x2="90%" y2="30%">
      <stop offset="0%" stopColor="#38bdf8" />
      <stop offset="50%" stopColor="#93c5fd" />
      <stop offset="100%" stopColor="#c084fc" />
    </linearGradient>

    <linearGradient id="starGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#7dd3fc" />
      <stop offset="100%" stopColor="#c084fc" />
    </linearGradient>

    <radialGradient id="goldNode" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#fef08a" />
      <stop offset="60%" stopColor="#f59e0b" />
      <stop offset="100%" stopColor="#d97706" />
    </radialGradient>

    <radialGradient id="cyanNode" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#e0f2fe" />
      <stop offset="60%" stopColor="#38bdf8" />
      <stop offset="100%" stopColor="#0284c7" />
    </radialGradient>

    <radialGradient id="purpleNode" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#f3e8ff" />
      <stop offset="60%" stopColor="#c084fc" />
      <stop offset="100%" stopColor="#7e22ce" />
    </radialGradient>

    <mask id="ringMask">
      <rect width="512" height="512" fill="white" />
      <path d="M 135 245 A 122 122 0 0 1 377 245 L 377 110 L 135 110 Z" fill="black" />
    </mask>
  </defs>

  <g strokeLinecap="round" strokeLinejoin="round">
    <circle cx="256" cy="256" r="158" fill="none" stroke="url(#mainGrad)" strokeWidth="2.5" strokeDasharray="235 45 220 45 220 45" transform="rotate(-15 256 256)" />

    <circle cx="143" cy="143" r="11" fill="#181825" stroke="#38bdf8" strokeWidth="2.5" />
    <circle cx="143" cy="143" r="5" fill="#38bdf8" />

    <circle cx="369" cy="369" r="11" fill="#181825" stroke="#c084fc" strokeWidth="2.5" />
    <circle cx="369" cy="369" r="5" fill="#c084fc" />

    <circle cx="335" cy="120" r="5" fill="#60a5fa" />
    <circle cx="98" cy="256" r="5" fill="#38bdf8" />
    <circle cx="177" cy="392" r="5" fill="#818cf8" />
    <circle cx="414" cy="256" r="5" fill="#c084fc" />

    <circle cx="256" cy="256" r="122" fill="#181825" fillOpacity="0.4" stroke="url(#mainGrad)" strokeWidth="3" />

    <g stroke="url(#mainGrad)" strokeWidth="2.2" opacity="0.9">
      <polygon points="256,134 318,151 364,195 378,256 364,317 318,361 256,378 194,361 148,317 134,256 148,195 194,151" fill="none" />
      <polygon points="256,162 308,180 342,216 352,256 342,296 308,332 256,350 204,332 170,296 160,256 170,216 204,180" fill="none" />
      <polygon points="256,194 310,225 310,287 256,318 202,287 202,225" fill="none" strokeWidth="2.5" />

      <line x1="256" y1="134" x2="256" y2="194" />
      <line x1="318" y1="151" x2="308" y2="180" />
      <line x1="308" y1="180" x2="310" y2="225" />
      <line x1="364" y1="195" x2="342" y2="216" />
      <line x1="342" y1="216" x2="310" y2="225" />
      <line x1="378" y1="256" x2="352" y2="256" />
      <line x1="352" y1="256" x2="310" y2="287" />
      <line x1="364" y1="317" x2="342" y2="296" />
      <line x1="342" y1="296" x2="310" y2="287" />
      <line x1="318" y1="361" x2="308" y2="332" />
      <line x1="308" y1="332" x2="256" y2="318" />
      <line x1="256" y1="378" x2="256" y2="318" />
      <line x1="194" y1="361" x2="204" y2="332" />
      <line x1="204" y1="332" x2="256" y2="318" />
      <line x1="148" y1="317" x2="170" y2="296" />
      <line x1="170" y1="296" x2="202" y2="287" />
      <line x1="134" y1="256" x2="160" y2="256" />
      <line x1="160" y1="256" x2="202" y2="287" />
      <line x1="148" y1="195" x2="170" y2="216" />
      <line x1="170" y1="216" x2="202" y2="225" />
      <line x1="194" y1="151" x2="204" y2="180" />
      <line x1="204" y1="180" x2="256" y2="194" />

      <line x1="256" y1="134" x2="308" y2="180" />
      <line x1="256" y1="134" x2="204" y2="180" />
      <line x1="318" y1="151" x2="342" y2="216" />
      <line x1="364" y1="195" x2="352" y2="256" />
      <line x1="364" y1="317" x2="308" y2="332" />
      <line x1="256" y1="378" x2="308" y2="332" />
      <line x1="256" y1="378" x2="204" y2="332" />
      <line x1="194" y1="361" x2="170" y2="296" />
      <line x1="148" y1="317" x2="160" y2="256" />
      <line x1="148" y1="195" x2="204" y2="180" />
    </g>

    <circle cx="256" cy="162" r="6" fill="url(#goldNode)" />
    <circle cx="342" cy="216" r="6" fill="url(#goldNode)" />
    <circle cx="342" cy="296" r="6" fill="url(#goldNode)" />
    <circle cx="256" cy="350" r="6" fill="url(#goldNode)" />
    <circle cx="170" cy="296" r="6" fill="url(#goldNode)" />
    <circle cx="170" cy="216" r="6" fill="url(#goldNode)" />

    <circle cx="256" cy="134" r="6.5" fill="url(#cyanNode)" />
    <circle cx="194" cy="151" r="6" fill="url(#cyanNode)" />
    <circle cx="318" cy="151" r="6" fill="url(#cyanNode)" />
    <circle cx="148" cy="195" r="6" fill="url(#cyanNode)" />
    <circle cx="204" cy="180" r="6" fill="url(#cyanNode)" />
    <circle cx="308" cy="180" r="6" fill="url(#cyanNode)" />
    <circle cx="256" cy="194" r="6.5" fill="url(#cyanNode)" />
    <circle cx="134" cy="256" r="6.5" fill="url(#cyanNode)" />
    <circle cx="160" cy="256" r="6" fill="url(#cyanNode)" />
    <circle cx="202" cy="225" r="6" fill="url(#cyanNode)" />
    <circle cx="202" cy="287" r="6" fill="url(#cyanNode)" />
    <circle cx="148" cy="317" r="6" fill="url(#cyanNode)" />

    <circle cx="364" cy="195" r="6" fill="url(#purpleNode)" />
    <circle cx="378" cy="256" r="6.5" fill="url(#purpleNode)" />
    <circle cx="310" cy="225" r="6" fill="url(#purpleNode)" />
    <circle cx="310" cy="287" r="6" fill="url(#purpleNode)" />
    <circle cx="364" cy="317" r="6" fill="url(#purpleNode)" />
    <circle cx="308" cy="332" r="6" fill="url(#purpleNode)" />
    <circle cx="318" cy="361" r="6" fill="url(#purpleNode)" />
    <circle cx="256" cy="378" r="6.5" fill="url(#purpleNode)" />
    <circle cx="204" cy="332" r="6" fill="url(#purpleNode)" />
    <circle cx="194" cy="361" r="6" fill="url(#purpleNode)" />

    <g transform="translate(256, 256)">
      <circle cx="0" cy="0" r="24" fill="none" stroke="url(#starGrad)" strokeWidth="1.8" opacity="0.8" />
      <line x1="-22" y1="-22" x2="22" y2="22" stroke="url(#starGrad)" strokeWidth="2" />
      <line x1="22" y1="-22" x2="-22" y2="22" stroke="url(#starGrad)" strokeWidth="2" />
      <path d="M 0 -36 L 9 -9 L 36 0 L 9 9 L 0 36 L -9 9 L -36 0 L -9 -9 Z" fill="#181825" stroke="url(#starGrad)" strokeWidth="2.5" />
      <path d="M 0 -14 L 4 -4 L 14 0 L 4 4 L 0 14 L -4 4 L -14 0 L -4 -4 Z" fill="url(#goldNode)" />
    </g>

    <g transform="rotate(-28 256 256)" mask="url(#ringMask)">
      <ellipse cx="256" cy="256" rx="205" ry="52" fill="none" stroke="url(#ringGrad)" strokeWidth="4.5" />
      <ellipse cx="256" cy="256" rx="192" ry="45" fill="none" stroke="url(#ringGrad)" strokeWidth="2" opacity="0.85" />
      <ellipse cx="256" cy="256" rx="178" ry="38" fill="none" stroke="url(#ringGrad)" strokeWidth="2.5" strokeDasharray="180 25 120 20" />
    </g>
  </g>
    </svg>
  );
}

export function KeplerWordmark({ width = 147, className }: { width?: number; className?: string }): ReactElement {
  return (
    <svg
      viewBox="0 0 561 80"
      width={width}
      height={Math.round((width * 80) / 561)}
      className={className}
      role="img"
      aria-label="Kepler"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <g transform="translate(0,80) scale(0.1,-0.1)" fill="currentColor" stroke="none">
        <path d="M0 400 l0 -400 80 0 80 0 0 93 0 93 75 74 76 75 7 -11 7 -12 144 -156 144 -156 104 0 103 0 0 6 0 7 -73 76 -74 76 -121 130 -122 130 0 6 0 7 190 181 189 181 -108 0 -109 0 -216 -211 -216 -211 0 211 0 211 -80 0 -80 0 0 -400z" />
        <path d="M1000 730 l0 -70 345 0 345 0 0 4 0 4 25 66 25 66 -370 0 -370 0 0 -70z" />
        <path d="M1971 743 l32 -58 10 -12 9 -13 227 0 226 0 35 -18 35 -17 18 -35 18 -35 -5 -42 -6 -43 -12 -20 -13 -20 -31 -15 -32 -15 -260 0 -259 0 -7 -60 -7 -60 2 -127 1 -127 5 -13 5 -13 74 0 74 0 0 124 0 124 213 4 212 3 57 28 58 28 30 37 30 36 16 49 16 49 -4 67 -3 67 -26 50 -25 49 -48 32 -47 32 -37 11 -37 10 -288 0 -288 0 32 -57z" />
        <path d="M2950 445 l0 -356 16 -30 15 -31 34 -14 34 -14 296 0 295 0 0 75 0 75 -270 0 -270 0 0 325 0 325 -75 0 -75 0 0 -355z" />
        <path d="M3840 730 l0 -70 343 0 344 0 27 63 26 62 0 8 0 7 -370 0 -370 0 0 -70z" />
        <path d="M4790 794 l0 -5 38 -64 37 -65 230 0 230 0 35 -18 35 -17 18 -35 18 -35 -6 -38 -5 -38 -13 -19 -12 -20 -30 -14 -30 -14 -262 -3 -261 -3 -6 -29 -6 -29 0 -174 0 -174 80 0 80 0 0 130 0 130 123 0 122 0 100 -130 100 -130 103 0 103 0 -68 81 -68 82 -47 55 -46 56 34 12 35 12 39 26 39 26 28 47 28 48 0 90 0 90 -22 42 -22 41 -38 31 -38 32 -49 14 -50 15 -288 0 -288 0 0 -6z" />
        <path d="M1017 472 l-17 -3 0 -187 0 -187 13 -25 12 -24 34 -23 34 -23 319 0 319 0 -3 72 -3 73 -282 3 -283 2 0 95 0 95 250 0 250 0 0 68 0 67 -313 0 -313 0 -17 -3z" />
        <path d="M4043 473 l-203 -3 0 -188 0 -187 20 -33 20 -33 35 -15 34 -14 311 0 310 0 0 75 0 75 -285 0 -285 0 0 95 0 95 255 0 255 0 0 65 0 65 -97 1 -98 0 -35 2 -35 2 -202 -2z" />
      </g>
    </svg>
  );
}

/** Mark and wordmark on one baseline, 225 by 64 units. */
export function KeplerLockup({ width = 225, className }: { width?: number; className?: string }): ReactElement {
  return (
    <svg
      viewBox="0 0 225 64"
      width={width}
      height={Math.round((width * 64) / 225)}
      className={className}
      role="img"
      aria-label="Kepler"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <g transform="scale(0.125)">
<defs>
    <linearGradient id="mainGrad" x1="15%" y1="15%" x2="85%" y2="85%">
      <stop offset="0%" stopColor="#38bdf8" />
      <stop offset="50%" stopColor="#818cf8" />
      <stop offset="100%" stopColor="#c084fc" />
    </linearGradient>

    <linearGradient id="ringGrad" x1="10%" y1="70%" x2="90%" y2="30%">
      <stop offset="0%" stopColor="#38bdf8" />
      <stop offset="50%" stopColor="#93c5fd" />
      <stop offset="100%" stopColor="#c084fc" />
    </linearGradient>

    <linearGradient id="starGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#7dd3fc" />
      <stop offset="100%" stopColor="#c084fc" />
    </linearGradient>

    <radialGradient id="goldNode" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#fef08a" />
      <stop offset="60%" stopColor="#f59e0b" />
      <stop offset="100%" stopColor="#d97706" />
    </radialGradient>

    <radialGradient id="cyanNode" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#e0f2fe" />
      <stop offset="60%" stopColor="#38bdf8" />
      <stop offset="100%" stopColor="#0284c7" />
    </radialGradient>

    <radialGradient id="purpleNode" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#f3e8ff" />
      <stop offset="60%" stopColor="#c084fc" />
      <stop offset="100%" stopColor="#7e22ce" />
    </radialGradient>

    <mask id="ringMask">
      <rect width="512" height="512" fill="white" />
      <path d="M 135 245 A 122 122 0 0 1 377 245 L 377 110 L 135 110 Z" fill="black" />
    </mask>
  </defs>

  <g strokeLinecap="round" strokeLinejoin="round">
    <circle cx="256" cy="256" r="158" fill="none" stroke="url(#mainGrad)" strokeWidth="2.5" strokeDasharray="235 45 220 45 220 45" transform="rotate(-15 256 256)" />

    <circle cx="143" cy="143" r="11" fill="#181825" stroke="#38bdf8" strokeWidth="2.5" />
    <circle cx="143" cy="143" r="5" fill="#38bdf8" />

    <circle cx="369" cy="369" r="11" fill="#181825" stroke="#c084fc" strokeWidth="2.5" />
    <circle cx="369" cy="369" r="5" fill="#c084fc" />

    <circle cx="335" cy="120" r="5" fill="#60a5fa" />
    <circle cx="98" cy="256" r="5" fill="#38bdf8" />
    <circle cx="177" cy="392" r="5" fill="#818cf8" />
    <circle cx="414" cy="256" r="5" fill="#c084fc" />

    <circle cx="256" cy="256" r="122" fill="#181825" fillOpacity="0.4" stroke="url(#mainGrad)" strokeWidth="3" />

    <g stroke="url(#mainGrad)" strokeWidth="2.2" opacity="0.9">
      <polygon points="256,134 318,151 364,195 378,256 364,317 318,361 256,378 194,361 148,317 134,256 148,195 194,151" fill="none" />
      <polygon points="256,162 308,180 342,216 352,256 342,296 308,332 256,350 204,332 170,296 160,256 170,216 204,180" fill="none" />
      <polygon points="256,194 310,225 310,287 256,318 202,287 202,225" fill="none" strokeWidth="2.5" />

      <line x1="256" y1="134" x2="256" y2="194" />
      <line x1="318" y1="151" x2="308" y2="180" />
      <line x1="308" y1="180" x2="310" y2="225" />
      <line x1="364" y1="195" x2="342" y2="216" />
      <line x1="342" y1="216" x2="310" y2="225" />
      <line x1="378" y1="256" x2="352" y2="256" />
      <line x1="352" y1="256" x2="310" y2="287" />
      <line x1="364" y1="317" x2="342" y2="296" />
      <line x1="342" y1="296" x2="310" y2="287" />
      <line x1="318" y1="361" x2="308" y2="332" />
      <line x1="308" y1="332" x2="256" y2="318" />
      <line x1="256" y1="378" x2="256" y2="318" />
      <line x1="194" y1="361" x2="204" y2="332" />
      <line x1="204" y1="332" x2="256" y2="318" />
      <line x1="148" y1="317" x2="170" y2="296" />
      <line x1="170" y1="296" x2="202" y2="287" />
      <line x1="134" y1="256" x2="160" y2="256" />
      <line x1="160" y1="256" x2="202" y2="287" />
      <line x1="148" y1="195" x2="170" y2="216" />
      <line x1="170" y1="216" x2="202" y2="225" />
      <line x1="194" y1="151" x2="204" y2="180" />
      <line x1="204" y1="180" x2="256" y2="194" />

      <line x1="256" y1="134" x2="308" y2="180" />
      <line x1="256" y1="134" x2="204" y2="180" />
      <line x1="318" y1="151" x2="342" y2="216" />
      <line x1="364" y1="195" x2="352" y2="256" />
      <line x1="364" y1="317" x2="308" y2="332" />
      <line x1="256" y1="378" x2="308" y2="332" />
      <line x1="256" y1="378" x2="204" y2="332" />
      <line x1="194" y1="361" x2="170" y2="296" />
      <line x1="148" y1="317" x2="160" y2="256" />
      <line x1="148" y1="195" x2="204" y2="180" />
    </g>

    <circle cx="256" cy="162" r="6" fill="url(#goldNode)" />
    <circle cx="342" cy="216" r="6" fill="url(#goldNode)" />
    <circle cx="342" cy="296" r="6" fill="url(#goldNode)" />
    <circle cx="256" cy="350" r="6" fill="url(#goldNode)" />
    <circle cx="170" cy="296" r="6" fill="url(#goldNode)" />
    <circle cx="170" cy="216" r="6" fill="url(#goldNode)" />

    <circle cx="256" cy="134" r="6.5" fill="url(#cyanNode)" />
    <circle cx="194" cy="151" r="6" fill="url(#cyanNode)" />
    <circle cx="318" cy="151" r="6" fill="url(#cyanNode)" />
    <circle cx="148" cy="195" r="6" fill="url(#cyanNode)" />
    <circle cx="204" cy="180" r="6" fill="url(#cyanNode)" />
    <circle cx="308" cy="180" r="6" fill="url(#cyanNode)" />
    <circle cx="256" cy="194" r="6.5" fill="url(#cyanNode)" />
    <circle cx="134" cy="256" r="6.5" fill="url(#cyanNode)" />
    <circle cx="160" cy="256" r="6" fill="url(#cyanNode)" />
    <circle cx="202" cy="225" r="6" fill="url(#cyanNode)" />
    <circle cx="202" cy="287" r="6" fill="url(#cyanNode)" />
    <circle cx="148" cy="317" r="6" fill="url(#cyanNode)" />

    <circle cx="364" cy="195" r="6" fill="url(#purpleNode)" />
    <circle cx="378" cy="256" r="6.5" fill="url(#purpleNode)" />
    <circle cx="310" cy="225" r="6" fill="url(#purpleNode)" />
    <circle cx="310" cy="287" r="6" fill="url(#purpleNode)" />
    <circle cx="364" cy="317" r="6" fill="url(#purpleNode)" />
    <circle cx="308" cy="332" r="6" fill="url(#purpleNode)" />
    <circle cx="318" cy="361" r="6" fill="url(#purpleNode)" />
    <circle cx="256" cy="378" r="6.5" fill="url(#purpleNode)" />
    <circle cx="204" cy="332" r="6" fill="url(#purpleNode)" />
    <circle cx="194" cy="361" r="6" fill="url(#purpleNode)" />

    <g transform="translate(256, 256)">
      <circle cx="0" cy="0" r="24" fill="none" stroke="url(#starGrad)" strokeWidth="1.8" opacity="0.8" />
      <line x1="-22" y1="-22" x2="22" y2="22" stroke="url(#starGrad)" strokeWidth="2" />
      <line x1="22" y1="-22" x2="-22" y2="22" stroke="url(#starGrad)" strokeWidth="2" />
      <path d="M 0 -36 L 9 -9 L 36 0 L 9 9 L 0 36 L -9 9 L -36 0 L -9 -9 Z" fill="#181825" stroke="url(#starGrad)" strokeWidth="2.5" />
      <path d="M 0 -14 L 4 -4 L 14 0 L 4 4 L 0 14 L -4 4 L -14 0 L -4 -4 Z" fill="url(#goldNode)" />
    </g>

    <g transform="rotate(-28 256 256)" mask="url(#ringMask)">
      <ellipse cx="256" cy="256" rx="205" ry="52" fill="none" stroke="url(#ringGrad)" strokeWidth="4.5" />
      <ellipse cx="256" cy="256" rx="192" ry="45" fill="none" stroke="url(#ringGrad)" strokeWidth="2" opacity="0.85" />
      <ellipse cx="256" cy="256" rx="178" ry="38" fill="none" stroke="url(#ringGrad)" strokeWidth="2.5" strokeDasharray="180 25 120 20" />
    </g>
  </g>
      </g>
      <g transform="translate(78 21.5) scale(0.2625)">
        <g transform="translate(0,80) scale(0.1,-0.1)" fill="currentColor" stroke="none">
        <path d="M0 400 l0 -400 80 0 80 0 0 93 0 93 75 74 76 75 7 -11 7 -12 144 -156 144 -156 104 0 103 0 0 6 0 7 -73 76 -74 76 -121 130 -122 130 0 6 0 7 190 181 189 181 -108 0 -109 0 -216 -211 -216 -211 0 211 0 211 -80 0 -80 0 0 -400z" />
        <path d="M1000 730 l0 -70 345 0 345 0 0 4 0 4 25 66 25 66 -370 0 -370 0 0 -70z" />
        <path d="M1971 743 l32 -58 10 -12 9 -13 227 0 226 0 35 -18 35 -17 18 -35 18 -35 -5 -42 -6 -43 -12 -20 -13 -20 -31 -15 -32 -15 -260 0 -259 0 -7 -60 -7 -60 2 -127 1 -127 5 -13 5 -13 74 0 74 0 0 124 0 124 213 4 212 3 57 28 58 28 30 37 30 36 16 49 16 49 -4 67 -3 67 -26 50 -25 49 -48 32 -47 32 -37 11 -37 10 -288 0 -288 0 32 -57z" />
        <path d="M2950 445 l0 -356 16 -30 15 -31 34 -14 34 -14 296 0 295 0 0 75 0 75 -270 0 -270 0 0 325 0 325 -75 0 -75 0 0 -355z" />
        <path d="M3840 730 l0 -70 343 0 344 0 27 63 26 62 0 8 0 7 -370 0 -370 0 0 -70z" />
        <path d="M4790 794 l0 -5 38 -64 37 -65 230 0 230 0 35 -18 35 -17 18 -35 18 -35 -6 -38 -5 -38 -13 -19 -12 -20 -30 -14 -30 -14 -262 -3 -261 -3 -6 -29 -6 -29 0 -174 0 -174 80 0 80 0 0 130 0 130 123 0 122 0 100 -130 100 -130 103 0 103 0 -68 81 -68 82 -47 55 -46 56 34 12 35 12 39 26 39 26 28 47 28 48 0 90 0 90 -22 42 -22 41 -38 31 -38 32 -49 14 -50 15 -288 0 -288 0 0 -6z" />
        <path d="M1017 472 l-17 -3 0 -187 0 -187 13 -25 12 -24 34 -23 34 -23 319 0 319 0 -3 72 -3 73 -282 3 -283 2 0 95 0 95 250 0 250 0 0 68 0 67 -313 0 -313 0 -17 -3z" />
        <path d="M4043 473 l-203 -3 0 -188 0 -187 20 -33 20 -33 35 -15 34 -14 311 0 310 0 0 75 0 75 -285 0 -285 0 0 95 0 95 255 0 255 0 0 65 0 65 -97 1 -98 0 -35 2 -35 2 -202 -2z" />
        </g>
      </g>
    </svg>
  );
}

/** The same mark reduced to orbit and star, for 16 to 24 px where the lattice turns into noise. */
export function KeplerMarkSmall({ size = 18, className }: { size?: number; className?: string }): ReactElement {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Kepler"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="kepler-small-orbit" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="0.5" stopColor="#818cf8" />
          <stop offset="1" stopColor="#c084fc" />
        </linearGradient>
        <linearGradient id="kepler-small-star" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fef08a" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <g transform="translate(32 32)" strokeLinecap="round" strokeLinejoin="round">
        <g transform="rotate(-28)">
          <ellipse rx="27" ry="9.5" fill="none" stroke="url(#kepler-small-orbit)" strokeWidth="3.2" />
          <circle cx="-23" cy="0" r="3" fill="#c084fc" />
          <circle cx="23" cy="0" r="3" fill="#38bdf8" />
        </g>
        <path d="M0 -15 L3.6 -3.6 L15 0 L3.6 3.6 L0 15 L-3.6 3.6 L-15 0 L-3.6 -3.6 Z" fill="url(#kepler-small-star)" />
        <circle r="2.8" fill="#181825" />
      </g>
    </svg>
  );
}
