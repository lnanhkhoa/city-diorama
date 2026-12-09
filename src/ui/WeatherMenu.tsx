import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { CityDef } from '../cities/types';
import { DAYTIME_LABEL, formatLocalDate, formatLocalTime, type Daytime, type Weather } from '../weather/api';
import { WEATHER_LABEL, type WeatherKind } from '../weather/codes';
import type { WeatherPin } from '../weather/pin';
import { clockIcon, daytimeIcon, weatherIcon } from './icons';
import { SKY } from './theme';

const KINDS = Object.keys(WEATHER_LABEL) as WeatherKind[];
const PHASES = Object.keys(DAYTIME_LABEL) as Daytime[];
const PHASE_HINT: Record<Daytime, string> = {
  dawn: 'first light',
  day: 'full sun',
  dusk: 'golden hour',
  night: 'lights on',
  dark: 'small hours',
};
const CLOCK_MS = 30_000;
/** Pull distance that dismisses the bottom sheet. */
const DISMISS_PX = 60;

interface Props {
  city: CityDef;
  /** What the poster and scene show: the reported weather with the pin applied. */
  weather: Weather;
  /** The city's own conditions without the pin (live if cached, else typical), behind the Live and Local choices. */
  reported: Weather;
  pin: WeatherPin;
  onPinChange: (pin: WeatherPin) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The poster's weather line doubles as the control: it opens a panel of two
 * radio groups, condition (Live + five kinds) and time of day (Local + a
 * ribbon of the five sky palettes). Choices apply at once and the panel stays
 * open; Escape, Tab out or an outside click close it. Below 560px the panel is
 * a bottom sheet. Snow is unavailable in cities where it never lies.
 */
export function WeatherMenu({ city, weather, reported, pin, onPinChange, open, onOpenChange }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const [now, setNow] = useState(() => new Date());

  const pinned = pin.kind !== null || pin.daytime !== null;
  // A snow pin is ignored where snow never lies, so Live is what the scene shows.
  const kindValue = pin.kind === 'snow' && !city.snow ? null : pin.kind;
  const source = weather.live ? 'Live' : 'Typical';
  const line = `${source} · ${WEATHER_LABEL[weather.kind]}${pin.daytime ? ` · ${DAYTIME_LABEL[weather.daytime]}` : ''}`;
  const temp = `${Math.round(weather.tempC)}°C`;
  const clock = formatLocalTime(city.timezone, now);
  const [hour, minute] = clock.split(':').map(Number);

  const close = (refocus: boolean) => {
    onOpenChange(false);
    if (refocus) trigger.current!.focus();
  };
  const unpin = () => onPinChange({ kind: null, daytime: null });

  useEffect(() => {
    if (!open) return;
    setNow(new Date());
    panel.current!.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')!.focus();
    const tick = window.setInterval(() => setNow(new Date()), CLOCK_MS);
    const onPointerDown = (e: globalThis.PointerEvent) => {
      if (!root.current!.contains(e.target as Node)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('pointerdown', onPointerDown);
      panel.current!.style.transform = '';
    };
  }, [open, onOpenChange]);

  /** Arrows, Home and End move the choice within a group (skipping unavailable ones) and apply it. */
  const onGroupKey = (e: KeyboardEvent<HTMLElement>) => {
    const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([aria-disabled="true"])')];
    const i = radios.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1 : step === undefined ? -1 : (i + step + radios.length) % radios.length;
    if (j < 0) return;
    e.preventDefault();
    radios[j].focus();
    radios[j].click();
  };

  const onSheetDrag = (e: PointerEvent<HTMLElement>) => {
    if (drag.current === null) return;
    const dy = Math.max(0, e.clientY - drag.current);
    if (e.type === 'pointermove') {
      panel.current!.style.transform = `translateY(${dy}px)`;
      return;
    }
    drag.current = null;
    panel.current!.style.transform = '';
    if (dy > DISMISS_PX) close(true);
  };

  const choice = (checked: boolean, select: () => void, disabled = false) => ({
    type: 'button' as const,
    role: 'radio',
    'aria-checked': checked,
    'aria-disabled': disabled || undefined,
    tabIndex: checked ? 0 : -1,
    className: 'choice',
    onClick: () => {
      if (!disabled && !checked) select();
    },
  });

  return (
    <div className="weather" ref={root}>
      <button
        ref={trigger}
        className="readout"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="weather-panel"
        aria-label={`Weather: ${line}, ${temp}. Change weather and time of day`}
        onClick={() => (open ? close(true) : onOpenChange(true))}
      >
        <span className="meta" aria-hidden="true">
          <span className="icon" dangerouslySetInnerHTML={{ __html: weatherIcon(weather.kind, weather.daytime) }} />
          <span className="temp">{temp}</span>
          <span className="info">
            <span className="date">{formatLocalDate(city.timezone, now)}</span>
            <span className="condition">
              {weather.live && <span className="dot" />}
              {line}
            </span>
          </span>
          <svg className="chev" viewBox="0 0 24 24">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>
      {pinned && (
        <button
          className="pin-chip"
          type="button"
          aria-label="Clear pinned weather and time of day"
          title="Back to live"
          onClick={() => {
            unpin();
            trigger.current!.focus();
          }}
        >
          Pinned
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </button>
      )}
      <span className="sr-only" aria-live="polite">
        {`${line}, ${temp}`}
      </span>

      {open && <div className="weather-scrim" onClick={() => close(true)} />}
      <div
        ref={panel}
        id="weather-panel"
        className="weather-panel"
        role="dialog"
        aria-label="Weather and time of day"
        hidden={!open}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          close(true);
        }}
        onBlur={(e) => {
          const to = e.relatedTarget;
          if (open && to && !panel.current!.contains(to) && to !== trigger.current) onOpenChange(false);
        }}
      >
        <div
          className="grab"
          aria-hidden="true"
          onPointerDown={(e) => {
            drag.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={onSheetDrag}
          onPointerUp={onSheetDrag}
          onPointerCancel={onSheetDrag}
        >
          <i />
        </div>
        <div className="weather-groups">
          <div className="weather-group">
            <span id="weather-condition" className="group-label">
              Condition
            </span>
            <div className="choices" role="radiogroup" aria-labelledby="weather-condition" onKeyDown={onGroupKey}>
              <button {...choice(kindValue === null, () => onPinChange({ ...pin, kind: null }))} title={reported.live ? `Live in ${city.name}` : `Typical for ${city.name}`}>
                <span className="tile">
                  <span dangerouslySetInnerHTML={{ __html: weatherIcon(reported.kind, reported.daytime) }} />
                  <i className={reported.live ? 'badge' : 'badge typical'} />
                </span>
                <span className="name">Live</span>
              </button>
              {KINDS.map((kind) => {
                const disabled = kind === 'snow' && !city.snow;
                return (
                  <button
                    key={kind}
                    {...choice(kindValue === kind, () => onPinChange({ ...pin, kind }), disabled)}
                    title={disabled ? `It never snows in ${city.name}` : undefined}
                  >
                    <span className="tile" dangerouslySetInnerHTML={{ __html: weatherIcon(kind, 'day') }} />
                    <span className="name">{disabled ? 'No snow' : WEATHER_LABEL[kind]}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="weather-group">
            <span id="weather-time" className="group-label">
              Time of day
            </span>
            <div className="choices" role="radiogroup" aria-labelledby="weather-time" onKeyDown={onGroupKey}>
              <button {...choice(pin.daytime === null, () => onPinChange({ ...pin, daytime: null }))} title={`Local time in ${city.name}: ${clock}`}>
                <span className="tile" dangerouslySetInnerHTML={{ __html: clockIcon(hour, minute) }} />
                <span className="name">Local</span>
              </button>
              <div className="sky">
                {PHASES.map((phase) => {
                  const { bg, ink } = SKY[phase];
                  const isNow = pin.daytime === null && reported.daytime === phase;
                  return (
                    <button key={phase} {...choice(pin.daytime === phase, () => onPinChange({ ...pin, daytime: phase }))}>
                      <span
                        className={isNow ? 'band now' : 'band'}
                        style={{ background: `linear-gradient(180deg, ${bg[0]}, ${bg[1]})`, color: ink }}
                        dangerouslySetInnerHTML={{ __html: daytimeIcon(phase) }}
                      />
                      <span className="name">{DAYTIME_LABEL[phase]}</span>
                      <span className="hint">{PHASE_HINT[phase]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        <div className="weather-foot">
          <span>Applies to every city · saved in the link</span>
          <button
            className="reset"
            type="button"
            disabled={!pinned}
            onClick={() => {
              unpin();
              // The button disables itself; keep focus inside the panel on the Live choice.
              panel.current!.querySelector<HTMLElement>('[role="radio"]')!.focus();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 10h10a4.5 4.5 0 0 1 0 9H9M9.5 6 5.5 10l4 4" />
            </svg>
            Back to live
          </button>
        </div>
      </div>
    </div>
  );
}
