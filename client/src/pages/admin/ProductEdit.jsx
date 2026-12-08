import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as api from '../../lib/adminApi.js';
import { useAdmin } from '../../lib/adminAuth.jsx';
import { parseNairaToKobo, koboToNairaInput } from '../../lib/money.js';
import buttons from '../../components/Buttons.module.css';
import { AdminLayout } from './AdminLayout.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const MAX_BYTES = 5 * 1024 * 1024;
const EMPTY = {
  name: '',
  slug: '',
  description: '',
  price: '',
  isNew: false,
  isActive: true,
  sizes: SIZES.map((size) => ({ size, stock: '0', chestCm: '', lengthCm: '', reserved: 0 })),
};

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

function toForm(p) {
  return {
    name: p.name,
    slug: p.slug,
    description: p.description,
    price: koboToNairaInput(p.priceKobo),
    isNew: p.isNew,
    isActive: p.isActive,
    sizes: p.sizes.map((s) => ({
      size: s.size,
      stock: String(s.stock),
      chestCm: s.chestCm == null ? '' : String(s.chestCm),
      lengthCm: s.lengthCm == null ? '' : String(s.lengthCm),
      reserved: s.reserved,
    })),
  };
}

/** Turn the form into the API body, or return an error message. */
function toBody(f) {
  const priceKobo = parseNairaToKobo(f.price);
  if (!f.name.trim()) return { error: 'Enter a name.' };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.slug)) {
    return { error: 'The web address can only use lowercase letters, numbers and single hyphens.' };
  }
  if (priceKobo === null || priceKobo < 100) return { error: 'Enter a price in naira, like 8500.' };
  const sizes = [];
  for (const s of f.sizes) {
    const stock = Number(s.stock);
    if (!Number.isInteger(stock) || stock < 0)
      return { error: `Size ${s.size}: enter a whole number for stock.` };
    const cm = (v) => (v === '' ? null : Number(v));
    const chestCm = cm(s.chestCm);
    const lengthCm = cm(s.lengthCm);
    for (const v of [chestCm, lengthCm]) {
      if (v !== null && (!Number.isInteger(v) || v < 1 || v > 300)) {
        return { error: `Size ${s.size}: chest and length must be whole centimetres (1 to 300).` };
      }
    }
    sizes.push({ size: s.size, stock, chestCm, lengthCm });
  }
  return {
    body: {
      name: f.name.trim(),
      slug: f.slug,
      description: f.description.trim(),
      priceKobo,
      isNew: f.isNew,
      isActive: f.isActive,
      sizes,
    },
  };
}

export default function AdminProductEdit() {
  const { id } = useParams();
  const isNew = id === undefined;
  const { data, setData, error, loading } = useAdminLoader(
    () => (isNew ? Promise.resolve(null) : api.getProduct(id)),
    id ?? 'new',
  );

  return (
    <AdminLayout>
      <Link to="/admin" className={styles.muted}>
        ← All products
      </Link>
      {loading ? (
        <p className={styles.muted}>Loading…</p>
      ) : error ? (
        <p className={styles.error}>{error.message}</p>
      ) : (
        <Editor key={id ?? 'new'} product={data} onSaved={setData} />
      )}
    </AdminLayout>
  );
}

function Editor({ product, onSaved }) {
  const navigate = useNavigate();
  const { sessionEnded } = useAdmin();
  const [form, setForm] = useState(product ? toForm(product) : EMPTY);
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [message, setMessage] = useState(null); // { kind: 'error' | 'success', text }
  const [busy, setBusy] = useState(false);

  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => {
      const next = { ...f, [field]: value };
      if (field === 'name' && !slugTouched) next.slug = slugify(value);
      return next;
    });
  };
  const setSize = (i, field) => (e) => {
    const value = e.target.value;
    setForm((f) => ({
      ...f,
      sizes: f.sizes.map((s, j) => (j === i ? { ...s, [field]: value } : s)),
    }));
  };

  async function run(action, successText) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await action();
      setMessage(successText ? { kind: 'success', text: successText } : null);
      return result;
    } catch (err) {
      if (err instanceof api.AuthError) sessionEnded();
      else setMessage({ kind: 'error', text: err.message });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    const { body, error } = toBody(form);
    if (error) return setMessage({ kind: 'error', text: error });
    if (product) {
      const saved = await run(() => api.updateProduct(product.id, body), 'Saved.');
      if (saved) {
        onSaved(saved);
        setForm(toForm(saved));
      }
    } else {
      const created = await run(() => api.createProduct(body));
      if (created) navigate(`/admin/products/${created.id}`, { replace: true });
    }
  }

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES)
      return setMessage({ kind: 'error', text: 'Images must be 5MB or smaller.' });
    const saved = await run(() => api.uploadImage(product.id, file), 'Photo added.');
    if (saved) onSaved(saved);
  }

  async function removeImage(imageId) {
    if (!window.confirm('Delete this photo?')) return;
    const saved = await run(() => api.deleteImage(product.id, imageId), 'Photo deleted.');
    if (saved) onSaved(saved);
  }

  async function move(index, delta) {
    const ids = product.images.map((i) => i.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved);
    const saved = await run(() => api.reorderImages(product.id, ids));
    if (saved) onSaved(saved);
  }

  return (
    <>
      <h1 className={styles.title}>{product ? product.name : 'Add product'}</h1>
      {message && (
        <p className={message.kind === 'error' ? styles.error : styles.success} role="status">
          {message.text}
        </p>
      )}

      <form className={styles.form} onSubmit={save}>
        <label className={styles.label}>
          Name
          <input
            className={styles.input}
            value={form.name}
            onChange={set('name')}
            maxLength={120}
            required
          />
        </label>
        <label className={styles.label}>
          Web address (slug)
          <input
            className={styles.input}
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set('slug')(e);
            }}
            maxLength={80}
            required
          />
          <span className={styles.muted} style={{ fontWeight: 400 }}>
            The shirt&apos;s page will be /shirts/{form.slug || '…'}
          </span>
        </label>
        <label className={styles.label}>
          Description
          <textarea
            className={styles.textarea}
            value={form.description}
            onChange={set('description')}
            maxLength={2000}
          />
        </label>
        <label className={styles.label}>
          Price (₦)
          <input
            className={styles.input}
            inputMode="decimal"
            placeholder="8500"
            value={form.price}
            onChange={set('price')}
            required
          />
        </label>
        <div className={styles.checkRow}>
          <label className={styles.check}>
            <input type="checkbox" checked={form.isNew} onChange={set('isNew')} />
            Show &quot;New&quot;
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={form.isActive} onChange={set('isActive')} />
            Show in shop
          </label>
        </div>

        <h2 className={styles.h2}>Stock and size chart</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Size</th>
              <th scope="col">Stock</th>
              <th scope="col">Chest cm</th>
              <th scope="col">Length cm</th>
            </tr>
          </thead>
          <tbody>
            {form.sizes.map((s, i) => (
              <tr key={s.size}>
                <th scope="row">
                  {s.size}
                  {s.reserved > 0 && (
                    <div className={styles.muted} style={{ fontWeight: 400, fontSize: 12 }}>
                      {s.reserved} held
                    </div>
                  )}
                </th>
                <td>
                  <input
                    aria-label={`Stock for ${s.size}`}
                    className={`${styles.input} ${styles.small}`}
                    inputMode="numeric"
                    value={s.stock}
                    onChange={setSize(i, 'stock')}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Chest for ${s.size} in cm`}
                    className={`${styles.input} ${styles.small}`}
                    inputMode="numeric"
                    value={s.chestCm}
                    onChange={setSize(i, 'chestCm')}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Length for ${s.size} in cm`}
                    className={`${styles.input} ${styles.small}`}
                    inputMode="numeric"
                    value={s.lengthCm}
                    onChange={setSize(i, 'lengthCm')}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.muted} style={{ margin: 0 }}>
          &quot;Held&quot; means reserved by orders waiting for payment. Stock can&apos;t go below
          that.
        </p>

        <button type="submit" className={buttons.primary} disabled={busy}>
          {product ? 'Save changes' : 'Create product'}
        </button>
      </form>

      <h2 className={styles.h2}>Photos</h2>
      {!product ? (
        <p className={styles.muted}>Create the product first, then add photos.</p>
      ) : (
        <>
          {product.images.length === 0 && (
            <p className={styles.muted}>No photos yet. The shop shows a shirt outline instead.</p>
          )}
          <div className={styles.images}>
            {product.images.map((img, i) => (
              <div key={img.id} className={styles.imageCard}>
                <div className={styles.imageBox}>
                  <img src={img.url} alt={`Photo ${i + 1}`} />
                </div>
                <div className={styles.imageActions}>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`Move photo ${i + 1} earlier`}
                    disabled={busy || i === 0}
                    onClick={() => move(i, -1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`Move photo ${i + 1} later`}
                    disabled={busy || i === product.images.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    →
                  </button>
                </div>
                <button
                  type="button"
                  className={styles.iconButton}
                  disabled={busy}
                  onClick={() => removeImage(img.id)}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
          <label className={styles.label}>
            Add a photo (JPEG, PNG or WebP, up to 5MB)
            <input
              type="file"
              className={styles.fileInput}
              accept="image/jpeg,image/png,image/webp"
              onChange={upload}
              disabled={busy}
            />
          </label>
        </>
      )}
    </>
  );
}
