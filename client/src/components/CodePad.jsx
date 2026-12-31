import { useEffect, useRef } from 'react';
import * as Y from 'yjs';

export default function CodePad({ doc, text }) {
  const box = useRef(null);
  useEffect(() => {
    let sel;
    const at = (i) => Y.createRelativePositionFromTypeIndex(text, i);
    const back = (p) => Y.createAbsolutePositionFromRelativePosition(p, doc)?.index ?? 0;
    const before = () => { if (box.current) sel = [at(box.current.selectionStart), at(box.current.selectionEnd)]; };
    const show = (_, tr) => {
      if (tr.origin !== 'remote') return;
      box.current.value = text.toString();
      if (sel && document.activeElement === box.current) box.current.setSelectionRange(back(sel[0]), back(sel[1]));
    };
    box.current.value = text.toString();
    doc.on('beforeTransaction', before);
    text.observe(show);
    return () => { doc.off('beforeTransaction', before); text.unobserve(show); };
  }, [doc]);

  const onInput = (e) => {
    const a = text.toString(), b = e.target.value;
    let s = 0, n = 0;
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    while (n < a.length - s && n < b.length - s && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    doc.transact(() => { text.delete(s, a.length - s - n); text.insert(s, b.slice(s, b.length - n)); });
  };

  return (
    <>
      <textarea ref={box} className="codepad" spellCheck={false} onInput={onInput} aria-label="Shared code editor" placeholder="// Everyone in the meeting can edit" />
    </>
  );
}
