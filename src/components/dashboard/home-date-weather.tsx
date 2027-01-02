"use client";

import { MapPin } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ACCOUNT_STORAGE_EVENT, accountStorage } from "@/lib/account-storage";
import { parseISODate } from "@/lib/date";

const PLACE_KEY = "home_weather_place";
const FRESH_FOR = 50 * 60 * 1000;
const WEATHER: Record<number, string> = {
  0: "晴", 1: "晴间多云", 2: "多云", 3: "阴", 45: "雾", 48: "雾凇",
  51: "毛毛雨", 53: "毛毛雨", 55: "毛毛雨", 56: "冻毛毛雨", 57: "冻毛毛雨",
  61: "小雨", 63: "中雨", 65: "大雨", 66: "冻雨", 67: "冻雨",
  71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒",
  80: "阵雨", 81: "阵雨", 82: "强阵雨", 85: "阵雪", 86: "阵雪",
  95: "雷阵雨", 96: "雷雨伴冰雹", 99: "雷雨伴冰雹",
};

type Place = { id: number; name: string; latitude: number; longitude: number; admin1?: string; country?: string };
type Forecast = { placeId: number; label: string; expiresAt: number };
let cachedForecast: Forecast | null = null;

function isPlace(value: unknown): value is Place {
  if (!value || typeof value !== "object") return false;
  const place = value as Partial<Place>;
  return Number.isInteger(place.id) && typeof place.name === "string" && place.name.trim().length > 0 &&
    typeof place.latitude === "number" && Math.abs(place.latitude) <= 90 &&
    typeof place.longitude === "number" && Math.abs(place.longitude) <= 180 &&
    (place.admin1 === undefined || typeof place.admin1 === "string") &&
    (place.country === undefined || typeof place.country === "string");
}

function getPlace() {
  try { return accountStorage.getItem(PLACE_KEY); }
  catch { return null; }
}

function subscribe(onChange: () => void) {
  window.addEventListener("mind365:storage", onChange);
  window.addEventListener(ACCOUNT_STORAGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("mind365:storage", onChange);
    window.removeEventListener(ACCOUNT_STORAGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function WeatherCityPicker({ place, onClose, onSaved }: { place: Place | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = name.trim();
    if (term.length < 2) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const query = new URLSearchParams({ name: term, count: "6", language: "zh" });
    setSearching(true);
    setResults([]);
    setMessage("");
    try {
      const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?" + query, { signal: controller.signal });
      if (!response.ok) throw new Error("City search failed");
      const data = await response.json();
      if (controller.signal.aborted) return;
      const matches = Array.isArray(data.results) ? data.results.filter(isPlace) : [];
      setResults(matches);
      if (!matches.length) setMessage("没找到这个城市，试试城市全名或拼音。");
    } catch {
      if (!controller.signal.aborted) setMessage("暂时无法搜索城市，请稍后重试。");
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  function choose(next: Place | null) {
    try {
      if (next) accountStorage.setItem(PLACE_KEY, JSON.stringify(next));
      else accountStorage.removeItem(PLACE_KEY);
      onSaved();
    } catch {
      setMessage("无法保存城市设置，请检查浏览器存储。");
    }
  }

  return (
    <Dialog open onClose={onClose} title="天气城市">
      <form className="home-weather-search" onSubmit={search}>
        <input aria-label="搜索城市" placeholder="例如深圳" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
        <Button type="submit" disabled={searching || name.trim().length < 2}>{searching ? "搜索中…" : "搜索"}</Button>
      </form>
      {message && <p role="status" className="mt-3 text-sm">{message}</p>}
      {results.length > 0 && (
        <ul className="home-weather-results">
          {results.map((result) => (
            <li key={result.id}>
              <button type="button" onClick={() => choose(result)}>
                <span>{result.name}</span>
                <span>{[result.admin1, result.country].filter((item) => item && item !== result.name).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="home-weather-attribution">
        {place && <button type="button" onClick={() => choose(null)}>清除城市</button>}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">天气数据来自 Open-Meteo</a>
      </div>
    </Dialog>
  );
}

export function HomeDateWeather({ date, inline = false }: { date: string; inline?: boolean }) {
  const rawPlace = useSyncExternalStore(subscribe, getPlace, () => null);
  const place = useMemo(() => {
    try {
      const data: unknown = rawPlace ? JSON.parse(rawPlace) : null;
      return isPlace(data) ? data : null;
    } catch { return null; }
  }, [rawPlace]);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [failedPlaceId, setFailedPlaceId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const day = parseISODate(date);
  const label = `${day.getMonth() + 1}月${day.getDate()}日 周${"日一二三四五六"[day.getDay()]}`;

  useEffect(() => {
    if (!place) return;
    const controller = new AbortController();
    const city = place;

    async function refresh() {
      if (cachedForecast?.placeId === city.id && cachedForecast.expiresAt > Date.now()) {
        setForecast(cachedForecast);
        return;
      }
      const query = new URLSearchParams({
        latitude: String(city.latitude), longitude: String(city.longitude),
        current: "weather_code", forecast_days: "1",
      });
      try {
        const response = await fetch("https://api.open-meteo.com/v1/forecast?" + query, { signal: controller.signal });
        if (!response.ok) throw new Error("Weather fetch failed");
        const data = await response.json();
        const code = data.current?.weather_code;
        if (!Number.isInteger(code) || !(code in WEATHER)) throw new Error("Unknown weather");
        if (controller.signal.aborted) return;
        cachedForecast = { placeId: city.id, label: WEATHER[code], expiresAt: Date.now() + FRESH_FOR };
        setForecast(cachedForecast);
        setFailedPlaceId(null);
      } catch {
        if (!controller.signal.aborted) setFailedPlaceId(city.id);
      }
    }

    void refresh();
    const timer = window.setInterval(() => void refresh(), FRESH_FOR);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [place, refreshVersion]);

  const weather = !place ? "设置天气" : failedPlaceId === place.id ? "天气暂不可用"
    : forecast?.placeId === place.id ? forecast.label : "查看天气";
  const Container = inline ? "div" : "header";
  return (
    <Container className={inline ? "home-weather-inline" : "home-date-heading"}>
      {!inline && <h1><time dateTime={date} suppressHydrationWarning>{label}</time></h1>}
      <button type="button" aria-label={place ? `${place.name} · ${weather}，更换天气城市` : "设置天气城市"}
        onClick={() => setOpen(true)}>
        <span aria-hidden="true">·</span> {weather} <MapPin size={15} aria-hidden="true" />
      </button>
      {!inline && <p>今天，想写点什么？</p>}
      {open && createPortal(<WeatherCityPicker place={place} onClose={() => setOpen(false)} onSaved={() => {
        setRefreshVersion((value) => value + 1);
        setOpen(false);
      }} />, document.body)}
    </Container>
  );
}
