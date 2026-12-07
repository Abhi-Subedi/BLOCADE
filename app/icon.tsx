import { ImageResponse } from 'next/og';

export const size = {
  width: 32,
  height: 32,
};
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#6366F1',
          borderRadius: '8px',
          padding: '6px',
        }}
      >
        <div style={{ display: 'flex', gap: '3px', height: '8px' }}>
          <div style={{ flex: 1, background: '#FFFFFF', borderRadius: '2px' }} />
          <div style={{ flex: 1, background: 'rgba(255,255,255,0.75)', borderRadius: '2px' }} />
        </div>
        <div
          style={{
            height: '8px',
            background: '#FFFFFF',
            borderRadius: '2px',
          }}
        />
      </div>
    ),
    { ...size }
  );
}
