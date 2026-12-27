export type Period = "morning" | "afternoon" | "evening" | "late-night";
export type WeatherTag = "rain" | "hot" | "cold" | "pleasant";

export interface ContextSignals {
  period: Period;
  hourIST: number;
  tempC?: number;
  weatherTag?: WeatherTag;
  summary: string;
  suggestions: string[];
}

const BY_TIME: Record<Period, string[]> = {
  morning: ["Light breakfast under ₹250", "Idli, dosa, or poha nearby", "Quick morning coffee & snacks"],
  afternoon: ["Filling lunch thali or biryani", "High-rated veg meals under ₹400", "Fastest delivery under 30 mins"],
  evening: ["Spicy evening snacks under ₹300", "Best rated desserts near me", "Momos, rolls, or chaat"],
  "late-night": ["Late-night comfort food under ₹350", "Quick rolls or biryani", "Sweet cravings under 30 mins"],
};

const BY_WEATHER: Record<WeatherTag, string[]> = {
  rain: ["Hot, spicy comfort food for this rain", "Something warm under ₹300"],
  hot: ["Something light and refreshing under ₹250", "Cool desserts to beat the heat"],
  cold: ["Warm, hearty meal under ₹400", "Hot comfort food under ₹300"],
  pleasant: [],
};

// Safe in every city: used to top the list up when city filtering removes chips.
const FALLBACK = ["Fastest delivery under 30 mins", "Top rated meal under ₹400", "Something spicy under ₹300"];

// Dataset coverage (see dataset README): desserts exist only in these cities, biryani only in these.
// Suggesting something a city cannot serve would send Genie on a dead-end search.
const DESSERT_CITIES = new Set(["Bengaluru", "Delhi", "Pune"]);
const BIRYANI_CITIES = new Set(["Hyderabad", "Chennai", "Mumbai"]);

function servable(text: string, city: string | null | undefined): boolean {
  if (!city) return true;
  const t = text.toLowerCase();
  if (/dessert|sweet/.test(t) && !DESSERT_CITIES.has(city)) return false;
  if (/biryani/.test(t) && !BIRYANI_CITIES.has(city)) return false;
  return true;
}

function periodOf(istHour: number): Period {
  if (istHour >= 6 && istHour < 11) return "morning";
  if (istHour >= 11 && istHour < 16) return "afternoon";
  if (istHour >= 16 && istHour < 22) return "evening";
  return "late-night";
}

/** Weather picks first (they are the most specific), then the time-of-day ones. Always 3 to 4 chips. */
export function buildSuggestions(period: Period, weatherTag?: WeatherTag | null, city?: string | null): string[] {
  const ordered = [...(weatherTag ? BY_WEATHER[weatherTag].slice(0, 2) : []), ...BY_TIME[period], ...FALLBACK];
  const usable = ordered.filter((s, i) => ordered.indexOf(s) === i && servable(s, city));
  return usable.slice(0, usable.length > 3 ? 4 : 3);
}

export function getTimeContext(
  now = new Date(),
  city?: string | null,
): Pick<ContextSignals, "period" | "hourIST" | "suggestions"> {
  const istHour =
    Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(now)) % 24;
  const period = periodOf(istHour);
  return { period, hourIST: istHour, suggestions: buildSuggestions(period, null, city) };
}

export async function getWeatherContext(city: string | null): Promise<{
  tempC?: number;
  weatherTag?: WeatherTag;
  label?: string;
}> {
  if (!city) return {};
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(3000) },
    );
    const geo = await geoRes.json();
    const place = geo?.results?.[0];
    if (!place) return {};

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code`,
      { next: { revalidate: 900 }, signal: AbortSignal.timeout(3000) },
    );
    const wx = await wxRes.json();
    const tempC = Number(wx?.current?.temperature_2m);
    if (!Number.isFinite(tempC)) return {};
    const code = Number(wx?.current?.weather_code ?? 0);

    const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 99);
    const weatherTag: WeatherTag = isRain ? "rain" : tempC >= 33 ? "hot" : tempC <= 16 ? "cold" : "pleasant";

    return { tempC, weatherTag, label: `${Math.round(tempC)}°C · ${weatherTag}` };
  } catch {
    return {};
  }
}