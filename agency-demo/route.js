// Free routing for the demo.
//  - Places: OpenStreetMap Nominatim (free, max ~1 request/second).
//  - Road distance: OSRM demo server (free, car profile), or OpenRouteService
//    "driving-hgv" (heavy-vehicle profile, closer to how buses actually go) when
//    a free ORS key is saved in Settings.
//  - States on the way: a few points along the route, looked up on Nominatim.
// For production: Mappls (MapmyIndia) or HERE give truck/bus routes *and* toll
// prices on the route; both are paid with a free starting quota.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function geocode(place) {
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&addressdetails=1&q=${encodeURIComponent(place)}`;
  const r = await fetch(u, { headers: { "Accept-Language": "en" } });
  const j = await r.json();
  if (!j[0]) throw new Error(`"${place}" naksha mein nahi mila`);
  return { lat: +j[0].lat, lon: +j[0].lon, state: j[0].address?.state || "", name: j[0].display_name.split(",")[0] };
}

async function reverseState(lat, lon) {
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=5&lat=${lat}&lon=${lon}`, { headers: { "Accept-Language": "en" } });
  const j = await r.json();
  return j.address?.state || "";
}

/** { km, hours, states: [names], profile } */
export async function routeInfo(from, to, { orsKey = "" } = {}) {
  const a = await geocode(from); await sleep(1100);
  const b = await geocode(to);
  let km, hours, coords, profile;
  if (orsKey) {
    const r = await fetch("https://api.openrouteservice.org/v2/directions/driving-hgv/geojson", {
      method: "POST", headers: { Authorization: orsKey, "Content-Type": "application/json" },
      body: JSON.stringify({ coordinates: [[a.lon, a.lat], [b.lon, b.lat]], preference: "recommended" }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message || "OpenRouteService ne mana kiya");
    const f = j.features[0];
    km = f.properties.summary.distance / 1000; hours = f.properties.summary.duration / 3600; coords = f.geometry.coordinates; profile = "Bhaari gaadi (HGV) ka raasta";
  } else {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=simplified&geometries=geojson`);
    const j = await r.json();
    if (j.code !== "Ok") throw new Error("Raasta nahi mila");
    km = j.routes[0].distance / 1000; hours = j.routes[0].duration / 3600; coords = j.routes[0].geometry.coordinates; profile = "Car ka raasta (bus ke liye ~5-10% zyada maaniye)";
  }
  // states along the way: sample a few points (Nominatim allows ~1/sec)
  const states = [a.state];
  const n = Math.min(4, Math.floor(km / 120));
  for (let i = 1; i <= n; i++) {
    const [lon, lat] = coords[Math.floor((coords.length * i) / (n + 1))];
    await sleep(1100);
    try { states.push(await reverseState(lat, lon)); } catch { /* skip */ }
  }
  states.push(b.state);
  return { km: Math.round(km), hours: Math.round(hours * 10) / 10, states: [...new Set(states.filter(Boolean))], profile, from: a.name, to: b.name };
}
