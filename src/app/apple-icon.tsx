import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 42,
          background: 'linear-gradient(135deg, #D46F1A 0%, #9A3F06 100%)',
        }}
      >
        <svg
          width="136"
          height="136"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M6.5 13.5 L16 5.8 L25.5 13.5"
            stroke="#FAF8F4"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13.2 15.6 C12.2 14.3, 14.2 13.2, 13.2 11.7"
            stroke="#FDE68A"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M18.8 15.6 C17.8 14.3, 19.8 13.2, 18.8 11.7"
            stroke="#FDE68A"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M8.5 17.8 C11.4 17.1, 13.9 17.5, 16 19.1 C18.1 17.5, 20.6 17.1, 23.5 17.8 L23.5 24.4 C20.6 23.7, 18.1 24.1, 16 25.5 C13.9 24.1, 11.4 23.7, 8.5 24.4 Z"
            fill="rgba(250, 248, 244, 0.22)"
            stroke="#FAF8F4"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <line
            x1="16"
            y1="19.1"
            x2="16"
            y2="25.3"
            stroke="#FAF8F4"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}
