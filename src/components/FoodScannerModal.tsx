import { FormEvent, useEffect, useState } from 'react';
import { HeartPulse, Leaf, ScanBarcode, Search, X } from 'lucide-react';
import { FoodLookupResult, lookupFoodByBarcode } from '../lib/openFoodFacts';

interface Props {
  open: boolean;
  onClose: () => void;
}

const GRADE_STYLE: Record<string, { bg: string; color: string; border: string }> = {
  a: { bg: '#dcfce7', color: '#166534', border: '#86efac' },
  b: { bg: '#ecfccb', color: '#3f6212', border: '#bef264' },
  c: { bg: '#fef9c3', color: '#854d0e', border: '#fde047' },
  d: { bg: '#ffedd5', color: '#9a3412', border: '#fdba74' },
  e: { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' },
};

const NOVA_LABELS: Record<number, string> = {
  1: 'Unprocessed or minimally processed',
  2: 'Processed culinary ingredients',
  3: 'Processed foods',
  4: 'Ultra-processed food',
};

function GradeBadge({ label, grade }: { label: string; grade?: string }) {
  const g = grade && ['a', 'b', 'c', 'd', 'e'].includes(grade) ? grade : null;
  const st = g ? GRADE_STYLE[g] : { bg: 'var(--surface-muted)', color: 'var(--ink-muted)', border: 'var(--border)' };

  return (
    <span
      className="pill"
      style={{
        background: st.bg,
        color: st.color,
        borderColor: st.border,
        fontWeight: 700,
      }}
    >
      {label}: {g ? g.toUpperCase() : 'N/A'}
    </span>
  );
}

export function FoodScannerModal({ open, onClose }: Props) {
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<FoodLookupResult | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!barcode.trim()) return;
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await lookupFoodByBarcode(barcode);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach Open Food Facts.');
    } finally {
      setLoading(false);
    }
  }

  const product = result?.found ? result.product : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Food Eco & Health Lookup"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(22, 34, 27, 0.48)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="card stack"
        style={{
          width: '100%',
          maxWidth: 460,
          maxHeight: '88dvh',
          overflowY: 'auto',
          gap: 14,
          boxShadow: '0 18px 40px rgba(0,0,0,0.22)',
        }}
      >
        <div className="row">
          <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <ScanBarcode size={18} color="var(--green-800)" />
            <h2 style={{ fontSize: 18 }}>Food Eco Lookup</h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close food lookup"
          >
            <X size={18} />
          </button>
        </div>

        <p className="muted" style={{ fontSize: 13 }}>
          Enter a food barcode number to check its eco-friendliness and health info via Open Food Facts. This does not change your carbon footprint.
        </p>

        <form onSubmit={handleSubmit} className="row" style={{ gap: 8 }}>
          <input
            className="input"
            inputMode="numeric"
            placeholder="Enter barcode number (e.g. 3017620422003)"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            autoFocus
          />
          <button type="submit" className="btn btn-primary" disabled={loading || !barcode.trim()}>
            <Search size={15} />
            Check
          </button>
        </form>

        {loading && (
          <div className="card-muted" style={{ textAlign: 'center', fontSize: 13 }}>
            Looking up product in Open Food Facts...
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        {result && !result.found && (
          <div className="card-muted stack" style={{ gap: 4 }}>
            <strong>Not in our database of known foods</strong>
            <span className="muted" style={{ fontSize: 12 }}>
              Barcode <code>{barcode.trim()}</code> was not found in Open Food Facts.
            </span>
          </div>
        )}

        {product && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="card-muted row" style={{ alignItems: 'center', gap: 12 }}>
              {product.imageUrl && (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  style={{ width: 52, height: 52, objectFit: 'contain', borderRadius: 8, background: '#fff' }}
                />
              )}
              <div className="stack" style={{ gap: 2, flex: 1 }}>
                <strong style={{ fontSize: 15 }}>{product.name}</strong>
                {(product.brands || product.quantity) && (
                  <span className="muted" style={{ fontSize: 12 }}>
                    {[product.brands, product.quantity].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>
            </div>

            {/* Eco-Information (primary) */}
            <div className="card stack" style={{ gap: 8, borderColor: '#c3e0ce', background: 'var(--green-50)' }}>
              <div className="row">
                <strong style={{ fontSize: 14, color: 'var(--green-900)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Leaf size={15} /> Eco-Information
                </strong>
                <GradeBadge label="Eco-Score" grade={product.ecoscoreGrade} />
              </div>

              {product.ecoscoreScore !== undefined && (
                <div style={{ fontSize: 13, color: 'var(--green-900)' }}>
                  Eco-Score: <strong className="tabular">{product.ecoscoreScore} / 100</strong>
                </div>
              )}

              {product.co2Per100g !== undefined && (
                <div style={{ fontSize: 13, color: 'var(--green-900)' }}>
                  Est. food impact: <strong className="tabular">{product.co2Per100g} kg CO₂e</strong> per 100g
                </div>
              )}

              {product.packaging.length > 0 && (
                <div style={{ fontSize: 12, color: 'var(--green-900)' }}>
                  <strong>Packaging:</strong> {product.packaging.join(', ')}
                </div>
              )}

              {product.origins.length > 0 && (
                <div style={{ fontSize: 12, color: 'var(--green-900)' }}>
                  <strong>Origins:</strong> {product.origins.join(', ')}
                </div>
              )}

              {product.labels.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {product.labels.map((l) => (
                    <span key={l} className="pill pill-green" style={{ fontSize: 11 }}>{l}</span>
                  ))}
                </div>
              )}

              {product.ecoTags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {product.ecoTags.map((t) => (
                    <span key={t} className="pill" style={{ fontSize: 11 }}>{t}</span>
                  ))}
                </div>
              )}
            </div>

            {/* Health Information */}
            <div className="card stack" style={{ gap: 8 }}>
              <div className="row">
                <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HeartPulse size={15} color="var(--green-800)" /> Health Information
                </strong>
                <GradeBadge label="Nutri-Score" grade={product.nutriscoreGrade} />
              </div>

              {product.novaGroup !== undefined && (
                <div className="muted" style={{ fontSize: 12 }}>
                  NOVA Group {product.novaGroup}: {NOVA_LABELS[product.novaGroup] ?? 'Processing level'}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {product.nutriments.kcal !== undefined && (
                  <div className="card-muted" style={{ padding: 8 }}>
                    <div className="muted" style={{ fontSize: 11 }}>Energy</div>
                    <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{Math.round(product.nutriments.kcal)} kcal</div>
                  </div>
                )}
                {product.nutriments.sugars !== undefined && (
                  <div className="card-muted" style={{ padding: 8 }}>
                    <div className="muted" style={{ fontSize: 11 }}>Sugars</div>
                    <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{product.nutriments.sugars}g</div>
                  </div>
                )}
                {product.nutriments.salt !== undefined && (
                  <div className="card-muted" style={{ padding: 8 }}>
                    <div className="muted" style={{ fontSize: 11 }}>Salt</div>
                    <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{product.nutriments.salt}g</div>
                  </div>
                )}
                {product.nutriments.fat !== undefined && (
                  <div className="card-muted" style={{ padding: 8 }}>
                    <div className="muted" style={{ fontSize: 11 }}>Fat</div>
                    <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{product.nutriments.fat}g</div>
                  </div>
                )}
                {product.nutriments.fiber !== undefined && (
                  <div className="card-muted" style={{ padding: 8 }}>
                    <div className="muted" style={{ fontSize: 11 }}>Fiber</div>
                    <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{product.nutriments.fiber}g</div>
                  </div>
                )}
                {product.nutriments.protein !== undefined && (
                  <div className="card-muted" style={{ padding: 8 }}>
                    <div className="muted" style={{ fontSize: 11 }}>Protein</div>
                    <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{product.nutriments.protein}g</div>
                  </div>
                )}
              </div>
              <span className="muted" style={{ fontSize: 11 }}>Per 100g / 100ml</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
