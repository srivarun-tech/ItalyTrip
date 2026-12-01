const directions = (origin, destination, mode = 'walking') =>
  'https://www.google.com/maps/dir/?' + new URLSearchParams({
    api: '1', origin: origin.join(','), destination: destination.join(','), travelmode: mode,
  });

const labelPlacement = {
  d1: {
    1: ['right', [30, 0], [-2, 13]],
    2: ['top', [0, -14]],
    3: ['right', [15, 0]],
    4: ['left', [-15, 0]],
    5: ['right', [15, 0], [13, 13], '47Luxury Suites'],
    9: ['left', [-26, 0], [25, 13]],
  },
  d2: {
    3: ['top', [0, -14]],
    4: ['left', [-15, 0]],
    5: ['bottom', [0, 13]],
    6: ['top', [0, -14]],
  },
};

for (const [id, day] of Object.entries(romeRoutes)) {
  const panel = document.querySelector(`[data-rome-map="${id}"]`);
  const mapElement = panel.querySelector('.rome-map');
  const frame = mapElement.parentElement;
  const expand = frame.querySelector('button');
  const notice = panel.querySelector('.rome-map-status');
  const stopList = panel.querySelector('ol');
  const map = window.L ? L.map(mapElement, {scrollWheelZoom: false, maxZoom: 19, zoomSnap: .25}) : null;
  const positions = day.stops.map(([, lat, lon]) => [lat, lon]);

  for (const [index, [label, lat, lon, detail, optional]] of day.stops.entries()) {
    const number = index + 1;
    const name = label + (optional ? ' (optional)' : '');
    const link = document.createElement('a');
    link.href = 'https://www.google.com/maps/search/?' + new URLSearchParams({api: '1', query: [lat, lon].join(',')});
    link.textContent = name;
    const item = document.createElement('li');
    item.append(link);
    if (detail) item.append(' · ' + detail);
    stopList.append(item);
    if (!map) continue;

    const popup = document.createElement('div');
    popup.append(link.cloneNode(true));
    if (detail) popup.append(document.createElement('br'), detail);
    const [direction, offset, iconAnchor = [13, 13], mapLabel = label] =
      labelPlacement[id]?.[number] ?? ['bottom', [0, 13]];
    L.marker([lat, lon], {
      alt: `${number}. ${name}`,
      title: `${number}. ${name}`,
      icon: L.divIcon({
        className: 'rome-pin' + (optional ? ' is-optional' : ''),
        html: String(number), iconSize: [26, 26], iconAnchor,
      }),
    }).addTo(map).bindPopup(popup, {offset: [0, -10]})
      .bindTooltip(mapLabel, {permanent: true, direction, offset, className: 'rome-stop-label'});
  }

  let meters = 0;
  let seconds = 0;
  for (const route of day.routes) {
    const [from, to] = route.stops;
    const label = route.label ?? `${day.stops[from - 1][0]} to ${day.stops[to - 1][0]}`;
    meters += route.meters;
    seconds += route.seconds;
    const link = document.createElement('a');
    link.href = directions(route.points[0], route.points.at(-1));
    link.textContent = label;
    panel.querySelector('.rome-walk-links').append(' · ', link);
    if (!map) continue;
    L.polyline(route.points, {color: '#29342e', weight: 4, dashArray: '1 7'})
      .addTo(map).bindTooltip(label, {sticky: true});
    if (from === 0) {
      L.circleMarker(route.points[0], {radius: 5, color: '#29342e', fillColor: '#fff', fillOpacity: 1})
        .addTo(map).bindTooltip('Forum exit · Via di San Teodoro').bindPopup('Forum exit · Via di San Teodoro');
    }
  }
  panel.querySelector('[data-distance]').textContent =
    meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters / 10) * 10} m`;
  panel.querySelector('[data-duration]').textContent = `${Math.round(seconds / 60)} min`;
  panel.querySelector('.rome-route-scope').textContent = day.note;

  if (!map) {
    frame.hidden = true;
    notice.hidden = false;
    continue;
  }

  for (const [from, to, mode] of day.transfers) {
    const points = [positions[from - 1], positions[to - 1]];
    const link = document.createElement('a');
    link.href = directions(...points, 'driving');
    link.textContent = 'Open driving directions';
    const popup = document.createElement('div');
    popup.append(`${mode} · schematic connection`, document.createElement('br'), link);
    L.polyline(points, {color: '#315d86', weight: 3, dashArray: '10 8', opacity: .85})
      .addTo(map).bindTooltip(mode, {sticky: true}).bindPopup(popup);
  }

  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  });
  tiles.on('tileerror', () => {
    notice.textContent = 'Some street tiles are unavailable. You can still use the marked stops and directions below.';
    notice.hidden = false;
  });
  tiles.on('load', () => {
    if (mapElement.querySelector('.leaflet-tile-loaded')) notice.hidden = true;
  });
  const visibility = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      tiles.addTo(map);
      visibility.disconnect();
    }
  });
  visibility.observe(mapElement);
  L.control.scale({imperial: false}).addTo(map);
  map.fitBounds(positions, {paddingTopLeft: [38, 40], paddingBottomRight: [85, 55], maxZoom: 16});

  function resizeMap() {
    const expanded = document.fullscreenElement === frame || frame.classList.contains('is-expanded');
    expand.textContent = expanded ? 'Exit fullscreen' : '⤢ Fullscreen';
    expand.setAttribute('aria-pressed', String(expanded));
    requestAnimationFrame(() => map.invalidateSize());
  }

  expand.addEventListener('click', async () => {
    if (document.fullscreenElement === frame) await document.exitFullscreen();
    else if (frame.classList.contains('is-expanded')) frame.classList.remove('is-expanded');
    else if (frame.requestFullscreen) {
      try {
        await frame.requestFullscreen();
      } catch {
        frame.classList.add('is-expanded');
      }
    } else frame.classList.add('is-expanded');
    resizeMap();
  });
  document.addEventListener('fullscreenchange', resizeMap);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && frame.classList.contains('is-expanded')) {
      frame.classList.remove('is-expanded');
      resizeMap();
      expand.focus();
    }
  });
}
