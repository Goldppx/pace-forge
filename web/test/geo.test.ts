import { describe, expect, it } from 'vitest';
import {
  bd09ToGcj02,
  buildFitKey,
  checkpointsCentroidGcj,
  computeFitTargets,
  fenceAnchorGcj,
  formatDuration,
  formatPace,
  haversineM,
  isValidCoord,
  paceSamplesFromCoords,
  polylineLengthM,
  shouldAutoRelocateAnchor,
  startupSecFor,
  toGcj02,
  wgs84ToGcj02,
} from '@/lib/geo';

// Qiqihar Medical University area, used as a stable fixture.
const GCJ: [number, number] = [47.3543, 123.9181];

describe('coordinate systems', () => {
  it('treats gcj02 input as already converted', () => {
    expect(toGcj02(GCJ[0], GCJ[1], 'gcj02')).toEqual(GCJ);
  });

  it('shifts wgs84 inside China and leaves foreign points alone', () => {
    const [lat, lng] = wgs84ToGcj02(GCJ[0], GCJ[1]);
    expect(Math.abs(lat - GCJ[0])).toBeGreaterThan(0.0005);
    expect(Math.abs(lng - GCJ[1])).toBeGreaterThan(0.0005);
    expect(wgs84ToGcj02(51.5074, -0.1278)).toEqual([51.5074, -0.1278]);
  });

  it('keeps bd09 -> gcj02 within a few tens of metres', () => {
    const back = bd09ToGcj02(GCJ[0] + 0.006, GCJ[1] + 0.0065);
    expect(haversineM(back, GCJ)).toBeLessThan(120);
  });

  it('rejects out-of-range coordinates', () => {
    expect(isValidCoord(47.35, 123.91)).toBe(true);
    expect(isValidCoord(91, 123.91)).toBe(false);
    expect(isValidCoord(47.35, 181)).toBe(false);
    expect(isValidCoord(Number.NaN, 123.91)).toBe(false);
  });
});

describe('distance and pace', () => {
  it('measures a known 0.01 degree latitude step at ~1.11 km', () => {
    const d = haversineM([47.0, 123.0], [47.01, 123.0]);
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
  });

  it('sums a polyline and returns zero for degenerate input', () => {
    const pts: [number, number][] = [
      [47.0, 123.0],
      [47.01, 123.0],
      [47.01, 123.01],
    ];
    expect(polylineLengthM(pts)).toBeGreaterThan(1800);
    expect(polylineLengthM([])).toBe(0);
    expect(polylineLengthM([[47, 123]])).toBe(0);
  });

  it('spreads a duration evenly over the track', () => {
    const pts: [number, number][] = [
      [47.0, 123.0],
      [47.005, 123.0],
      [47.01, 123.0],
    ];
    const samples = paceSamplesFromCoords(pts, 600);
    expect(samples).toHaveLength(2);
    expect(samples[0].timeSec).toBe(300);
    expect(samples[1].timeSec).toBeCloseTo(600, 5);
    expect(samples[1].paceMinPerKm).toBeGreaterThan(0);
  });

  it('drops the startup window from the curve and rejects degenerate input', () => {
    // Same formula as the backend: totalSec <= 20 → 0, else min(40, totalSec / 10).
    expect(startupSecFor(15)).toBe(0);
    expect(startupSecFor(200)).toBe(20);
    expect(startupSecFor(1000)).toBe(40);

    // One point every 5s over 1000s: the first 7 points (5s..35s) fall inside the
    // 40s startup window and are dropped, so the curve starts at 40s.
    const pts: [number, number][] = Array.from({ length: 201 }, (_, i) => [47 + i * 0.0001, 123]);
    const samples = paceSamplesFromCoords(pts, 1000);
    expect(samples[0].timeSec).toBe(40);
    expect(samples).toHaveLength(193);

    expect(paceSamplesFromCoords(pts.slice(0, 2), 600)).toEqual([]);
    expect(paceSamplesFromCoords(pts, 0)).toEqual([]);
  });

  it('formats duration and pace, and shows a dash for nonsense input', () => {
    expect(formatDuration(0)).toBe('—');
    expect(formatDuration(754)).toBe('12′34″');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatPace(1, 450)).toBe('7′30″/km');
    expect(formatPace(0, 450)).toBe('—');
  });
});

describe('campus anchor and map viewport stability', () => {
  const oldCampus: [number, number] = [34.220931, 117.201678];
  const newCampus: [number, number] = [34.173652, 117.121008];
  const newRing: [number, number][] = [
    [34.171, 117.118],
    [34.171, 117.124],
    [34.176, 117.124],
    [34.176, 117.118],
  ];

  it('prefers backend anchorGcj and falls back to ring centroid', () => {
    expect(
      fenceAnchorGcj({
        name: '新校区',
        ring: [],
        ringGcj: newRing,
        anchorGcj: newCampus,
      }),
    ).toEqual(newCampus);

    const centroid = fenceAnchorGcj({
      name: '新校区',
      ring: [],
      ringGcj: newRing,
    });
    expect(centroid).not.toBeNull();
    expect(centroid?.[0]).toBeCloseTo(34.1735, 4);
    expect(centroid?.[1]).toBeCloseTo(117.121, 4);
  });

  it('computes checkpoints centroid and relocates only when empty or far away', () => {
    const c = checkpointsCentroidGcj([
      { lat: 34.22, lng: 117.2, gcjLat: 34.221, gcjLng: 117.201 },
      { lat: 34.22, lng: 117.2, gcjLat: 34.223, gcjLng: 117.203 },
    ]);
    expect(c).not.toBeNull();
    expect(c?.[0]).toBeCloseTo(34.222, 6);
    expect(c?.[1]).toBeCloseTo(117.202, 6);

    // Empty start -> relocate
    expect(shouldAutoRelocateAnchor(null, newCampus)).toBe(true);
    // Cross-campus (~9km) -> relocate
    expect(shouldAutoRelocateAnchor(oldCampus, newCampus)).toBe(true);
    // User fine-tuned spot inside same campus (~250m) -> keep user spot
    expect(shouldAutoRelocateAnchor([34.1755, 117.1215], newCampus)).toBe(false);
  });

  it('drops distant stale anchors from fitTargets and keeps fitKey stable', () => {
    const withStale = computeFitTargets({
      fenceRings: [newRing],
      checkpoints: [newCampus],
      track: [],
      showTrack: true,
      startAnchor: oldCampus,
    });
    expect(withStale).not.toContainEqual(oldCampus);

    const withLocal = computeFitTargets({
      fenceRings: [newRing],
      checkpoints: [newCampus],
      track: [],
      showTrack: true,
      startAnchor: [34.174, 117.1215],
    });
    expect(withLocal).toContainEqual([34.174, 117.1215]);

    const key1 = buildFitKey(withStale);
    const key2 = buildFitKey([...withStale]);
    expect(key1).toBe(key2);
  });
});
