"use strict";
const $ = (id) => document.getElementById(id);
let photos = samples.map((photo) => ({ ...photo, flag: "", stars: 0 }));
let current = photos[0],
  reference = photos[1],
  comparing = false,
  history = [],
  imported = false;
const storageKey = "nfview-light-table-sample-review-1";
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
  for (const photo of photos) {
    const mark = saved[photo.id];
    if (
      mark &&
      ["", "pick", "reject"].includes(mark.flag) &&
      Number.isInteger(mark.stars) &&
      mark.stars >= 0 &&
      mark.stars <= 5
    )
      Object.assign(photo, { flag: mark.flag, stars: mark.stars });
  }
} catch {}
function persist() {
  if (!imported)
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(
          Object.fromEntries(
            photos.map((p) => [p.id, { flag: p.flag, stars: p.stars }]),
          ),
        ),
      );
    } catch {}
}
function visible() {
  const f = $("filter").value;
  return photos.filter(
    (p) =>
      f === "all" || (f === "unrated" ? !p.flag && !p.stars : p.flag === f),
  );
}
function change(flag, stars) {
  if (!current || (flag === current.flag && stars === current.stars)) return;
  history.push({ photo: current, flag: current.flag, stars: current.stars });
  Object.assign(current, { flag, stars });
  persist();
  render();
}
function flag(kind) {
  if (current) change(current.flag === kind ? "" : kind, current.stars);
}
function step(amount) {
  const list = visible();
  const index = list.indexOf(current) + amount;
  if (list[index]) {
    current = list[index];
    render();
  }
}
function loadHistogram() {
  const graph = $("hist");
  const context = graph.getContext("2d");
  context.clearRect(0, 0, graph.width, graph.height);
  if (!current) return;
  let bins = current.bins;
  if (!bins) {
    const image = $("photo");
    if (!image.complete || !image.naturalWidth) return;
    const small = document.createElement("canvas");
    small.width = 240;
    small.height = Math.max(
      1,
      Math.round((240 * current.height) / current.width),
    );
    small.height = Math.min(240, small.height);
    const ctx = small.getContext("2d");
    ctx.drawImage(image, 0, 0, small.width, small.height);
    const data = ctx.getImageData(0, 0, small.width, small.height).data;
    bins = Array(80).fill(0);
    for (let i = 0; i < data.length; i += 4) {
      const value =
        0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      bins[Math.min(79, Math.floor((value * 80) / 256))]++;
    }
    current.bins = bins;
  }
  const max = Math.max(...bins, 1);
  context.fillStyle = getComputedStyle(graph).getPropertyValue("--acid");
  bins.forEach((n, i) =>
    context.fillRect(3 * i, 62 - (60 * n) / max, 2, (60 * n) / max),
  );
}
function render() {
  const list = visible();
  if (!list.includes(current)) current = list[0] || null;
  const index = list.indexOf(current);
  if (reference === current || !photos.includes(reference))
    reference = photos.find((p) => p !== current);
  const pair = Boolean(current && comparing && reference);
  $("single").setAttribute("aria-pressed", !pair);
  $("compare").setAttribute("aria-pressed", pair);
  $("compare").disabled = !current || photos.length < 2;
  $("secondary").hidden = $("refControl").hidden = !pair;
  if (pair) {
    $("ref").replaceChildren(
      ...photos
        .filter((p) => p !== current)
        .map((p) => new Option(p.title, p.id, false, p === reference)),
    );
    $("refImage").src = reference.src;
    $("refImage").alt = $("refTitle").textContent = reference.title;
  }
  $("photo").hidden = !current;
  if (current && $("photo").getAttribute("src") !== current.src)
    $("photo").src = current.src;
  $("title").textContent = current?.title || "No photos in this view";
  $("photo").alt = current?.title || "";
  $("position").textContent = current
    ? String(index + 1).padStart(2, "0") +
      " / " +
      String(list.length).padStart(2, "0")
    : "Change the collection filter";
  $("filename").textContent = current?.name || "—";
  $("dimensions").textContent = current
    ? current.width + " × " + current.height
    : "—";
  $("origin").replaceChildren();
  if (current && !imported) {
    const a = document.createElement("a");
    a.href = "https://images.nasa.gov/details/" + current.id;
    a.textContent = "NASA archive";
    $("origin").append(a);
  } else $("origin").textContent = current ? "Local file" : "—";
  $("prev").disabled = index <= 0;
  $("next").disabled = index < 0 || index >= list.length - 1;
  for (const kind of ["pick", "reject"]) {
    $(kind).setAttribute("aria-pressed", current?.flag === kind);
    $(kind).disabled = !current;
  }
  [...$("stars").children].forEach((b, i) => {
    const active = i < (current?.stars || 0);
    b.classList.toggle("active", active);
    b.textContent = active ? "★" : "☆";
    b.disabled = !current;
    b.setAttribute("aria-pressed", current?.stars === i + 1);
  });
  $("status").textContent = current
    ? { pick: "Picked", reject: "Rejected", "": "Unflagged" }[current.flag] +
      " · " +
      current.stars +
      "/5 stars"
    : "";
  $("undo").disabled = !history.length;
  $("count").textContent =
    photos.length +
    " photos · " +
    photos.filter((p) => p.flag === "pick").length +
    " picks · " +
    photos.filter((p) => p.flag === "reject").length +
    " rejects";
  $("film").replaceChildren(
    ...list.map((p) => {
      const b = document.createElement("button"),
        img = new Image(),
        mark = document.createElement("span");
      b.className = "thumb";
      b.setAttribute("aria-pressed", p === current);
      b.setAttribute("aria-label", p.title);
      img.src = p.src;
      img.alt = "";
      b.append(img);
      mark.textContent = [
        p.flag === "pick" ? "✓" : p.flag === "reject" ? "×" : "",
        p.stars ? p.stars + "★" : "",
      ]
        .filter(Boolean)
        .join(" ");
      if (mark.textContent) b.append(mark);
      b.onclick = () => {
        current = p;
        render();
        $("film")
          .querySelector("[aria-pressed=true]")
          ?.focus({ preventScroll: true });
      };
      return b;
    }),
  );
  const selected = $("film").querySelector("[aria-pressed=true]");
  if (selected)
    $("film").scrollLeft +=
      selected.getBoundingClientRect().left -
      $("film").getBoundingClientRect().left -
      12;
  loadHistogram();
}
for (let i = 1; i <= 5; i++) {
  const b = document.createElement("button");
  b.setAttribute("aria-label", "Rate " + i + " stars");
  b.onclick = () => change(current.flag, current.stars === i ? 0 : i);
  $("stars").append(b);
}
$("photo").onload = loadHistogram;
$("single").onclick = () => {
  comparing = false;
  render();
};
$("compare").onclick = () => {
  comparing = true;
  render();
};
$("filter").onchange = render;
$("ref").onchange = () => {
  reference = photos.find((p) => p.id === $("ref").value);
  render();
};
$("pick").onclick = () => flag("pick");
$("reject").onclick = () => flag("reject");
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
$("undo").onclick = () => {
  const last = history.pop();
  if (!last) return;
  current = last.photo;
  Object.assign(current, { flag: last.flag, stars: last.stars });
  if (!visible().includes(current)) $("filter").value = "all";
  persist();
  render();
};
document.addEventListener("keydown", (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches("input,select") ||
    !current
  )
    return;
  const k = e.key.toLowerCase();
  if (k === "arrowleft") step(-1);
  else if (k === "arrowright") step(1);
  else if (k === "p") flag("pick");
  else if (k === "x") flag("reject");
  else if (k === "u") change("", current.stars);
  else if (/^[0-5]$/.test(k)) change(current.flag, +k);
  else return;
  e.preventDefault();
});
$("import").onclick = () => $("files").click();
$("files").onchange = async (e) => {
  const files = [...e.target.files];
  if (!files.length) return;
  $("import").disabled = true;
  const loaded = [];
  try {
    for (const file of files) {
      const src = URL.createObjectURL(file),
        img = new Image();
      img.src = src;
      try {
        await img.decode();
        loaded.push({
          id: String(loaded.length),
          title: file.name,
          name: file.name,
          src,
          width: img.naturalWidth,
          height: img.naturalHeight,
          flag: "",
          stars: 0,
        });
      } catch {
        URL.revokeObjectURL(src);
      }
    }
    if (loaded.length) {
      if (imported) photos.forEach((p) => URL.revokeObjectURL(p.src));
      imported = true;
      photos = loaded;
      current = photos[0];
      reference = photos[1];
      history = [];
      comparing = false;
      $("filter").value = "all";
      $("album").textContent = "Local collection";
      $("subtitle").textContent = "Local photos · Export to keep your review";
      $("credit").textContent = "";
      render();
    }
    if (loaded.length < files.length)
      $("status").textContent =
        files.length - loaded.length + " files could not be opened.";
  } finally {
    e.target.value = "";
    $("import").disabled = false;
  }
};
$("save").onclick = () => {
  function cell(v) {
    let s = String(v);
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  }
  const rows = [
    ["Filename", "Decision", "Stars"],
    ...photos.map((p) => [p.name, p.flag || "unflagged", p.stars]),
  ];
  const url = URL.createObjectURL(
    new Blob([rows.map((row) => row.map(cell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "nfview-review.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
render();
