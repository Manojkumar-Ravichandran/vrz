const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const refreshBtn = document.getElementById("refreshBtn");
const autoRefresh = document.getElementById("autoRefresh");
const symbolFilter = document.getElementById("symbolFilter");

const totalInstruments = document.getElementById("totalInstruments");
const vrzHighCount = document.getElementById("vrzHighCount");
const vrzLowCount = document.getElementById("vrzLowCount");
const lastUpdated = document.getElementById("lastUpdated");
const indiaVixValue = document.getElementById("indiaVixValue");
const indiaVixTime = document.getElementById("indiaVixTime");
const niftyIndexLtp = document.getElementById("niftyIndexLtp");
const niftyIndexHigh = document.getElementById("niftyIndexHigh");
const niftyIndexLow = document.getElementById("niftyIndexLow");

const vrzHighList = document.getElementById("vrzHighList");
const vrzLowList = document.getElementById("vrzLowList");
const vrzHighEmpty = document.getElementById("vrzHighEmpty");
const vrzLowEmpty = document.getElementById("vrzLowEmpty");

let cachedData = null;
let refreshTimer = null;

const formatNumber = (value) =>
  Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 4 }) : "--";

const formatTimestamp = (value) => {
  if (!value) return "--";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "--" : date.toLocaleString();
};

const setStatus = (state, text) => {
  statusDot.className = `dot ${state}`;
  statusText.textContent = text;
};

const renderStockCard = (item) => {
  const pillClass = item.nearZone === "VRZ_HIGH" ? "high" : "low";
  return `
    <div class="stock-card">
      <div class="meta">
        <span class="pill ${pillClass}">${item.nearZone.replace("_", " ")}</span>
        <span>${formatNumber(item.distancePercent)}%</span>
      </div>
      <h3>${item.symbol}</h3>
      <div class="meta">
        <span>LTP</span>
        <span>${formatNumber(item.ltp)}</span>
      </div>
      <div class="meta">
        <span>Zone</span>
        <span>${formatNumber(item.zonePrice)}</span>
      </div>
    </div>
  `;
};

const applyFilter = () => {
  if (!cachedData) return;
  const filter = symbolFilter.value.trim().toUpperCase();

  const stocks = cachedData.stocks || [];
  const filtered = filter
    ? stocks.filter((item) => item.symbol.toUpperCase().includes(filter))
    : stocks;

  const highs = filtered.filter((item) => item.nearZone === "VRZ_HIGH");
  const lows = filtered.filter((item) => item.nearZone === "VRZ_LOW");

  vrzHighList.innerHTML = highs.map(renderStockCard).join("");
  vrzLowList.innerHTML = lows.map(renderStockCard).join("");

  vrzHighEmpty.style.display = highs.length ? "none" : "block";
  vrzLowEmpty.style.display = lows.length ? "none" : "block";
};

const updateUi = (data) => {
  cachedData = data;
  totalInstruments.textContent = formatNumber(data.totalInstruments);
  vrzHighCount.textContent = formatNumber(data.vrzHigh);
  vrzLowCount.textContent = formatNumber(data.vrzLow);
  lastUpdated.textContent = formatTimestamp(data.lastUpdated);
  if (indiaVixValue) {
    indiaVixValue.textContent = formatNumber(data.vix?.value);
    indiaVixTime.textContent = formatTimestamp(data.vix?.lastUpdated);
  }
  if (niftyIndexLtp) {
    niftyIndexLtp.textContent = formatNumber(data.index?.ltp);
    niftyIndexHigh.textContent = formatNumber(data.index?.dayHigh);
    niftyIndexLow.textContent = formatNumber(data.index?.dayLow);
  }

  const sorted = [...(data.stocks || [])].sort(
    (a, b) => (a.distancePercent || 0) - (b.distancePercent || 0)
  );
  cachedData.stocks = sorted;
  applyFilter();
};

const fetchData = async () => {
  setStatus("idle", "Loading...");
  try {
    const response = await fetch("/api/vrz", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    updateUi(data);
    setStatus("ok", "Live");
  } catch (error) {
    console.error(error);
    setStatus("error", "Fetch failed");
  }
};

const scheduleRefresh = () => {
  if (refreshTimer) clearInterval(refreshTimer);
  if (autoRefresh.checked) {
    refreshTimer = setInterval(fetchData, 60_000);
  }
};

refreshBtn.addEventListener("click", fetchData);
autoRefresh.addEventListener("change", scheduleRefresh);
symbolFilter.addEventListener("input", applyFilter);

fetchData();
scheduleRefresh();

