(() => {
  const STORAGE_KEY = "pregnancy-weight-v1";
  const DEFAULT_LMP = "2026-01-17";

  // ---------------------- State ----------------------

  const defaultState = () => ({
    setup: null, // { preWeight, height, lmp, due }
    entries: [], // { date: "YYYY-MM-DD", weight: number, ts: number }
  });

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch {
      return defaultState();
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  let state = load();
  let chart = null;

  // ---------------------- Date helpers ----------------------

  function parseDecimal(str) {
    if (str == null) return NaN;
    const cleaned = String(str).trim().replace(",", ".");
    if (!cleaned) return NaN;
    return parseFloat(cleaned);
  }

  function todayISO() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function addDays(iso, days) {
    const d = new Date(iso + "T00:00:00");
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function formatDate(iso) {
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }

  // ---------------------- Screen routing ----------------------

  const $ = (id) => document.getElementById(id);

  function showScreen(name) {
    $("setup").classList.toggle("hidden", name !== "setup");
    $("main").classList.toggle("hidden", name !== "main");
  }

  // ---------------------- Setup screen ----------------------

  function renderSetup({ editing }) {
    const s = state.setup;
    $("pre-weight").value = s ? s.preWeight : "";
    $("height").value = s ? s.height : "";
    $("lmp").value = s ? s.lmp : DEFAULT_LMP;
    $("due").value = s ? s.due : addDays(DEFAULT_LMP, 280);

    $("setup-cancel").classList.toggle("hidden", !editing);
    showScreen("setup");
  }

  // Auto-update due when LMP changes (unless user already typed a custom due)
  let dueWasAuto = true;
  $("lmp").addEventListener("input", (e) => {
    if (dueWasAuto) {
      $("due").value = addDays(e.target.value, 280);
    }
  });
  $("due").addEventListener("input", () => {
    dueWasAuto = false;
  });

  $("setup-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const preWeight = parseDecimal($("pre-weight").value);
    const height = parseDecimal($("height").value);
    const lmp = $("lmp").value;
    const due = $("due").value;

    if (!preWeight || preWeight < 30 || preWeight > 200) {
      alert("Please enter a pre-pregnancy weight between 30 and 200 kg.");
      return;
    }
    if (!height || height < 120 || height > 220) {
      alert("Please enter a height between 120 and 220 cm.");
      return;
    }
    if (!lmp || !due) return;

    state.setup = { preWeight, height, lmp, due };
    save();
    dueWasAuto = true;
    renderMain();
    showScreen("main");
  });

  $("setup-cancel").addEventListener("click", () => {
    showScreen("main");
  });

  $("open-settings").addEventListener("click", () => {
    renderSetup({ editing: true });
  });

  // ---------------------- Main screen ----------------------

  function renderMain() {
    if (!state.setup) {
      renderSetup({ editing: false });
      return;
    }

    const { preWeight, height, lmp, due } = state.setup;
    const today = todayISO();
    const weekFrac = Norms.pregnancyWeek(lmp, today);
    const wd = Norms.weekDayLabel(weekFrac);
    const cat = Norms.categoryFor(preWeight, height);
    const catLabel = Norms.NORMS[cat].label;

    // Top bar
    $("week-label").textContent = `Week ${wd.week}, Day ${wd.day}`;
    $("due-label").textContent = `Due ${formatDate(due)} · ${catLabel} (BMI ${Norms.bmi(preWeight, height).toFixed(1)})`;

    // Status card
    renderStatus(weekFrac, cat, preWeight);

    // Entry list
    renderEntries();

    // Chart
    renderChart(cat, preWeight, lmp);
  }

  function renderStatus(weekFrac, cat, preWeight) {
    const card = $("status-card");
    const line = $("status-line");
    const detail = $("status-detail");

    if (state.entries.length === 0) {
      card.className = "status-card neutral";
      line.textContent = "Log your first weight to see your progress.";
      detail.textContent = "";
      return;
    }

    const latest = state.entries[state.entries.length - 1];
    const expected = Norms.expectedGain(weekFrac, cat);
    const gain = latest.weight - preWeight;

    let status, klass;
    if (gain >= expected.low && gain <= expected.high) {
      status = "Within healthy range";
      klass = "good";
    } else if (Math.abs(gain - clamp(gain, expected.low, expected.high)) <= 0.5) {
      status = gain < expected.low ? "Slightly below expected" : "Slightly above expected";
      klass = "warn";
    } else {
      status = gain < expected.low ? "Below recommended gain" : "Above recommended gain";
      klass = "bad";
    }

    card.className = `status-card ${klass}`;
    line.textContent = status;
    detail.textContent =
      `Expected by week ${Math.floor(weekFrac)}: +${expected.low.toFixed(1)} to +${expected.high.toFixed(1)} kg.  ` +
      `You: ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} kg.`;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function renderEntries() {
    const list = $("entry-list");
    list.innerHTML = "";
    if (state.entries.length === 0) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = "No entries yet.";
      list.appendChild(li);
      return;
    }

    const recent = state.entries.slice(-5).reverse();
    for (const entry of recent) {
      const li = document.createElement("li");

      const meta = document.createElement("div");
      meta.innerHTML =
        `<div class="entry-weight">${entry.weight.toFixed(1)} kg</div>` +
        `<div class="entry-meta">${formatDate(entry.date)}</div>`;

      const del = document.createElement("button");
      del.className = "delete-btn";
      del.textContent = "✕";
      del.setAttribute("aria-label", "Delete entry");
      del.addEventListener("click", () => deleteEntry(entry.ts));

      li.appendChild(meta);
      li.appendChild(del);
      list.appendChild(li);
    }
  }

  function deleteEntry(ts) {
    state.entries = state.entries.filter((e) => e.ts !== ts);
    save();
    renderMain();
  }

  // ---------------------- Save weight ----------------------

  $("entry-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("weight-input");
    const w = parseDecimal(input.value);
    if (!w || w < 30 || w > 200) {
      alert("Please enter a weight between 30 and 200 kg.");
      return;
    }

    const date = todayISO();
    // If there's already an entry for today, replace it.
    state.entries = state.entries.filter((e) => e.date !== date);
    state.entries.push({ date, weight: w, ts: Date.now() });
    state.entries.sort((a, b) => a.date.localeCompare(b.date));
    save();
    input.value = "";
    renderMain();
  });

  // ---------------------- Chart ----------------------

  function renderChart(cat, preWeight, lmp) {
    const ctx = $("chart").getContext("2d");

    // X axis: pregnancy weeks 0..40
    const weeks = [];
    for (let w = 0; w <= 40; w += 0.5) weeks.push(w);

    const lowBand = weeks.map((w) => Norms.expectedGain(w, cat).low);
    const highBand = weeks.map((w) => Norms.expectedGain(w, cat).high);

    // Convert entries to {x: pregnancy week, y: gain in kg}
    const entryPoints = state.entries.map((e) => ({
      x: Norms.pregnancyWeek(lmp, e.date),
      y: e.weight - preWeight,
    }));

    const todayWeek = Norms.pregnancyWeek(lmp, todayISO());

    if (chart) chart.destroy();

    chart = new Chart(ctx, {
      type: "line",
      data: {
        datasets: [
          {
            label: "Upper expected",
            data: weeks.map((w, i) => ({ x: w, y: highBand[i] })),
            borderColor: "rgba(47, 107, 79, 0.35)",
            backgroundColor: "rgba(47, 107, 79, 0.10)",
            borderWidth: 1,
            pointRadius: 0,
            fill: "+1",
            tension: 0.2,
          },
          {
            label: "Lower expected",
            data: weeks.map((w, i) => ({ x: w, y: lowBand[i] })),
            borderColor: "rgba(47, 107, 79, 0.35)",
            borderWidth: 1,
            pointRadius: 0,
            fill: false,
            tension: 0.2,
          },
          {
            label: "Your gain",
            data: entryPoints,
            borderColor: "#1a1a1a",
            backgroundColor: "#1a1a1a",
            borderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.2,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "nearest", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => `Week ${items[0].parsed.x.toFixed(1)}`,
              label: (item) => {
                const v = item.parsed.y;
                const sign = v >= 0 ? "+" : "";
                return `${item.dataset.label}: ${sign}${v.toFixed(1)} kg`;
              },
            },
          },
        },
        scales: {
          x: {
            type: "linear",
            min: 0,
            max: 40,
            title: { display: true, text: "Pregnancy week" },
            ticks: { stepSize: 5 },
            grid: { color: "rgba(0,0,0,0.04)" },
          },
          y: {
            title: { display: true, text: "Weight gain (kg)" },
            grid: { color: "rgba(0,0,0,0.04)" },
          },
        },
      },
      plugins: [todayLinePlugin(todayWeek)],
    });
  }

  function todayLinePlugin(todayWeek) {
    return {
      id: "todayLine",
      afterDatasetsDraw(chart) {
        if (todayWeek < 0 || todayWeek > 40) return;
        const { ctx, chartArea, scales } = chart;
        const x = scales.x.getPixelForValue(todayWeek);
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(184, 66, 58, 0.6)";
        ctx.moveTo(x, chartArea.top);
        ctx.lineTo(x, chartArea.bottom);
        ctx.stroke();
        ctx.fillStyle = "rgba(184, 66, 58, 0.85)";
        ctx.font = "11px -apple-system, sans-serif";
        ctx.fillText("today", x + 4, chartArea.top + 12);
        ctx.restore();
      },
    };
  }

  // ---------------------- Export / Import ----------------------

  $("export-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pregnancy-weight-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  $("import-btn").addEventListener("click", () => $("import-file").click());

  $("import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.setup || !Array.isArray(data.entries)) {
        alert("That file doesn't look like a pregnancy-weight backup.");
        return;
      }
      if (!confirm("This will replace your current data. Continue?")) return;
      state = { ...defaultState(), ...data };
      save();
      renderMain();
    } catch (err) {
      alert("Couldn't read that file: " + err.message);
    } finally {
      e.target.value = "";
    }
  });

  // ---------------------- Boot ----------------------

  if (!state.setup) {
    renderSetup({ editing: false });
  } else {
    renderMain();
    showScreen("main");
  }
})();
