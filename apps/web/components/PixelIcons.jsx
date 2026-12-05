import React from 'react';

export function EditorialGridMark({ size = 26, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="20" height="20" fill="#FAF7F0" stroke="#28201C" strokeWidth="1.8" />
      <rect x="5.5" y="5.5" width="4" height="4" fill="#2446C8" />
      <rect x="11" y="5.5" width="4" height="4" fill="#D65B3E" />
      <rect x="16.5" y="5.5" width="2" height="4" fill="#28201C" />
      <rect x="5.5" y="11" width="4" height="4" fill="#28201C" />
      <rect x="11" y="11" width="7.5" height="4" fill="#E8D8BC" stroke="#28201C" strokeWidth="1.2" />
      <rect x="5.5" y="16.5" width="13" height="2" fill="#28201C" />
    </svg>
  );
}

export function PixelClover({ size = 28, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect x="3.5" y="3.5" width="7.5" height="7.5" fill="#2446C8" stroke="#28201C" strokeWidth="1.8" />
      <rect x="13" y="3.5" width="7.5" height="7.5" fill="#D65B3E" stroke="#28201C" strokeWidth="1.8" />
      <rect x="3.5" y="13" width="7.5" height="7.5" fill="#E8D8BC" stroke="#28201C" strokeWidth="1.8" />
      <rect x="13" y="13" width="7.5" height="7.5" fill="#A9D5E8" stroke="#28201C" strokeWidth="1.8" />
      <rect x="9.5" y="9.5" width="5" height="5" fill="#FAF7F0" stroke="#28201C" strokeWidth="1.6" />
    </svg>
  );
}

export function PixelHouse({ size = 28, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <path d="M12 2.5L3 9.5V21H21V9.5L12 2.5Z" fill="#E8D8BC" stroke="#28201C" strokeWidth="1.8" strokeLinejoin="miter" />
      <rect x="9.5" y="13" width="5" height="8" fill="#D65B3E" stroke="#28201C" strokeWidth="1.6" />
      <rect x="6" y="10" width="3" height="3" fill="#2446C8" stroke="#28201C" strokeWidth="1.4" />
      <rect x="15" y="10" width="3" height="3" fill="#A9D5E8" stroke="#28201C" strokeWidth="1.4" />
    </svg>
  );
}

export function PixelCat({ width = 70, height = 40, className = '' }) {
  return (
    <svg width={width} height={height} viewBox="0 0 48 28" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect x="12" y="8" width="24" height="14" fill="#FAF7F0" stroke="#28201C" strokeWidth="1.8" />
      <polygon points="13,8 17,2 21,8" fill="#D65B3E" stroke="#28201C" strokeWidth="1.6" />
      <polygon points="27,8 31,2 35,8" fill="#D65B3E" stroke="#28201C" strokeWidth="1.6" />
      <rect x="17" y="12.5" width="3" height="3" fill="#28201C" />
      <rect x="28" y="12.5" width="3" height="3" fill="#28201C" />
      <line x1="21" y1="18" x2="27" y2="18" stroke="#28201C" strokeWidth="1.6" />
      <path d="M36 18H41V11" stroke="#28201C" strokeWidth="1.8" />
    </svg>
  );
}

export function PixelCoins({ size = 32, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect x="4" y="15" width="16" height="4.5" fill="#E8D8BC" stroke="#28201C" strokeWidth="1.6" />
      <rect x="4" y="10" width="16" height="4.5" fill="#A9D5E8" stroke="#28201C" strokeWidth="1.6" />
      <rect x="4" y="5" width="16" height="4.5" fill="#D65B3E" stroke="#28201C" strokeWidth="1.6" />
    </svg>
  );
}

export function PixelBasket({ size = 64, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <path d="M9 13C9 7 23 7 23 13" stroke="#28201C" strokeWidth="2" />
      <path d="M5 13L7.5 26H24.5L27 13H5Z" fill="#E8D8BC" stroke="#28201C" strokeWidth="2" />
      <line x1="7" y1="18" x2="25" y2="18" stroke="#28201C" strokeWidth="1.6" />
      <line x1="8" y1="22" x2="24" y2="22" stroke="#28201C" strokeWidth="1.6" />
      <rect x="11" y="8" width="4" height="5" fill="#D65B3E" stroke="#28201C" strokeWidth="1.5" />
      <rect x="17" y="7" width="4" height="6" fill="#2446C8" stroke="#28201C" strokeWidth="1.5" />
    </svg>
  );
}

export function PixelBroom({ size = 28, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <line x1="5" y1="5" x2="15" y2="15" stroke="#28201C" strokeWidth="2.4" />
      <polygon points="13,13 21,15 15,21" fill="#D65B3E" stroke="#28201C" strokeWidth="1.6" />
    </svg>
  );
}

const AVATAR_TONES = [
  { bg: '#2446C8', text: '#FAF7F0' },
  { bg: '#D65B3E', text: '#FAF7F0' },
  { bg: '#E8D8BC', text: '#28201C' },
  { bg: '#A9D5E8', text: '#28201C' },
];

export function UserAvatar({ name = 'User', avatar = 'avatar-you', size = 32 }) {
  const words = (name || 'U')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (words[0] || 'U').slice(0, 2).toUpperCase();

  let idx = 2;
  if (avatar && avatar.includes('aman')) idx = 0;
  else if (avatar && avatar.includes('riya')) idx = 1;
  else if (avatar && avatar.includes('you')) idx = 2;
  else {
    const hash = Array.from(String(name || '')).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    idx = hash % AVATAR_TONES.length;
  }

  const tone = AVATAR_TONES[idx];

  return (
    <div
      role="img"
      aria-label={`Avatar for ${name}`}
      title={name}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: tone.bg,
        color: tone.text,
        border: '2px solid #28201C',
        borderRadius: '2px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'IBM Plex Mono', monospace",
        fontWeight: 700,
        fontSize: `${Math.max(10, Math.round(size * 0.36))}px`,
        letterSpacing: '-0.02em',
        boxShadow: '2px 2px 0 #28201C',
        userSelect: 'none',
        flexShrink: 0,
      }}
    >
      {initials}
    </div>
  );
}

export function PixelTrophy({ size = 28, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect x="7" y="4" width="10" height="9" fill="#E8D8BC" stroke="#28201C" strokeWidth="1.8" />
      <rect x="4" y="6" width="3" height="4" fill="#A9D5E8" stroke="#28201C" strokeWidth="1.4" />
      <rect x="17" y="6" width="3" height="4" fill="#A9D5E8" stroke="#28201C" strokeWidth="1.4" />
      <rect x="11" y="13" width="2" height="5" fill="#28201C" />
      <rect x="7" y="18" width="10" height="3" fill="#D65B3E" stroke="#28201C" strokeWidth="1.6" />
    </svg>
  );
}

export function PixelSparkle({ size = 18, color = '#D65B3E' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect x="6.5" y="1" width="3" height="14" fill={color} />
      <rect x="1" y="6.5" width="14" height="3" fill={color} />
    </svg>
  );
}
