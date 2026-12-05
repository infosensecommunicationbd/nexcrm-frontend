import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import Tooltip from './Tooltip';

/* ── Toolbar button + icons ───────────────────────────────────── */
function Btn({ title, onClick, children, active = false, disabled = false }) {
  return (
    <Tooltip title={title}>
      <button
        type="button"
        disabled={disabled}
        onMouseDown={(e) => { e.preventDefault(); if (!disabled) onClick(); }}
        className={`flex h-9 min-w-[2.25rem] shrink-0 items-center justify-center rounded px-1 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 md:h-7 md:min-w-[1.75rem] ${
          active ? 'bg-slate-200 text-slate-900' : ''
        }`}
      >
        {children}
      </button>
    </Tooltip>
  );
}

const I = {
  Bold: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5S13.83 9.5 13 9.5h-3V6.5zm3.5 9H10V13h3.5c.83 0 1.5.67 1.5 1.5S14.33 15.5 13.5 15.5z" /></svg>,
  Italic: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z" /></svg>,
  Underline: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z" /></svg>,
  Strike: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M10 19h4v-3h-4v3zM5 4v3h5v3h4V7h5V4H5zM3 14h18v-2H3v2z" /></svg>,
  Ul: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z" /></svg>,
  Ol: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z" /></svg>,
  Link: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 0 0-5.656 0l-4 4a4 4 0 1 0 5.656 5.656l1.102-1.101m-.758-4.899a4 4 0 0 0 5.656 0l4-4a4 4 0 0 0-5.656-5.656l-1.1 1.1" /></svg>,
  AlignL: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z" /></svg>,
  AlignC: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z" /></svg>,
  AlignR: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M3 21h18v-2H3v2zm6-4h12v-2H9v2zm-6-4h18v-2H3v2zm6-4h12V7H9v2zM3 3v2h18V3H3z" /></svg>,
  Quote: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M6 17h3l2-4V7H5v6h3zm8 0h3l2-4V7h-6v6h3z" /></svg>,
  Undo: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>,
  Redo: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>,
  Image: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>,
  Up: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>,
  Down: <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>,
};

const SIZE_CLASS = {
  sm: 'quote-img-sm',
  md: 'quote-img-md',
  lg: 'quote-img-lg',
  full: 'quote-img-full',
};

/** Compress a File into a data-URL JPEG (max edge for PDF-friendly size). */
function fileToDataUrl(file, maxEdge = 1400, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        let { width, height } = img;
        const scale = Math.min(1, maxEdge / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch (e) {
          reject(e);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function wrapForFigure(imgEl) {
  if (imgEl.parentElement?.classList?.contains('quote-img-wrap')) {
    return imgEl.parentElement;
  }
  return imgEl;
}

/**
 * contentEditable rich-text editor with a Word-like formatting toolbar.
 * `variant="document"` adds headings, alignment, images, image reorder, etc.
 */
export default function RichTextEditor({
  value = '',
  onChange,
  tokens = [],
  placeholder,
  minHeight = 'min-h-48',
  signatureToken = null,
  variant = 'default', // default | document
  className = '',
  borderless = false,
  allowImages = false,
}) {
  const { t } = useTranslation('common');
  const resolvedPlaceholder = placeholder ?? t('editor.placeholder');
  const ref = useRef(null);
  const fileRef = useRef(null);
  const lastValue = useRef('');
  const [selectedImg, setSelectedImg] = useState(null);
  const [imgBusy, setImgBusy] = useState(false);
  const isDocument = variant === 'document';
  const imagesOn = allowImages || isDocument;

  useEffect(() => {
    const el = ref.current;
    if (el && value !== lastValue.current && document.activeElement !== el) {
      el.innerHTML = sanitizeHtml(value || '');
      lastValue.current = value || '';
    }
  }, [value]);

  const emit = useCallback(() => {
    const html = ref.current?.innerHTML ?? '';
    lastValue.current = html;
    onChange?.(html);
  }, [onChange]);

  const exec = useCallback((cmd, val = null) => {
    ref.current?.focus();
    document.execCommand(cmd, false, val);
    emit();
  }, [emit]);

  const insertLink = () => {
    const url = prompt(t('editor.enterUrl'));
    if (url) exec('createLink', url);
  };
  const insertToken = (token) => {
    ref.current?.focus();
    document.execCommand('insertText', false, token);
    emit();
  };
  const formatBlock = (tag) => exec('formatBlock', tag);

  const findImgFromNode = (node) => {
    if (!node || !ref.current) return null;
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.tagName === 'IMG') return node;
      if (node.classList?.contains('quote-img-wrap')) return node.querySelector('img');
      const nested = node.querySelector?.('img');
      if (nested && ref.current.contains(nested)) return nested;
    }
    return node.parentElement?.closest?.('.quote-img-wrap')?.querySelector('img')
      || (node.parentElement?.tagName === 'IMG' ? node.parentElement : null);
  };

  const onEditorClick = (e) => {
    const img = e.target?.tagName === 'IMG' ? e.target : e.target?.closest?.('.quote-img-wrap')?.querySelector('img');
    if (img && ref.current?.contains(img)) {
      setSelectedImg(img);
      // Highlight selection
      ref.current.querySelectorAll('.quote-img-wrap.is-selected').forEach((n) => n.classList.remove('is-selected'));
      wrapForFigure(img).classList?.add?.('is-selected');
    } else {
      setSelectedImg(null);
      ref.current?.querySelectorAll('.quote-img-wrap.is-selected').forEach((n) => n.classList.remove('is-selected'));
    }
  };

  const insertImageFile = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 8 * 1024 * 1024) {
      alert(t('editor.imageTooLarge'));
      return;
    }
    setImgBusy(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      ref.current?.focus();
      const wrap = document.createElement('div');
      wrap.className = 'quote-img-wrap quote-img-md';
      wrap.contentEditable = 'false';
      wrap.setAttribute('data-quote-image', '1');
      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = file.name || 'Image';
      img.className = 'quote-doc-img';
      wrap.appendChild(img);
      const sel = window.getSelection();
      if (sel?.rangeCount) {
        const range = sel.getRangeAt(0);
        if (ref.current.contains(range.commonAncestorContainer)) {
          range.deleteContents();
          range.insertNode(wrap);
          // Spacer after image so typing continues below
          const p = document.createElement('p');
          p.innerHTML = '<br>';
          wrap.after(p);
        } else {
          ref.current.appendChild(wrap);
        }
      } else {
        ref.current.appendChild(wrap);
      }
      setSelectedImg(img);
      emit();
    } catch {
      alert(t('editor.imageInsertFailed'));
    } finally {
      setImgBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const moveImage = (dir) => {
    if (!selectedImg) return;
    const wrap = selectedImg.closest('.quote-img-wrap') || selectedImg;
    const sibling = dir < 0 ? wrap.previousElementSibling : wrap.nextElementSibling;
    if (!sibling) return;
    if (dir < 0) wrap.parentNode.insertBefore(wrap, sibling);
    else wrap.parentNode.insertBefore(sibling, wrap);
    emit();
  };

  const setImageSize = (size) => {
    if (!selectedImg) return;
    const wrap = selectedImg.closest('.quote-img-wrap') || selectedImg;
    Object.values(SIZE_CLASS).forEach((c) => wrap.classList.remove(c));
    wrap.classList.add(SIZE_CLASS[size] || SIZE_CLASS.md);
    emit();
  };

  const toolbar = (
    // Below md the toolbar is one horizontally-scrollable strip instead of ~4
    // wrapped rows of tiny buttons.
    <div className={`flex flex-nowrap items-center gap-0.5 overflow-x-auto md:flex-wrap md:overflow-visible ${borderless ? 'border-b border-slate-200 bg-slate-50/80 px-2 py-1.5' : 'mb-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5'}`}>
      {isDocument ? (
        <>
          <Btn title={t('editor.undo')} onClick={() => exec('undo')}>{I.Undo}</Btn>
          <Btn title={t('editor.redo')} onClick={() => exec('redo')}>{I.Redo}</Btn>
          <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
          <Btn title={t('editor.heading')} onClick={() => formatBlock('h2')}>
            <span className="px-0.5 text-[11px] font-bold">H</span>
          </Btn>
          <Btn title={t('editor.normalText')} onClick={() => formatBlock('p')}>
            <span className="px-0.5 text-[11px] font-medium">¶</span>
          </Btn>
          <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
        </>
      ) : null}
      <Btn title={t('editor.bold')} onClick={() => exec('bold')}>{I.Bold}</Btn>
      <Btn title={t('editor.italic')} onClick={() => exec('italic')}>{I.Italic}</Btn>
      <Btn title={t('editor.underline')} onClick={() => exec('underline')}>{I.Underline}</Btn>
      {isDocument ? <Btn title={t('editor.strikethrough')} onClick={() => exec('strikeThrough')}>{I.Strike}</Btn> : null}
      <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
      <Btn title={t('editor.bulletedList')} onClick={() => exec('insertUnorderedList')}>{I.Ul}</Btn>
      <Btn title={t('editor.numberedList')} onClick={() => exec('insertOrderedList')}>{I.Ol}</Btn>
      {isDocument ? (
        <>
          <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
          <Btn title={t('editor.alignLeft')} onClick={() => exec('justifyLeft')}>{I.AlignL}</Btn>
          <Btn title={t('editor.alignCenter')} onClick={() => exec('justifyCenter')}>{I.AlignC}</Btn>
          <Btn title={t('editor.alignRight')} onClick={() => exec('justifyRight')}>{I.AlignR}</Btn>
          <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
          <Btn title={t('editor.quote')} onClick={() => formatBlock('blockquote')}>{I.Quote}</Btn>
        </>
      ) : null}
      <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
      <Btn title={t('editor.insertLink')} onClick={insertLink}>{I.Link}</Btn>
      {imagesOn ? (
        <>
          <Btn title={imgBusy ? t('editor.addingImage') : t('editor.insertImage')} onClick={() => fileRef.current?.click()} disabled={imgBusy}>
            {I.Image}
          </Btn>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => insertImageFile(e.target.files?.[0])}
          />
          {selectedImg ? (
            <>
              <div className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
              <Btn title={t('editor.moveImageUp')} onClick={() => moveImage(-1)}>{I.Up}</Btn>
              <Btn title={t('editor.moveImageDown')} onClick={() => moveImage(1)}>{I.Down}</Btn>
              <Btn title={t('editor.smallImage')} onClick={() => setImageSize('sm')}><span className="px-0.5 text-[10px] font-bold">S</span></Btn>
              <Btn title={t('editor.mediumImage')} onClick={() => setImageSize('md')}><span className="px-0.5 text-[10px] font-bold">M</span></Btn>
              <Btn title={t('editor.largeImage')} onClick={() => setImageSize('lg')}><span className="px-0.5 text-[10px] font-bold">L</span></Btn>
              <Btn title={t('editor.fullWidth')} onClick={() => setImageSize('full')}><span className="px-0.5 text-[10px] font-bold">W</span></Btn>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );

  const editor = (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      onInput={emit}
      onClick={onEditorClick}
      className={`${minHeight} w-full overflow-y-auto bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none ${
        borderless
          ? 'rounded-none border-0 focus:ring-0'
          : 'rounded-lg border border-slate-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100'
      } [&:empty]:before:pointer-events-none [&:empty]:before:text-slate-400 [&:empty]:before:content-[attr(data-placeholder)] prose-sm max-w-none [&_h2]:mb-1 [&_h2]:mt-2 [&_h2]:text-base [&_h2]:font-bold [&_blockquote]:border-s-2 [&_blockquote]:border-slate-300 [&_blockquote]:ps-3 [&_blockquote]:italic [&_blockquote]:text-slate-600 [&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5 [&_.quote-img-wrap]:my-3 [&_.quote-img-wrap]:block [&_.quote-img-wrap]:cursor-pointer [&_.quote-img-wrap.is-selected]:outline [&_.quote-img-wrap.is-selected]:outline-2 [&_.quote-img-wrap.is-selected]:outline-primary-400 [&_.quote-doc-img]:block [&_.quote-doc-img]:h-auto [&_.quote-doc-img]:max-w-full [&_.quote-doc-img]:rounded-md [&_.quote-img-sm_.quote-doc-img]:max-w-[40%] [&_.quote-img-md_.quote-doc-img]:max-w-[70%] [&_.quote-img-lg_.quote-doc-img]:max-w-[90%] [&_.quote-img-full_.quote-doc-img]:max-w-full`}
      data-placeholder={resolvedPlaceholder}
      style={{ direction: 'ltr' }}
    />
  );

  return (
    <div className={className}>
      {borderless ? (
        <div className="overflow-hidden rounded-lg border border-slate-200">
          {toolbar}
          {editor}
        </div>
      ) : (
        <>
          {toolbar}
          {editor}
        </>
      )}
      {imagesOn && selectedImg ? (
        <p className="mt-1 text-[11px] text-slate-400">
          {t('editor.imageSelectedHint')}
        </p>
      ) : null}

      {(tokens.length > 0 || signatureToken) ? (
        <div className="mt-2">
          <p className="mb-1 text-xs font-medium text-slate-500">{t('editor.insertField')}</p>
          <div className="flex flex-wrap gap-1.5">
            {tokens.map((tok) => (
              <button
                key={tok}
                type="button"
                onMouseDown={(e) => { e.preventDefault(); insertToken(tok); }}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-primary-50 hover:text-primary-700"
              >
                {tok}
              </button>
            ))}
            {signatureToken ? (
              <Tooltip title={t('editor.signatureTooltip')}>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); insertToken(signatureToken); }}
                  className="inline-flex items-center gap-1 rounded-md border border-primary-200 bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700 transition-colors hover:bg-primary-100"
                >
                  {t('editor.signature')}
                </button>
              </Tooltip>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** True when HTML is empty or only whitespace/empty tags. */
export function isRichEmpty(html) {
  if (!html) return true;
  const text = String(html)
    .replace(/<br\s*\/?>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/<img\b[^>]*>/gi, 'x') // images count as content
    .replace(/<[^>]+>/g, '')
    .trim();
  return text === '';
}
