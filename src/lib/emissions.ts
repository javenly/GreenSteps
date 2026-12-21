/**
 * Emissions model.
 *
 * Factor sources (all kg CO2e):
 *  - EPA GHG Emission Factors Hub 2025: natural gas 53.06 kg/mmBtu, motor gasoline 8.78 kg/gal, diesel 10.21 kg/gal,
 *    passenger car 0.297 kg/vehicle-mile, transit rail 0.093 kg/passenger-mile, air travel by haul length
 *    (CO2 + CH4×28 + N2O×265 using the Hub's AR5 GWPs), US average grid electricity (eGRID).
 *  - Cornerstone EEIO v1-2026 (USA, purchaser prices): spend-based factors, kg CO2e per USD.
 *  - Natural Resources Canada fuel consumption ratings 2015–2024: tailpipe g CO2/km per vehicle (public/data/vehicles.json).
 *  - Diet: Scarborough et al. 2014, Climatic Change (kg CO2e per day by diet group).
 */

export const PARIS_TARGET_KG = 1500; // 1.5 t CO2e / person / year

export const F = {
  gridKwh: 0.373,
  gasTherm: 5.306,
  gasolineGal: 8.78,
  dieselGal: 10.21,
  carMile: 0.297,
  evKwhPerMile: 0.3,
  transitMile: 0.093,
  km2mi: 1 / 1.609344,
  mi2km: 1.609344,
  flight: {
    short: 0.207 + (0.0064 * 28 + 0.0066 * 265) / 1000, // kg per passenger-mile
    medium: 0.129 + (0.0006 * 28 + 0.0041 * 265) / 1000,
    long: 0.163 + (0.0006 * 28 + 0.0052 * 265) / 1000,
  },
  flightMiles: { short: 200, medium: 1000, long: 3500 },
  dietYear: { vegan: 1055, vegetarian: 1390, pescatarian: 1430, low_meat: 1700, average: 2055, heavy: 2625 },
  wasteYear: { rarely: 450, sometimes: 350, always: 250 },
  goodsPerUsd: 0.1, // blended EEIO: clothing 0.082, other retail 0.085, furniture ~0.19, office supplies 0.196
} as const;

/** Cornerstone EEIO v1-2026, USA, kg CO2e per USD (purchaser price). */
export const EEIO = {
  paper: { label: 'Paper & printing', factor: 0.588, code: '322120' },
  office: { label: 'Office supplies & furniture', factor: 0.196, code: '339940' },
  hardware: { label: 'Computers & IT hardware', factor: 0.0187, code: '334111' },
  software: { label: 'Software subscriptions', factor: 0.0179, code: '511200' },
  cloud: { label: 'Cloud & hosting', factor: 0.0811, code: '518200' },
  telecom: { label: 'Telecom', factor: 0.0705, code: '517110' },
  professional: { label: 'Professional services', factor: 0.0397, code: '541610' },
  marketing: { label: 'Advertising & marketing', factor: 0.0552, code: '541800' },
  shipping: { label: 'Couriers & shipping', factor: 0.165, code: '492000' },
  catering: { label: 'Food & catering', factor: 0.179, code: '722110' },
  lodging: { label: 'Hotels & lodging', factor: 0.138, code: '721000' },
  wasteService: { label: 'Waste collection', factor: 0.216, code: '562111' },
} as const;
export type SpendKey = keyof typeof EEIO;

export type Diet = keyof typeof F.dietYear;
export type Recycling = keyof typeof F.wasteYear;

export interface PersonalAnswers {
  household?: number;
  electricityKwhMonth: number;
  renewablePct: number;
  gasThermsMonth: number;
  car: 'none' | 'ice' | 'ev';
  carMake?: string;
  carModel?: string;
  carYear?: number;
  carGPerKm?: number; // tailpipe, from the ratings dataset
  milesPerWeek: number;
  transitMilesPerWeek: number;
  flightsShort: number;
  flightsMedium: number;
  flightsLong: number;
  diet: Diet;
  goodsSpendMonth: number;
  recycling: Recycling;
}

export interface BusinessAnswers {
  employees: number;
  electricityKwhMonth: number;
  renewablePct: number;
  gasThermsMonth: number;
  fleetGasolineGalMonth: number;
  fleetDieselGalMonth: number;
  commuteMilesOneWay: number;
  commuteDrivePct: number;
  workdaysPerYear: number;
  flightsShort: number;
  flightsMedium: number;
  flightsLong: number;
  spend: Record<SpendKey, number>; // USD per year
}

export interface Footprint {
  subject: 'personal' | 'business';
  totalKg: number;
  headlineKg: number; // per person / per employee
  breakdown: Record<string, number>;
}

export const PERSONAL_DEFAULTS: PersonalAnswers = {
  electricityKwhMonth: 600, renewablePct: 0, gasThermsMonth: 25, car: 'ice', milesPerWeek: 150,
  transitMilesPerWeek: 0, flightsShort: 0, flightsMedium: 2, flightsLong: 0, diet: 'average', goodsSpendMonth: 200, recycling: 'sometimes',
};

export const BUSINESS_DEFAULTS: BusinessAnswers = {
  employees: 10, electricityKwhMonth: 2500, renewablePct: 0, gasThermsMonth: 60, fleetGasolineGalMonth: 0, fleetDieselGalMonth: 0,
  commuteMilesOneWay: 12, commuteDrivePct: 70, workdaysPerYear: 230, flightsShort: 2, flightsMedium: 10, flightsLong: 2,
  spend: { paper: 1500, office: 4000, hardware: 12000, software: 15000, cloud: 9000, telecom: 4000, professional: 20000,
    marketing: 12000, shipping: 3000, catering: 4000, lodging: 3000, wasteService: 1800 },
};

const flightKg = (s: number, m: number, l: number) =>
  s * F.flightMiles.short * F.flight.short + m * F.flightMiles.medium * F.flight.medium + l * F.flightMiles.long * F.flight.long;

export function carKgPerMile(a: Pick<PersonalAnswers, 'car' | 'carGPerKm' | 'renewablePct'>): number {
  if (a.car === 'none') return 0;
  if (a.car === 'ev') return F.evKwhPerMile * F.gridKwh;
  if (a.carGPerKm && a.carGPerKm > 0) return (a.carGPerKm * F.mi2km) / 1000;
  return F.carMile;
}

export function personalFootprint(a: PersonalAnswers): Footprint {
  const elec = a.electricityKwhMonth * 12 * F.gridKwh * (1 - a.renewablePct / 100);
  const gas = a.gasThermsMonth * 12 * F.gasTherm;
  const car = a.car === 'none' ? 0 : a.milesPerWeek * 52 * carKgPerMile(a);
  const transit = a.transitMilesPerWeek * 52 * F.transitMile;
  const flights = flightKg(a.flightsShort, a.flightsMedium, a.flightsLong);
  const food = F.dietYear[a.diet];
  const goods = a.goodsSpendMonth * 12 * F.goodsPerUsd;
  const waste = F.wasteYear[a.recycling];
  const breakdown = { home: elec + gas, transport: car + transit, flights, food, goods: goods + waste };
  const total = Object.values(breakdown).reduce((s, v) => s + v, 0);
  return { subject: 'personal', totalKg: Math.round(total), headlineKg: Math.round(total), breakdown: roundAll(breakdown) };
}

export function businessFootprint(a: BusinessAnswers): Footprint {
  const energy = a.electricityKwhMonth * 12 * F.gridKwh * (1 - a.renewablePct / 100) + a.gasThermsMonth * 12 * F.gasTherm;
  const fleet = a.fleetGasolineGalMonth * 12 * F.gasolineGal + a.fleetDieselGalMonth * 12 * F.dieselGal;
  const commute = a.employees * (a.commuteDrivePct / 100) * a.commuteMilesOneWay * 2 * a.workdaysPerYear * F.carMile;
  const travel = flightKg(a.flightsShort, a.flightsMedium, a.flightsLong) + a.spend.lodging * EEIO.lodging.factor;
  let purchases = 0;
  (Object.keys(EEIO) as SpendKey[]).forEach((k) => { if (k !== 'lodging') purchases += (a.spend[k] || 0) * EEIO[k].factor; });
  const breakdown = { energy, fleet, commute, travel, purchases };
  const total = Object.values(breakdown).reduce((s, v) => s + v, 0);
  return {
    subject: 'business', totalKg: Math.round(total),
    headlineKg: Math.round(total / Math.max(1, a.employees)), breakdown: roundAll(breakdown),
  };
}

function roundAll(o: Record<string, number>) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
}

export const BREAKDOWN_LABELS: Record<string, string> = {
  home: 'Home energy', transport: 'Getting around', flights: 'Flights', food: 'Food', goods: 'Goods & waste',
  energy: 'Building energy', fleet: 'Company vehicles', commute: 'Employee commuting', travel: 'Business travel', purchases: 'Purchased goods & services',
};

export const fmtTonnes = (kg: number, digits = 1) => (kg / 1000).toFixed(digits);
