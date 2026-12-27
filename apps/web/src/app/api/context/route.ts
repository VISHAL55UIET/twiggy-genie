import { NextResponse } from "next/server";
import { buildSuggestions, getTimeContext, getWeatherContext } from "@/lib/context-suggestions";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city");

  const time = getTimeContext();
  const weather = await getWeatherContext(city);

  return NextResponse.json({
    period: time.period,
    hourIST: time.hourIST,
    // weather picks first, then time-of-day, filtered to what this city's menu can actually serve
    suggestions: buildSuggestions(time.period, weather.weatherTag, city),
    tempC: weather.tempC ?? null,
    weatherTag: weather.weatherTag ?? null,
    label: weather.label ? `${weather.label} · ${time.period}` : time.period,
  });
}