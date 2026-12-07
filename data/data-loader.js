(() => {
  "use strict";

  const csvPath = new URL("places.csv", document.currentScript.src);

  function parseRows(source) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const input = source.replace(/^\uFEFF/, "");

    for (let i = 0; i < input.length; i += 1) {
      const char = input[i];
      if (quoted) {
        if (char === '"' && input[i + 1] === '"') { cell += '"'; i += 1; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") { row.push(cell); cell = ""; }
      else if (char === "\n" || char === "\r") {
        if (char === "\r" && input[i + 1] === "\n") i += 1;
        row.push(cell);
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
        cell = "";
      } else cell += char;
    }
    if (cell || row.length) {
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
    }
    return rows;
  }

  function hash(value) {
    let result = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      result ^= value.charCodeAt(i);
      result = Math.imul(result, 16777619);
    }
    return (result >>> 0).toString(36);
  }

  function safeHttpUrl(value) {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch (error) { return ""; }
  }

  function youtubeId(value) {
    try {
      const url = new URL(value);
      const host = url.hostname.replace(/^www\./, "").toLowerCase();
      if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] || "";
      if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
        if (url.searchParams.get("v")) return url.searchParams.get("v");
        const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/);
        return match ? match[1] : "";
      }
    } catch (error) { return ""; }
    return "";
  }

  function timeToSeconds(value) {
    const text = String(value || "").trim();
    if (!text) return undefined;
    if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
    if (!/^\d{1,2}:\d{1,2}(?::\d{1,2}(?:\.\d+)?)?$/.test(text)) return undefined;
    const parts = text.split(":").map(Number);
    if (parts.some((part) => !Number.isFinite(part))) return undefined;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  function buildData(source) {
    const records = parseRows(source);
    if (records.length < 2) throw new Error("CSVに場所データがありません。");
    const headers = records.shift().map((cell) => cell.trim());
    const required = ["場所名", "緯度", "経度", "動画名", "動画URL"];
    const missing = required.filter((name) => !headers.includes(name));
    if (missing.length) throw new Error(`必須列がありません: ${missing.join("、")}`);

    const videos = new Map();
    const places = new Map();
    records.forEach((cells, index) => {
      const row = Object.fromEntries(headers.map((header, column) => [header, String(cells[column] || "").trim()]));
      const line = index + 2;
      const name = row["場所名"];
      const title = row["動画名"];
      const sourceUrl = row["動画URL"];
      const lat = Number(row["緯度"]);
      const lng = Number(row["経度"]);
      let parsedUrl;
      try { parsedUrl = new URL(sourceUrl); } catch (error) { parsedUrl = null; }
      if (!name || !row["緯度"] || !row["経度"] || !title || !parsedUrl || !["http:", "https:"].includes(parsedUrl.protocol) ||
          !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
        throw new Error(`${line}行目の場所名・座標・動画名・動画URLを確認してください。`);
      }

      const ytId = youtubeId(sourceUrl);
      const videoId = ytId || `link-${hash(parsedUrl.origin + parsedUrl.pathname)}`;
      if (!videos.has(videoId)) {
        videos.set(videoId, {
          id: videoId,
          title,
          date: row["公開日"] || "—",
          area: row["動画エリア"] || row["エリア"] || "",
          duration: row["動画時間"] || "—",
          kind: row["動画カテゴリ"] || "散歩動画",
          source: ytId ? "YouTube" : "動画",
          sourceUrl: parsedUrl.href,
          referenceUrl: safeHttpUrl(row["参考URL"]),
          referenceLabel: row["参考ラベル"] || "参考情報",
          summary: row["動画概要"] || "",
          postUrl: safeHttpUrl(row["X投稿URL"]),
          thumbnailUrl: safeHttpUrl(row["サムネイルURL"]) || (ytId ? `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg` : "")
        });
      }

      const placeKey = `${name}\u0000${lat.toFixed(6)}\u0000${lng.toFixed(6)}`;
      if (!places.has(placeKey)) {
        places.set(placeKey, {
          id: `place-${hash(placeKey)}`,
          name,
          area: row["エリア"] || row["動画エリア"] || "",
          category: row["カテゴリ"] || "場所",
          address: row["住所"] || "",
          lat,
          lng,
          videoIds: [],
          videoTimeSecById: {},
          description: row["紹介文"] || "",
          tags: (row["検索タグ"] || "").split(/[|｜;]/).map((tag) => tag.trim()).filter(Boolean)
        });
      }
      const place = places.get(placeKey);
      if (!place.videoIds.includes(videoId)) place.videoIds.push(videoId);
      const timestamp = timeToSeconds(row["動画内の時間"]);
      if (timestamp !== undefined) place.videoTimeSecById[videoId] = timestamp;
      if (!place.description && row["紹介文"]) place.description = row["紹介文"];
      if (!place.address && row["住所"]) place.address = row["住所"];
    });

    return { videos: [...videos.values()], places: [...places.values()] };
  }

  window.SHIKISHIMA_DATA_PROMISE = fetch(csvPath, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`CSVを読み込めませんでした（${response.status}）。`);
      return response.arrayBuffer();
    })
    .then((bytes) => {
      let text;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch (error) { text = new TextDecoder("shift_jis").decode(bytes); }
      return buildData(text);
    })
    .catch((error) => {
      const toast = document.querySelector("#toast");
      if (toast) {
        toast.textContent = `場所データを読み込めませんでした。CSVを確認してください。`;
        toast.hidden = false;
      }
      console.error(error);
      return { videos: [], places: [] };
    });
})();

