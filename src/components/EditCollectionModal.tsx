'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CardCondition, CardWithCollection, CollectionItem } from '@/types/database';
import DatePicker from './DatePicker';
import { X, Save, CheckCircle2, Trash2, Euro, Calendar, Shield, FileText } from 'lucide-react';

interface EditCollectionModalProps {
  card: CardWithCollection | null;
  onClose: () => void;
  onSaved: (updatedItem: CollectionItem) => void;
}

const CONDITIONS: CardCondition[] = [
  'Bon état',
  'Très bon état',
  'Excellent',
  'Near Mint',
  'Mint',
];

const QUICK_SOURCES = ['eBay', 'Vinted', 'Cardmarket', 'Brocante', 'Acheté via un lot'];

export default function EditCollectionModal({
  card,
  onClose,
  onSaved,
}: EditCollectionModalProps) {
  if (!card) return null;

  return (
    <EditCollectionForm
      key={card.id}
      card={card}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

interface EditCollectionFormProps {
  card: CardWithCollection;
  onClose: () => void;
  onSaved: (updatedItem: CollectionItem) => void;
}

function EditCollectionForm({
  card,
  onClose,
  onSaved,
}: EditCollectionFormProps) {
  const [isOwned, setIsOwned] = useState(
    () => card.collection?.is_owned ?? false
  );

  const [purchasePrice, setPurchasePrice] = useState<string>(
    () =>
      card.collection?.purchase_price != null
        ? String(card.collection.purchase_price)
        : ''
  );

  const [purchaseDate, setPurchaseDate] = useState<string>(
    () =>
      card.collection?.purchase_date ||
      new Date().toISOString().split('T')[0]
  );

  const [condition, setCondition] = useState<CardCondition>(
    () => (card.collection?.condition as CardCondition) || 'Très bon état'
  );

  const [sourceNotes, setSourceNotes] = useState<string>(
    () => card.collection?.source_notes || ''
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const parsedPrice =
      isOwned && purchasePrice.trim() !== ''
        ? Number(parseFloat(purchasePrice.replace(',', '.')).toFixed(2))
        : null;

    const payload: CollectionItem = {
      card_id: card.id,
      is_owned: isOwned,
      purchase_price: isOwned ? parsedPrice : null,
      purchase_date: isOwned && purchaseDate ? purchaseDate : null,
      condition: isOwned ? condition : null,
      source_notes: isOwned && sourceNotes.trim() !== '' ? sourceNotes.trim() : null,
      updated_at: new Date().toISOString(),
    };

    const { error: upsertError } = await supabase
      .from('collection_items')
      .upsert(payload, { onConflict: 'card_id' });

    setSaving(false);

    if (upsertError) {
      setError(`Erreur lors de la sauvegarde : ${upsertError.message}`);
      return;
    }

    onSaved(payload);
    onClose();
  };

  // Aperçu en direct de la plus/moins-value dans la modale
  const numericPrice = parseFloat(purchasePrice.replace(',', '.'));
  const previewDiff =
    isOwned && !isNaN(numericPrice)
      ? Number((card.current_market_price - numericPrice).toFixed(2))
      : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/70 backdrop-blur-md overflow-y-auto overscroll-contain"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="modal-panel-enter glass-panel relative w-full max-w-lg rounded-3xl border border-border/60 p-6 sm:p-7 my-8"
      >
        {/* Bouton fermer */}
        <button
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-5 top-5 p-1.5 rounded-xl text-muted hover:text-foreground hover:bg-foreground/10 active:scale-95 transition-all"
        >
          <X className="w-5 h-5" />
        </button>

        {/* En-tête avec miniature flottante de la carte */}
        <div className="flex items-center gap-4 pb-5 border-b border-border/50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.image_url}
            alt={card.name}
            loading="lazy"
            className="card-scan-float w-14 h-20 object-contain rounded-lg shrink-0"
          />
          <div>
            <span className="text-[11px] font-mono font-semibold text-accent bg-accent/10 border border-accent/20 px-2 py-0.5 rounded-md">
              {card.set_name} • {card.card_number}
            </span>
            <h3 className="text-lg font-extrabold text-foreground mt-1">{card.name}</h3>
            <p className="text-xs text-muted">
              Cote actuelle du marché :{' '}
              <strong className="font-mono tabular-nums text-accent">
                {Number(card.current_market_price).toFixed(2)} €
              </strong>
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3.5 rounded-2xl bg-negative/15 border border-negative/35 text-xs text-negative">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-5 space-y-5">
          {/* Interrupteur principal : Possédée ou Manquante */}
          <div
            onClick={() => setIsOwned(!isOwned)}
            className={`cursor-pointer p-4 rounded-2xl border transition-all active:scale-[0.99] flex items-center justify-between ${
              isOwned
                ? 'bg-accent/15 border-accent/45 text-accent'
                : 'bg-background/40 border-border/70 text-muted hover:border-accent/40'
            }`}
          >
            <div className="flex items-center gap-3">
              <CheckCircle2
                className={`w-6 h-6 transition-colors ${isOwned ? 'text-accent' : 'text-muted'}`}
              />
              <div>
                <p className="text-sm font-bold text-foreground">
                  {isOwned ? 'Carte présente dans ma collection' : 'Carte manquante à ma collection'}
                </p>
                <p className="text-xs text-muted">
                  Clique ici pour {isOwned ? 'retirer la carte de' : 'ajouter la carte à'} ta collection
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors ${
                isOwned ? 'bg-accent text-accent-foreground' : 'bg-foreground/10 text-muted'
              }`}
            >
              {isOwned ? 'OUI' : 'NON'}
            </span>
          </div>

          {/* Détails d'acquisition (accordéon CSS fluide) */}
          <div
            aria-hidden={!isOwned}
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
              isOwned
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <fieldset disabled={!isOwned} className="min-w-0 border-0 p-0 m-0 space-y-4 pt-1">
              {/* Prix d'achat & Date d'achat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="collection-purchase-price"
                    className="flex items-center gap-1.5 text-xs font-medium text-foreground mb-1.5"
                  >
                    <Euro className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                    Prix d&apos;achat (€)
                  </label>
                  <input
                    id="collection-purchase-price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    placeholder="Ex: 24.50"
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-background/50 border border-border/70 text-sm font-mono tabular-nums text-foreground transition-colors focus:outline-none focus:border-accent"
                  />
                  {previewDiff !== null && (
                    <p className="text-[11px] mt-1 text-muted">
                      Plus/Moins-value :{' '}
                      <strong className={`font-mono tabular-nums ${previewDiff >= 0 ? 'text-accent' : 'text-negative'}`}>
                        {previewDiff >= 0 ? `+${previewDiff.toFixed(2)} €` : `${previewDiff.toFixed(2)} €`}
                      </strong>
                    </p>
                  )}
                </div>

                <div>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-foreground mb-1.5">
                    <Calendar className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                    Date d&apos;achat
                  </span>
                  <DatePicker
                    value={purchaseDate}
                    onChange={setPurchaseDate}
                    ariaLabel="Sélectionner la date d'achat"
                    allowClear={true}
                  />
                </div>
              </div>

              {/* État précis de mon exemplaire */}
              <div>
                <span className="flex items-center gap-1.5 text-xs font-medium text-foreground mb-2">
                  <Shield className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                  État précis de mon exemplaire
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {CONDITIONS.map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setCondition(cond)}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all active:scale-[0.97] ${
                        condition === cond
                          ? 'bg-accent text-accent-foreground border-accent shadow-sm'
                          : 'bg-background/40 text-foreground border-border/70 hover:border-accent/40'
                      }`}
                    >
                      {cond}
                    </button>
                  ))}
                </div>
              </div>

              {/* Provenance / Notes */}
              <div>
                <label
                  htmlFor="collection-source-notes"
                  className="flex items-center gap-1.5 text-xs font-medium text-foreground mb-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                  Provenance / Notes d&apos;acquisition
                </label>
                <input
                  id="collection-source-notes"
                  type="text"
                  value={sourceNotes}
                  onChange={(e) => setSourceNotes(e.target.value)}
                  placeholder="Ex: eBay, Vinted, Cardmarket, brocante, acheté via un lot..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-background/50 border border-border/70 text-sm text-foreground transition-colors focus:outline-none focus:border-accent"
                />
                {/* Boutons de provenance rapide */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {QUICK_SOURCES.map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() =>
                        setSourceNotes((prev) =>
                          prev ? (prev.includes(src) ? prev : `${prev} • ${src}`) : src
                        )
                      }
                      className="px-2.5 py-1 rounded-xl text-[11px] bg-foreground/5 border border-border/60 text-foreground hover:bg-accent/15 hover:text-accent hover:border-accent/30 active:scale-95 transition-all"
                    >
                      + {src}
                    </button>
                  ))}
                </div>
              </div>
              </fieldset>
            </div>
          </div>

          {/* Boutons d'action */}
          <div className="flex items-center justify-between pt-4 border-t border-border/50">
            {card.collection?.is_owned ? (
              <button
                type="button"
                onClick={() => setIsOwned(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-negative hover:opacity-80 active:scale-[0.98] transition-all"
              >
                <Trash2 className="w-4 h-4" />
                Marquer comme manquante
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-2xl text-xs font-semibold text-foreground hover:bg-foreground/10 active:scale-[0.98] transition-all"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-2xl text-xs font-bold bg-accent hover:bg-accent/90 active:scale-[0.98] text-accent-foreground transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
