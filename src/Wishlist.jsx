import React, {useId, useRef, useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Pencil, Plus, Trash2} from 'lucide-react';
import {supabase, supabaseReady} from './supabase';
import './wishlist.css';

function productUrl(value) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
  } catch {
    // Missing or malformed links are displayed as plain product names.
  }
  return null;
}

function WishForm({item, onSave, onCancel}) {
  const draftId = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const {product, link} = form.elements;
    const name = product.value.trim();
    const url = productUrl(link.value);
    if (!name || (link.value && !url)) {
      setError(!name ? 'Escribe el nombre del producto.' : 'Introduce un enlace que empiece por https:// o http://.');
      (!name ? product : link).focus();
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (item) {
        await onSave({name, url});
        onCancel();
      } else {
        draftId.current ??= crypto.randomUUID();
        await onSave({id: draftId.current, name, url});
        form.reset();
        draftId.current = null;
      }
    } catch {
      setError('No se pudo guardar el deseo. Vuelve a intentarlo.');
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={submit} onChange={() => { draftId.current = null; setError(''); }}>
    <label>{item ? 'Nombre del producto' : 'Producto deseado'}
      <input name="product" defaultValue={item?.name} required disabled={saving} autoFocus={Boolean(item)}/>
    </label>
    <label>Enlace (opcional)
      <input name="link" type="url" placeholder="https://…" defaultValue={item?.url ?? ''} disabled={saving}/>
    </label>
    <div className="wish-actions">
      <button disabled={saving}>
        {!item && <Plus size={16} aria-hidden="true"/>}
        {saving ? 'Guardando…' : item ? 'Guardar' : 'Añadir'}
      </button>
      {item && <button type="button" className="icon" disabled={saving} onClick={onCancel}>Cancelar</button>}
    </div>
    {error && <p className="danger" role="alert">{error}</p>}
  </form>;
}

function WishItem({item, onUpdate, onDelete}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const href = productUrl(item.url);

  async function remove() {
    if (!window.confirm(`¿Eliminar «${item.name}» de la lista de deseos?`)) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete(item.id);
    } catch {
      setError('No se pudo eliminar el deseo. Vuelve a intentarlo.');
    } finally {
      setDeleting(false);
    }
  }

  return <li>
    {editing ? <WishForm item={item} onSave={changes => onUpdate(item.id, changes)} onCancel={() => setEditing(false)}/>
      : <div className="wish-item">
        <span>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{item.name}</a> : item.name}</span>
        <div className="wish-actions">
          <button type="button" className="icon" title="Editar" aria-label={`Editar ${item.name}`} disabled={deleting}
            onClick={() => { setError(''); setEditing(true); }}><Pencil size={16} aria-hidden="true"/></button>
          <button type="button" className="icon danger" title="Eliminar" aria-label={`Eliminar ${item.name}`} disabled={deleting}
            onClick={remove}><Trash2 size={16} aria-hidden="true"/></button>
        </div>
      </div>}
    {error && <p className="danger" role="alert">{error}</p>}
  </li>;
}

function MemberList({member, items, onAdd, onUpdate, onDelete}) {
  const headingId = useId();
  return <section className="card wish-list" aria-labelledby={headingId}>
    <h2 id={headingId}>{member.display_name}</h2>
    <WishForm onSave={item => onAdd({...item, member_id: member.user_id || member.display_name})}/>
    {items.length ? <ul>{items.map(item =>
      <WishItem key={item.id} item={item} onUpdate={onUpdate} onDelete={onDelete}/>
    )}</ul> : <p className="empty">Aún no hay deseos.</p>}
  </section>;
}

export default function Wishlist({data, save}) {
  const client = useQueryClient();
  const queryKey = ['wishlist', data.householdId, data.currentUser];
  const wishes = useQuery({
    queryKey,
    enabled: supabaseReady && Boolean(data.householdId),
    queryFn: async () => {
      const {data: rows, error} = await supabase.from('wishlist_items')
        .select('id,member_id,name,url').eq('household_id', data.householdId)
        .order('created_at', {ascending: false}).order('id');
      if (error) throw error;
      return rows;
    },
  });

  async function addItem(item) {
    if (!supabaseReady) {
      save(previous => ({...previous, wishes: [item, ...(previous.wishes || [])]}));
      return;
    }
    const {error} = await supabase.from('wishlist_items')
      .upsert({...item, household_id: data.householdId}, {onConflict: 'id', ignoreDuplicates: true});
    if (error) throw error;
    await client.invalidateQueries({queryKey});
  }

  async function updateItem(id, changes) {
    if (!supabaseReady) {
      save(previous => ({...previous, wishes: (previous.wishes || []).map(item =>
        item.id === id ? {...item, ...changes} : item
      )}));
      return;
    }
    const {error} = await supabase.from('wishlist_items').update(changes)
      .eq('household_id', data.householdId).eq('id', id).select('id').single();
    if (error) throw error;
    await client.invalidateQueries({queryKey});
  }

  async function deleteItem(id) {
    if (!supabaseReady) {
      save(previous => ({...previous, wishes: (previous.wishes || []).filter(item => item.id !== id)}));
      return;
    }
    const {error} = await supabase.from('wishlist_items').delete()
      .eq('household_id', data.householdId).eq('id', id);
    if (error) throw error;
    await client.invalidateQueries({queryKey});
  }

  const items = supabaseReady ? wishes.data : data.wishes || [];
  return <section>
    <div className="page-title"><h1>Lista de deseos</h1></div>
    {supabaseReady && (wishes.isError || !data.householdId) ? <p className="notice" role="alert">
      No se pudo cargar la lista de deseos. {data.householdId && <button onClick={() => wishes.refetch()}>Reintentar</button>}
    </p> : items ? <div className="wish-grid">
      {data.members.map(member => {
        const id = member.user_id || member.display_name;
        return <MemberList key={id} member={member} items={items.filter(item => item.member_id === id)}
          onAdd={addItem} onUpdate={updateItem} onDelete={deleteItem}/>;
      })}
    </div> : <p role="status">Cargando deseos…</p>}
  </section>;
}
