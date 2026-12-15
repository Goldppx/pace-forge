import type * as Leaflet from 'leaflet';
import { useEffect, useRef } from 'react';
import type { CheckpointItem, FenceItem } from '@/api/types';
import { cn } from '@/components/ui';
import type { CoordLatLng } from '@/lib/geo';

export interface LeafletMapProps {
  className?: string;
  heightClass?: string;
  fence?: FenceItem | null;
  checkpoints?: CheckpointItem[];
  track?: CoordLatLng[];
  showTrack?: boolean;
  startAnchor?: CoordLatLng | null;
  endAnchor?: CoordLatLng | null;
  drawnPoints?: CoordLatLng[];
  blockers?: CoordLatLng[][];
  activeBlocker?: CoordLatLng[];
  playbackPoint?: CoordLatLng | null;
  interactionMode?: 'none' | 'pick-start' | 'pick-end' | 'draw' | 'blocker';
  onMapClick?: (lat: number, lng: number) => void;
}

// 没有任何坐标时的地图兜底视图：中国范围的粗略中心，配一级缩放。
// 不用某个学校的坐标——那会让所有未填坐标的用户以为自己的定位就在那儿。
const DEFAULT_MAP_CENTER: CoordLatLng = [35.0, 105.0];
const DEFAULT_MAP_ZOOM = 4;

export function LeafletMap({
  className,
  heightClass = 'h-[420px]',
  fence,
  checkpoints = [],
  track = [],
  showTrack = true,
  startAnchor,
  endAnchor,
  drawnPoints = [],
  blockers = [],
  activeBlocker = [],
  playbackPoint,
  interactionMode = 'none',
  onMapClick,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layerGroupRef = useRef<Leaflet.LayerGroup | null>(null);
  const playbackRef = useRef<Leaflet.CircleMarker | null>(null);
  // 手绘轨迹单独一层：5000 个点时每个新点都 clearLayers() 重建整组，
  // 逐点卡顿、视角被反复拉回。这里只 setLatLngs 更新这一条线。
  const drawnRef = useRef<{
    line: Leaflet.Polyline | null;
    head: Leaflet.CircleMarker | null;
  }>({ line: null, head: null });
  // 上次 fit 的「形状指纹」：形状没变就不重新 fit，避免输入时视角被拽走。
  const fitKeyRef = useRef<string>('');
  const clickHandlerRef = useRef(onMapClick);
  const modeRef = useRef(interactionMode);

  clickHandlerRef.current = onMapClick;
  modeRef.current = interactionMode;

  useEffect(() => {
    const L = window.L;
    if (!containerRef.current || !L || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: startAnchor ?? DEFAULT_MAP_CENTER,
      zoom: startAnchor ? 16 : DEFAULT_MAP_ZOOM,
      zoomControl: true,
    });

    const normal = L.tileLayer(
      'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
      { subdomains: ['1', '2', '3', '4'], maxZoom: 18, attribution: '高德地图' },
    );
    const satImg = L.tileLayer(
      'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
      { subdomains: ['1', '2', '3', '4'], maxZoom: 18, attribution: '高德影像' },
    );
    const satLbl = L.tileLayer(
      'https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}',
      { subdomains: ['1', '2', '3', '4'], maxZoom: 18 },
    );
    const satGroup = L.layerGroup([satImg, satLbl]);

    normal.addTo(map);
    L.control.layers({ 标准底图: normal, 卫星影像: satGroup }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('click', (ev: Leaflet.LeafletMouseEvent) => {
      if (modeRef.current !== 'none' && clickHandlerRef.current) {
        clickHandlerRef.current(ev.latlng.lat, ev.latlng.lng);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      playbackRef.current = null;
      drawnRef.current = { line: null, head: null };
      fitKeyRef.current = '';
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.style.cursor = interactionMode === 'none' ? '' : 'crosshair';
  }, [interactionMode]);

  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    const fitTargets: CoordLatLng[] = [];

    // 围栏多边形（优先 GCJ-02）
    if (fence) {
      const rings: CoordLatLng[][] =
        fence.allPolygonsGcj && fence.allPolygonsGcj.length > 0
          ? fence.allPolygonsGcj
          : fence.ringGcj && fence.ringGcj.length >= 3
            ? [fence.ringGcj]
            : fence.ring && fence.ring.length >= 3
              ? [fence.ring]
              : [];
      for (const ring of rings) {
        L.polygon(ring, {
          color: '#10b981',
          weight: 2,
          fillColor: '#10b981',
          fillOpacity: 0.08,
          dashArray: '5 5',
        })
          .bindTooltip(fence.name || '校区围栏')
          .addTo(group);
        if (fitTargets.length === 0) fitTargets.push(...ring);
      }
    }

    // 建筑禁区
    for (const poly of blockers) {
      if (poly.length >= 3) {
        L.polygon(poly, {
          color: '#e11d48',
          weight: 1.5,
          fillColor: '#e11d48',
          fillOpacity: 0.2,
        }).addTo(group);
      }
    }
    if (activeBlocker.length >= 2) {
      L.polyline(activeBlocker, {
        color: '#f43f5e',
        weight: 2,
        dashArray: '4 4',
      }).addTo(group);
    }

    // 打卡点
    checkpoints.forEach((cp, idx) => {
      const lat = cp.gcjLat ?? cp.lat;
      const lng = cp.gcjLng ?? cp.lng;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const isMust = cp.isFixed === 1 || cp.isFixed === 2;
      const color =
        cp.passed === true
          ? '#10b981'
          : cp.passed === false
            ? '#e11d48'
            : isMust
              ? '#f59e0b'
              : '#3b82f6';
      L.circleMarker([lat, lng], {
        radius: isMust ? 7 : 5,
        color,
        fillColor: color,
        fillOpacity: 0.85,
        weight: 2,
      })
        .bindTooltip(`${cp.name || `点位 #${cp.index ?? idx + 1}`}${isMust ? '（必经）' : ''}`)
        .addTo(group);
      fitTargets.push([lat, lng]);
    });

    // 轨迹线
    if (showTrack && track.length >= 2) {
      L.polyline(track, {
        color: '#2563eb',
        weight: 4,
        opacity: 0.9,
      }).addTo(group);
      L.circleMarker(track[0], {
        radius: 6,
        color: '#10b981',
        fillColor: '#10b981',
        fillOpacity: 1,
      })
        .bindTooltip('起点')
        .addTo(group);
      L.circleMarker(track[track.length - 1], {
        radius: 6,
        color: '#e11d48',
        fillColor: '#e11d48',
        fillOpacity: 1,
      })
        .bindTooltip('终点')
        .addTo(group);
      fitTargets.push(...track);
    }

    // 起点 / 终点锚点
    if (startAnchor) {
      L.marker(startAnchor, {
        icon: L.divIcon({
          className: 'anchor-marker',
          html: '<div class="anchor-cross"></div>',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        }),
      })
        .bindTooltip('定位锚点 / 起点')
        .addTo(group);
      fitTargets.push(startAnchor);
    }
    if (endAnchor) {
      L.circleMarker(endAnchor, {
        radius: 6,
        color: '#8b5cf6',
        fillColor: '#8b5cf6',
        fillOpacity: 0.9,
      })
        .bindTooltip('自定义终点')
        .addTo(group);
      fitTargets.push(endAnchor);
    }

    const fitKey = [
      fence?.name ?? '',
      track.length > 0 ? 'track' : '',
      String(checkpoints.length),
      startAnchor ? 's' : '',
      endAnchor ? 'e' : '',
      String(blockers.length),
    ].join('|');
    if (interactionMode === 'none' && fitKey !== fitKeyRef.current) {
      fitKeyRef.current = fitKey;
      if (fitTargets.length >= 2) {
        const bounds = L.latLngBounds(fitTargets);
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [24, 24], maxZoom: 17 });
        }
      } else if (fitTargets.length === 1) {
        map.setView(fitTargets[0], 16);
      } else {
        map.setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM);
      }
    }

    window.setTimeout(() => map.invalidateSize(), 60);
  }, [
    fence,
    checkpoints,
    track,
    showTrack,
    startAnchor,
    endAnchor,
    blockers,
    activeBlocker,
    interactionMode,
  ]);

  // 手绘轨迹：增量更新，不参与上面的整组重绘。
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    if (!L || !map) return;
    const ref = drawnRef.current;
    if (drawnPoints.length === 0) {
      ref.line?.remove();
      ref.head?.remove();
      ref.line = null;
      ref.head = null;
      return;
    }
    if (!ref.line) {
      ref.line = L.polyline(drawnPoints, {
        color: '#f59e0b',
        weight: 3.5,
        opacity: 0.95,
      }).addTo(map);
    } else {
      ref.line.setLatLngs(drawnPoints);
    }
    if (!ref.head) {
      ref.head = L.circleMarker(drawnPoints[0], {
        radius: 5,
        color: '#f59e0b',
        fillColor: '#f59e0b',
        fillOpacity: 1,
      })
        .bindTooltip('手绘起点')
        .addTo(map);
    } else {
      ref.head.setLatLng(drawnPoints[0]);
    }
  }, [drawnPoints]);

  // 轨迹回放游标（独立更新，避免触发全图重绘）
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    if (!L || !map) return;
    if (!playbackPoint) {
      if (playbackRef.current) {
        playbackRef.current.remove();
        playbackRef.current = null;
      }
      return;
    }
    if (!playbackRef.current) {
      playbackRef.current = L.circleMarker(playbackPoint, {
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#10b981',
        fillOpacity: 1,
      }).addTo(map);
    } else {
      playbackRef.current.setLatLng(playbackPoint);
    }
  }, [playbackPoint]);

  return (
    <div
      ref={containerRef}
      className={cn(
        'w-full overflow-hidden rounded-xl border border-[var(--border)]',
        heightClass,
        className,
      )}
    />
  );
}
