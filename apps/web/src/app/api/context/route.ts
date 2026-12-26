import { NextResponse } from "next/server";
import { getTimeContext, getWeatherContext } from "@/lib/context-suggestions";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city");

  const time = getTimeContext();
  const weather = await getWeatherContext(city);

  return NextResponse.json({
    period: time.period,
    hourIST: time.hourIST,
    suggestions: time.suggestions,
    tempC: weather.tempC ?? null,
    weatherTag: weather.weatherTag ?? null,
    label: weather.label ? `${weather.label} · ${time.period}` : time.period,
  });
}