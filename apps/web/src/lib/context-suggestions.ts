export interface ContextSignals {
  period: "morning" | "afternoon" | "evening" | "late-night";
  hourIST: number;
  tempC?: number;
  weatherTag?: "rain" | "hot" | "cold" | "pleasant";
  summary: string;
  suggestions: string[];
}

export function getTimeContext(now = new Date()): Pick<ContextSignals, "period" | "hourIST" | "suggestions"> {
  const istHour = Number(
    new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(now),
  );

  if (istHour >= 6 && istHour < 11) {
    return {
      period: "morning",
      hourIST: istHour,
      suggestions: ["Light breakfast under ₹250", "Idli, dosa, or poha nearby", "Quick morning coffee & snacks"],
    };
  }
  if (istHour >= 11 && istHour < 16) {
    return {
      period: "afternoon",
      hourIST: istHour,
      suggestions: ["Filling lunch thali or biryani", "High-rated veg meals under ₹400", "Fastest delivery under 30 mins"],
    };
  }
  if (istHour >= 16 && istHour < 22) {
    return {
      period: "evening",
      hourIST: istHour,
      suggestions: ["Spicy evening snacks under ₹300", "Best rated desserts near me", "Momos, rolls, or chaat"],
    };
  }
  return {
    period: "late-night",
    hourIST: istHour,
    suggestions: ["Late-night comfort food under ₹350", "Quick rolls or biryani", "Sweet cravings under 30 mins"],
  };
}

export async function getWeatherContext(city: string | null): Promise<{
  tempC?: number;
  weatherTag?: "rain" | "hot" | "cold" | "pleasant";
  label?: string;
}> {
  if (!city) return {};
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`,
      { next: { revalidate: 3600 } },
    );
    const geo = await geoRes.json();
    const place = geo?.results?.[0];
    if (!place) return {};

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code`,
      { next: { revalidate: 900 } },
    );
    const wx = await wxRes.json();
    const tempC = Number(wx?.current?.temperature_2m);
    const code = Number(wx?.current?.weather_code ?? 0);

    const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 99);
    const weatherTag: ContextSignals["weatherTag"] = isRain
      ? "rain"
      : tempC >= 33
        ? "hot"
        : tempC <= 16
          ? "cold"
          : "pleasant";

    return { tempC, weatherTag, label: `${Math.round(tempC)}°C · ${weatherTag}` };
  } catch {
    return {};
  }
}