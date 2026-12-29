import  { useState } from 'react';
import { format } from 'date-fns';
import { toPng } from 'html-to-image';
import { Download, Copy, Check } from 'lucide-react';

export function ExportControls({ targetRef, title = 'table' }) {
  const [copyStatus, setCopyStatus] = useState('idle');

  const onDownload = async () => {
    if (!targetRef.current) return;
    try {
      const dataUrl = await toPng(targetRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: '#0a0f1c', style: { borderRadius: '0' } });
      const link = document.createElement('a');
      link.download = `crm-${title.toLowerCase().replace(/\s+/g, '-')}-${format(new Date(), 'yyyyMMdd-HHmm')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Download failed', err);
    }
  };

  const onCopy = async () => {
    if (!targetRef.current) return;
    setCopyStatus('copying');
    try {
      let tableEl = targetRef.current.tagName.toLowerCase() === 'table' ? targetRef.current : targetRef.current.querySelector('table');
      if (!tableEl) throw new Error("No table found");
      
      const html = `<style>table { border-collapse: collapse; } th, td { border: 1px solid #ccc; padding: 4px 8px; }</style>${tableEl.outerHTML}`;
      const blobHtml = new Blob([html], { type: 'text/html' });
      const blobText = new Blob([tableEl.innerText], { type: 'text/plain' });
      
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': blobHtml,
          'text/plain': blobText
        })
      ]);
      
      setCopyStatus('success');
      setTimeout(() => setCopyStatus('idle'), 2000);
    } catch (err) {
      console.error('Copy failed', err);
      setCopyStatus('idle');
    }
  };

  const btnS = { display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 8px', fontSize: '0.62rem', fontWeight: 700, borderRadius: '4px', cursor: 'pointer', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-muted)', transition: 'all 0.2s' };

  return (
    <div style={{ display: 'flex', gap: '6px' }}>
      <button onClick={onCopy} style={{ ...btnS, color: copyStatus === 'success' ? 'var(--green)' : 'var(--text-muted)' }} title="Copy Table as HTML">
        {copyStatus === 'success' ? <Check size={12} /> : <Copy size={12} />}
        {copyStatus === 'copying' ? '...' : copyStatus === 'success' ? 'COPIED' : 'COPY'}
      </button>
      <button onClick={onDownload} style={btnS} title="Download as PNG">
        <Download size={12} /> PNG
      </button>
    </div>
  );
}
