import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { G, Path } from 'react-native-svg';
import { colors } from '@/theme/tokens';

// Shared pieces for the animated tab titles (Hall of Shame, Feed, Rivals).

/**
 * JetBrains Mono Bold outlines (1000 units per em, y up) for the letters the titles
 * use. Drawing the title as paths keeps it in the same coordinate space as its art,
 * so the two line up exactly on every platform.
 */
const GLYPHS: Record<string, string> = {
  F: 'M80 0V730H534V614H203V419H508V303H205V0Z',
  H: 'M77 0V730H202V437H398V730H523V0H398V321H202V0Z',
  R: 'M76 0V730H307Q380 730 433.5 703Q487 676 517 627.5Q547 579 547 513Q547 441 510.5 386Q474 331 412 308L557 0H417L290 290H201V0ZM201 400H307Q360 400 390 429Q420 458 420 509Q420 561 390 590.5Q360 620 307 620H201Z',
  a: 'M239 -10Q154 -10 105 35Q56 80 56 156Q56 237 110 281Q164 325 263 325H400V372Q400 412 374 434.5Q348 457 303 457Q262 457 235 439Q208 421 203 390H81Q90 468 151 514Q212 560 307 560Q408 560 466.5 509.5Q525 459 525 373V0H404V96H384L404 123Q404 62 359 26Q314 -10 239 -10ZM280 84Q333 84 366.5 111Q400 138 400 181V248H265Q227 248 204 226Q181 204 181 168Q181 129 207.5 106.5Q234 84 280 84Z',
  d: 'M253 -10Q171 -10 120.5 47Q70 104 70 200V349Q70 446 120 503Q170 560 253 560Q321 560 361 521.5Q401 483 401 416L373 445H402L398 576V730H523V0H401V105H373L401 134Q401 67 361 28.5Q321 -10 253 -10ZM297 98Q345 98 371.5 126.5Q398 155 398 206V344Q398 395 371.5 423.5Q345 452 297 452Q249 452 222 424Q195 396 195 344V206Q195 154 222 126Q249 98 297 98Z',
  e: 'M301 -10Q231 -10 179 17Q127 44 98.5 92.5Q70 141 70 206V344Q70 409 98.5 457.5Q127 506 179 533Q231 560 301 560Q370 560 421.5 533Q473 506 501.5 457.5Q530 409 530 344V245H191V206Q191 148 219 118.5Q247 89 302 89Q344 89 370 103.5Q396 118 403 146H526Q512 75 450.5 32.5Q389 -10 301 -10ZM409 315V345Q409 402 382 432.5Q355 463 301 463Q247 463 219 432Q191 401 191 344V323L418 325Z',
  f: 'M205 0V376H54V489H205V572Q205 644 253 687Q301 730 380 730H541V620H383Q359 620 344.5 606.5Q330 593 330 570V489H541V376H330V0Z',
  i: 'M76 0V114H268V437H101V550H388V114H558V0ZM318 642Q280 642 258 661.5Q236 681 236 714Q236 747 258 766.5Q280 786 318 786Q356 786 378 766.5Q400 747 400 714Q400 681 378 661.5Q356 642 318 642Z',
  l: 'M384 0Q330 0 289.5 22Q249 44 226 84.5Q203 125 203 178V617H27V730H328V178Q328 148 345.5 130.5Q363 113 393 113H559V0Z',
  o: 'M300 -9Q230 -9 178.5 17.5Q127 44 98.5 92.5Q70 141 70 207V343Q70 409 98.5 457.5Q127 506 178.5 532.5Q230 559 300 559Q371 559 422 532.5Q473 506 501.5 457.5Q530 409 530 344V207Q530 141 501.5 92.5Q473 44 422 17.5Q371 -9 300 -9ZM300 100Q350 100 377.5 127.5Q405 155 405 207V343Q405 396 377.5 423Q350 450 300 450Q251 450 223 423Q195 396 195 343V207Q195 155 223 127.5Q251 100 300 100Z',
  s: 'M279 -9Q216 -9 169 11Q122 31 95.5 66.5Q69 102 67 150H192Q194 124 217.5 108Q241 92 279 92H323Q369 92 392 110Q415 128 415 159Q415 188 394.5 204.5Q374 221 331 226L263 236Q169 249 125 286Q81 323 81 397Q81 474 133 516.5Q185 559 286 559H324Q416 559 471 518Q526 477 530 408H405Q402 430 380.5 444Q359 458 324 458H286Q243 458 223.5 442.5Q204 427 204 397Q204 369 221 355.5Q238 342 276 336L347 326Q445 312 491.5 273.5Q538 235 538 160Q538 80 483.5 35.5Q429 -9 323 -9Z',
  v: 'M220 0 39 550H167L272 216Q281 186 289.5 154Q298 122 302 103Q307 122 315 154Q323 186 331 215L434 550H561L381 0Z',
};
const ADVANCE = 600;

/**
 * A word in the screen-title style, with its left edge at x and baseline at y.
 * `size` is the font size and `tracking` the letter spacing, both in the SVG's units.
 */
export function TitleWord({ word, x, y, size, tracking }: { word: string; x: number; y: number; size: number; tracking: number }) {
  const k = size / 1000;
  const step = ADVANCE + tracking / k;
  return (
    <G transform={`translate(${x} ${y}) scale(${k} ${-k})`} fill={colors.text}>
      {[...word].map((ch, i) =>
        GLYPHS[ch] ? <Path key={i} transform={`translate(${i * step})`} d={GLYPHS[ch]} /> : null,
      )}
    </G>
  );
}

const played = new Set<string>();

/**
 * Whether this title's intro is still to come, fixed at mount. Use it for the shared
 * values' starting state so the first frame is either the intro's first frame or the
 * settled art.
 */
export function useIntroPending(key: string) {
  const reduce = useReducedMotion();
  const [pending] = useState(() => !reduce && !played.has(key));
  return pending;
}

/**
 * Runs a title's intro the first time its screen is focused after launch. Later
 * visits, and Reduce Motion, get the settled art.
 */
export function useIntroOnce(key: string, play: () => void, settle: () => void, ready = true) {
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  const onPlay = useEffectEvent(play);
  const onSettle = useEffectEvent(settle);
  useEffect(() => {
    if (!focused && !reduce) return;
    if (reduce || played.has(key)) {
      onSettle();
      return;
    }
    if (!ready) return;
    // Mark it first: an intro cut short by leaving the tab still finishes on the UI thread.
    played.add(key);
    onPlay();
  }, [focused, reduce, ready, key]);
}
