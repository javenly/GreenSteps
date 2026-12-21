import { BusinessAnswers, EEIO, F, PersonalAnswers, SpendKey, carKgPerMile, Footprint } from './emissions';

export interface Recommendation {
  id: string;
  title: string;
  body: string;
  savingKg: number; // estimated kg CO2e per year
  effort: 'Easy' | 'Moderate' | 'Big move';
  topic: string;
}

const r0 = (n: number) => Math.round(n);

export function personalRecommendations(a: PersonalAnswers, fp: Footprint): Recommendation[] {
  const out: Recommendation[] = [];
  const carKg = a.car === 'none' ? 0 : a.milesPerWeek * 52 * carKgPerMile(a);
  const elecKg = a.electricityKwhMonth * 12 * F.gridKwh * (1 - a.renewablePct / 100);
  const gasKg = a.gasThermsMonth * 12 * F.gasTherm;

  if (a.car === 'ice' && carKg > 0) {
    const ev = a.milesPerWeek * 52 * F.evKwhPerMile * F.gridKwh;
    if (carKg - ev > 300) out.push({ id: 'ev', topic: 'Getting around', effort: 'Big move', savingKg: r0(carKg - ev),
      title: 'Make your next car electric', body: `Your ${a.carMake ? `${a.carYear} ${a.carMake} ${a.carModel}` : 'car'} emits about ${r0(carKg)} kg a year at the tailpipe. An EV on today's average grid would cut that to roughly ${r0(ev)} kg, and it gets cleaner as the grid does.` });
    out.push({ id: 'drive-less', topic: 'Getting around', effort: 'Moderate', savingKg: r0(carKg * 0.2),
      title: 'Swap one in five drives', body: 'Walking, cycling, carpooling or taking transit for 20% of your miles is the quickest transport cut that costs nothing.' });
  }
  if (a.milesPerWeek > 0 && a.car === 'ice') out.push({ id: 'tyres', topic: 'Getting around', effort: 'Easy', savingKg: r0(carKg * 0.03),
    title: 'Keep tyres inflated and stop idling', body: 'Correct pressure and switching the engine off when parked saves around 3% of your fuel.' });

  const flights = a.flightsShort + a.flightsMedium + a.flightsLong;
  if (flights > 0) {
    const one = a.flightsLong > 0 ? F.flightMiles.long * F.flight.long : a.flightsMedium > 0 ? F.flightMiles.medium * F.flight.medium : F.flightMiles.short * F.flight.short;
    out.push({ id: 'fly-less', topic: 'Flights', effort: 'Moderate', savingKg: r0(one * 2),
      title: 'Replace one trip with a train or a call', body: 'Each one-way flight you swap for rail, a video call, or a closer destination removes more than almost anything else you can do.' });
  }

  if (a.diet === 'heavy' || a.diet === 'average') {
    const saving = F.dietYear[a.diet] - F.dietYear.low_meat;
    out.push({ id: 'diet', topic: 'Food', effort: 'Moderate', savingKg: r0(saving),
      title: a.diet === 'heavy' ? 'Cut beef and lamb first' : 'Go meat-free a few days a week',
      body: 'Beef and lamb carry by far the highest footprint per meal. Even halving red meat moves you a diet tier down.' });
  }
  if (a.diet !== 'vegan' && a.diet !== 'vegetarian') out.push({ id: 'waste-food', topic: 'Food', effort: 'Easy', savingKg: 120,
    title: 'Plan meals around what you already have', body: 'Households waste a fifth of the food they buy. Planning around leftovers is a saving at the till and the bin.' });

  if (a.renewablePct < 100 && elecKg > 100) out.push({ id: 'renewable', topic: 'Home energy', effort: 'Easy', savingKg: r0(elecKg),
    title: 'Switch to a renewable electricity plan', body: 'Most utilities offer a green tariff or community solar. It is a five-minute call that clears your electricity emissions.' });
  if (a.electricityKwhMonth > 0) out.push({ id: 'led', topic: 'Home energy', effort: 'Easy', savingKg: r0(elecKg * 0.08),
    title: 'LEDs, power strips and cold washes', body: 'Efficient bulbs, switching off standby loads and washing cold typically cut household electricity by about 8%.' });
  if (a.gasThermsMonth > 0) {
    out.push({ id: 'thermostat', topic: 'Home energy', effort: 'Easy', savingKg: r0(gasKg * 0.1),
      title: 'Turn the heating down two degrees', body: 'A smart or programmable thermostat and a lower setpoint save about 10% of heating fuel.' });
    out.push({ id: 'heat-pump', topic: 'Home energy', effort: 'Big move', savingKg: r0(gasKg * 0.6),
      title: 'Plan a heat pump and better insulation', body: 'Heat pumps deliver 3 units of heat per unit of electricity. Insulate first, then replace the boiler at its end of life.' });
  }
  if (a.goodsSpendMonth > 150) out.push({ id: 'second-hand', topic: 'Goods & waste', effort: 'Easy', savingKg: r0(a.goodsSpendMonth * 12 * F.goodsPerUsd * 0.3),
    title: 'Buy second-hand and repair first', body: 'Spend-based factors show new goods add up quickly. Shifting a third of purchases to second-hand or repaired items cuts that line directly.' });
  if (a.recycling !== 'always') out.push({ id: 'recycle', topic: 'Goods & waste', effort: 'Easy', savingKg: F.wasteYear[a.recycling] - F.wasteYear.always,
    title: 'Sort recycling every time', body: 'Consistent sorting and composting keeps material out of landfill where it creates methane.' });

  // Additional evergreen actions so more recommendations fill in as you check them off
  out.push(
    { id: 'air-dry', topic: 'Home energy', effort: 'Easy', savingKg: 140,
      title: 'Air-dry laundry on a rack or line', body: 'Clothes dryers are one of the highest-wattage appliances. Hanging most loads cuts dryer energy dramatically.' },
    { id: 'water-heater', topic: 'Home energy', effort: 'Easy', savingKg: 120,
      title: 'Set your water heater to 120°F (49°C)', body: 'Most water heaters ship set higher than needed. Lowering the setpoint saves standby energy every day.' },
    { id: 'phantom-load', topic: 'Home energy', effort: 'Easy', savingKg: 95,
      title: 'Unplug idle chargers and media gear', body: 'Smart power strips on TVs, consoles, and desk setups eliminate always-on vampire draw.' },
    { id: 'compost', topic: 'Food', effort: 'Easy', savingKg: 110,
      title: 'Compost food scraps instead of landfilling', body: 'Food waste in landfills generates methane. Home composting or municipal green bins keep organics out.' },
    { id: 'local-seasonal', topic: 'Food', effort: 'Easy', savingKg: 85,
      title: 'Choose seasonal, local produce', body: 'In-season produce avoids energy-intensive heated greenhouses and air-freighted out-of-season fruit.' },
    { id: 'reusable-kit', topic: 'Goods & waste', effort: 'Easy', savingKg: 65,
      title: 'Carry a reusable bottle, cup, and tote', body: 'Keeping a reusable kit in your bag eliminates hundreds of single-use cups, bottles, and bags a year.' },
    { id: 'repair-clothes', topic: 'Goods & waste', effort: 'Easy', savingKg: 90,
      title: 'Repair, mend, or swap clothing', body: 'Extending the life of clothes by just nine months reduces their carbon, water, and waste footprint by 20–30%.' },
    { id: 'carpool-errands', topic: 'Getting around', effort: 'Easy', savingKg: 130,
      title: 'Batch errands into one trip', body: 'Combining short cold-start drives into a single loop saves fuel and cuts engine wear.' },
    { id: 'digital-cleanup', topic: 'Goods & waste', effort: 'Easy', savingKg: 25,
      title: 'Clean up unused cloud storage and subscriptions', body: 'Deleting old backups and unsubscribing from unwanted emails reduces data-center energy use.' },
  );

  return rank(out.filter((x) => x.savingKg > 0), fp);
}

export function businessRecommendations(a: BusinessAnswers, fp: Footprint): Recommendation[] {
  const out: Recommendation[] = [];
  const elecKg = a.electricityKwhMonth * 12 * F.gridKwh * (1 - a.renewablePct / 100);
  const gasKg = a.gasThermsMonth * 12 * F.gasTherm;
  const fleetKg = a.fleetGasolineGalMonth * 12 * F.gasolineGal + a.fleetDieselGalMonth * 12 * F.dieselGal;
  const commuteKg = fp.breakdown.commute ?? 0;

  if (a.renewablePct < 100 && elecKg > 0) out.push({ id: 'b-renew', topic: 'Building energy', effort: 'Easy', savingKg: r0(elecKg),
    title: 'Buy renewable electricity', body: 'A green tariff, community solar subscription, or renewable energy certificates covers your Scope 2 emissions without any works.' });
  if (gasKg > 0) {
    out.push({ id: 'b-hvac', topic: 'Building energy', effort: 'Easy', savingKg: r0(gasKg * 0.12),
      title: 'Set back heating outside working hours', body: 'Scheduling setbacks and fixing leaky doors and windows saves about 12% of heating gas.' });
    out.push({ id: 'b-hp', topic: 'Building energy', effort: 'Big move', savingKg: r0(gasKg * 0.6),
      title: 'Replace gas heating with heat pumps', body: 'Electrifying space heating removes most of your on-site gas emissions and gets cleaner as the grid decarbonises.' });
  }
  if (elecKg > 0) out.push({ id: 'b-led', topic: 'Building energy', effort: 'Moderate', savingKg: r0(elecKg * 0.15),
    title: 'LED lighting, occupancy sensors, and auto shutdown', body: 'Lighting and plug loads are typically 15% of office electricity and largely controllable.' });
  if (fleetKg > 0) out.push({ id: 'b-fleet', topic: 'Company vehicles', effort: 'Big move', savingKg: r0(fleetKg * 0.6),
    title: 'Electrify the fleet as vehicles come up for renewal', body: 'Route planning is the quick win; EVs on a typical grid cut per-mile emissions by roughly 60%.' });
  if (commuteKg > 0) {
    out.push({ id: 'b-remote', topic: 'Employee commuting', effort: 'Moderate', savingKg: r0(commuteKg * 0.2),
      title: 'Offer a remote or hybrid day each week', body: 'One fewer commuting day per week is a 20% cut in commuting emissions for a five-day week.' });
    out.push({ id: 'b-bike', topic: 'Employee commuting', effort: 'Easy', savingKg: r0(commuteKg * 0.08),
      title: 'Bike storage, transit passes and carpool matching', body: 'Remove friction for non-car commuting and a measurable share of staff will switch.' });
  }
  const flights = a.flightsShort + a.flightsMedium + a.flightsLong;
  if (flights > 0) {
    const kg = a.flightsLong * F.flightMiles.long * F.flight.long + a.flightsMedium * F.flightMiles.medium * F.flight.medium + a.flightsShort * F.flightMiles.short * F.flight.short;
    out.push({ id: 'b-virtual', topic: 'Business travel', effort: 'Easy', savingKg: r0(kg * 0.3),
      title: 'Default to video unless it needs a room', body: 'Cutting a third of flights by approval policy rarely harms outcomes. Keep long-haul for what counts.' });
  }
  // Largest spend-based lines from Cornerstone EEIO
  const lines = (Object.keys(EEIO) as SpendKey[]).map((k) => ({ k, kg: (a.spend[k] || 0) * EEIO[k].factor })).sort((x, y) => y.kg - x.kg);
  const top = lines[0];
  if (top && top.kg > 0) out.push({ id: `b-top-${top.k}`, topic: 'Purchasing', effort: 'Moderate', savingKg: r0(top.kg * 0.25),
    title: `Target your biggest purchase: ${EEIO[top.k].label.toLowerCase()}`,
    body: `${EEIO[top.k].label} is your largest spend-based line at about ${r0(top.kg)} kg CO₂e (${EEIO[top.k].factor} kg per USD, Cornerstone EEIO). Ask suppliers for recycled content or product-level emissions and consolidate orders.` });
  if ((a.spend.paper || 0) > 0) out.push({ id: 'b-paper', topic: 'Purchasing', effort: 'Easy', savingKg: r0(a.spend.paper * EEIO.paper.factor * 0.5),
    title: 'Go paperless by default', body: 'Paper has one of the highest factors per dollar of any office purchase. Default to digital signing and double-sided recycled stock.' });
  if ((a.spend.catering || 0) > 0) out.push({ id: 'b-catering', topic: 'Purchasing', effort: 'Easy', savingKg: r0(a.spend.catering * EEIO.catering.factor * 0.3),
    title: 'Make plant-based the default for team catering', body: 'Offer meat as the opt-in rather than the standard for meetings and events.' });
  if ((a.spend.cloud || 0) > 0) out.push({ id: 'b-cloud', topic: 'Purchasing', effort: 'Moderate', savingKg: r0(a.spend.cloud * EEIO.cloud.factor * 0.2),
    title: 'Right-size cloud workloads', body: 'Shut down idle instances, schedule non-production environments, and choose regions with cleaner grids.' });

  // Additional evergreen business actions
  out.push(
    { id: 'b-power', topic: 'Building energy', effort: 'Easy', savingKg: 240,
      title: 'Enable auto-sleep on monitors and workstations', body: 'Enforcing 10-minute sleep timers across office computers cuts overnight and weekend plug load.' },
    { id: 'b-refurb', topic: 'Purchasing', effort: 'Moderate', savingKg: 320,
      title: 'Extend hardware lifecycles and buy refurbished', body: 'Keeping laptops and monitors an extra year—or buying certified refurbished—cuts embodied manufacturing emissions.' },
    { id: 'b-compost', topic: 'Purchasing', effort: 'Easy', savingKg: 180,
      title: 'Switch breakrooms to reusables and composting', body: 'Replacing single-use cups and cutlery with washable dishware and compost bins cuts waste emissions.' },
    { id: 'b-transit', topic: 'Employee commuting', effort: 'Moderate', savingKg: 290,
      title: 'Subsidize transit passes and e-bike stipends', body: 'Pre-tax or subsidized transit benefits make low-carbon commuting the easiest default for staff.' },
  );

  return rank(out.filter((x) => x.savingKg > 0), fp);
}

function rank(list: Recommendation[], _fp: Footprint) {
  return list.sort((a, b) => b.savingKg - a.savingKg);
}
