/**
 * The dashboard single-page UI, served as one self-contained HTML document by
 * the local server. Built with Preact (via ESM CDN) + Tailwind (Play CDN) so
 * there is no second build step. The embedded browser script intentionally
 * avoids backticks and template-interpolation so it can live inside this TS
 * template literal without escaping.
 */
export const INDEX_HTML = `<!doctype html>
<html lang="en" class="h-full">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Guzmmelier — Store Console</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230a0a0a'/><text x='16' y='23' font-family='Georgia,serif' font-size='20' fill='%23e7e5e4' text-anchor='middle'>G</text></svg>" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = { theme: { extend: { fontFamily: { serif: ['Georgia','Cambria','serif'] } } } };
  </script>
  <style>
    html, body { height: 100%; }
    body { background: #0a0a0a; }
    ::-webkit-scrollbar { width: 10px; height: 10px; }
    ::-webkit-scrollbar-thumb { background: #3f3f46; border-radius: 6px; }
    .fade { animation: fade .25s ease; }
    @keyframes fade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  </style>
  <script type="importmap">
  { "imports": {
      "preact": "https://esm.sh/preact@10.23.1",
      "preact/hooks": "https://esm.sh/preact@10.23.1/hooks"
  } }
  </script>
</head>
<body class="h-full text-stone-200">
  <div id="app" class="h-full"></div>
  <script type="module">
    import { h, render } from 'preact';
    import { useState, useEffect, useRef, useCallback } from 'preact/hooks';

    const e = h;
    let toastFn = null;
    function toast(message, type) { if (toastFn) toastFn(message, type || 'info'); }

    async function api(path, opts) {
      const r = await fetch('/api' + path, opts);
      const ct = r.headers.get('content-type') || '';
      const body = ct.indexOf('application/json') !== -1 ? await r.json() : await r.text();
      if (!r.ok) {
        const msg = body && body.error ? body.error : (typeof body === 'string' ? body : r.statusText);
        throw new Error(msg);
      }
      return body;
    }

    function money(amount, code) {
      if (amount === null || amount === undefined || amount === '') return '—';
      const n = Number(amount);
      const v = isNaN(n) ? amount : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return (code ? code + ' ' : '') + v;
    }

    function timeAgo(iso) {
      if (!iso) return 'never';
      const ms = Date.now() - new Date(iso).getTime();
      const m = Math.floor(ms / 60000);
      if (m < 1) return 'just now';
      if (m < 60) return m + 'm ago';
      const hrs = Math.floor(m / 60);
      if (hrs < 24) return hrs + 'h ago';
      return Math.floor(hrs / 24) + 'd ago';
    }
    function useAsync(fn, deps) {
      const [state, setState] = useState({ loading: true, error: null, data: null });
      const reload = useCallback(() => {
        setState((s) => ({ loading: true, error: null, data: s.data }));
        fn().then(
          (data) => setState({ loading: false, error: null, data }),
          (err) => setState({ loading: false, error: err.message || String(err), data: null })
        );
      }, deps || []);
      useEffect(() => { reload(); }, [reload]);
      return [state, reload];
    }

    function Badge(props) {
      const free = props.kind === 'free';
      const cls = free ? 'bg-emerald-900/40 text-emerald-300 ring-emerald-700/40' : 'bg-amber-900/40 text-amber-300 ring-amber-700/40';
      return e('span', { class: 'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ' + cls }, free ? 'No tokens' : 'Spends tokens');
    }

    function Card(props) {
      return e('div', { class: 'rounded-xl border border-stone-800 bg-stone-900/60 p-5 fade ' + (props.class || '') }, props.children);
    }

    function Spinner(props) {
      return e('div', { class: 'flex items-center gap-2 text-stone-400 text-sm py-2' },
        e('span', { class: 'h-3 w-3 animate-spin rounded-full border-2 border-stone-600 border-t-stone-300' }), props.label || 'Loading…');
    }

    function ErrorNote(props) {
      if (!props.error) return null;
      return e('div', { class: 'rounded-lg border border-red-800 bg-red-950/50 px-4 py-3 text-sm text-red-300' }, String(props.error));
    }

    function EmptyState(props) {
      return e('div', { class: 'rounded-xl border border-dashed border-stone-800 bg-stone-900/30 px-6 py-12 text-center fade' },
        e('div', { class: 'text-3xl' }, props.icon || '✓'),
        e('h3', { class: 'mt-3 font-serif text-lg text-stone-200' }, props.title),
        props.sub ? e('p', { class: 'mx-auto mt-1 max-w-md text-sm text-stone-500' }, props.sub) : null,
        props.children ? e('div', { class: 'mt-4 flex justify-center' }, props.children) : null);
    }

    function StatusPill(props) {
      const map = { ACTIVE: 'bg-emerald-900/50 text-emerald-300', DRAFT: 'bg-stone-700/60 text-stone-300', ARCHIVED: 'bg-stone-800 text-stone-500' };
      return e('span', { class: 'rounded px-2 py-0.5 text-[11px] font-semibold ' + (map[props.status] || 'bg-stone-700 text-stone-300') }, props.status);
    }

    function Stat(props) {
      return e('div', { class: 'rounded-xl border border-stone-800 bg-stone-900/60 p-4 fade' },
        e('div', { class: 'text-2xl font-semibold text-stone-100' }, String(props.value)),
        e('div', { class: 'mt-1 text-xs uppercase tracking-wide text-stone-500' }, props.label));
    }

    function btn(kind) {
      const base = 'rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ';
      if (kind === 'primary') return base + 'bg-stone-100 text-stone-900 hover:bg-white';
      if (kind === 'token') return base + 'bg-amber-500 text-stone-950 hover:bg-amber-400';
      if (kind === 'go') return base + 'border border-emerald-700 text-emerald-300 hover:bg-emerald-900/40';
      return base + 'border border-stone-700 text-stone-300 hover:bg-stone-800';
    }

    function SectionHead(props) {
      return e('div', { class: 'mb-5 flex items-start justify-between gap-4' },
        e('div', {},
          e('div', { class: 'flex items-center gap-3' },
            e('h2', { class: 'font-serif text-2xl text-stone-100' }, props.title),
            props.badge ? e(Badge, { kind: props.badge }) : null),
          props.sub ? e('p', { class: 'mt-1 text-sm text-stone-400' }, props.sub) : null),
        props.onRefresh ? e('button', { class: btn('ghost'), onClick: props.onRefresh }, 'Refresh') : null);
    }

    function Toasts(props) {
      return e('div', { class: 'fixed bottom-4 right-4 z-50 flex flex-col gap-2' }, props.items.map((t) =>
        e('div', { key: t.id, class: 'fade max-w-sm rounded-lg px-4 py-2 text-sm shadow-lg ring-1 ' +
          (t.type === 'error' ? 'bg-red-950 text-red-200 ring-red-800' : t.type === 'success' ? 'bg-emerald-950 text-emerald-200 ring-emerald-800' : 'bg-stone-800 text-stone-200 ring-stone-700') }, t.message)));
    }
    function sevStyle(sev) {
      if (sev === 'urgent') return { dot: 'bg-red-500', border: 'border-l-red-500' };
      if (sev === 'warn') return { dot: 'bg-amber-500', border: 'border-l-amber-500' };
      if (sev === 'todo') return { dot: 'bg-sky-500', border: 'border-l-sky-500' };
      return { dot: 'bg-stone-500', border: 'border-l-stone-600' };
    }

    function CommandCenter(props) {
      const [inbox, reloadInbox] = useAsync(() => api('/inbox'), []);
      const [ov, reloadOv] = useAsync(() => api('/overview'), []);
      const reloadAll = () => { reloadInbox(); reloadOv(); };

      const doAction = async (item) => {
        const a = item.action;
        if (!a) return;
        if (a.kind === 'publish-drafts') {
          if (!window.confirm('Publish ALL draft products to the live store?')) return;
          try { const r = await api('/products/publish-drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); toast('Published ' + r.published + ' of ' + r.attempted + ' draft(s)', 'success'); reloadAll(); }
          catch (err) { toast(err.message, 'error'); }
        } else if (a.kind === 'publish-headless') {
          if (!window.confirm('Publish all active products + collections to the live Guzmmelier site (Headless channel)? No tokens.')) return;
          try { const r = await api('/publish-headless', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); toast('Published ' + r.products + ' product(s) + ' + r.collections + ' collection(s) to the live site', 'success'); reloadAll(); }
          catch (err) { toast(err.message, 'error'); }
        } else if (a.kind === 'run') { props.nav('onboarding', { artist: a.payload && a.payload.artist }); }
        else if (a.kind === 'push') {
          if (!window.confirm('Push this run\\'s drafts to Shopify? (no tokens)')) return;
          try { await api('/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ runDir: a.payload.runDir }) }); toast('Push started — see AI / jobs activity', 'success'); }
          catch (err) { toast(err.message, 'error'); }
        }
        else if (a.kind === 'review-run') { props.nav('agents', { relPath: a.payload && a.payload.relPath }); }
        else if (a.kind === 'open-store') { props.nav('store', {}); }
        else if (a.kind === 'open-orders') { props.nav('orders', {}); }
        else if (a.kind === 'open-enhance') { props.nav('ai', {}); }
      };

      const d = ov.data;
      const ib = inbox.data;
      return e('div', { class: 'space-y-6' },
        e(SectionHead, { title: 'Command Center', sub: 'Everything that needs you — approve, and the rest runs', badge: 'free', onRefresh: reloadAll }),
        e('div', { class: 'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-700 bg-stone-900/60 px-4 py-3' },
          e('div', { class: 'text-sm text-stone-300' }, 'New here? The 1-minute guide explains everything — ', e('span', { class: 'text-emerald-300' }, 'green = free'), ', ', e('span', { class: 'text-amber-300' }, 'amber = costs money'), '.'),
          e('button', { class: btn('ghost'), onClick: () => props.nav('guide', {}) }, 'Open the guide')),
        d ? e('div', { class: 'grid grid-cols-2 gap-4 md:grid-cols-4' },
          e(Stat, { label: 'Products', value: d.counts.total }),
          e(Stat, { label: 'Live', value: d.counts.active }),
          e(Stat, { label: 'Drafts', value: d.counts.draft }),
          e(Stat, { label: 'Revenue 7d', value: d.orders ? money(d.orders.revenueLast7d, d.orders.currencyCode) : '—' })
        ) : (ov.loading ? e(Spinner, {}) : null),
        e(ErrorNote, { error: ov.error }),
        e('div', {},
          e('h3', { class: 'mb-3 font-serif text-lg text-stone-100' }, 'Decision inbox', ib ? e('span', { class: 'ml-2 text-sm text-stone-500' }, '(' + ib.counts.total + ')') : null),
          inbox.loading && !ib ? e(Spinner, {}) : null,
          e(ErrorNote, { error: inbox.error }),
          ib && ib.allClear ? e(EmptyState, { icon: '✓', title: 'All clear', sub: 'Nothing needs your attention. New orders, drafts, and pipeline runs will show up here.' }) : null,
          ib && !ib.allClear ? e('div', { class: 'space-y-2' }, ib.items.map((item) => {
            const s = sevStyle(item.severity);
            return e('div', { key: item.id, class: 'flex items-center justify-between gap-4 rounded-lg border border-stone-800 border-l-2 bg-stone-900/60 px-4 py-3 ' + s.border },
              e('div', { class: 'flex items-start gap-3' },
                e('span', { class: 'mt-1.5 h-2 w-2 shrink-0 rounded-full ' + s.dot }),
                e('div', {},
                  e('div', { class: 'text-sm font-medium text-stone-100' }, item.title),
                  e('div', { class: 'text-xs text-stone-400' }, item.detail))),
              item.action ? e('button', { class: btn(item.action.kind === 'publish-drafts' || item.action.kind === 'publish-headless' ? 'go' : 'ghost') + ' whitespace-nowrap', onClick: () => doAction(item) }, item.action.label) : null);
          })) : null),
        d ? e(Card, {},
          e('h3', { class: 'mb-3 font-serif text-lg text-stone-100' }, 'Store health: ',
            e('span', { class: d.doctor.overall === 'green' ? 'text-emerald-400' : d.doctor.overall === 'yellow' ? 'text-amber-400' : 'text-red-400' }, d.doctor.overall.toUpperCase())),
          e('ul', { class: 'space-y-1.5 text-sm' }, d.doctor.checks.map((c, i) =>
            e('li', { key: i, class: 'flex gap-2' },
              e('span', { class: c.level === 'ok' ? 'text-emerald-400' : c.level === 'warn' ? 'text-amber-400' : 'text-red-400' }, c.level === 'ok' ? '✓' : c.level === 'warn' ? '!' : '✗'),
              e('span', { class: 'text-stone-300' }, c.message)))) ) : null
      );
    }
    function activityIcon(kind) {
      if (kind === 'order') return '🛒';
      if (kind === 'run') return '🤖';
      if (kind === 'enhance') return '✨';
      return '∆';
    }

    function WhatsNew() {
      const [st, reload] = useAsync(() => api('/whats-new'), []);
      const [busy, setBusy] = useState(false);
      const d = st.data;
      const markSeen = async () => {
        setBusy(true);
        try { await api('/seen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); toast('Marked as seen', 'success'); reload(); }
        catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
      };
      return e('div', { class: 'space-y-6' },
        e(SectionHead, { title: 'While you were away', sub: d ? 'Since ' + timeAgo(d.lastSeenAt) : '', badge: 'free', onRefresh: reload }),
        st.loading && !d ? e(Spinner, {}) : null,
        e(ErrorNote, { error: st.error }),
        d ? e('div', { class: 'flex flex-wrap items-center justify-between gap-3' },
          e('div', { class: 'text-sm text-stone-400' }, e('span', { class: 'font-semibold text-stone-100' }, String(d.newOrderCount)), ' new order(s) · ', e('span', { class: 'font-semibold text-stone-100' }, String(d.items.length)), ' activity event(s)'),
          e('button', { class: btn('primary'), disabled: busy, onClick: markSeen }, 'Mark all as seen')) : null,
        d && d.deltas && d.deltas.length ? e(Card, {},
          e('h3', { class: 'mb-3 font-serif text-lg text-stone-100' }, 'Store changes'),
          e('div', { class: 'flex flex-wrap gap-4' }, d.deltas.map((dl, i) =>
            e('div', { key: i, class: 'text-sm' },
              e('span', { class: 'text-stone-400' }, dl.label + ': '),
              e('span', { class: 'text-stone-100' }, dl.from + ' → ' + dl.to),
              e('span', { class: (dl.to >= dl.from ? 'text-emerald-400' : 'text-amber-400') + ' ml-1' }, '(' + (dl.to - dl.from >= 0 ? '+' : '') + (dl.to - dl.from) + ')'))))) : null,
        d && d.quiet ? e(EmptyState, { icon: '🌙', title: 'All quiet', sub: 'Nothing happened since your last visit. When orders come in or the agents run, you will see a timeline here.' }) : null,
        d && d.items && d.items.length ? e(Card, {},
          e('h3', { class: 'mb-3 font-serif text-lg text-stone-100' }, 'Activity'),
          e('div', { class: 'space-y-3' }, d.items.map((it, i) =>
            e('div', { key: i, class: 'flex gap-3' },
              e('div', { class: 'text-lg leading-none' }, activityIcon(it.kind)),
              e('div', { class: 'flex-1' },
                e('div', { class: 'text-sm text-stone-100' }, it.title),
                e('div', { class: 'text-xs text-stone-500' }, it.detail + ' · ' + timeAgo(it.at))))))) : null
      );
    }
    function Store() {
      const [st, reload] = useAsync(() => api('/products'), []);
      const [showUpload, setShowUpload] = useState(false);
      const [q, setQ] = useState('');
      const [filter, setFilter] = useState('ALL');
      const d = st.data;

      const setStatus = async (p, status) => {
        const verb = status === 'ACTIVE' ? 'PUBLISH (make live)' : 'move to DRAFT (hide)';
        if (!window.confirm('Confirm: ' + verb + ' "' + p.title + '"?')) return;
        try { await api('/products/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: p.id, status }) }); toast('Updated "' + p.title + '"', 'success'); reload(); }
        catch (err) { toast(err.message, 'error'); }
      };
      const editPrice = async (p) => {
        const next = window.prompt('New price for "' + p.title + '" (e.g. 1500.00):', p.price || '');
        if (next === null) return;
        if (!window.confirm('Set price of "' + p.title + '" to ' + next + '?')) return;
        try { await api('/products/price', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: p.id, price: String(next) }) }); toast('Price updated', 'success'); reload(); }
        catch (err) { toast(err.message, 'error'); }
      };
      const publishAll = async () => {
        if (!window.confirm('Publish ALL drafts to the live store?')) return;
        try { const r = await api('/products/publish-drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); toast('Published ' + r.published + ' draft(s)', 'success'); reload(); }
        catch (err) { toast(err.message, 'error'); }
      };

      let list = d ? d.products : [];
      if (filter !== 'ALL') list = list.filter((p) => p.status === filter);
      if (q.trim()) { const t = q.toLowerCase(); list = list.filter((p) => (p.title || '').toLowerCase().indexOf(t) !== -1 || (p.artistName || '').toLowerCase().indexOf(t) !== -1); }
      const draftCount = d ? d.products.filter((p) => p.status === 'DRAFT').length : 0;
      const inputCls = 'rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-stone-500';

      return e('div', { class: 'space-y-5' },
        e(SectionHead, { title: 'Store & items', sub: 'Browse, add, publish, and price — none of this spends tokens', badge: 'free', onRefresh: reload }),
        e('div', { class: 'flex flex-wrap items-center gap-2' },
          e('button', { class: btn('primary'), onClick: () => setShowUpload(!showUpload) }, showUpload ? 'Close upload form' : '+ Upload item (draft)'),
          draftCount > 0 ? e('button', { class: btn('go'), onClick: publishAll }, 'Publish all ' + draftCount + ' draft(s)') : null,
          e('input', { class: inputCls + ' ml-auto', placeholder: 'Search title or artist…', value: q, onInput: (ev) => setQ(ev.target.value) }),
          e('select', { class: inputCls, value: filter, onChange: (ev) => setFilter(ev.target.value) },
            e('option', { value: 'ALL' }, 'All'), e('option', { value: 'ACTIVE' }, 'Live'), e('option', { value: 'DRAFT' }, 'Drafts'), e('option', { value: 'ARCHIVED' }, 'Archived'))),
        showUpload ? e(UploadForm, { onDone: () => { setShowUpload(false); reload(); } }) : null,
        st.loading && !d ? e(Spinner, {}) : null,
        e(ErrorNote, { error: st.error }),
        d && d.products.length === 0 ? e(EmptyState, { icon: '🖼️', title: 'No products yet', sub: 'Upload an item, or onboard an artist to generate listings with the agents.' }) : null,
        d && d.products.length > 0 && list.length === 0 ? e(EmptyState, { icon: '🔎', title: 'No matches', sub: 'Try a different search or filter.' }) : null,
        list.length ? e('div', { class: 'grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3' }, list.map((p) =>
          e('div', { key: p.id, class: 'overflow-hidden rounded-xl border border-stone-800 bg-stone-900/60 fade' },
            e('div', { class: 'aspect-[4/3] w-full bg-stone-800' }, p.imageUrls && p.imageUrls[0] ? e('img', { src: p.imageUrls[0], class: 'h-full w-full object-cover', loading: 'lazy' }) : e('div', { class: 'flex h-full items-center justify-center text-stone-600 text-sm' }, 'No image')),
            e('div', { class: 'p-4 space-y-2' },
              e('div', { class: 'flex items-start justify-between gap-2' }, e('h3', { class: 'font-medium text-stone-100 leading-tight' }, p.title), e(StatusPill, { status: p.status })),
              e('div', { class: 'text-sm text-stone-400' }, p.purchaseMode === 'contact_for_price' ? 'Contact for price' : money(p.price, '')),
              p.artistName ? e('div', { class: 'text-xs text-stone-500' }, p.artistName) : null,
              e('div', { class: 'flex flex-wrap gap-2 pt-1' },
                p.status === 'DRAFT' ? e('button', { class: btn('go') + ' text-xs', onClick: () => setStatus(p, 'ACTIVE') }, 'Publish') : e('button', { class: btn('ghost') + ' text-xs', onClick: () => setStatus(p, 'DRAFT') }, 'Unpublish'),
                e('button', { class: btn('ghost') + ' text-xs', onClick: () => editPrice(p) }, 'Edit price'))))
        )) : null
      );
    }

    function UploadForm(props) {
      const [f, setF] = useState({ title: '', price: '', purchaseMode: 'priced', vendor: '', productType: 'Artwork', tags: '', medium: '', dimensions: '', edition: '', collectionHandle: '', description: '' });
      const [images, setImages] = useState([]);
      const [busy, setBusy] = useState(false);
      const upd = (k) => (ev) => setF(Object.assign({}, f, { [k]: ev.target.value }));
      const onFiles = (ev) => {
        const files = Array.from(ev.target.files || []);
        Promise.all(files.map((file) => new Promise((res) => {
          const fr = new FileReader();
          fr.onload = () => { const url = String(fr.result); res({ filename: file.name, mimeType: file.type || 'image/jpeg', dataBase64: url.slice(url.indexOf(',') + 1) }); };
          fr.readAsDataURL(file);
        }))).then(setImages);
      };
      const submit = async (ev) => {
        ev.preventDefault(); setBusy(true);
        try { const res = await api('/products', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, f, { images })) }); toast('Created draft: ' + (res.title || f.title), 'success'); props.onDone && props.onDone(); }
        catch (e2) { toast(e2.message, 'error'); } finally { setBusy(false); }
      };
      const inputCls = 'w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-stone-500';
      const field = (label, node) => e('label', { class: 'block space-y-1' }, e('span', { class: 'text-xs uppercase tracking-wide text-stone-500' }, label), node);
      return e(Card, {},
        e('form', { onSubmit: submit, class: 'space-y-4' },
          e('div', { class: 'flex items-center gap-2' }, e('h3', { class: 'font-serif text-lg text-stone-100' }, 'New item'), e(Badge, { kind: 'free' }), e('span', { class: 'text-xs text-stone-500' }, 'Saved as DRAFT until you publish')),
          e('div', { class: 'grid grid-cols-1 gap-3 md:grid-cols-2' },
            field('Title', e('input', { class: inputCls, required: true, value: f.title, onInput: upd('title') })),
            field('Artist / vendor', e('input', { class: inputCls, value: f.vendor, onInput: upd('vendor') })),
            field('Pricing', e('select', { class: inputCls, value: f.purchaseMode, onChange: upd('purchaseMode') }, e('option', { value: 'priced' }, 'Priced'), e('option', { value: 'contact_for_price' }, 'Contact for price'))),
            field('Price', e('input', { class: inputCls, placeholder: '1500.00', value: f.price, onInput: upd('price'), disabled: f.purchaseMode !== 'priced' })),
            field('Medium', e('input', { class: inputCls, placeholder: 'Oil on canvas', value: f.medium, onInput: upd('medium') })),
            field('Dimensions', e('input', { class: inputCls, placeholder: '80 x 60 cm', value: f.dimensions, onInput: upd('dimensions') })),
            field('Edition', e('input', { class: inputCls, placeholder: 'Unique', value: f.edition, onInput: upd('edition') })),
            field('Collection handle', e('input', { class: inputCls, placeholder: 'itzik-mevorah', value: f.collectionHandle, onInput: upd('collectionHandle') })),
            field('Tags (comma-separated)', e('input', { class: inputCls, value: f.tags, onInput: upd('tags') })),
            field('Product type', e('input', { class: inputCls, value: f.productType, onInput: upd('productType') }))),
          field('Description', e('textarea', { class: inputCls + ' h-24', value: f.description, onInput: upd('description') })),
          field('Images', e('input', { class: 'block w-full text-sm text-stone-400', type: 'file', accept: 'image/*', multiple: true, onChange: onFiles })),
          images.length ? e('div', { class: 'text-xs text-stone-400' }, images.length + ' image(s) ready') : null,
          e('button', { type: 'submit', disabled: busy, class: btn('primary') }, busy ? 'Saving…' : 'Create draft')));
    }
    function Orders() {
      const [st, reload] = useAsync(() => api('/orders'), []);
      const d = st.data;
      return e('div', { class: 'space-y-5' },
        e(SectionHead, { title: 'Orders', sub: 'Live from Shopify — read-only, no tokens', badge: 'free', onRefresh: reload }),
        st.loading && !d ? e(Spinner, {}) : null,
        e(ErrorNote, { error: st.error }),
        d && d.error ? e('div', { class: 'rounded-lg border border-amber-800 bg-amber-950/30 px-4 py-3 text-sm text-amber-200' }, 'Orders unavailable: ' + d.error + ' (the Admin token may need the read_orders scope).') : null,
        d && (!d.orders || d.orders.length === 0) && !d.error ? e(EmptyState, { icon: '🛒', title: 'No orders yet', sub: 'When a customer checks out, their order appears here with fulfillment status and risk flags.' }) : null,
        d && d.orders && d.orders.length ? e(Card, { class: 'p-0 overflow-hidden' },
          e('table', { class: 'w-full text-sm' },
            e('thead', {}, e('tr', { class: 'border-b border-stone-800 text-left text-xs uppercase tracking-wide text-stone-500' },
              e('th', { class: 'px-4 py-3' }, 'Order'), e('th', { class: 'px-4 py-3' }, 'Customer'), e('th', { class: 'px-4 py-3' }, 'Total'), e('th', { class: 'px-4 py-3' }, 'Payment'), e('th', { class: 'px-4 py-3' }, 'Fulfillment'))),
            e('tbody', {}, d.orders.map((o) =>
              e('tr', { key: o.id, class: 'border-b border-stone-800/60' },
                e('td', { class: 'px-4 py-3 font-medium text-stone-100' }, o.name),
                e('td', { class: 'px-4 py-3 text-stone-300' }, o.customerName || o.customerEmail || 'Guest'),
                e('td', { class: 'px-4 py-3 text-stone-100' }, money(o.totalAmount, o.currencyCode)),
                e('td', { class: 'px-4 py-3 text-stone-400' }, o.financialStatus),
                e('td', { class: 'px-4 py-3 text-stone-400' }, o.fulfillmentStatus))))) ) : null
      );
    }

    function useJob(jobId) {
      const [job, setJob] = useState(null);
      useEffect(() => {
        if (!jobId) { setJob(null); return; }
        let alive = true;
        const tick = () => api('/ai/jobs/' + jobId).then((j) => { if (!alive) return; setJob(j); if (j.status === 'running') setTimeout(tick, 2500); }).catch(() => {});
        tick();
        return () => { alive = false; };
      }, [jobId]);
      return job;
    }

    function JobLog(props) {
      const j = props.job;
      if (!j) return null;
      return e('div', { class: 'mt-2' },
        e('div', { class: 'text-xs ' + (j.status === 'running' ? 'text-amber-300' : j.status === 'done' ? 'text-emerald-300' : 'text-red-300') }, j.kind + ' · ' + j.status),
        j.error ? e('div', { class: 'mt-1 text-xs text-red-300' }, j.error) : null,
        j.log && j.log.length ? e('pre', { class: 'mt-1 max-h-56 overflow-auto rounded bg-black/40 p-2 text-[11px] leading-relaxed text-stone-400 whitespace-pre-wrap' }, j.log.slice(-120).join('\\n')) : null);
    }
    function runRelPath(job) {
      if (!job || !job.result || !job.result.runDir) return null;
      const parts = String(job.result.runDir).replace(/\\\\/g, '/').split('/');
      return parts.slice(-2).join('/');
    }

    function StepCard(props) {
      const stateCls = props.state === 'done' ? 'border-emerald-700/50' : props.state === 'active' ? 'border-stone-500' : 'border-stone-800 opacity-70';
      const num = props.state === 'done' ? '✓' : String(props.n);
      const numCls = props.state === 'done' ? 'bg-emerald-600 text-white' : props.state === 'active' ? 'bg-stone-100 text-stone-900' : 'bg-stone-800 text-stone-400';
      return e('div', { class: 'rounded-xl border bg-stone-900/60 p-5 fade ' + stateCls },
        e('div', { class: 'flex items-center gap-3' },
          e('span', { class: 'flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ' + numCls }, num),
          e('h3', { class: 'font-serif text-lg text-stone-100' }, props.title),
          props.badge ? e(Badge, { kind: props.badge }) : null),
        props.children ? e('div', { class: 'mt-3 pl-10' }, props.children) : null);
    }

    function Onboarding(props) {
      const [inputs] = useAsync(() => api('/ai/inputs'), []);
      const preset = props.route && props.route.params ? props.route.params.artist : '';
      const [artist, setArtist] = useState(preset || '');
      const [validation, setValidation] = useState(null);
      const [validating, setValidating] = useState(false);
      const [runId, setRunId] = useState(null);
      const [pushId, setPushId] = useState(null);
      const runJob = useJob(runId);
      const pushJob = useJob(pushId);
      const rel = runRelPath(runJob);
      const inputCls = 'rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-stone-500';

      const doValidate = async () => {
        if (!artist) { toast('Pick an artist folder first', 'error'); return; }
        setValidating(true); setValidation(null);
        try { setValidation(await api('/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ inputDir: 'inputs/' + artist }) })); }
        catch (err) { toast(err.message, 'error'); } finally { setValidating(false); }
      };
      const doRun = async () => {
        if (!window.confirm('Run the full AI pipeline for "' + artist + '"? This WILL SPEND OpenAI tokens.')) return;
        try { const r = await api('/ai/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ inputDir: 'inputs/' + artist }) }); setRunId(r.id); toast('Pipeline started', 'success'); }
        catch (err) { toast(err.message, 'error'); }
      };
      const doPush = async () => {
        if (!rel) { toast('No run directory yet', 'error'); return; }
        if (!window.confirm('Push these drafts to Shopify? This writes products but spends NO tokens.')) return;
        try { const r = await api('/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ runDir: 'outputs/' + rel }) }); setPushId(r.id); toast('Push started', 'success'); }
        catch (err) { toast(err.message, 'error'); }
      };

      const okValidate = validation && validation.ok;
      const runDone = runJob && runJob.status === 'done';
      const pushDone = pushJob && pushJob.status === 'done';
      const sSelect = artist ? 'done' : 'active';
      const sValidate = okValidate ? 'done' : artist ? 'active' : 'idle';
      const sRun = runDone ? 'done' : okValidate ? 'active' : 'idle';
      const sReview = runDone ? 'active' : 'idle';
      const sPush = pushDone ? 'done' : runDone ? 'active' : 'idle';
      const sPublish = pushDone ? 'active' : 'idle';

      return e('div', { class: 'space-y-4' },
        e(SectionHead, { title: 'Onboard an artist', sub: 'Drop a folder in inputs/, then walk it from validation to live. Only the AI step costs tokens.' }),
        e(StepCard, { n: 1, title: 'Choose artist folder', state: sSelect },
          e('div', { class: 'flex flex-wrap items-center gap-2' },
            e('select', { class: inputCls, value: artist, onChange: (ev) => { setArtist(ev.target.value); setValidation(null); } },
              e('option', { value: '' }, 'Select…'),
              inputs.data && inputs.data.artists ? inputs.data.artists.map((a) => e('option', { key: a, value: a }, a)) : null),
            e('span', { class: 'text-xs text-stone-500' }, 'Folders detected under inputs/'))),
        e(StepCard, { n: 2, title: 'Validate input', state: sValidate, badge: 'free' },
          e('div', { class: 'space-y-2' },
            e('button', { class: btn('primary'), disabled: !artist || validating, onClick: doValidate }, validating ? 'Checking…' : 'Validate'),
            validation && !validation.ok ? e('div', { class: 'space-y-1' }, validation.errors.map((er, i) => e('div', { key: i, class: 'text-sm text-red-300' }, '✗ ' + er.path + ': ' + er.message))) : null,
            okValidate ? e('div', { class: 'text-sm text-emerald-300' }, '✓ ' + validation.artistName + ' — ' + validation.products.length + ' product(s), ' + (validation.collectionImage ? 'has' : 'no') + ' collection image') : null)),
        e(StepCard, { n: 3, title: 'Run the agents', state: sRun, badge: 'tokens' },
          e('div', { class: 'space-y-2' },
            e('p', { class: 'text-sm text-stone-400' }, 'Research → Presentation → Content → QA → draft payloads.'),
            e('button', { class: btn('token'), disabled: !okValidate || (runJob && runJob.status === 'running'), onClick: doRun }, runJob && runJob.status === 'running' ? 'Running…' : 'Run pipeline (spends tokens)'),
            e(JobLog, { job: runJob }))),
        e(StepCard, { n: 4, title: 'Review the result', state: sReview, badge: 'free' },
          runDone ? e('div', { class: 'space-y-2' },
            e('div', { class: 'flex gap-2' }, e('button', { class: btn('ghost'), onClick: () => props.nav('agents', { relPath: rel }) }, 'Open artifacts')),
            rel ? e('iframe', { src: '/api/preview?path=' + encodeURIComponent(rel), class: 'h-[520px] w-full rounded-lg border border-stone-800 bg-white' }) : null) : e('p', { class: 'text-sm text-stone-500' }, 'Available after the run completes.')),
        e(StepCard, { n: 5, title: 'Push drafts to Shopify', state: sPush, badge: 'free' },
          e('div', { class: 'space-y-2' },
            e('button', { class: btn('primary'), disabled: !runDone || (pushJob && pushJob.status === 'running'), onClick: doPush }, pushJob && pushJob.status === 'running' ? 'Pushing…' : 'Push to Shopify'),
            e(JobLog, { job: pushJob }))),
        e(StepCard, { n: 6, title: 'Publish when ready', state: sPublish, badge: 'free' },
          e('div', { class: 'space-y-2' },
            e('p', { class: 'text-sm text-stone-400' }, 'Drafts never go live automatically. Review them, then publish from the Store tab.'),
            e('button', { class: btn('go'), disabled: !pushDone, onClick: () => props.nav('store', {}) }, 'Go to Store to publish')))
      );
    }
    function Agents(props) {
      const [st, reload] = useAsync(() => api('/runs'), []);
      const [sel, setSel] = useState((props.route && props.route.params && props.route.params.relPath) || null);
      const [artifact, setArtifact] = useState(null);
      const [content, setContent] = useState(null);
      const [loadingC, setLoadingC] = useState(false);
      const d = st.data;
      const openArtifact = async (run, name) => {
        setSel(run.relPath); setArtifact(name);
        if (name === 'preview.html') { setContent(null); return; }
        setLoadingC(true); setContent(null);
        try { const res = await api('/runs/artifact?path=' + encodeURIComponent(run.relPath) + '&artifact=' + encodeURIComponent(name)); setContent(res.content + (res.truncated ? '\\n\\n…(truncated)…' : '')); }
        catch (err) { setContent('Error: ' + err.message); } finally { setLoadingC(false); }
      };
      return e('div', { class: 'space-y-4' },
        e(SectionHead, { title: 'Agents', sub: 'Every pipeline run and its artifacts — viewing is free', badge: 'free', onRefresh: reload }),
        st.loading && !d ? e(Spinner, {}) : null,
        e(ErrorNote, { error: st.error }),
        d && (!d.runs || !d.runs.length) ? e(EmptyState, { icon: '🤖', title: 'No runs yet', sub: 'Use Onboarding to run the agents for an artist folder.' }) : null,
        d ? d.runs.map((run) =>
          e(Card, { key: run.relPath },
            e('div', { class: 'flex flex-wrap items-center justify-between gap-3' },
              e('div', {}, e('div', { class: 'font-medium text-stone-100' }, run.artist + ' · ' + run.runId), e('div', { class: 'text-xs text-stone-500' }, timeAgo(run.modifiedAt) + (run.qaStatus ? ' · QA: ' + run.qaStatus : ''))),
              e('div', { class: 'flex flex-wrap gap-2' }, run.artifacts.map((a) =>
                e('button', { key: a, class: 'rounded border px-2 py-1 text-xs ' + (sel === run.relPath && artifact === a ? 'border-stone-400 bg-stone-800 text-stone-100' : 'border-stone-700 text-stone-300 hover:bg-stone-800'), onClick: () => openArtifact(run, a) }, a)))),
            sel === run.relPath && artifact === 'preview.html' ? e('iframe', { class: 'mt-3 h-[520px] w-full rounded-lg border border-stone-800 bg-white', src: '/api/preview?path=' + encodeURIComponent(run.relPath) }) : null,
            sel === run.relPath && artifact && artifact !== 'preview.html' ? e('div', { class: 'mt-3' }, loadingC ? e(Spinner, {}) : e('pre', { class: 'max-h-96 overflow-auto rounded-lg bg-stone-950 p-3 text-xs text-stone-300 whitespace-pre-wrap' }, content)) : null)
        ) : null
      );
    }

    function AI(props) {
      const [inputs, reloadInputs] = useAsync(() => api('/ai/inputs'), []);
      const [jobsState, reloadJobs] = useAsync(() => api('/ai/jobs'), []);
      const [enhCollection, setEnhCollection] = useState('');
      const [enhApply, setEnhApply] = useState(false);
      const d = inputs.data;
      const running = jobsState.data && jobsState.data.jobs && jobsState.data.jobs.some((j) => j.status === 'running');
      useEffect(() => { if (!running) return; const id = setInterval(reloadJobs, 2500); return () => clearInterval(id); }, [running, reloadJobs]);

      const startEnhance = async () => {
        const scope = enhCollection ? 'collection "' + enhCollection + '"' : 'ALL products';
        if (!window.confirm('Enhance ' + scope + (enhApply ? ' AND WRITE to Shopify' : ' (preview only)') + '? This WILL SPEND OpenAI tokens.')) return;
        try { await api('/ai/enhance', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ collection: enhCollection || null, apply: enhApply }) }); toast('Enhance started', 'success'); reloadJobs(); }
        catch (err) { toast(err.message, 'error'); }
      };
      const inputCls = 'rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-stone-500';
      return e('div', { class: 'space-y-5' },
        e(SectionHead, { title: 'AI maintenance', sub: 'Optional actions that run the agents and cost money', badge: 'tokens', onRefresh: () => { reloadInputs(); reloadJobs(); } }),
        e('div', { class: 'rounded-lg border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-200' }, 'To onboard a new artist, use the Onboarding tab. Below is for improving existing listings.'),
        d && !d.hasOpenAI ? e('div', { class: 'rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 text-sm text-red-300' }, 'OPENAI_API_KEY is not set — add it to .env to enable AI actions.') : null,
        e(Card, {},
          e('div', { class: 'flex items-center gap-2' }, e('h3', { class: 'font-serif text-lg text-stone-100' }, 'Enhance existing listings'), e(Badge, { kind: 'tokens' })),
          e('p', { class: 'mt-1 mb-3 text-sm text-stone-400' }, 'Rewrite copy in the gallery voice. Preview-first; nothing is written unless you tick apply.'),
          e('div', { class: 'space-y-2' },
            e('input', { class: inputCls + ' w-full', placeholder: 'Collection handle (blank = all)', value: enhCollection, onInput: (ev) => setEnhCollection(ev.target.value) }),
            e('label', { class: 'flex items-center gap-2 text-sm text-stone-300' }, e('input', { type: 'checkbox', checked: enhApply, onChange: (ev) => setEnhApply(ev.target.checked) }), 'Write changes to Shopify (otherwise preview only)'),
            e('button', { class: btn('token'), disabled: d && !d.hasOpenAI, onClick: startEnhance }, 'Enhance (spends tokens)'))),
        e(Card, {},
          e('h3', { class: 'mb-3 font-serif text-lg text-stone-100' }, 'Job activity'),
          jobsState.data && jobsState.data.jobs && jobsState.data.jobs.length
            ? e('div', { class: 'space-y-3' }, jobsState.data.jobs.map((j) => e('div', { key: j.id, class: 'rounded-lg border border-stone-800 bg-stone-950/60 p-3' },
                e('div', { class: 'flex items-center justify-between text-sm' }, e('span', { class: 'font-medium text-stone-100' }, j.kind + ' · ' + j.label), e('span', { class: 'text-xs text-stone-500' }, timeAgo(j.startedAt))),
                e(JobLog, { job: j }))))
            : e('p', { class: 'text-sm text-stone-400' }, 'No AI jobs yet.'))
      );
    }
    function Guide(props) {
      const card = (title, body) => e(Card, {}, e('h3', { class: 'mb-2 font-serif text-lg text-stone-100' }, title), body);
      const play = (q, steps) => e('details', { class: 'rounded-lg border border-stone-800 bg-stone-900/60 p-4' },
        e('summary', { class: 'cursor-pointer text-sm font-medium text-stone-100' }, q),
        e('ol', { class: 'mt-2 ml-5 list-decimal space-y-1 text-sm text-stone-300' }, steps.map((s, i) => e('li', { key: i }, s))));
      return e('div', { class: 'space-y-5' },
        e(SectionHead, { title: 'How to use this', sub: 'Anyone can run the whole store from here. Start with the golden rule.' }),
        card('The golden rule', e('div', {},
          e('p', { class: 'text-sm text-stone-300' }, 'Every button has a little tag. That tag tells you if it costs money:'),
          e('ul', { class: 'mt-3 space-y-2 text-sm' },
            e('li', { class: 'flex items-center gap-2' }, e(Badge, { kind: 'free' }), e('span', { class: 'text-stone-300' }, 'Free. Use it freely — browsing, uploading, publishing, prices, orders.')),
            e('li', { class: 'flex items-center gap-2' }, e(Badge, { kind: 'tokens' }), e('span', { class: 'text-stone-300' }, 'Costs money (AI). Only two buttons: “Run pipeline” and “Enhance”. If you are unsure, ask first.'))))),
        card('Your daily routine', e('ol', { class: 'ml-5 list-decimal space-y-1 text-sm text-stone-300' },
          e('li', {}, 'Open Command Center and do whatever is in the inbox — each item has a button.'),
          e('li', {}, 'Open “While you were away” to see new orders and changes.'),
          e('li', {}, 'In Store, publish any drafts that are ready to go live.'))),
        card('Step-by-step', e('div', { class: 'space-y-2' },
          play('Add a new item for sale', ['Go to “Store & items”.', 'Click “+ Upload item (draft)”.', 'Fill in the title, price, and add photos.', 'Click “Create draft” — it is saved hidden, not live yet.', 'When ready, click “Publish” on that item.']),
          play('Make an item live, or hide it', ['Go to “Store & items”.', 'Find the item (use the search box).', 'Click “Publish” to make it live, or “Unpublish” to hide it.', 'Confirm when asked.']),
          play('Change a price', ['Go to “Store & items”.', 'Click “Edit price” on the item.', 'Type the new number and confirm.']),
          play('See new orders or what changed', ['Open “While you were away”.', 'Read the timeline of activity.', 'Click “Mark all as seen” when you are done.']),
          play('Onboard a whole new artist (uses AI — costs money)', ['Make sure the artist folder is in the inputs area (ask the owner if unsure).', 'Open “Onboard artist”.', 'Pick the folder and click “Validate”.', 'Click “Run pipeline” — this costs money — and wait for it to finish.', 'Review the preview, then “Push to Shopify”, then publish in Store.']))),
        card('Good to know', e('ul', { class: 'ml-5 list-disc space-y-1 text-sm text-stone-300' },
          e('li', {}, 'Nothing ever goes live without you confirming it first.'),
          e('li', {}, 'New items start as hidden drafts until you publish them.'),
          e('li', {}, 'Red and amber items in the inbox are the most important.'),
          e('li', {}, 'To stop the dashboard, close the small black window. To reopen it, double-click the “Guzmmelier Store” icon on the desktop.'))));
    }

    const TABS = [
      { id: 'command', label: 'Command Center', cmp: CommandCenter, token: false },
      { id: 'whatsnew', label: 'While you were away', cmp: WhatsNew, token: false },
      { id: 'store', label: 'Store & items', cmp: Store, token: false },
      { id: 'orders', label: 'Orders', cmp: Orders, token: false },
      { id: 'onboarding', label: 'Onboard artist', cmp: Onboarding, token: true },
      { id: 'agents', label: 'Agents', cmp: Agents, token: false },
      { id: 'ai', label: 'AI maintenance', cmp: AI, token: true },
      { id: 'guide', label: 'How to use this', cmp: Guide, token: false },
    ];

    function App() {
      const [route, setRoute] = useState({ tab: 'command', params: {} });
      const [cfg, setCfg] = useState(null);
      const [inboxCount, setInboxCount] = useState(null);
      const [toasts, setToasts] = useState([]);
      const idRef = useRef(1);

      useEffect(() => {
        toastFn = (message, type) => {
          const id = idRef.current++;
          setToasts((ts) => ts.concat([{ id, message, type }]));
          setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 4000);
        };
        api('/config').then(setCfg, () => {});
        api('/inbox').then((r) => setInboxCount(r.counts.total), () => {});
        return () => { toastFn = null; };
      }, []);

      const nav = (tab, params) => setRoute({ tab, params: params || {} });
      const Active = (TABS.find((t) => t.id === route.tab) || TABS[0]).cmp;

      return e('div', { class: 'flex h-full' },
        e('aside', { class: 'flex w-60 shrink-0 flex-col border-r border-stone-800 bg-stone-950' },
          e('div', { class: 'border-b border-stone-800 px-5 py-4' },
            e('div', { class: 'font-serif text-lg text-stone-100' }, 'Guzmmelier'),
            e('div', { class: 'text-xs text-stone-500' }, 'Store Console')),
          e('nav', { class: 'flex-1 space-y-1 overflow-y-auto p-3' }, TABS.map((t) =>
            e('button', { key: t.id, onClick: () => nav(t.id, {}),
              class: 'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ' + (route.tab === t.id ? 'bg-stone-100 text-stone-900' : 'text-stone-300 hover:bg-stone-800') },
              e('span', {}, t.label),
              t.id === 'command' && inboxCount ? e('span', { class: 'rounded-full bg-sky-600 px-1.5 text-[11px] text-white' }, String(inboxCount)) : (t.token ? e('span', { class: route.tab === t.id ? 'text-amber-600' : 'text-amber-400' }, '•') : null)))),
          e('div', { class: 'border-t border-stone-800 px-5 py-3 text-[11px] text-stone-500' },
            cfg ? e('div', {}, cfg.storeDomain || 'Shopify not configured') : null,
            e('div', { class: 'mt-1 flex items-center gap-2' }, e('span', { class: 'text-amber-400' }, '•'), 'token-spending'))),
        e('main', { class: 'flex-1 overflow-y-auto' },
          e('div', { class: 'mx-auto max-w-5xl px-8 py-8' }, e(Active, { nav, route }))),
        e(Toasts, { items: toasts }));
    }

    render(e(App, {}), document.getElementById('app'));
  </script>
</body>
</html>`;
