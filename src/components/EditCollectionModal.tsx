'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CardCondition, CardWithCollection, CollectionItem } from '@/types/database';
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

  // Conserve ici tout ton code existant à partir de handleSave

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl my-8">
        {/* Bouton fermer */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* En-tête avec miniature de la carte */}
        <div className="flex items-center gap-4 pb-4 border-b border-slate-800">
          <img
            src={card.image_url}
            alt={card.name}
            className="w-14 h-20 object-contain rounded-lg bg-slate-950 p-1 border border-slate-800"
          />
          <div>
            <span className="text-[11px] font-mono font-semibold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
              {card.set_name} • {card.card_number}
            </span>
            <h3 className="text-lg font-bold text-white mt-1">{card.name}</h3>
            <p className="text-xs text-slate-400">
              Cote actuelle du marché :{' '}
              <strong className="text-amber-400">
                {Number(card.current_market_price).toFixed(2)} €
              </strong>
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-5 space-y-5">
          {/* Interrupteur principal : Possédée ou Manquante */}
          <div
            onClick={() => setIsOwned(!isOwned)}
            className={`cursor-pointer p-4 rounded-xl border transition-all flex items-center justify-between ${
              isOwned
                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3">
              <CheckCircle2
                className={`w-6 h-6 ${isOwned ? 'text-emerald-400' : 'text-slate-600'}`}
              />
              <div>
                <p className="text-sm font-bold text-white">
                  {isOwned ? 'Carte présente dans ma collection' : 'Carte manquante à ma collection'}
                </p>
                <p className="text-xs text-slate-400">
                  Clique ici pour {isOwned ? 'retirer la carte de' : 'ajouter la carte à'} ta collection
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                isOwned ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {isOwned ? 'OUI' : 'NON'}
            </span>
          </div>

          {/* Détails d'acquisition (affichés uniquement si la carte est possédée) */}
          {isOwned && (
            <div className="space-y-4 pt-1 animate-in fade-in duration-200">
              {/* Prix d'achat & Date d'achat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5">
                    <Euro className="w-3.5 h-3.5 text-amber-400" />
                    Prix d&apos;achat (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    placeholder="Ex: 24.50"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                  {previewDiff !== null && (
                    <p className="text-[11px] mt-1 text-slate-400">
                      Plus/Moins-value :{' '}
                      <strong className={previewDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {previewDiff >= 0 ? `+${previewDiff.toFixed(2)} €` : `${previewDiff.toFixed(2)} €`}
                      </strong>
                    </p>
                  )}
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    Date d&apos;achat
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* État précis de mon exemplaire */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-2">
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  État précis de mon exemplaire
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {CONDITIONS.map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setCondition(cond)}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all ${
                        condition === cond
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {cond}
                    </button>
                  ))}
                </div>
              </div>

              {/* Provenance / Notes */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                  Provenance / Notes d&apos;acquisition
                </label>
                <input
                  type="text"
                  value={sourceNotes}
                  onChange={(e) => setSourceNotes(e.target.value)}
                  placeholder="Ex: eBay, Vinted, Cardmarket, brocante, acheté via un lot..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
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
                      className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
                    >
                      + {src}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Boutons d'action */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            {card.collection?.is_owned ? (
              <button
                type="button"
                onClick={() => setIsOwned(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="w-4 h-4" />
                Marquer comme manquante
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors flex items-center gap-1.5 disabled:opacity-50"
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