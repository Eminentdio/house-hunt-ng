"use client";

import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/api";

export interface SelectedPlace {
  label: string;
  locationText: string;
  city: string;
  area: string;
  lat: string;
  lng: string;
}

interface Suggestion {
  place_id: string;
  label: string;
}

interface AddressInputProps {
  value: string;
  onValueChange: (value: string) => void;
  onPlace: (place: SelectedPlace) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
  "aria-label"?: string;
}

export function AddressInput({ value, onValueChange, onPlace, placeholder, className, required, "aria-label": ariaLabel }: AddressInputProps) {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const session = useRef(crypto.randomUUID());
  const box = useRef<HTMLDivElement>(null);
  const ignore = useRef<string | null>(null);

  useEffect(() => {
    if (ignore.current !== null && value === ignore.current) {
      ignore.current = null;
      return;
    }
    const query = value.trim();
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query, session: session.current });
      api<Suggestion[]>(`/api/places/autocomplete/?${params.toString()}`, { auth: false })
        .then((rows) => {
          setSuggestions(rows);
          setActive(0);
          setOpen(rows.length > 0);
        })
        .catch(() => setSuggestions([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const choose = async (suggestion: Suggestion) => {
    setOpen(false);
    setSuggestions([]);
    ignore.current = suggestion.label;
    onValueChange(suggestion.label);
    try {
      const params = new URLSearchParams({ session: session.current });
      const place = await api<{
        location_text: string;
        city: string;
        area: string;
        formatted_address: string;
        lat: number | null;
        lng: number | null;
      }>(`/api/places/${encodeURIComponent(suggestion.place_id)}/?${params.toString()}`, { auth: false });
      const locationText = place.location_text || place.formatted_address || suggestion.label;
      ignore.current = locationText;
      onPlace({
        label: suggestion.label,
        locationText,
        city: place.city,
        area: place.area,
        lat: place.lat == null ? "" : String(place.lat),
        lng: place.lng == null ? "" : String(place.lng),
      });
    } catch {
      onPlace({ label: suggestion.label, locationText: suggestion.label, city: "", area: "", lat: "", lng: "" });
    }
    session.current = crypto.randomUUID();
  };

  return (
    <div ref={box} className="relative min-w-0 w-full flex-1">
      <input
        className={className}
        value={value}
        required={required}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={open}
        role="combobox"
        autoComplete="off"
        onChange={(event) => {
          onValueChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        onKeyDown={(event) => {
          if (!open || suggestions.length === 0) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((current) => (current + 1) % suggestions.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((current) => (current - 1 + suggestions.length) % suggestions.length);
          } else if (event.key === "Enter") {
            event.preventDefault();
            void choose(suggestions[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && suggestions.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1 max-h-60 w-full overflow-auto rounded-xl border bg-popover p-1 text-sm shadow-lg">
          {suggestions.map((suggestion, index) => (
            <li key={suggestion.place_id} role="option" aria-selected={index === active}>
              <button
                type="button"
                className={`w-full rounded-lg px-3 py-2 text-left ${index === active ? "bg-accent text-accent-foreground" : "hover:bg-accent"}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => void choose(suggestion)}
              >
                {suggestion.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
