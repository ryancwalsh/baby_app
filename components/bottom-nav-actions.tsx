'use client';

import { ArrowUpIcon, HandIcon, LightbulbIcon, MessageSquareIcon, NotepadTextIcon, PauseIcon, PlayIcon, Volume2Icon, VolumeIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';

import { getLullabiesAction } from '@/app/actions/lullaby';
import { SECRET_HASH_KEY } from '@/components/login-guard';
import { useLullabyAudio } from '@/components/lullaby-audio-provider';
import { useNanitAudio } from '@/components/nanit-audio-provider';
import { useNoiseAudio } from '@/components/noise-audio-provider';
import { changeNightLight, getWorkerUrl } from '@/components/worker-client';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { DAY_CALENDAR_HREF, TRACKING_LIST_HREF, TRACKING_VIEWS, useTrackingView } from '@/hooks/use-tracking-view';
import { reportWorkerTrouble, useWorkerStatus } from '@/hooks/use-worker-status';
import { type NightLightState } from '@/services/nanit/night-light';

/**
 * The buttons that sit above the tabs in the bottom navigation, one per tab:
 * the thing most often wanted from that tab, reachable from every other one.
 *
 * The navigation is outside every page's login guard, so each of these reads
 * the stored hash itself and stays disabled until there is one.
 */

/**
 * The margin beneath is dead space on purpose: a thumb reaching for a tab in
 * the dark must not land on something that changes the light or the sound.
 */
function getActionClassName(isActive: boolean) {
  return `mb-3 rounded-lg border p-1.5 transition-colors disabled:opacity-60 ${isActive ? 'border-accent/60 text-accent' : 'border-foreground/15 text-faint'}`;
}

/**
 * A copy of the switch on the night light tile. The two do not share state:
 * each follows the night light stream, which reports every change whichever of
 * them made it, so they agree as soon as the camera has answered.
 *
 * Opening the stream only reads — see app/api/night-light/stream/route.ts. The
 * light is written to by a press and by nothing else.
 */
export function NightLightAction() {
  const { value: secretHash } = useLocalStorage(SECRET_HASH_KEY);
  /**
   * Null until the stream's first frame, so the button never offers to switch
   * a light whose state it has not been told.
   */
  const [isOn, setIsOn] = useState<boolean | null>(null);
  const [isPending, startTransition] = useTransition();
  /**
   * The laptop holds the camera connection, so the button is dead while this phone cannot reach it.
   */
  const isOffline = useWorkerStatus() === 'offline';

  useEffect(() => {
    if (secretHash === null || secretHash === undefined) {
      return undefined;
    }

    const source = new EventSource(getWorkerUrl('/night-light/stream', secretHash));

    source.addEventListener('message', (event) => {
      setIsOn((JSON.parse(event.data) as NightLightState).isOn);
    });
    source.addEventListener('error', reportWorkerTrouble);

    return () => {
      source.close();
    };
  }, [secretHash]);

  const hasSecretHash = secretHash !== null && secretHash !== undefined;

  return (
    <button
      aria-checked={isOn === true}
      aria-label="Nanit night light"
      className={getActionClassName(isOn === true)}
      disabled={!hasSecretHash || isOn === null || isPending || isOffline}
      onClick={() => {
        if (hasSecretHash && isOn !== null) {
          const previous = isOn;
          setIsOn(!previous);

          startTransition(async () => {
            try {
              setIsOn((await changeNightLight(secretHash, { action: 'power', isOn: !previous })).isOn);
            } catch {
              setIsOn(previous);
              reportWorkerTrouble();
            }
          });
        }
      }}
      role="switch"
      type="button"
    >
      <LightbulbIcon className="size-5" />
    </button>
  );
}

/**
 * Two of the Nanit app's three modes: off, and on even in the background.
 * There is no "only while the app is open" here.
 */
export function ListenAction() {
  const { value: secretHash } = useLocalStorage(SECRET_HASH_KEY);
  const { isMonitoring, isStarting, setIsMonitoring } = useNanitAudio();
  /**
   * Listening needs the laptop, so it cannot be started while this phone cannot reach it. Stopping always works.
   */
  const isOffline = useWorkerStatus() === 'offline';

  return (
    <button
      aria-checked={isMonitoring}
      aria-label="Listen to the room"
      className={getActionClassName(isMonitoring)}
      disabled={isStarting || secretHash === null || secretHash === undefined || (isOffline && !isMonitoring)}
      onClick={() => setIsMonitoring(!isMonitoring)}
      role="switch"
      type="button"
    >
      {isMonitoring ? <Volume2Icon className="size-5" /> : <VolumeIcon className="size-5" />}
    </button>
  );
}

/**
 * Plays the lullaby selected on the Lullabies tab (the last one played, or the first in the list until one has been), so the usual track can be started without walking to that tab. The playing itself is
 * `LullabyAudioProvider`'s, so this button and that tab always agree.
 */
export function LullabyAction() {
  const { value: secretHash } = useLocalStorage(SECRET_HASH_KEY);
  const { currentUrl, isPlaying, lullabies, playTrack, selectedLullaby, setLullabies } = useLullabyAudio();

  /**
   * The provider only has the list once the Lullabies tab has been opened, so
   * it is fetched here when another tab is the first one seen.
   */
  useEffect(() => {
    async function load(hash: string) {
      try {
        setLullabies(await getLullabiesAction(hash));
      } catch {
        /**
         * The button stays disabled; the Lullabies tab is where the reason is shown.
         */
      }
    }

    if (lullabies === null && secretHash !== null && secretHash !== undefined) {
      load(secretHash);
    }
  }, [lullabies, secretHash, setLullabies]);

  const isSounding = selectedLullaby !== undefined && selectedLullaby.url === currentUrl && isPlaying;

  return (
    <button
      aria-label={selectedLullaby === undefined ? 'No lullaby to play' : `${isSounding ? 'Pause' : 'Play'} ${selectedLullaby.name}`}
      className={getActionClassName(isSounding)}
      disabled={selectedLullaby === undefined}
      onClick={() => {
        if (selectedLullaby !== undefined) {
          playTrack(selectedLullaby.url);
        }
      }}
      type="button"
    >
      {isSounding ? <PauseIcon className="size-5" /> : <PlayIcon className="size-5" />}
    </button>
  );
}

export function NoiseAction() {
  const { isPlaying, togglePlay } = useNoiseAudio();

  return (
    <button
      aria-label={isPlaying ? 'Pause the noise' : 'Play the noise'}
      className={getActionClassName(isPlaying)}
      onClick={async () => {
        await togglePlay();
      }}
      type="button"
    >
      {isPlaying ? <PauseIcon className="size-5" /> : <PlayIcon className="size-5" />}
    </button>
  );
}

/**
 * The one action that is a page rather than a switch: the log of everything tracked, as the day calendar or the tracking list, whichever was last open on this phone, or the other of the two when one is already open. It changes nothing, so unlike the others it needs no login to show.
 */
export function TrackingAction() {
  const pathname = usePathname();
  const { setTrackingView, trackingView, trackingViewHref } = useTrackingView();
  const openView = TRACKING_VIEWS.find(({ href }) => href === pathname);
  const isActive = openView !== undefined;
  /**
   * From one of the two log views it goes to the other, so two taps show both; from anywhere else it goes back to whichever was last open.
   */
  let destinationHref: string = trackingViewHref;
  if (pathname === DAY_CALENDAR_HREF) {
    destinationHref = TRACKING_LIST_HREF;
  } else if (pathname === TRACKING_LIST_HREF) {
    destinationHref = DAY_CALENDAR_HREF;
  }

  /**
   * This button is in the navigation, which every page has, so it is the one place that sees each visit to either view, however it was reached.
   */
  useEffect(() => {
    if (openView !== undefined && openView.view !== trackingView) {
      setTrackingView(openView.view);
    }
  }, [openView, setTrackingView, trackingView]);

  return (
    <Link aria-label="Tracking log" className={getActionClassName(isActive)} href={destinationHref}>
      <NotepadTextIcon className="size-5" />
    </Link>
  );
}

const MENU_ITEMS = [
  { href: '/messages', icon: MessageSquareIcon, label: 'Messages' },
  { href: '/asl', icon: HandIcon, label: 'ASL' },
] as const;

/**
 * The button above the settings tab: an up arrow that opens a small menu of the pages that have no tab of their own. A tap anywhere else closes it.
 */
export function MenuAction() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const isActive = isOpen || MENU_ITEMS.some(({ href }) => href === pathname);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (containerRef.current !== null && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('pointerdown', onPointerDown);
    }

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <button aria-expanded={isOpen} aria-haspopup="menu" aria-label="More pages" className={getActionClassName(isActive)} onClick={() => setIsOpen(!isOpen)} type="button">
        <ArrowUpIcon className="size-5" />
      </button>
      {isOpen && (
        <div className="border-foreground/15 bg-background absolute right-0 bottom-full mb-1 flex min-w-36 flex-col overflow-hidden rounded-xl border shadow-lg" role="menu">
          {MENU_ITEMS.map(({ href, icon: Icon, label }) => (
            <Link
              className={`flex items-center gap-3 px-4 py-3 text-sm ${href === pathname ? 'text-accent' : 'text-muted'}`}
              href={href}
              key={href}
              onClick={() => setIsOpen(false)}
              role="menuitem"
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
