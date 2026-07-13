// Aerogram — a small weather aggregator
// Uses two free, key-free APIs:
//   1) Open-Meteo (geocoding + forecast)
//   2) wttr.in (as a second, independent source for cross-checking)

const form = document.getElementById('searchForm');
const input = document.getElementById('cityInput');
const statusEl = document.getElementById('status');
const result = document.getElementById('result');

const WEATHER_CODES = {
  0: ['Clear sky', '☀️'],
  1: ['Mainly clear', '🌤️'],
  2: ['Partly cloudy', '⛅'],
  3: ['Overcast', '☁️'],
  45: ['Fog', '🌫️'],
  48: ['Depositing rime fog', '🌫️'],
  51: ['Light drizzle', '🌦️'],
  53: ['Drizzle', '🌦️'],
  55: ['Dense drizzle', '🌦️'],
  61: ['Light rain', '🌧️'],
  63: ['Rain', '🌧️'],
  65: ['Heavy rain', '🌧️'],
  71: ['Light snow', '🌨️'],
  73: ['Snow', '🌨️'],
  75: ['Heavy snow', '🌨️'],
  80: ['Rain showers', '🌦️'],
  81: ['Rain showers', '🌦️'],
  82: ['Violent showers', '⛈️'],
  95: ['Thunderstorm', '⛈️'],
  96: ['Thunderstorm w/ hail', '⛈️'],
  99: ['Thunderstorm w/ hail', '⛈️'],
};

function describeCode(code) {
  return WEATHER_CODES[code] || ['Unknown', '❔'];
}

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle('error', isError);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const city = input.value.trim();
  if (!city) return;

  result.classList.add('hidden');
  setStatus('Searching…');

  try {
    const place = await geocode(city);
    if (!place) {
      setStatus(`No place found for "${city}". Try a different spelling.`, true);
      return;
    }

    setStatus('Fetching Open-Meteo…');
    const openMeteo = await fetchOpenMeteo(place.latitude, place.longitude);

    setStatus('Fetching wttr.in…');
    const wttr = await fetchWttr(place.name).catch(() => null);

    render(place, openMeteo, wttr);
    setStatus('');
  } catch (err) {
    console.error(err);
    setStatus('Something went wrong fetching the forecast. Please try again.', true);
  }
});

async function geocode(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data.results || !data.results.length) return null;
  const r = data.results[0];
  return {
    name: r.name,
    admin1: r.admin1 || '',
    country: r.country || '',
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone,
  };
}

async function fetchOpenMeteo(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
    `&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Open-Meteo request failed');
  return res.json();
}

async function fetchWttr(city) {
  const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('wttr.in request failed');
  const data = await res.json();
  const current = data.current_condition[0];
  return {
    tempC: Number(current.temp_C),
    desc: current.weatherDesc[0].value,
    humidity: current.humidity,
    windKmph: current.windspeedKmph,
  };
}

function render(place, om, wttr) {
  document.getElementById('placeName').textContent = place.name;
  document.getElementById('placeMeta').textContent =
    [place.admin1, place.country].filter(Boolean).join(', ') + ` · ${om.timezone}`;

  const cur = om.current;
  const [desc, icon] = describeCode(cur.weather_code);
  document.getElementById('tempValue').textContent = Math.round(cur.temperature_2m);
  document.getElementById('condition').textContent = `${icon} ${desc}`;

  document.getElementById('instrumentTape').innerHTML = `
    <div class="tape__cell"><span class="tape__label">Feels like</span><span class="tape__value">${Math.round(cur.apparent_temperature)}°C</span></div>
    <div class="tape__cell"><span class="tape__label">Humidity</span><span class="tape__value">${cur.relative_humidity_2m}%</span></div>
    <div class="tape__cell"><span class="tape__label">Wind</span><span class="tape__value">${Math.round(cur.wind_speed_10m)} km/h</span></div>
    <div class="tape__cell"><span class="tape__label">Precip</span><span class="tape__value">${cur.precipitation} mm</span></div>
  `;

  const daily = om.daily;
  const forecastRow = document.getElementById('forecastRow');
  forecastRow.innerHTML = daily.time.map((date, i) => {
    const d = new Date(date);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' });
    const [, dIcon] = describeCode(daily.weather_code[i]);
    return `
      <div class="forecast__day">
        <div class="d">${label}</div>
        <div class="icon">${dIcon}</div>
        <div class="hi">${Math.round(daily.temperature_2m_max[i])}°</div>
        <div class="lo">${Math.round(daily.temperature_2m_min[i])}°</div>
      </div>`;
  }).join('');

  const sourceCompare = document.getElementById('sourceCompare');
  const sources = [
    { name: 'Open-Meteo', temp: `${Math.round(cur.temperature_2m)}°C`, desc },
  ];
  if (wttr) {
    sources.push({ name: 'wttr.in', temp: `${Math.round(wttr.tempC)}°C`, desc: wttr.desc });
  } else {
    sources.push({ name: 'wttr.in', temp: '—', desc: 'Unavailable right now' });
  }
  sourceCompare.innerHTML = sources.map(s => `
    <div class="source">
      <span class="source__name">${s.name}</span>
      <div class="source__temp">${s.temp}</div>
      <p class="source__desc">${s.desc}</p>
    </div>
  `).join('');

  result.classList.remove('hidden');
}
