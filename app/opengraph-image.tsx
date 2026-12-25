import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'L’Académie Internationale de Beauté — formations professionnelles à Tunis';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  const logo = await readFile(join(process.cwd(), 'app', 'logo.png'));
  const logoData = `data:image/png;base64,${logo.toString('base64')}`;

  return new ImageResponse(
    <div style={{
      width: '100%', height: '100%', display: 'flex', alignItems: 'center',
      padding: '64px 72px', background: 'linear-gradient(125deg, #29251f 0%, #393126 58%, #50432e 100%)',
      color: '#f8f4e9', fontFamily: 'Arial, sans-serif',
    }}>
      <div style={{
        width: 390, height: 390, flexShrink: 0, display: 'flex', alignItems: 'center',
        justifyContent: 'center', padding: 12, borderRadius: 220, background: '#fffdf8',
        border: '3px solid #c9ad70', boxShadow: '0 16px 54px rgba(0,0,0,.28)',
      }}>
        <img src={logoData} width="360" height="360" alt="" style={{ objectFit: 'contain', borderRadius: 200 }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 56, maxWidth: 600 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: '#d8c18d', fontSize: 18, letterSpacing: 4, fontWeight: 600 }}>
          <span style={{ width: 28, height: 2, background: '#d8c18d' }} /> FORMATION PROFESSIONNELLE
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 28, color: '#fffaf0', fontFamily: 'Georgia, serif', fontSize: 48, lineHeight: 1.16, letterSpacing: -1 }}>
          <span>L’Académie</span>
          <span>Internationale</span>
          <span>de Beauté</span>
        </div>
        <div style={{ display: 'flex', marginTop: 24, maxWidth: 540, color: '#d8d1c3', fontSize: 21, lineHeight: 1.45 }}>
          Des formations en esthétique, beauté et bien-être pour révéler votre talent.
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 28, color: '#d8c18d', fontSize: 16, letterSpacing: 1 }}>
          TUNIS · TUNISIE
        </div>
      </div>
    </div>,
    { ...size },
  );
}
