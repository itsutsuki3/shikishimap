(async () => {
  "use strict";
  const data = await (window.SHIKISHIMA_DATA_PROMISE || Promise.resolve(window.SHIKISHIMA_DATA));
  const { videos, places } = data;
  const videoById = new Map(videos.map((video) => [video.id, video]));
  const nodes = {
    homeButton: document.querySelector("#home-button"),
    backLabel: document.querySelector("#back-label"),
    resultsGrid: document.querySelector("#results-grid"),
    videoSearchInput: document.querySelector("#video-search-input"),
    videoList: document.querySelector("#video-list"),
    sheetHandle: document.querySelector("#sheet-handle"),
    locateButton: document.querySelector("#locate-button"),
    toast: document.querySelector("#toast")
  };

  let mode = "home";
  let selectedVideo = null;
  let selectedPlace = null;
  let userPosition = null;
  let userMarker = null;
  let toastTimer;
  let mapErrorShown = false;
  const markers = new Map();
  const map = new maplibregl.Map({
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

  function mapsUrl(place, apple) {
    const query = place.lat + "," + place.lng;
    if (apple) return "https://maps.apple.com/?ll=" + query + "&q=" + encodeURIComponent(place.name);
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query + " " + place.name);
  }

  function placesForVideo(videoId) {
    return places.filter((place) => place.videoIds.includes(videoId));
  }

  function markerIcon(isSelected) {
    const wrapper = element("div", "place-marker-wrap");
    const pin = element("button", "place-marker" + (isSelected ? " is-active" : ""));
    pin.type = "button";
    wrapper.append(pin);
    return { wrapper, pin };
  }

  function getVisiblePlaces() {
    return selectedVideo ? placesForVideo(selectedVideo) : places;
  }

  function renderMap(visiblePlaces, fit) {
    markers.forEach((marker) => marker.remove());
    markers.clear();
    visiblePlaces.forEach((place) => {
      const parts = markerIcon(place.id === selectedPlace);
      const pin = parts.pin;
      pin.title = place.name;
      pin.setAttribute("aria-label", place.name + " の地図ピン");
      pin.setAttribute("aria-pressed", String(place.id === selectedPlace));
      const marker = new maplibregl.Marker({ element: parts.wrapper, anchor: "bottom" })
        .setLngLat([place.lng, place.lat])
        .addTo(map);
      pin.addEventListener("click", (event) => {
        event.stopPropagation();
        focusPlace(place.id);
      });
      markers.set(place.id, marker);
    });
    if (fit && visiblePlaces.length > 1) {
      const lats = visiblePlaces.map((place) => place.lat);
      const lngs = visiblePlaces.map((place) => place.lng);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 52, maxZoom: 14, duration: 450 });
    } else if (fit && visiblePlaces.length === 1) {
      map.easeTo({ center: [visiblePlaces[0].lng, visiblePlaces[0].lat], zoom: 15, duration: 350 });
    }
  }

  function externalLink(href, label, className) {
    const link = element("a", className || "", label);
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
    return minutes + ":" + remainder;
  }

  function buildPlaceCard(place) {
    const article = element("article", "place-card" + (place.id === selectedPlace ? " is-selected" : ""));
    article.dataset.placeId = place.id;
    article.tabIndex = 0;
    article.setAttribute("role", "button");
    article.setAttribute("aria-label", place.name + " を地図で表示");
    const main = element("div", "place-main");
    const meta = element("div", "place-meta");
    meta.append(element("span", "place-category", place.category), element("span", "place-area", place.area));
    main.append(meta, element("h2", "", place.name), element("p", "place-description", place.description), element("span", "address", place.address));
    const actions = element("div", "place-actions");
    actions.append(externalLink(mapsUrl(place, false), "Google Maps ↗"), externalLink(mapsUrl(place, true), "Apple Maps ↗"));
    const videoId = selectedVideo && place.videoIds.includes(selectedVideo) ? selectedVideo : place.videoIds[0];
    const video = videoById.get(videoId);
    const timeSec = video && place.videoTimeSecById ? place.videoTimeSecById[video.id] : place.videoTimeSec;
    if (video) actions.append(externalLink(videoHref(video, timeSec), timeSec != null ? "動画 · " + formatTime(timeSec) + " ↗" : "紹介動画 ↗", "video-link"));
    main.append(actions);
    article.append(main);
    article.addEventListener("mouseenter", () => selectMarker(place.id));
    article.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      focusPlace(place.id);
    });
    article.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && event.target === article) {
        event.preventDefault();
        focusPlace(place.id);
      }
    });
    return article;
  }

  function renderPlaceList() {
    const visiblePlaces = getVisiblePlaces();
    nodes.resultsGrid.replaceChildren();
    if (!visiblePlaces.length) {
      nodes.resultsGrid.append(element("div", "empty-state", "この動画に登録された場所はありません。"));
      return visiblePlaces;
    }
    visiblePlaces.forEach((place) => nodes.resultsGrid.append(buildPlaceCard(place)));
    return visiblePlaces;
  }

  function buildVideoCard(video) {
    const card = element("button", "video-card");
    card.type = "button";
    card.setAttribute("aria-label", "動画「" + video.title + "」の登場場所を地図で見る");
    const thumb = element("div", "video-thumb-wrap");
    const image = element("img", "video-thumb");
    if (video.thumbnailUrl) image.src = video.thumbnailUrl;
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    thumb.append(image);
    card.append(thumb, element("h2", "", video.title));
    card.addEventListener("click", () => selectVideo(video.id));
    return card;
  }

  function renderVideoList() {
    const query = nodes.videoSearchInput.value.trim().toLocaleLowerCase("ja");
    const filtered = query
      ? videos.filter((video) => [video.title, video.area, video.kind, video.summary].join(" ").toLocaleLowerCase("ja").includes(query))
      : videos;
    nodes.videoList.replaceChildren();
    if (!filtered.length) {
      nodes.videoList.append(element("p", "empty-state", "該当する動画がありません。"));
      return;
    }
    filtered.forEach((video) => nodes.videoList.append(buildVideoCard(video)));
  }

  function render() {
    document.body.dataset.mode = mode;
    nodes.homeButton.hidden = mode === "home";
    nodes.backLabel.textContent = mode === "map" && selectedVideo ? "動画一覧" : "トップ";
    renderVideoList();
    if (mode === "map") {
      const visiblePlaces = renderPlaceList();
      renderMap(visiblePlaces, Boolean(selectedVideo && !selectedPlace));
    } else {
      nodes.resultsGrid.replaceChildren();
    }
  }

  function sheetStops() {
    const viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const collapsed = 86;
    const middle = Math.min(520, Math.max(230, viewportHeight * 0.42));
    const expanded = Math.max(middle, viewportHeight - 142);
    return Array.from(new Set([collapsed, middle, expanded])).sort((a, b) => a - b);
  }

  function setSheetHeight(height) {
    const panel = document.querySelector(".results-section");
    if (!panel || !window.matchMedia("(max-width: 760px)").matches) return;
    document.body.style.setProperty("--sheet-height", height + "px");
    panel.classList.toggle("is-collapsed", height <= sheetStops()[0] + 2);
  }

  function enterMap() {
    mode = "map";
    render();
    map.resize();
    if (window.matchMedia("(max-width: 760px)").matches) setSheetHeight(sheetStops()[0]);
    requestAnimationFrame(() => map.resize());
  }

  function setMode(nextMode) {
    if (nextMode === "home") {
      selectedVideo = null;
      selectedPlace = null;
    }
    mode = nextMode;
    render();
    if (mode === "map") {
      if (window.matchMedia("(max-width: 760px)").matches) setSheetHeight(sheetStops()[0]);
      map.resize();
      requestAnimationFrame(() => map.resize());
    }
    if (mode === "videos") {
      requestAnimationFrame(() => nodes.videoSearchInput.focus({ preventScroll: true }));
    }
  }

  function requestLocation() {
    if (!navigator.geolocation) {
      toast("このブラウザーでは現在地を取得できません。");
      return;
    }
    navigator.geolocation.getCurrentPosition((position) => {
      userPosition = { lat: position.coords.latitude, lng: position.coords.longitude };
      if (userMarker) userMarker.remove();
      const dot = element("div", "user-marker");
      dot.setAttribute("role", "img");
      dot.setAttribute("aria-label", "現在地");
      userMarker = new maplibregl.Marker({ element: dot })
        .setLngLat([userPosition.lng, userPosition.lat])
        .addTo(map);
      map.flyTo({ center: [userPosition.lng, userPosition.lat], zoom: Math.max(map.getZoom(), 14), duration: 500 });
    }, (error) => {
      const messages = {
        1: "現在地を使うには、ブラウザーで位置情報を許可してください。",
        2: "現在地を確認できませんでした。もう一度お試しください。",
        3: "現在地の確認に時間がかかりました。もう一度お試しください。"
      };
      toast(messages[error.code] || messages[2]);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }

  function selectVideo(videoId) {
    selectedVideo = videoId;
    selectedPlace = null;
    enterMap();
  }

  function selectMarker(placeId) {
    selectedPlace = placeId;
    markers.forEach((marker, id) => {
      const button = marker.getElement().querySelector(".place-marker");
      if (!button) return;
      const active = id === placeId;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll(".place-card").forEach((card) => card.classList.toggle("is-selected", card.dataset.placeId === placeId));
  }

  function focusPlace(placeId) {
    selectedPlace = placeId;
    const place = places.find((item) => item.id === placeId);
    if (!place) return;
    render();
    if (window.matchMedia("(max-width: 760px)").matches) {
      const stops = sheetStops();
      setSheetHeight(stops[Math.min(1, stops.length - 1)]);
    }
    document.querySelector('[data-place-id="' + placeId + '"]')?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  const resultsPanel = document.querySelector(".results-section");
  if (resultsPanel && nodes.sheetHandle) {
    let drag = null;
    let suppressClick = false;

    function finishDrag(event) {
      if (!drag || drag.pointerId !== event.pointerId) return;
      const currentHeight = resultsPanel.getBoundingClientRect().height;
      const deltaY = event.clientY - drag.startY;
      const stops = sheetStops();
      let target = stops.reduce((nearest, stop) => Math.abs(stop - currentHeight) < Math.abs(nearest - currentHeight) ? stop : nearest, stops[0]);
      if (deltaY > 36) target = stops.filter((height) => height < drag.startHeight - 12).at(-1) || stops[0];
      if (deltaY < -36) target = stops.find((height) => height > drag.startHeight + 12) || stops[stops.length - 1];
      drag = null;
      suppressClick = true;
      resultsPanel.classList.remove("is-dragging");
      setSheetHeight(target);
      if (nodes.sheetHandle.hasPointerCapture(event.pointerId)) nodes.sheetHandle.releasePointerCapture(event.pointerId);
    }

    nodes.sheetHandle.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      suppressClick = false;
      drag = { pointerId: event.pointerId, startY: event.clientY, startHeight: resultsPanel.getBoundingClientRect().height };
      resultsPanel.classList.add("is-dragging");
      setSheetHeight(drag.startHeight);
      nodes.sheetHandle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    nodes.sheetHandle.addEventListener("pointermove", (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      const stops = sheetStops();
      const height = Math.min(stops[stops.length - 1], Math.max(stops[0], drag.startHeight + drag.startY - event.clientY));
      setSheetHeight(height);
    });
    nodes.sheetHandle.addEventListener("pointerup", finishDrag);
    nodes.sheetHandle.addEventListener("pointercancel", finishDrag);
    nodes.sheetHandle.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const stops = sheetStops();
      const current = resultsPanel.getBoundingClientRect().height;
      const middleIndex = Math.min(1, stops.length - 1);
      setSheetHeight(current < stops[middleIndex] - 24
        ? stops[middleIndex]
        : current < stops[stops.length - 1] - 24 ? stops[stops.length - 1] : stops[middleIndex]);
    });
  }

  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextMode = button.dataset.mode;
      if (nextMode === "map") enterMap();
      else if (nextMode === "videos") setMode("videos");
    });
  });
  nodes.locateButton.addEventListener("click", requestLocation);
  nodes.homeButton.addEventListener("click", () => {
    if (mode === "map" && selectedVideo) setMode("videos");
    else setMode("home");
  });
  nodes.videoSearchInput.addEventListener("input", renderVideoList);
  document.querySelector(".brand").addEventListener("click", (event) => {
    event.preventDefault();
    setMode("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      setMode("videos");
    }
    if (event.key === "Escape" && mode === "map" && selectedVideo) setMode("videos");
    else if (event.key === "Escape" && mode !== "home") setMode("home");
  });
  window.addEventListener("resize", () => {
    map.resize();
    if (mode !== "map") return;
    if (window.matchMedia("(max-width: 760px)").matches) {
      const stops = sheetStops();
      const currentHeight = resultsPanel.getBoundingClientRect().height;
      const nearest = stops.reduce((best, stop) => Math.abs(stop - currentHeight) < Math.abs(best - currentHeight) ? stop : best, stops[0]);
      setSheetHeight(nearest);
    } else {
      document.body.style.removeProperty("--sheet-height");
      resultsPanel.classList.remove("is-collapsed");
    }
  });

  render();
  requestAnimationFrame(() => map.resize());
})();
