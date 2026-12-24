import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import * as api from '../../lib/adminApi.js';
import { useAdmin } from '../../lib/adminAuth.jsx';
import { parseNairaToKobo, koboToNairaInput } from '../../lib/money.js';
import { preparePhoto } from '../../lib/photo.js';
import buttons from '../../components/Buttons.module.css';
import { AdminLayout } from './AdminLayout.jsx';
import { AvailabilitySwitch } from './AvailabilitySwitch.jsx';
import { PhotoEditor } from './PhotoEditor.jsx';
import { ChangePhoto, PhotoInput } from './PhotoInput.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const MAX_PHOTOS = 8;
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
    price: p.priceKobo === null ? '' : koboToNairaInput(p.priceKobo),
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

/** Uploads one at a time so they keep the order they were picked in. */
async function uploadAll(productId, photos) {
  let saved = null;
  for (const photo of photos) saved = await api.uploadImage(productId, photo);
  return saved;
}

/** Turn the form into the API body, or return an error message. */
function toBody(f) {
  const priceKobo = f.price.trim() === '' ? null : parseNairaToKobo(f.price);
  if (!f.name.trim()) return { error: 'Enter a name.' };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.slug)) {
    return { error: 'The web address can only use lowercase letters, numbers and single hyphens.' };
  }
  if (f.price.trim() !== '' && (priceKobo === null || priceKobo < 100)) {
    return { error: 'Enter a price in naira, like 8500, or leave it empty.' };
  }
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
        ← All clothes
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
  // { kind: 'error' | 'success', text }; a shirt that was just added brings its own.
  const [message, setMessage] = useState(useLocation().state?.message ?? null);
  const [busy, setBusy] = useState(false);
  // Photos picked before a new shirt is saved: { url (for the preview), blob }.
  const [picked, setPicked] = useState([]);
  const [editing, setEditing] = useState(null); // the photo open in the editor
  const previews = useRef([]);
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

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
      if (!created) return;
      let done = { kind: 'success', text: 'Added to the shop.' };
      setBusy(true);
      try {
        await uploadAll(
          created.id,
          picked.map((p) => p.blob),
        );
      } catch (err) {
        if (err instanceof api.AuthError) return sessionEnded();
        done = { kind: 'error', text: `The shirt was added, but not every photo. ${err.message}` };
      }
      navigate(`/admin/products/${created.id}`, { replace: true, state: { message: done } });
    }
  }

  async function removeShirt() {
    const question = `Remove "${product.name}" from the shop? If nobody has ordered it, it is deleted for good.`;
    if (!window.confirm(question)) return;
    const outcome = await run(() => api.removeProduct(product.id));
    if (outcome) {
      navigate('/admin', { replace: true, state: { removed: { name: product.name, outcome } } });
    }
  }

  async function addPhotos(files) {
    const count = (product ? product.images.length : picked.length) + files.length;
    if (count > MAX_PHOTOS) {
      return setMessage({ kind: 'error', text: `A shirt can have at most ${MAX_PHOTOS} photos.` });
    }
    if (!product) {
      const blobs = await run(() => Promise.all(files.map(preparePhoto)));
      if (!blobs) return;
      const added = blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) }));
      previews.current.push(...added.map((p) => p.url));
      return setPicked((p) => [...p, ...added]);
    }
    const text = files.length === 1 ? 'Photo added.' : `${files.length} photos added.`;
    const saved = await run(async () => {
      const blobs = await Promise.all(files.map(preparePhoto));
      try {
        return await uploadAll(product.id, blobs);
      } catch (err) {
        // Some may have been saved before the one that failed: show those.
        if (blobs.length > 1 && !(err instanceof api.AuthError)) {
          onSaved(await api.getProduct(product.id));
        }
        throw err;
      }
    }, text);
    if (saved) onSaved(saved);
  }

  async function changeImage(imageId, file) {
    const saved = await run(
      async () => api.replaceImage(product.id, imageId, await preparePhoto(file)),
      'Photo changed.',
    );
    if (saved) onSaved(saved);
  }

  /** Saves what the editor made. Errors go back to the editor, which stays open. */
  async function saveEdit(blob) {
    if (product) {
      try {
        onSaved(await api.replaceImage(product.id, editing.id, blob));
      } catch (err) {
        if (err instanceof api.AuthError) return sessionEnded();
        throw err;
      }
      setMessage({ kind: 'success', text: 'Photo changed.' });
    } else {
      const url = URL.createObjectURL(blob);
      previews.current.push(url);
      setPicked((all) => all.map((p) => (p === editing ? { blob, url } : p)));
    }
    setEditing(null);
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
      <h1 className={styles.title}>{product ? product.name : 'Add clothes'}</h1>
      {message && (
        <p className={message.kind === 'error' ? styles.error : styles.success} role="status">
          {message.text}
        </p>
      )}

      {product && (
        <AvailabilitySwitch
          product={product}
          inStock={product.sizes.reduce((sum, s) => sum + s.stock - s.reserved, 0)}
          onSaved={(soldOut) => onSaved((p) => ({ ...p, soldOut }))}
        />
      )}

      {editing && (
        <PhotoEditor
          key={editing.url}
          url={editing.url}
          onSave={saveEdit}
          onClose={() => setEditing(null)}
        />
      )}

      <div className={styles.editor}>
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
            />
            <span className={styles.muted} style={{ fontWeight: 400 }}>
              Leave it empty to show the shirt without a price. Nobody can buy it until it has one.
            </span>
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
            Put 0 for a size you don&apos;t have, and nobody can pick it. &quot;Held&quot; means
            reserved by orders waiting for payment. Stock can&apos;t go below that.
          </p>

          <button type="submit" className={buttons.primary} disabled={busy}>
            {product ? 'Save changes' : 'Add to shop'}
          </button>
        </form>

        <section className={`${styles.column} ${product ? '' : styles.photosFirst}`}>
          <h2 className={styles.h2}>Photos</h2>
          {!product ? (
            <>
              {picked.length > 0 && (
                <div className={styles.images}>
                  {picked.map((p, i) => (
                    <div key={p.url} className={styles.imageCard}>
                      <div className={styles.imageBox}>
                        <img src={p.url} alt={`Photo ${i + 1}`} />
                      </div>
                      <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={`Edit photo ${i + 1}`}
                        disabled={busy}
                        onClick={() => setEditing(p)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={`Remove photo ${i + 1}`}
                        disabled={busy}
                        onClick={() => setPicked((all) => all.filter((x) => x !== p))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <PhotoInput onPick={addPhotos} disabled={busy} />
              <p className={styles.muted} style={{ margin: 0 }}>
                The first photo is the one people see in the shop. Photos are saved when you press
                &quot;Add to shop&quot;.
              </p>
            </>
          ) : (
            <>
              {product.images.length === 0 && (
                <p className={styles.muted}>
                  No photos yet. The shop shows a plain shirt outline until you add one.
                </p>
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
                      aria-label={`Edit photo ${i + 1}`}
                      disabled={busy}
                      onClick={() => setEditing(img)}
                    >
                      Edit
                    </button>
                    <ChangePhoto
                      label={`Change photo ${i + 1}`}
                      disabled={busy}
                      onPick={(file) => changeImage(img.id, file)}
                    />
                    <button
                      type="button"
                      className={styles.iconButton}
                      aria-label={`Delete photo ${i + 1}`}
                      disabled={busy}
                      onClick={() => removeImage(img.id)}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
              <PhotoInput onPick={addPhotos} disabled={busy} />

              <h2 className={styles.h2}>Remove shirt</h2>
              <p className={styles.muted} style={{ margin: 0 }}>
                Shirts that have been ordered are hidden from the shop but kept here for your
                records.
              </p>
              <button
                type="button"
                className={buttons.outline}
                onClick={removeShirt}
                disabled={busy}
              >
                Remove shirt
              </button>
            </>
          )}
        </section>
      </div>
    </>
  );
}
