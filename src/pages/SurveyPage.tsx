import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Car, Check } from 'lucide-react';
import { useAuth } from '../lib/auth';
import {
  BUSINESS_DEFAULTS,
  BusinessAnswers,
  Diet,
  EEIO,
  PERSONAL_DEFAULTS,
  PersonalAnswers,
  Recycling,
  SpendKey,
  businessFootprint,
  fmtTonnes,
  personalFootprint,
} from '../lib/emissions';
import { errMsg, supabase } from '../lib/supabase';

type VehicleTuple = [string, string, number, number, string]; // [make, model, year, gPerKm, fuel]

const PERSONAL_STEPS = [
  'Home & Energy',
  'Getting Around',
  'Flights',
  'Food, Shopping & Waste',
] as const;

const BUSINESS_STEPS = [
  'Operations & Buildings',
  'Fleet, Commuting & Travel',
  'Annual Spend',
] as const;

export function SurveyPage() {
  const { profile, footprint, refresh } = useAuth();
  const navigate = useNavigate();
  const isBusiness = profile?.account_type === 'business';
  const steps = isBusiness ? BUSINESS_STEPS : PERSONAL_STEPS;

  const [step, setStep] = useState(0);
  const [personal, setPersonal] = useState<PersonalAnswers>(() =>
    footprint?.subject === 'personal' && footprint.answers
      ? { ...PERSONAL_DEFAULTS, ...(footprint.answers as Partial<PersonalAnswers>) }
      : PERSONAL_DEFAULTS,
  );
  const [business, setBusiness] = useState<BusinessAnswers>(() =>
    footprint?.subject === 'business' && footprint.answers
      ? {
          ...BUSINESS_DEFAULTS,
          ...(footprint.answers as Partial<BusinessAnswers>),
          spend: {
            ...BUSINESS_DEFAULTS.spend,
            ...((footprint.answers as Partial<BusinessAnswers>).spend ?? {}),
          },
        }
      : BUSINESS_DEFAULTS,
  );

  const [vehicles, setVehicles] = useState<VehicleTuple[]>([]);
  const [carQuery, setCarQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setStep(0);
  }, [isBusiness]);

  useEffect(() => {
    if (!isBusiness || !profile?.business_id || footprint) return;
    supabase
      .rpc('business_overview', { p_business: profile.business_id })
      .then(({ data }) => {
        const emp = (data as { employee_count?: number } | null)?.employee_count;
        if (typeof emp === 'number' && emp >= 1) {
          setBusiness((prev) => ({ ...prev, employees: emp }));
        }
      });
  }, [isBusiness, profile?.business_id, footprint]);

  useEffect(() => {
    if (isBusiness) return;
    fetch('/data/vehicles.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (Array.isArray(d)) setVehicles(d as VehicleTuple[]);
      })
      .catch(() => undefined);
  }, [isBusiness]);

  const matchingCars = useMemo(() => {
    const q = carQuery.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const tokens = q.split(/\s+/);
    const out: VehicleTuple[] = [];
    for (const v of vehicles) {
      const hay = `${v[2]} ${v[0]} ${v[1]}`.toLowerCase();
      if (tokens.every((t) => hay.includes(t))) {
        out.push(v);
        if (out.length >= 12) break;
      }
    }
    return out;
  }, [carQuery, vehicles]);

  const preview = useMemo(
    () => (isBusiness ? businessFootprint(business) : personalFootprint(personal)),
    [isBusiness, business, personal],
  );

  const isLastStep = step === steps.length - 1;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!isLastStep) {
      setStep((s) => Math.min(steps.length - 1, s + 1));
      return;
    }

    setError('');
    setBusy(true);
    try {
      const answers = isBusiness ? business : personal;
      const { error: err } = await supabase.rpc('save_footprint', {
        p_subject: preview.subject,
        p_answers: answers,
        p_total: preview.totalKg,
        p_headline: preview.headlineKg,
        p_breakdown: preview.breakdown,
      });
      if (err) throw err;
      await refresh();
      navigate('/', { replace: true });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="stack" style={{ gap: 4 }}>
        <h1 style={{ fontSize: 22 }}>
          {footprint ? 'Update your footprint survey' : 'Quick environmental survey'}
        </h1>
        <p className="muted">
          {isBusiness
            ? 'Estimate your company’s annual emissions using EPA & Cornerstone EEIO factors.'
            : 'Answer a few quick questions about your personal habits to calculate your annual carbon footprint. You can update this anytime.'}
        </p>
      </div>

      <div className="card-muted row">
        <div>
          <div className="muted" style={{ fontSize: 12 }}>
            {isBusiness ? `Estimated per employee (${business.employees} staff)` : 'Your estimated annual footprint'}
          </div>
          <div className="serif tabular" style={{ fontSize: 22 }}>
            {fmtTonnes(preview.headlineKg, 2)} t CO₂e / yr
          </div>
        </div>
        <span className="pill pill-green">Live preview</span>
      </div>

      <div className="stack" style={{ gap: 6 }}>
        <div className="row" style={{ fontSize: 13 }}>
          <strong>{steps[step]}</strong>
          <span className="muted tabular">
            Page {step + 1} of {steps.length}
          </span>
        </div>
        <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-muted)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${Math.round(((step + 1) / steps.length) * 100)}%`,
              background: 'var(--green-700)',
              borderRadius: 999,
              transition: 'width 0.2s ease',
            }}
          />
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <form onSubmit={handleSave} className="stack" style={{ gap: 14 }}>
        {!isBusiness ? (
          <>
            {step === 0 && (
              <div className="card stack">
                <strong>Your Energy Use</strong>
                <div className="field">
                  <label>Your electricity use (kWh / month)</label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    value={personal.electricityKwhMonth}
                    onChange={(e) => setPersonal({ ...personal, electricityKwhMonth: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
                <div className="field">
                  <label>Renewable electricity (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="input"
                    value={personal.renewablePct}
                    onChange={(e) => setPersonal({ ...personal, renewablePct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                  />
                </div>
                <div className="field">
                  <label>Your natural gas use (therms / month)</label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    value={personal.gasThermsMonth}
                    onChange={(e) => setPersonal({ ...personal, gasThermsMonth: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="card stack">
                <strong>Getting Around</strong>
                <div className="field">
                  <label>Primary vehicle</label>
                  <div className="segmented">
                    {(['none', 'ice', 'ev'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={personal.car === t ? 'active' : ''}
                        onClick={() => setPersonal({ ...personal, car: t })}
                      >
                        {t === 'none' ? 'No car' : t === 'ice' ? 'Gas / Hybrid' : 'Electric'}
                      </button>
                    ))}
                  </div>
                </div>

                {personal.car === 'ice' && (
                  <div className="card-muted stack" style={{ gap: 8 }}>
                    <div className="row" style={{ justifyContent: 'flex-start', gap: 6 }}>
                      <Car size={15} />
                      <span style={{ fontSize: 13, fontWeight: 500 }}>Look up your exact vehicle (optional)</span>
                    </div>
                    {personal.carMake && (
                      <div className="row" style={{ fontSize: 13 }}>
                        <span className="pill pill-green">
                          <Check size={12} /> {personal.carYear} {personal.carMake} {personal.carModel} ({personal.carGPerKm} g/km)
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            setPersonal({
                              ...personal,
                              carMake: undefined,
                              carModel: undefined,
                              carYear: undefined,
                              carGPerKm: undefined,
                            })
                          }
                        >
                          Clear
                        </button>
                      </div>
                    )}
                    <input
                      className="input"
                      placeholder="Search make, model, or year (e.g. 2022 Toyota Corolla)"
                      value={carQuery}
                      onChange={(e) => setCarQuery(e.target.value)}
                    />
                    {matchingCars.length > 0 && (
                      <div className="stack" style={{ gap: 4, maxHeight: 180, overflowY: 'auto' }}>
                        {matchingCars.map((v, i) => (
                          <button
                            key={`${v[0]}-${v[1]}-${v[2]}-${i}`}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ justifyContent: 'space-between' }}
                            onClick={() => {
                              setPersonal({
                                ...personal,
                                carMake: v[0],
                                carModel: v[1],
                                carYear: v[2],
                                carGPerKm: v[3],
                              });
                              setCarQuery('');
                            }}
                          >
                            <span>{v[2]} {v[0]} {v[1]}</span>
                            <span className="muted tabular">{v[3]} g/km</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {personal.car !== 'none' && (
                  <div className="field">
                    <label>Miles you drive per week</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={personal.milesPerWeek}
                      onChange={(e) => setPersonal({ ...personal, milesPerWeek: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                )}

                <div className="field">
                  <label>Public transit miles per week</label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    value={personal.transitMilesPerWeek}
                    onChange={(e) => setPersonal({ ...personal, transitMilesPerWeek: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="card stack">
                <strong>Your Flights (one-way trips / year)</strong>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  <div className="field">
                    <label>Short</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={personal.flightsShort}
                      onChange={(e) => setPersonal({ ...personal, flightsShort: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="field">
                    <label>Medium</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={personal.flightsMedium}
                      onChange={(e) => setPersonal({ ...personal, flightsMedium: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="field">
                    <label>Long</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={personal.flightsLong}
                      onChange={(e) => setPersonal({ ...personal, flightsLong: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="card stack">
                <strong>Food, Shopping &amp; Waste</strong>
                <div className="field">
                  <label>Your diet</label>
                  <select
                    className="select"
                    value={personal.diet}
                    onChange={(e) => setPersonal({ ...personal, diet: e.target.value as Diet })}
                  >
                    <option value="vegan">Vegan</option>
                    <option value="vegetarian">Vegetarian</option>
                    <option value="pescatarian">Pescatarian</option>
                    <option value="low_meat">Low meat</option>
                    <option value="average">Average omnivore</option>
                    <option value="heavy">Heavy meat</option>
                  </select>
                </div>
                <div className="field">
                  <label>Your monthly shopping &amp; goods ($ USD)</label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    value={personal.goodsSpendMonth}
                    onChange={(e) => setPersonal({ ...personal, goodsSpendMonth: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
                <div className="field">
                  <label>How often do you recycle &amp; compost?</label>
                  <select
                    className="select"
                    value={personal.recycling}
                    onChange={(e) => setPersonal({ ...personal, recycling: e.target.value as Recycling })}
                  >
                    <option value="always">Always</option>
                    <option value="sometimes">Sometimes</option>
                    <option value="rarely">Rarely</option>
                  </select>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {step === 0 && (
              <div className="card stack">
                <strong>Operations &amp; Buildings</strong>
                <div className="field">
                  <label>Employees</label>
                  <input
                    type="number"
                    min={1}
                    className="input"
                    value={business.employees}
                    onChange={(e) => setBusiness({ ...business, employees: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
                <div className="field">
                  <label>Electricity (kWh / month)</label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    value={business.electricityKwhMonth}
                    onChange={(e) => setBusiness({ ...business, electricityKwhMonth: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
                <div className="field">
                  <label>Renewable electricity (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="input"
                    value={business.renewablePct}
                    onChange={(e) => setBusiness({ ...business, renewablePct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                  />
                </div>
                <div className="field">
                  <label>Natural gas (therms / month)</label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    value={business.gasThermsMonth}
                    onChange={(e) => setBusiness({ ...business, gasThermsMonth: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="card stack">
                <strong>Fleet, Commuting &amp; Business Travel</strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div className="field">
                    <label>Fleet gasoline (gal/mo)</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={business.fleetGasolineGalMonth}
                      onChange={(e) => setBusiness({ ...business, fleetGasolineGalMonth: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="field">
                    <label>Fleet diesel (gal/mo)</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={business.fleetDieselGalMonth}
                      onChange={(e) => setBusiness({ ...business, fleetDieselGalMonth: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div className="field">
                    <label>Avg commute (mi one-way)</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={business.commuteMilesOneWay}
                      onChange={(e) => setBusiness({ ...business, commuteMilesOneWay: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="field">
                    <label>Staff driving (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      className="input"
                      value={business.commuteDrivePct}
                      onChange={(e) => setBusiness({ ...business, commuteDrivePct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  <div className="field">
                    <label>Short flights/yr</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={business.flightsShort}
                      onChange={(e) => setBusiness({ ...business, flightsShort: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="field">
                    <label>Med flights/yr</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={business.flightsMedium}
                      onChange={(e) => setBusiness({ ...business, flightsMedium: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="field">
                    <label>Long flights/yr</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={business.flightsLong}
                      onChange={(e) => setBusiness({ ...business, flightsLong: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="card stack">
                <strong>Annual Spend (Cornerstone EEIO, USD/year)</strong>
                {(Object.keys(EEIO) as SpendKey[]).map((k) => (
                  <div className="field" key={k}>
                    <label>{EEIO[k].label}</label>
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={business.spend[k] ?? 0}
                      onChange={(e) =>
                        setBusiness({
                          ...business,
                          spend: { ...business.spend, [k]: Math.max(0, Number(e.target.value) || 0) },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div className="row" style={{ gap: 10 }}>
          {step > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ flex: 1 }}
              disabled={busy}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft size={15} />
              Back
            </button>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={busy}
          >
            {isLastStep ? (
              busy ? 'Saving footprint...' : 'Save & view my footprint'
            ) : (
              <>
                Next
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
