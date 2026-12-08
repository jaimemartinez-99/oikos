import React, {useId, useRef, useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Plus} from 'lucide-react';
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

function MemberList({member, items, onAdd}) {
  const headingId = useId();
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
    draftId.current ??= crypto.randomUUID();
    try {
      await onAdd({id: draftId.current, member_id: member.user_id || member.display_name, name, url});
      form.reset();
      draftId.current = null;
    } catch {
      setError('No se pudo guardar el deseo. Vuelve a intentarlo.');
    } finally {
      setSaving(false);
    }
  }

  return <section className="card wish-list" aria-labelledby={headingId}>
    <h2 id={headingId}>{member.display_name}</h2>
    <form onSubmit={submit} onChange={() => { draftId.current = null; setError(''); }}>
      <label>Producto deseado<input name="product" required disabled={saving}/></label>
      <label>Enlace (opcional)<input name="link" type="url" placeholder="https://…" disabled={saving}/></label>
      <button disabled={saving}><Plus size={16} aria-hidden="true"/>{saving ? 'Guardando…' : 'Añadir'}</button>
      {error && <p className="danger" role="alert">{error}</p>}
    </form>
    {items.length ? <ul>
      {items.map(item => {
        const href = productUrl(item.url);
        return <li key={item.id}>{href
          ? <a href={href} target="_blank" rel="noopener noreferrer">{item.name}</a>
          : item.name}</li>;
      })}
    </ul> : <p className="empty">Aún no hay deseos.</p>}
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

  const items = supabaseReady ? wishes.data : data.wishes || [];
  return <section>
    <div className="page-title"><h1>Lista de deseos</h1></div>
    {supabaseReady && (wishes.isError || !data.householdId) ? <p className="notice" role="alert">
      No se pudo cargar la lista de deseos. {data.householdId && <button onClick={() => wishes.refetch()}>Reintentar</button>}
    </p> : items ? <div className="wish-grid">
      {data.members.map(member => {
        const id = member.user_id || member.display_name;
        return <MemberList key={id} member={member} items={items.filter(item => item.member_id === id)} onAdd={addItem}/>;
      })}
    </div> : <p role="status">Cargando deseos…</p>}
  </section>;
}
