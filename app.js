(async () => {
  "use strict";
  const data = await (window.SHIKISHIMA_DATA_PROMISE || Promise.resolve(window.SHIKISHIMA_DATA));
  const { videos, places } = data;
  const videoById = new Map(videos.map((video) => [video.id, video]));
  const nodes = {
    intro: document.querySelector("#intro"),
    homeButton: document.querySelector("#home-button"),
    csvEditLink: document.querySelector("#csv-edit-link"),
    sectionIndex: document.querySelector("#section-index"),
    sectionHeading: document.querySelector("#section-heading"),
    sectionCaption: document.querySelector("#section-caption"),
    mapNote: document.querySelector("#map-note-text"),
    resultsHeading: document.querySelector("#results-heading"),
    resultsSub: document.querySelector("#results-sub"),
    resultsGrid: document.querySelector("#results-grid"),
    searchTools: document.querySelector("#search-tools"),
    searchInput: document.querySelector("#search-input"),
    nearbyTools: document.querySelector("#nearby-tools"),
    nearbyStatus: document.querySelector("#nearby-status"),
    videoFeature: document.querySelector("#video-feature"),
    clearFilter: document.querySelector("#clear-filter"),
    locateButton: document.querySelector("#locate-button"),
    retryLocation: document.querySelector("#retry-location"),
    toast: document.querySelector("#toast")
  };

  let mode = "home";
  let selectedVideo = null;
  let selectedPlace = null;
  let userPosition = null;
  let userMarker = null;
  let toastTimer;
  let mapErrorShown = false;
  let map;
  const markers = new Map();

  map = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/bright",
    center: [139.766, 35.715],
    zoom: 12.5,
    minZoom: 3,
    maxZoom: 18,
    attributionControl: false
  });
  map.dragRotate.disable();
  map.touchZoomRotate.disableRotation();
  map.touchPitch.disable();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
  map.on("error", () => {
    if (mapErrorShown) return;
    mapErrorShown = true;
    toast("地図を読み込めませんでした。通信状況を確認して再読み込みしてください。");
  });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function externalLink(href, label, className = "") {
    const link = element("a", className, label);
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function toast(message) {
    clearTimeout(toastTimer);
    nodes.toast.textContent = message;
    nodes.toast.hidden = false;
    toastTimer = setTimeout(() => { nodes.toast.hidden = true; }, 3300);
  }

  function videoHref(video, timeSec) {
    const url = new URL(video.sourceUrl);
    if (Number.isFinite(timeSec) && timeSec >= 0) url.searchParams.set("t", String(Math.floor(timeSec)));
    return url.href;
  }

  function mapsUrl(place, apple = false) {
    const query = `${place.lat},${place.lng}`;
    if (apple) return `https://maps.apple.com/?ll=${query}&q=${encodeURIComponent(place.name)}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${query} ${place.name}`)}`;
  }

  function formatDistance(meters) {
    if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
    return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
  }

  function distanceFromUser(place) {
    if (!userPosition) return Number.POSITIVE_INFINITY;
    const rad = Math.PI / 180;
    const lat1 = userPosition.lat * rad;
    const lat2 = place.lat * rad;
    const dLat = (place.lat - userPosition.lat) * rad;
    const dLng = (place.lng - userPosition.lng) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function placesForVideo(videoId) {
    return places.filter((place) => place.videoIds.includes(videoId));
  }

  function markerIcon(index, isSelected) {
    const wrapper = element("div", "place-marker-wrap");
    const pin = element("button", `place-marker${isSelected ? " is-active" : ""}`);
    pin.type = "button";
    pin.append(element("span", "", String(index + 1).padStart(2, "0")));
    wrapper.append(pin);
    return { wrapper, pin };
  }

  function renderMap(visiblePlaces, fit = false) {
    markers.forEach((marker) => marker.remove());
    markers.clear();
    const ordered = visiblePlaces.slice();
    ordered.forEach((place, index) => {
      const { wrapper, pin } = markerIcon(index, place.id === selectedPlace);
      pin.title = place.name;
      pin.setAttribute("aria-label", `${place.name}の地図ピン`);
      pin.setAttribute("aria-pressed", String(place.id === selectedPlace));
      const marker = new maplibregl.Marker({ element: wrapper, anchor: "bottom" })
        .setLngLat([place.lng, place.lat])
        .addTo(map);
      pin.addEventListener("click", (event) => {
        event.stopPropagation();
        focusPlace(place.id);
      });
      markers.set(place.id, marker);
    });
    if (fit && ordered.length > 1) {
      const lats = ordered.map((place) => place.lat);
      const lngs = ordered.map((place) => place.lng);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 46, maxZoom: 14, duration: 450 });
    } else if (ordered.length === 1) {
      map.easeTo({ center: [ordered[0].lng, ordered[0].lat], zoom: 15, duration: 350 });
    }
  }

  function buildVideoCard(video, featured = false) {
    const article = element("article", `result-card video-card${featured ? " video-card-featured" : ""}`);
    article.tabIndex = 0;
    article.setAttribute("role", "button");
    article.setAttribute("aria-label", `動画「${video.title}」の登場場所を表示`);
    const thumb = element("div", "video-thumb-wrap");
    const image = element("img", "video-thumb");
    if (video.thumbnailUrl) image.src = video.thumbnailUrl;
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    const play = element("div", "play-mark");
    play.append(element("span", "", "▶"));
    thumb.append(image, play);
    const body = element("div", "video-card-body");
    const top = element("div", "video-card-top");
    top.append(element("span", "kind-pill", video.kind), element("span", "", video.duration));
    body.append(top, element("h3", "", video.title), element("p", "", video.summary));
    const foot = element("div", "video-card-foot");
    const date = video.date !== "—" ? new Date(`${video.date}T00:00:00`).toLocaleDateString("ja-JP", { year: "numeric", month: "short", day: "numeric" }) : "公開日 —";
    foot.append(element("span", "", `${video.area} · ${date}`), element("span", "", `${placesForVideo(video.id).length} spots ↗`));
    body.append(foot);
    article.append(thumb, body);
    article.addEventListener("click", () => selectVideo(video.id));
    article.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectVideo(video.id); }
    });
    return article;
  }

  function buildFeature(video) {
    const wrap = element("article", "feature-video");
    const link = externalLink(videoHref(video), "動画を再生");
    const image = element("img", "");
    if (video.thumbnailUrl) image.src = video.thumbnailUrl;
    image.alt = `${video.title} のサムネイル`;
    image.loading = "lazy";
    link.append(image);
    const copy = element("div", "feature-copy");
    const kicker = element("div", "video-kicker");
    kicker.append(element("span", "", video.kind), element("span", "", video.area), element("span", "", video.duration));
    copy.append(kicker, element("h3", "", video.title), element("p", "", video.summary));
    const actions = element("div", "feature-actions");
    actions.append(externalLink(videoHref(video), "YouTubeで見る ↗"));
    if (video.postUrl) actions.append(externalLink(video.postUrl, "本人のX投稿 ↗"));
    if (video.referenceUrl) actions.append(externalLink(video.referenceUrl, `${video.referenceLabel || "参考"} ↗`));
    copy.append(actions);
    wrap.append(link, copy);
    return wrap;
  }

  function buildPlaceCard(place, index) {
    const article = element("article", `result-card place-card${place.id === selectedPlace ? " is-selected" : ""}`);
    article.dataset.placeId = place.id;
    const number = element("div", "place-number", String(index + 1).padStart(2, "0"));
    const main = element("div", "place-main");
    const meta = element("div", "place-meta");
    meta.append(element("span", "place-category", place.category));
    if (userPosition) meta.append(element("span", "place-distance", formatDistance(distanceFromUser(place))));
    const title = element("h3", "", place.name);
    const area = element("span", "place-area", place.area);
    main.append(meta, title, area, element("p", "place-description", place.description), element("span", "address", place.address));
    const actions = element("div", "place-actions");
    actions.append(externalLink(mapsUrl(place), "Google Maps ↗"), externalLink(mapsUrl(place, true), "Apple Maps ↗"));
    const videoId = mode === "videos" && selectedVideo && place.videoIds.includes(selectedVideo) ? selectedVideo : place.videoIds[0];
    const firstVideo = videoById.get(videoId);
    const timeSec = firstVideo && place.videoTimeSecById ? place.videoTimeSecById[firstVideo.id] : place.videoTimeSec;
    if (firstVideo) actions.append(externalLink(videoHref(firstVideo, timeSec), timeSec != null ? `動画 · ${formatTime(timeSec)} ↗` : "紹介動画 ↗", "video-link"));
    main.append(actions);
    article.append(number, main);
    article.addEventListener("mouseenter", () => setMarkerSelection(place.id));
    article.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      focusPlace(place.id);
    });
    return article;
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  function setMarkerSelection(placeId) {
    if (selectedPlace === placeId) return;
    selectedPlace = placeId;
    const filtered = getVisiblePlaces();
    renderMap(filtered);
  }

  function focusPlace(placeId) {
    selectedPlace = placeId;
    const place = places.find((item) => item.id === placeId);
    if (!place) return;
    map.easeTo({ center: [place.lng, place.lat], zoom: Math.max(map.getZoom(), 15), duration: 450 });
    render();
    document.querySelector(`[data-place-id="${placeId}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function getSearchText(entry) {
    return [entry.name, entry.area, entry.address, entry.category, entry.description, ...(entry.tags || [])].join(" ").toLocaleLowerCase("ja");
  }

  function getVisiblePlaces() {
    if (mode === "nearby" && userPosition) return places.filter((place) => distanceFromUser(place) <= 100000);
    if (mode === "videos" && selectedVideo) return placesForVideo(selectedVideo);
    if (mode === "search") {
      const query = nodes.searchInput.value.trim().toLocaleLowerCase("ja");
      if (!query) return places;
      const matchingVideoIds = new Set(videos.filter((video) => [video.title, video.area, video.kind, video.summary].join(" ").toLocaleLowerCase("ja").includes(query)).map((video) => video.id));
      return places.filter((place) => matchingVideoIds.has(place.id) || getSearchText(place).includes(query));
    }
    return places;
  }

  function updateHead() {
    const details = {
      home: ["MAP / 01", "散歩の舞台", "東京から、ゆっくりと。", "登録地点を表示中", "場所を選ぶ", "気になる場所を開くと、紹介された動画へ戻れます。"],
      nearby: ["MAP / 02", "近くの場所", "現在地から近い順に。", userPosition ? "現在地から近い順に表示中" : "現在地が未設定です", "近くを歩く", "近い場所から順に並べています。動画や地図アプリもここから開けます。"],
      videos: ["MAP / 03", selectedVideo ? "動画の散歩先" : "動画からたどる", selectedVideo ? "この動画に出てくる場所。" : "サムネイルから、気になる散歩へ。", selectedVideo ? "選んだ動画の場所を表示中" : "動画を選ぶと、登場した場所だけを表示します", selectedVideo ? "この動画の場所" : "動画から探す", selectedVideo ? "地図のピンを選ぶと、場所の情報が開きます。" : "サムネイルを選ぶと、その動画に登場する場所を地図に表示します。"],
      search: ["MAP / 04", "キーワードで探す", "場所も、動画も。", "検索結果を表示中", "検索結果", "場所の名前や動画名に関連する登録情報を表示します。"]
    }[mode];
    [nodes.sectionIndex.textContent, nodes.sectionHeading.textContent, nodes.sectionCaption.textContent, nodes.mapNote.textContent, nodes.resultsHeading.textContent, nodes.resultsSub.textContent] = details;
  }

  function renderNearby() {
    nodes.nearbyTools.hidden = false;
    nodes.nearbyStatus.textContent = userPosition
      ? "現在地の情報はこのページ内だけで使い、サーバーには送信しません。"
      : "現在地から100km以内の場所を距離順に並べます。";
    const list = places.slice()
      .filter((place) => !userPosition || distanceFromUser(place) <= 100000)
      .sort((a, b) => distanceFromUser(a) - distanceFromUser(b));
    return list;
  }

  function appendPlaceResults(list) {
    nodes.resultsGrid.className = "results-grid";
    if (!list.length) {
      const message = mode === "nearby" ? "現在地から100km以内に登録地点がありません。検索から別のエリアも探せます。" : "一致する場所はありません。別の言葉でもう一度探してみてください。";
      nodes.resultsGrid.append(element("div", "empty-state", message));
      return;
    }
    list.forEach((place, index) => nodes.resultsGrid.append(buildPlaceCard(place, index)));
  }

  function render() {
    document.body.dataset.mode = mode;
    if (nodes.homeButton) nodes.homeButton.hidden = mode === "home";
    if (nodes.csvEditLink) nodes.csvEditLink.hidden = mode === "home";
    updateHead();
    nodes.searchTools.hidden = mode !== "search";
    nodes.nearbyTools.hidden = mode !== "nearby";
    nodes.videoFeature.hidden = true;
    nodes.videoFeature.replaceChildren();
    nodes.clearFilter.hidden = mode !== "videos" || !selectedVideo;
    nodes.resultsGrid.replaceChildren();
    nodes.resultsGrid.className = "results-grid";
    const visiblePlaces = getVisiblePlaces();

    if (mode === "videos" && selectedVideo) {
      const video = videoById.get(selectedVideo);
      if (video) {
        nodes.videoFeature.append(buildFeature(video));
        nodes.videoFeature.hidden = false;
      }
      appendPlaceResults(visiblePlaces);
    } else if (mode === "videos") {
      nodes.resultsGrid.classList.add("video-grid");
      videos.forEach((video, index) => nodes.resultsGrid.append(buildVideoCard(video, index === 0)));
    } else if (mode === "search") {
      const query = nodes.searchInput.value.trim().toLocaleLowerCase("ja");
      const matchingVideos = query
        ? videos.filter((video) => [video.title, video.area, video.kind, video.summary].join(" ").toLocaleLowerCase("ja").includes(query) || visiblePlaces.some((place) => place.videoIds.includes(video.id)))
        : videos;
      const matchingPlaces = query ? visiblePlaces : [];
      if (!query) {
        nodes.resultsGrid.classList.add("video-grid");
        matchingVideos.forEach((video, index) => nodes.resultsGrid.append(buildVideoCard(video, index === 0)));
        nodes.resultsGrid.append(element("p", "results-kicker", "PLACE INDEX · 場所から探す"));
        appendPlaceResults(places.slice().sort((a, b) => a.name.localeCompare(b.name, "ja")));
      } else if (!matchingVideos.length && !matchingPlaces.length) {
        nodes.resultsGrid.append(element("div", "empty-state", "見つかりませんでした。地名・施設名・動画のキーワードをお試しください。"));
      } else {
        if (matchingVideos.length) {
          nodes.resultsGrid.classList.add("video-grid");
          nodes.resultsGrid.append(element("p", "results-kicker", "VIDEOS · 関連する動画"));
          matchingVideos.forEach((video) => nodes.resultsGrid.append(buildVideoCard(video)));
          nodes.resultsGrid.className = "results-grid";
        }
        if (matchingPlaces.length) {
          nodes.resultsGrid.append(element("p", "results-kicker", "PLACES · 関連する場所"));
          matchingPlaces.forEach((place, index) => nodes.resultsGrid.append(buildPlaceCard(place, index)));
        }
      }
    } else {
      const list = mode === "nearby" ? renderNearby() : places;
      appendPlaceResults(list);
    }
    renderMap(visiblePlaces, mode === "videos" && Boolean(selectedVideo));
  }

  function selectVideo(videoId) {
    selectedVideo = videoId;
    selectedPlace = null;
    mode = "videos";
    render();
    document.querySelector(".map-section").scrollIntoView({ behavior: "smooth", block: "start" });
    map.resize();
  }

  function setMode(nextMode) {
    if (nextMode === "home") {
      selectedVideo = null;
      selectedPlace = null;
    }
    mode = nextMode;
    if (mode !== "videos") selectedVideo = null;
    render();
    if (mode === "nearby") requestLocation();
    if (mode === "search") setTimeout(() => nodes.searchInput.focus({ preventScroll: true }), 50);
    if (mode === "home") window.scrollTo({ top: 0, behavior: "smooth" });
    else document.querySelector(".map-section").scrollIntoView({ behavior: "smooth", block: "start" });
    map.resize();
  }

  function requestLocation() {
    if (!navigator.geolocation) {
      toast("このブラウザーでは現在地を取得できません。地図上の場所は引き続き見られます。");
      return;
    }
    nodes.nearbyStatus.textContent = "現在地を確認しています…";
    navigator.geolocation.getCurrentPosition((position) => {
      userPosition = { lat: position.coords.latitude, lng: position.coords.longitude };
      if (userMarker) userMarker.remove();
      const userDot = element("div", "user-marker");
      userDot.setAttribute("role", "img");
      userDot.setAttribute("aria-label", "現在地");
      userMarker = new maplibregl.Marker({ element: userDot })
        .setLngLat([userPosition.lng, userPosition.lat])
        .addTo(map);
      map.flyTo({ center: [userPosition.lng, userPosition.lat], zoom: 14 });
      nodes.nearbyStatus.textContent = "現在地の情報はこのページ内だけで使い、サーバーには送信しません。";
      render();
    }, (error) => {
      const messages = {
        1: "現在地を使うには、ブラウザーで位置情報を許可してください。",
        2: "現在地を確認できませんでした。もう一度お試しください。",
        3: "現在地の確認に時間がかかりました。もう一度お試しください。"
      };
      nodes.nearbyStatus.textContent = messages[error.code] || messages[2];
      render();
      toast(messages[error.code] || messages[2]);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }

  const resultsPanel = document.querySelector(".results-section");
  const sheetHandle = document.querySelector(".sheet-handle");
  if (resultsPanel && sheetHandle) {
    let sheetDrag = null;
    let suppressHandleClick = false;

    function sheetHeights() {
      const viewportHeight = window.visualViewport?.height || window.innerHeight;
      const topbarHeight = document.querySelector(".topbar")?.getBoundingClientRect().height || 48;
      const collapsed = Math.min(150, Math.max(118, viewportHeight * 0.23));
      const middle = Math.min(430, Math.max(220, viewportHeight * 0.46));
      const expanded = Math.max(middle, viewportHeight - topbarHeight - 8);
      return [...new Set([collapsed, middle, expanded])].sort((a, b) => a - b);
    }

    function nearestSheetHeight(height, stops) {
      return stops.reduce((nearest, stop) => Math.abs(stop - height) < Math.abs(nearest - height) ? stop : nearest, stops[0]);
    }

    function finishSheetDrag(event) {
      if (!sheetDrag || sheetDrag.pointerId !== event.pointerId) return;
      const drag = sheetDrag;
      const deltaY = event.clientY - drag.startY;
      const currentHeight = resultsPanel.getBoundingClientRect().height;
      const stops = sheetHeights();
      let targetHeight = nearestSheetHeight(currentHeight, stops);
      if (deltaY > 36) targetHeight = stops.filter((height) => height < drag.startHeight - 12).at(-1) || stops[0];
      if (deltaY < -36) targetHeight = stops.find((height) => height > drag.startHeight + 12) || stops[stops.length - 1];
      sheetDrag = null;
      suppressHandleClick = true;
      resultsPanel.classList.remove("is-dragging");
      resultsPanel.style.setProperty("--sheet-height", `${targetHeight}px`);
      if (sheetHandle.hasPointerCapture(event.pointerId)) sheetHandle.releasePointerCapture(event.pointerId);
    }

    sheetHandle.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      suppressHandleClick = false;
      sheetDrag = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startHeight: resultsPanel.getBoundingClientRect().height
      };
      resultsPanel.classList.add("is-dragging");
      resultsPanel.style.setProperty("--sheet-height", `${sheetDrag.startHeight}px`);
      sheetHandle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    sheetHandle.addEventListener("pointermove", (event) => {
      if (!sheetDrag || sheetDrag.pointerId !== event.pointerId) return;
      const stops = sheetHeights();
      const nextHeight = Math.min(stops[stops.length - 1], Math.max(stops[0], sheetDrag.startHeight + sheetDrag.startY - event.clientY));
      resultsPanel.style.setProperty("--sheet-height", `${nextHeight}px`);
    });
    sheetHandle.addEventListener("pointerup", finishSheetDrag);
    sheetHandle.addEventListener("pointercancel", finishSheetDrag);
    sheetHandle.addEventListener("click", () => {
      if (suppressHandleClick) {
        suppressHandleClick = false;
        return;
      }
      const stops = sheetHeights();
      const currentHeight = resultsPanel.getBoundingClientRect().height;
      const middleIndex = Math.min(1, stops.length - 1);
      const nextHeight = currentHeight < stops[middleIndex] - 24
        ? stops[middleIndex]
        : currentHeight < stops[stops.length - 1] - 24 ? stops[stops.length - 1] : stops[middleIndex];
      resultsPanel.style.setProperty("--sheet-height", `${nextHeight}px`);
    });
  }

  document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));
  if (nodes.homeButton) nodes.homeButton.addEventListener("click", () => setMode("home"));
  nodes.locateButton.addEventListener("click", () => {
    if (mode !== "nearby") mode = "nearby";
    render();
    requestLocation();
  });
  nodes.retryLocation.addEventListener("click", requestLocation);
  nodes.searchInput.addEventListener("input", () => render());
  nodes.clearFilter.addEventListener("click", () => { selectedVideo = null; selectedPlace = null; render(); });
  document.querySelectorAll(".brand, .footer-brand").forEach((link) => link.addEventListener("click", (event) => {
    event.preventDefault();
    setMode("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }));
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      setMode("search");
    }
    if (event.key === "Escape" && mode === "search") {
      nodes.searchInput.value = "";
      setMode("home");
    }
  });
  window.addEventListener("resize", () => map.resize());
  window.addEventListener("hashchange", () => {
    if (location.hash === "#home") setMode("home");
  });

  render();
  requestAnimationFrame(() => map.resize());
})();

