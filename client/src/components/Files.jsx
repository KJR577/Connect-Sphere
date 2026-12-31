import { useEffect, useReducer, useState } from 'react';
import * as Y from 'yjs';
import JSZip from 'jszip';
import CodePad from './CodePad.jsx';
import { save } from '../save.js';

// Shared files: a key is a path; a key ending in "/" is a folder
export default function Files({ doc }) {
  const files = doc.getMap('files');
  const [, refresh] = useReducer((x) => x + 1, 0);
  const [name, setName] = useState('');
  const [sel, setSel] = useState('');
  useEffect(() => { files.observe(refresh); return () => files.unobserve(refresh); }, [doc]);
  const paths = [...files.keys()].sort();
  const folder = sel.slice(0, sel.lastIndexOf('/') + 1);
  const add = (dir) => {
    const clean = name.split('/').map((p) => p.trim()).filter((p) => p && p !== '.' && p !== '..').join('/');
    if (!clean) return;
    const path = folder + clean + (dir ? '/' : '');
    if (!files.has(path)) files.set(path, new Y.Text());
    setSel(path); setName('');
  };
  const zip = async (dir) => {
    const z = new JSZip();
    paths.filter((p) => p.startsWith(dir)).forEach((p) => (p.endsWith('/') ? z.folder(p.slice(0, -1)) : z.file(p, files.get(p).toString())));
    save(await z.generateAsync({ type: 'blob' }), `${dir.split('/').filter(Boolean).pop() || 'project'}.zip`);
  };
  const remove = () => {
    doc.transact(() => paths.filter((p) => p === sel || (sel.endsWith('/') && p.startsWith(sel))).forEach((p) => files.delete(p)));
    setSel('');
  };
  const file = files.has(sel) && !sel.endsWith('/') ? files.get(sel) : null;
  return (
    <>
      <div className="tools">
        <input className="fname" value={name} onChange={(e) => setName(e.target.value)} placeholder={`Name in /${folder}`} />
        <button onClick={() => add(false)}>New file</button><button onClick={() => add(true)}>New folder</button>
        {sel && <button onClick={remove}>Delete</button>}
        {file && <button onClick={() => save(new Blob([file.toString()]), sel.split('/').pop())}>Download file</button>}
        {sel.endsWith('/') && <button onClick={() => zip(sel)}>Folder .zip</button>}
        <button onClick={() => zip('')}>All .zip</button>
      </div>
      <div className="ide">
        <ul>
          <li><button onClick={() => setSel('')}>/ (top)</button></li>
          {paths.map((p) => {
            const parts = p.split('/').filter(Boolean);
            return <li key={p}><button className={p === sel ? 'on' : ''} style={{ paddingLeft: parts.length * 12 }} onClick={() => setSel(p)}>{p.endsWith('/') ? '📁' : '📄'} {parts.length > 1 && !files.has(parts.slice(0, -1).join('/') + '/') ? parts.join('/') : parts.at(-1)}</button></li>;
          })}
        </ul>
        {file ? <CodePad key={sel} doc={doc} text={file} /> : <p className="muted">Create or pick a file.</p>}
      </div>
    </>
  );
}
