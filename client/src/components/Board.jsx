import { useEffect, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import { save } from '../save.js';

const W = 1200, H = 750;
function paint(x, s) {
  const [a, b] = s.p, [c, d] = s.p.slice(-2);
  x.strokeStyle = s.c; x.lineWidth = s.w; x.lineCap = x.lineJoin = 'round';
  x.fillStyle = s.c;
  x.beginPath();
  if (s.t === 'arrow') {
    const r = Math.atan2(d - b, c - a), h = 10 + s.w * 2;
    x.moveTo(a, b); x.lineTo(c, d);
    for (const t of [-0.5, 0.5]) { x.moveTo(c, d); x.lineTo(c - h * Math.cos(r + t), d - h * Math.sin(r + t)); }
    return x.stroke();
  }
  if (s.t === 'rect') x.rect(a, b, c - a, d - b);
  else if (s.t === 'ellipse') x.ellipse((a + c) / 2, (b + d) / 2, Math.abs(c - a) / 2, Math.abs(d - b) / 2, 0, 0, 7);
  else if (s.t === 'line') { x.moveTo(a, b); x.lineTo(c, d); }
  else { x.moveTo(a, b); for (let i = 0; i < s.p.length; i += 2) x.lineTo(s.p[i], s.p[i + 1]); }
  if (s.f && (s.t === 'rect' || s.t === 'ellipse')) x.fill();
  x.stroke();
}
const svgOf = (s) => {
  const [a, b] = s.p, [c, d] = s.p.slice(-2);
  const at = `fill="none" stroke="${/^#[0-9a-f]{6}$/i.test(s.c) ? s.c : '#000000'}" stroke-width="${Number(s.w)}" stroke-linecap="round"`;
  if (s.t === 'rect') return `<rect x="${Math.min(a, c)}" y="${Math.min(b, d)}" width="${Math.abs(c - a)}" height="${Math.abs(d - b)}" ${at}/>`;
  if (s.t === 'ellipse') return `<ellipse cx="${(a + c) / 2}" cy="${(b + d) / 2}" rx="${Math.abs(c - a) / 2}" ry="${Math.abs(d - b) / 2}" ${at}/>`;
  return `<polyline points="${(s.t === 'line' ? [a, b, c, d] : s.p).map(Number).join(' ')}" ${at}/>`;
};

export default function Board({ doc }) {
  const canvas = useRef(null);
  const live = useRef(null);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#0e1529');
  const [size, setSize] = useState(4);
  const [fill, setFill] = useState(false);
  const strokes = doc.getArray('strokes');
  const redraw = () => {
    const x = canvas.current.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    strokes.forEach((s) => paint(x, s));
    if (live.current) paint(x, live.current);
  };
  useEffect(() => { redraw(); strokes.observe(redraw); return () => strokes.unobserve(redraw); }, [doc]);
  const point = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) * W / r.width), Math.round((e.clientY - r.top) * H / r.height)];
  };
  const down = (e) => {
    e.target.setPointerCapture(e.pointerId);
    const erase = tool === 'eraser';
    live.current = { t: erase ? 'pen' : tool, c: erase ? '#ffffff' : color, w: erase ? size * 5 : size, p: point(e), f: fill };
  };
  const move = (e) => { if (live.current) { live.current.p.push(...point(e)); redraw(); } };
  const up = () => {
    const s = live.current; live.current = null;
    if (!s) return;
    if (s.t !== 'pen') s.p = [...s.p.slice(0, 2), ...s.p.slice(-2)];
    strokes.push([s]);
  };
  const download = (type) => {
    const c = canvas.current;
    if (type === 'svg') return save(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fff"/>${strokes.toArray().map(svgOf).join('')}</svg>`], { type: 'image/svg+xml' }), 'drawing.svg');
    if (type === 'pdf') {
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [W, H] });
      pdf.addImage(c.toDataURL('image/png'), 'PNG', 0, 0, W, H);
      return pdf.save('drawing.pdf');
    }
    c.toBlob((b) => save(b, `drawing.${type}`), type === 'jpg' ? 'image/jpeg' : 'image/png');
  };
  return (
    <>
      <div className="tools">
        {['pen', 'line', 'rect', 'ellipse', 'arrow', 'eraser'].map((t) => <button key={t} className={tool === t ? 'on' : ''} onClick={() => setTool(t)}>{t}</button>)}
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Color" />
        <input type="range" min="1" max="20" value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Thickness" />
        <button className={fill ? 'on' : ''} onClick={() => setFill(!fill)}>Fill</button>
        <button onClick={() => strokes.length && strokes.delete(strokes.length - 1, 1)}>Undo</button>
        <button onClick={() => strokes.delete(0, strokes.length)}>Clear for all</button>
        <select value="" onChange={(e) => download(e.target.value)} aria-label="Download as">
          <option value="" disabled>Download as…</option>
          {['png', 'jpg', 'pdf'].map((x) => <option key={x} value={x}>{x.toUpperCase()}</option>)}
        </select>
      </div>
      <canvas ref={canvas} width={W} height={H} className="board" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
    </>
  );
}
