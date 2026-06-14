const DATA_FILE = "Travel details dataset.csv";

const state = {
  rows: [],
  charts: {},
};

const destinationFilter = document.getElementById("destinationFilter");
const travelerTypeFilter = document.getElementById("travelerTypeFilter");
const resetButton = document.getElementById("resetFilters");
const statusMessage = document.getElementById("statusMessage");

const moneyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-US");

Chart.defaults.color = "#9fb2ca";
Chart.defaults.borderColor = "rgba(148, 163, 184, 0.15)";
Chart.defaults.font.family = "Inter, system-ui, sans-serif";

document.addEventListener("DOMContentLoaded", init);
destinationFilter.addEventListener("change", updateDashboard);
travelerTypeFilter.addEventListener("change", updateDashboard);
resetButton.addEventListener("click", () => {
  destinationFilter.value = "all";
  travelerTypeFilter.value = "all";
  updateDashboard();
});

async function init() {
  try {
    statusMessage.textContent = "Loading travel dataset...";
    const response = await fetch(DATA_FILE);

    if (!response.ok) {
      throw new Error(`Could not load ${DATA_FILE}`);
    }

    const csv = await response.text();
    state.rows = parseCsv(csv).map(normalizeRow).filter((row) => row.tripId);

    populateFilters(state.rows);
    createCharts();
    updateDashboard();
    statusMessage.textContent = `Loaded ${state.rows.length} trips from ${DATA_FILE}.`;
  } catch (error) {
    statusMessage.textContent = "Unable to load the CSV. Run this folder with a local web server so the browser can fetch the dataset file.";
    console.error(error);
  }
}

function parseCsv(csv) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    const next = csv[i + 1];

    if (char === '"' && inQuotes && next === '"') {
      field += '"';
      i += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        i += 1;
      }
      row.push(field);
      if (row.some((value) => value.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }

  const headers = rows.shift().map((header) => header.trim());
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index]?.trim() ?? ""])));
}

function normalizeRow(row) {
  const accommodationCost = toNumber(row["Accommodation cost"]);
  const transportationCost = toNumber(row["Transportation cost"]);
  const startDate = parseDate(row["Start date"]);
  const age = toNumber(row["Traveler age"]);

  return {
    tripId: row["Trip ID"],
    destination: row.Destination || "Unknown",
    startDate,
    monthKey: startDate ? `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, "0")}` : "Unknown",
    travelerName: row["Traveler name"] || "Unknown traveler",
    travelerType: getTravelerType(age),
    transportType: normalizeTransport(row["Transportation type"]),
    accommodationCost,
    transportationCost,
    totalCost: accommodationCost + transportationCost,
  };
}

function toNumber(value) {
  return Number(String(value ?? "").replace(/[^0-9.-]/g, "")) || 0;
}

function parseDate(value) {
  const [month, day, year] = String(value).split("/").map(Number);
  if (!month || !day || !year) {
    return null;
  }
  return new Date(year, month - 1, day);
}

function getTravelerType(age) {
  if (!age) return "Unknown";
  if (age < 30) return "Young Explorer";
  if (age < 45) return "Prime Traveler";
  if (age < 60) return "Experienced Traveler";
  return "Senior Voyager";
}

function normalizeTransport(value) {
  const mode = String(value || "Unknown").trim().toLowerCase();
  if (["flight", "plane", "airplane"].includes(mode)) return "Air";
  if (mode === "car rental" || mode === "car") return "Car";
  if (!mode || mode === "unknown") return "Unknown";
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

function populateFilters(rows) {
  addOptions(destinationFilter, uniqueSorted(rows.map((row) => row.destination)));
  addOptions(travelerTypeFilter, uniqueSorted(rows.map((row) => row.travelerType)));
}

function addOptions(select, values) {
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
}

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function updateDashboard() {
  const filteredRows = getFilteredRows();
  updateKpis(filteredRows);
  updateDestinationChart(filteredRows);
  updateTransportChart(filteredRows);
  updateTrendChart(filteredRows);
}

function getFilteredRows() {
  return state.rows.filter((row) => {
    const destinationMatch = destinationFilter.value === "all" || row.destination === destinationFilter.value;
    const travelerTypeMatch = travelerTypeFilter.value === "all" || row.travelerType === travelerTypeFilter.value;
    return destinationMatch && travelerTypeMatch;
  });
}

function updateKpis(rows) {
  const totalRevenue = sum(rows, "totalCost");
  const uniqueTravelers = new Set(rows.map((row) => row.travelerName)).size;

  document.getElementById("totalTrips").textContent = numberFormatter.format(rows.length);
  document.getElementById("totalRevenue").textContent = moneyFormatter.format(totalRevenue);
  document.getElementById("averageCost").textContent = moneyFormatter.format(rows.length ? totalRevenue / rows.length : 0);
  document.getElementById("travelers").textContent = numberFormatter.format(uniqueTravelers);
}

function createCharts() {
  state.charts.trend = new Chart(document.getElementById("trendChart"), {
    type: "line",
    data: { labels: [], datasets: [] },
    options: baseOptions({ fill: true }),
  });

  state.charts.destination = new Chart(document.getElementById("destinationChart"), {
    type: "bar",
    data: { labels: [], datasets: [] },
    options: baseOptions({ indexAxis: "y" }),
  });

  state.charts.transport = new Chart(document.getElementById("transportChart"), {
    type: "pie",
    data: { labels: [], datasets: [] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { boxWidth: 12, padding: 18 },
        },
      },
    },
  });
}

function baseOptions(extra = {}) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(7, 12, 25, 0.94)",
        borderColor: "rgba(34, 211, 238, 0.3)",
        borderWidth: 1,
        padding: 12,
      },
    },
    scales: {
      x: { grid: { color: "rgba(148, 163, 184, 0.11)" } },
      y: { beginAtZero: true, grid: { color: "rgba(148, 163, 184, 0.11)" } },
    },
    ...extra,
  };
}

function updateDestinationChart(rows) {
  const grouped = groupByCount(rows, "destination").slice(0, 10).reverse();
  const chart = state.charts.destination;
  chart.data.labels = grouped.map((item) => item.label);
  chart.data.datasets = [{
    label: "Trips",
    data: grouped.map((item) => item.value),
    backgroundColor: gradient(chart.ctx, "#22d3ee", "#34d399"),
    borderColor: "rgba(34, 211, 238, 0.8)",
    borderWidth: 1,
    borderRadius: 6,
  }];
  chart.update();
}

function updateTransportChart(rows) {
  const grouped = groupByCount(rows, "transportType");
  const chart = state.charts.transport;
  chart.data.labels = grouped.map((item) => item.label);
  chart.data.datasets = [{
    data: grouped.map((item) => item.value),
    backgroundColor: ["#22d3ee", "#fb7185", "#fbbf24", "#34d399", "#60a5fa", "#a78bfa"],
    borderColor: "#0b1020",
    borderWidth: 2,
  }];
  chart.update();
}

function updateTrendChart(rows) {
  const grouped = [...rows.reduce((map, row) => {
    map.set(row.monthKey, (map.get(row.monthKey) || 0) + row.totalCost);
    return map;
  }, new Map())]
    .filter(([label]) => label !== "Unknown")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label: formatMonth(label), value }));

  const chart = state.charts.trend;
  chart.data.labels = grouped.map((item) => item.label);
  chart.data.datasets = [{
    label: "Revenue",
    data: grouped.map((item) => item.value),
    borderColor: "#22d3ee",
    backgroundColor: "rgba(34, 211, 238, 0.16)",
    pointBackgroundColor: "#fbbf24",
    pointBorderColor: "#07101f",
    pointRadius: 4,
    tension: 0.35,
    fill: true,
  }];
  chart.options.scales.y.ticks = {
    callback: (value) => moneyFormatter.format(value),
  };
  chart.update();
}

function groupByCount(rows, key) {
  return [...rows.reduce((map, row) => {
    map.set(row[key], (map.get(row[key]) || 0) + 1);
    return map;
  }, new Map())]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + row[key], 0);
}

function formatMonth(key) {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "2-digit" }).format(new Date(year, month - 1, 1));
}

function gradient(ctx, start, end) {
  const fill = ctx.createLinearGradient(0, 0, 420, 0);
  fill.addColorStop(0, start);
  fill.addColorStop(1, end);
  return fill;
}
