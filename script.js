/* =========================================
   LETHAL DYNAMICS STUDIOS SYSTEMS
   Main JavaScript - Version 4.6

   Centralised Supabase Monitoring
   Website Directory
   Uptime Statistics
   Interactive Response History Graph
   24H / 7D / 30D Graph Filters
   Cursor-Focused Mouse Wheel Zoom
   Free Horizontal & Vertical Graph Panning
   Slight Additional Downward Graph Movement
   Fixed Graph Plot Area & Clipping
   Smooth Drag Interaction
   Reset Zoom Controls
   Automatic Monitoring Updates
   Hover Tooltips & Measurement Selection
   Website Monitoring Details
========================================= */


/* =========================================
   1. CONFIGURATION
========================================= */

const SUPABASE_URL =
    "https://qddbyqutdmcdnzfsputm.supabase.co";

const SUPABASE_ANON_KEY =
    "sb_publishable_eTYMfzVPlnd9ResZwRUCXg_hfi-vRWz";

const DATABASE_TABLE = "ld_website_checks";

const REFRESH_INTERVAL = 30 * 1000;
const RECENT_EVENTS_REFRESH_INTERVAL = 10 * 1000;
const GRAPH_REFRESH_INTERVAL = 60 * 1000;

const DEGRADED_RESPONSE_TIME = 2000;
const STATS_FUNCTION = "ld_get_website_stats";
const HISTORY_DAYS = 30;


/* =========================================
   2. REGISTERED WEBSITES
========================================= */

const websites = [
    {
        id: "collegehub",
        name: "CollegeHub",
        url: "https://collegehub-beta.vercel.app",
        description: "Student management platform"
    }
];


/* =========================================
   3. DOM ELEMENTS
========================================= */

const getElement = id => document.getElementById(id);

const elements = {
    total: getElement("totalWebsites"),
    online: getElement("onlineWebsites"),
    degraded: getElement("degradedWebsites"),
    offline: getElement("offlineWebsites"),

    websiteList: getElement("websiteList"),
    websiteCount: getElement("websiteCount"),

    websiteDirectoryList: getElement("websiteDirectoryList"),
    directoryWebsiteCount: getElement("directoryWebsiteCount"),
    websiteResultsCount: getElement("websiteResultsCount"),

    websiteSearch: getElement("websiteSearch"),
    websiteStatusFilter: getElement("websiteStatusFilter"),

    globalStatus: getElement("globalStatus"),
    globalDescription: getElement("globalStatusDescription"),
    globalIndicator: getElement("globalStatusIndicator"),
    globalLabel: getElement("globalStatusLabel"),

    lastUpdated: getElement("lastUpdated"),
    websitesLastUpdated: getElement("websitesLastUpdated"),

    refreshButton: getElement("refreshButton"),
    websitePageRefreshButton: getElement("websitePageRefreshButton"),

    detailRefreshButton: getElement("detailRefreshButton"),
    detailBackButton: getElement("detailBackButton"),

    detailName: getElement("detailWebsiteName"),
    detailDescription: getElement("detailWebsiteDescription"),
    detailStatus: getElement("detailCurrentStatus"),
    detailStatusDescription: getElement("detailCurrentDescription"),
    detailStatusIndicator: getElement("detailStatusIndicator"),
    detailStatusLabel: getElement("detailStatusLabel"),
    detailUrl: getElement("detailWebsiteUrl"),
    detailLastChecked: getElement("detailLastChecked"),
    detailLastUpdated: getElement("detailLastUpdated"),

    uptime24h: getElement("uptime24h"),
    uptime7d: getElement("uptime7d"),
    uptime30d: getElement("uptime30d"),

    averageResponse: getElement("averageResponse"),
    successfulChecks: getElement("successfulChecks"),
    failedChecks: getElement("failedChecks"),

    responseChart: getElement("responseChart"),
    responseHistoryCount: getElement("responseHistoryCount"),
    graphAverage: getElement("graphAverage"),

    monitoringEvents: getElement("monitoringEvents"),
    eventCount: getElement("eventCount")
};


/* =========================================
   4. APPLICATION STATE
========================================= */

let isLoading = false;
let detailIsLoading = false;
let recentEventsIsLoading = false;
let graphIsLoading = false;

let refreshTimer = null;
let recentEventsTimer = null;
let graphRefreshTimer = null;
let midnightResetTimer = null;

let currentPage = "overview";
let selectedWebsiteId = null;

let selectedResponseRange = "24h";
let currentResponseHistory = [];

let graphZoom = null;
let graphPlotConfig = null;
let graphPan = null;

let graphAnimationFrame = null;
let pendingGraphPointerEvent = null;

const websiteResults = new Map();
const detailCache = new Map();

let detailLoadToken = 0;

const RESPONSE_RANGES = {
    "24h": {
        label: "Today",
        duration: 24 * 60 * 60 * 1000
    },
    "7d": {
        label: "7 Days",
        duration: 7 * 24 * 60 * 60 * 1000
    },
    "30d": {
        label: "30 Days",
        duration: 30 * 24 * 60 * 60 * 1000
    }
};


/* =========================================
   5. GENERAL HELPERS
========================================= */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function setText(element, value) {
    if (element) element.textContent = value;
}

function formatResponseTime(time) {
    if (
        time === null ||
        time === undefined ||
        !Number.isFinite(Number(time))
    ) {
        return "N/A";
    }

    return `${Math.round(Number(time))} ms`;
}

function formatDate(date) {
    if (!date) return "Not checked";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Unknown";
    }

    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    }).format(parsedDate);
}

function formatTime(date) {
    if (!date) return "Unknown";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Unknown";
    }

    return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    }).format(parsedDate);
}

function formatGraphDate(date, range) {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "";

    if (range === "24h") {
        return new Intl.DateTimeFormat("en-GB", {
            hour: "2-digit",
            minute: "2-digit"
        }).format(parsedDate);
    }

    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short"
    }).format(parsedDate);
}

function getWebsiteById(id) {
    return websites.find(website => website.id === id);
}

function getLatestCheckTime() {
    const dates = Array.from(websiteResults.values())
        .map(website => website.lastChecked)
        .filter(Boolean)
        .map(date => new Date(date).getTime())
        .filter(Number.isFinite);

    return dates.length
        ? new Date(Math.max(...dates))
        : null;
}

function getStartOfToday() {
    const now = new Date();

    return new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
    );
}

function getNextMidnight() {
    const now = new Date();

    return new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1
    );
}

function getStatusInformation(status) {
    const statuses = {
        online: { label: "Operational", class: "online" },
        degraded: { label: "Degraded", class: "warning" },
        offline: { label: "Offline", class: "offline" },
        unknown: { label: "Unknown", class: "warning" },
        pending: { label: "Awaiting Data", class: "warning" }
    };

    return statuses[status] || statuses.unknown;
}


/* =========================================
   6. SUPABASE REQUEST HELPER
========================================= */

async function supabaseRequest(path, options = {}) {
    const response = await fetch(`${SUPABASE_URL}${path}`, {
        ...options,
        headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
            "Accept": "application/json",
            ...(options.headers || {})
        }
    });

    if (!response.ok) {
        const errorText = await response.text();

        throw new Error(
            `Supabase request failed (${response.status}): ${errorText}`
        );
    }

    if (response.status === 204) return null;

    return response.json();
}


/* =========================================
   7. DATABASE FETCH FUNCTIONS
========================================= */

async function fetchMonitoringData() {
    const parameters = new URLSearchParams({
        select: "website_id,is_online,status_code,response_time_ms,error,checked_at",
        order: "checked_at.desc",
        limit: "1000"
    });

    return supabaseRequest(
        `/rest/v1/${DATABASE_TABLE}?${parameters}`
    );
}

async function fetchWebsiteStatistics(websiteId) {
    return supabaseRequest(
        `/rest/v1/rpc/${STATS_FUNCTION}`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                p_website_id: websiteId
            })
        }
    );
}

async function fetchResponseHistory(websiteId) {
    const startDate = new Date(
        Date.now() - HISTORY_DAYS * 86400000
    );

    const parameters = new URLSearchParams({
        select: "website_id,is_online,status_code,response_time_ms,error,checked_at",
        website_id: `eq.${websiteId}`,
        checked_at: `gte.${startDate.toISOString()}`,
        order: "checked_at.asc"
    });

    const pageSize = 1000;
    const allRecords = [];

    for (let offset = 0; ; offset += pageSize) {
        const pageParameters = new URLSearchParams(parameters);

        const page = await supabaseRequest(
            `/rest/v1/${DATABASE_TABLE}?${pageParameters}`,
            {
                headers: {
                    "Range-Unit": "items",
                    "Range": `${offset}-${offset + pageSize - 1}`
                }
            }
        );

        if (!Array.isArray(page) || !page.length) break;

        allRecords.push(...page);

        if (page.length < pageSize) break;
    }

    return allRecords;
}

async function fetchRecentMonitoringEvents(websiteId) {
    const parameters = new URLSearchParams({
        select: "website_id,is_online,status_code,response_time_ms,error,checked_at",
        website_id: `eq.${websiteId}`,
        order: "checked_at.desc",
        limit: "20"
    });

    return supabaseRequest(
        `/rest/v1/${DATABASE_TABLE}?${parameters}`
    );
}


/* =========================================
   8. RECENT EVENTS REFRESH
========================================= */

async function refreshRecentMonitoringEvents() {
    if (
        currentPage !== "detail" ||
        !selectedWebsiteId ||
        recentEventsIsLoading
    ) return;

    const websiteId = selectedWebsiteId;

    recentEventsIsLoading = true;

    try {
        const events = await fetchRecentMonitoringEvents(websiteId);

        if (
            currentPage !== "detail" ||
            selectedWebsiteId !== websiteId
        ) return;

        renderMonitoringEvents(events);

    } catch (error) {
        console.error(
            "[LD Systems] Recent events refresh failed:",
            error
        );

    } finally {
        recentEventsIsLoading = false;
    }
}


/* =========================================
   9. INITIALISE WEBSITES
========================================= */

function initialiseWebsites() {
    websites.forEach(website => {
        websiteResults.set(website.id, {
            ...website,
            status: "pending",
            responseTime: null,
            statusCode: null,
            lastChecked: null,
            error: null
        });
    });

    updateStatistics();
    renderWebsites();
}


/* =========================================
   10. PROCESS MONITORING DATA
========================================= */

function processMonitoringData(data) {
    const latestChecks = new Map();

    data.forEach(record => {
        if (!record.website_id) return;

        if (!latestChecks.has(record.website_id)) {
            latestChecks.set(record.website_id, record);
        }
    });

    websites.forEach(website => {
        const record = latestChecks.get(website.id);

        if (!record) {
            websiteResults.set(website.id, {
                ...website,
                status: "pending",
                responseTime: null,
                statusCode: null,
                lastChecked: null,
                error: null
            });

            return;
        }

        const responseTime =
            record.response_time_ms !== null
                ? Number(record.response_time_ms)
                : null;

        const statusCode =
            record.status_code !== null
                ? Number(record.status_code)
                : null;

        let status;

        if (record.is_online === false) {
            status = "offline";
        } else if (statusCode !== null && statusCode >= 400) {
            status = "degraded";
        } else if (
            responseTime !== null &&
            responseTime > DEGRADED_RESPONSE_TIME
        ) {
            status = "degraded";
        } else if (record.is_online === true) {
            status = "online";
        } else {
            status = "unknown";
        }

        websiteResults.set(website.id, {
            ...website,
            status,
            responseTime,
            statusCode,
            lastChecked: record.checked_at,
            error: record.error || null
        });
    });
}


/* =========================================
   11. MAIN MONITORING REFRESH
========================================= */

async function refreshMonitoringData() {
    if (isLoading) return;

    isLoading = true;
    setRefreshButtonState(true);

    try {
        const data = await fetchMonitoringData();

        processMonitoringData(data);

        updateStatistics();
        renderWebsites();
        updateGlobalStatus();

        const latestCheck = getLatestCheckTime();

        const formattedTime = latestCheck
            ? formatDate(latestCheck)
            : "Awaiting first check";

        setText(elements.lastUpdated, formattedTime);
        setText(elements.websitesLastUpdated, formattedTime);

        if (currentPage === "detail" && selectedWebsiteId) {
            renderDetailCurrentStatus();
        }

        console.log(
            "[LD Systems] Monitoring data refreshed.",
            data.length,
            "records retrieved."
        );

    } catch (error) {
        console.error("[LD Systems] Database error:", error);

        setText(
            elements.globalStatus,
            "Monitoring Data Unavailable"
        );

        setText(
            elements.globalDescription,
            "Unable to retrieve the latest monitoring information."
        );

        setText(elements.globalLabel, "DATABASE ERROR");

        setGlobalIndicator("warning");

    } finally {
        isLoading = false;
        setRefreshButtonState(false);
    }
}


/* =========================================
   12. STATISTICS
========================================= */

function updateStatistics() {
    const results = Array.from(websiteResults.values());

    const online = results.filter(w => w.status === "online").length;
    const degraded = results.filter(w => w.status === "degraded").length;
    const offline = results.filter(w => w.status === "offline").length;

    setText(elements.total, results.length);
    setText(elements.online, online);
    setText(elements.degraded, degraded);
    setText(elements.offline, offline);

    setText(elements.websiteCount, results.length);
    setText(elements.directoryWebsiteCount, results.length);
}

function updateGlobalStatus() {
    const results = Array.from(websiteResults.values());

    if (!results.length) {
        setText(elements.globalStatus, "No Websites Registered");
        setText(elements.globalDescription, "There are currently no registered websites.");
        setText(elements.globalLabel, "NO WEBSITES");
        setGlobalIndicator("warning");
        return;
    }

    const online = results.filter(w => w.status === "online").length;
    const degraded = results.filter(w => w.status === "degraded").length;
    const offline = results.filter(w => w.status === "offline").length;

    const unknown = results.filter(w =>
        w.status === "unknown" || w.status === "pending"
    ).length;

    if (offline > 0) {
        setText(elements.globalStatus, "System Issues Detected");
        setText(elements.globalDescription, `${offline} website(s) are currently offline.`);
        setText(elements.globalLabel, "SERVICE DISRUPTION");
        setGlobalIndicator("offline");
        return;
    }

    if (degraded > 0 || unknown > 0) {
        setText(elements.globalStatus, "Partial Degradation");
        setText(
            elements.globalDescription,
            "Some websites are experiencing issues or have no available monitoring results."
        );
        setText(elements.globalLabel, "DEGRADED");
        setGlobalIndicator("warning");
        return;
    }

    if (online === results.length) {
        setText(elements.globalStatus, "All Systems Operational");
        setText(
            elements.globalDescription,
            "All monitored websites are responding normally."
        );
        setText(elements.globalLabel, "OPERATIONAL");
        setGlobalIndicator("online");
    }
}

function setGlobalIndicator(status) {
    if (!elements.globalIndicator) return;

    elements.globalIndicator.className = "status-indicator";

    if (status === "online") {
        elements.globalIndicator.classList.add("online");
    }

    if (status === "warning") {
        elements.globalIndicator.classList.add("warning");
    }

    if (status === "offline") {
        elements.globalIndicator.classList.add("offline");
    }
}


/* =========================================
   13. WEBSITE CARDS
========================================= */

function createWebsiteCard(website) {
    const statusInformation = getStatusInformation(website.status);

    const statusCode = website.statusCode !== null
        ? `HTTP ${escapeHTML(website.statusCode)}`
        : "N/A";

    return `
        <article class="website-card">

            <div class="website-card-main">

                <div class="website-card-icon">◈</div>

                <div class="website-information">
                    <h3>${escapeHTML(website.name)}</h3>

                    <a
                        href="${escapeHTML(website.url)}"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        ${escapeHTML(website.url)}
                    </a>

                    <p>${escapeHTML(website.description)}</p>

                    ${
                        website.error
                            ? `<small class="website-error">${escapeHTML(website.error)}</small>`
                            : ""
                    }
                </div>

            </div>

            <div class="website-card-details">

                <div class="website-metric">
                    <span>RESPONSE TIME</span>
                    <strong>${formatResponseTime(website.responseTime)}</strong>
                </div>

                <div class="website-metric">
                    <span>HTTP STATUS</span>
                    <strong>${statusCode}</strong>
                </div>

                <div class="website-metric">
                    <span>LAST CHECKED</span>
                    <strong>${escapeHTML(formatDate(website.lastChecked))}</strong>
                </div>

            </div>

            <div class="website-card-actions">

                <div class="website-card-status">
                    <span class="status-indicator ${statusInformation.class}"></span>
                    <span class="status-text ${statusInformation.class}">
                        ${statusInformation.label}
                    </span>
                </div>

                <button
                    type="button"
                    class="refresh-button website-detail-button"
                    data-website-id="${escapeHTML(website.id)}"
                >
                    View Monitoring Details →
                </button>

            </div>

        </article>
    `;
}

function renderWebsites() {
    const results = Array.from(websiteResults.values());

    if (elements.websiteList) {
        elements.websiteList.innerHTML = results.length
            ? results.map(createWebsiteCard).join("")
            : `
                <div class="empty-state">
                    <div class="empty-icon">◈</div>
                    <h3>No Websites Registered</h3>
                    <p>There are currently no registered websites with LD Systems.</p>
                </div>
            `;
    }

    if (!elements.websiteDirectoryList) return;

    const searchTerm =
        elements.websiteSearch?.value.trim().toLowerCase() || "";

    const selectedStatus =
        elements.websiteStatusFilter?.value || "all";

    const filteredResults = results.filter(website => {
        const matchesSearch =
            website.name.toLowerCase().includes(searchTerm) ||
            website.url.toLowerCase().includes(searchTerm) ||
            website.description.toLowerCase().includes(searchTerm);

        const matchesStatus =
            selectedStatus === "all" ||
            website.status === selectedStatus;

        return matchesSearch && matchesStatus;
    });

    elements.websiteDirectoryList.innerHTML = filteredResults.length
        ? filteredResults.map(createWebsiteCard).join("")
        : `
            <div class="empty-state directory-empty">
                <div class="empty-icon">⌕</div>
                <h3>No Matching Websites</h3>
                <p>Try changing your search or selecting a different status filter.</p>
            </div>
        `;

    setText(
        elements.websiteResultsCount,
        `${filteredResults.length} of ${results.length} websites`
    );
}

function setRefreshButtonState(loading) {
    [
        elements.refreshButton,
        elements.websitePageRefreshButton
    ].forEach(button => {
        if (!button) return;

        button.disabled = loading;

        button.innerHTML = loading
            ? `<span class="refresh-icon">↻</span> Updating...`
            : `<span class="refresh-icon">↻</span> Refresh Data`;
    });
}


/* =========================================
   14. WEBSITE DETAIL STATUS
========================================= */

function renderDetailCurrentStatus() {
    if (!selectedWebsiteId) return;

    const website = websiteResults.get(selectedWebsiteId);

    if (!website) return;

    const info = getStatusInformation(website.status);

    setText(elements.detailName, website.name);
    setText(elements.detailDescription, website.description);
    setText(elements.detailStatus, info.label);
    setText(elements.detailStatusLabel, info.label.toUpperCase());

    let description;

    if (website.status === "online") {
        description = "The latest monitoring result indicates that this website is responding normally.";
    } else if (website.status === "offline") {
        description = "The latest monitoring result indicates that this website is not responding.";
    } else if (website.status === "degraded") {
        description = "The website is responding but may be experiencing performance or HTTP issues.";
    } else {
        description = "Waiting for a valid monitoring result.";
    }

    setText(elements.detailStatusDescription, description);

    if (elements.detailStatusIndicator) {
        elements.detailStatusIndicator.className =
            `status-indicator ${info.class}`;
    }

    if (elements.detailUrl) {
        elements.detailUrl.href = website.url;
        elements.detailUrl.textContent = website.url;
    }

    setText(elements.detailLastChecked, formatDate(website.lastChecked));
}

function formatUptime(value) {
    if (value === null || value === undefined) return "N/A";

    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toFixed(2)}%`
        : "N/A";
}

function renderWebsiteStatistics(stats) {
    if (Array.isArray(stats)) stats = stats[0];

    if (!stats) {
        throw new Error("No statistics were returned.");
    }

    setText(elements.uptime24h, formatUptime(stats.uptime_24h));
    setText(elements.uptime7d, formatUptime(stats.uptime_7d));
    setText(elements.uptime30d, formatUptime(stats.uptime_30d));

    const average = stats.average_response_time;

    setText(
        elements.averageResponse,
        average !== null && average !== undefined
            ? formatResponseTime(Number(average))
            : "N/A"
    );

    setText(elements.successfulChecks, stats.successful_checks ?? 0);
    setText(elements.failedChecks, stats.failed_checks ?? 0);
}


/* =========================================
   15. GRAPH RANGE FILTERING
========================================= */

function getFilteredResponseHistory(records, range) {
    const now = Date.now();

    const cutoff = range === "24h"
        ? getStartOfToday().getTime()
        : now - (RESPONSE_RANGES[range]?.duration || 0);

    return records.filter(record => {
        if (!record.checked_at) return false;

        const timestamp = new Date(record.checked_at).getTime();

        return Number.isFinite(timestamp) &&
            timestamp >= cutoff &&
            timestamp <= now;
    });
}

function setResponseRange(range) {
    if (!RESPONSE_RANGES[range]) return;

    selectedResponseRange = range;

    resetResponseZoom(false);

    renderResponseChart(currentResponseHistory);
}


/* =========================================
   16. GRAPH VIEW AND INTERACTION HELPERS
========================================= */

function resetResponseZoom(render = true) {
    graphZoom = null;
    graphPan = null;

    if (graphAnimationFrame) {
        cancelAnimationFrame(graphAnimationFrame);
        graphAnimationFrame = null;
    }

    pendingGraphPointerEvent = null;

    if (render && elements.responseChart) {
        renderResponseChart(currentResponseHistory);
    }
}

function clampGraphValue(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
}

function getSVGPointerPosition(event, svg) {
    if (!svg) return null;

    const matrix = svg.getScreenCTM();

    if (!matrix) return null;

    const point = svg.createSVGPoint();

    point.x = event.clientX;
    point.y = event.clientY;

    const transformed = point.matrixTransform(matrix.inverse());

    return {
        x: transformed.x,
        y: transformed.y
    };
}

/*
   The graph view is independent of measurement boundaries.

   The graph can be moved horizontally and vertically
   without changing the fixed plotting rectangle.
*/

function getCurrentGraphBounds(config) {
    if (graphZoom) return { ...graphZoom };

    return {
        xMin: config.baseTimeStart,
        xMax: config.baseTimeEnd,
        yMin: config.baseChartMin,
        yMax: config.baseChartMax
    };
}

function saveGraphBounds(bounds, config) {
    const isOriginalView =
        Math.abs(bounds.xMin - config.baseTimeStart) < 1 &&
        Math.abs(bounds.xMax - config.baseTimeEnd) < 1 &&
        Math.abs(bounds.yMin - config.baseChartMin) < 0.1 &&
        Math.abs(bounds.yMax - config.baseChartMax) < 0.1;

    graphZoom = isOriginalView
        ? null
        : { ...bounds };
}


/* =========================================
   17. MOUSE WHEEL ZOOM
========================================= */

function handleGraphWheel(event) {
    const svg = event.target.closest?.(".response-chart-svg");

    if (!svg || !graphPlotConfig || graphPan) return;

    const config = graphPlotConfig;
    const pointer = getSVGPointerPosition(event, svg);

    if (!pointer) return;

    const insidePlot =
        pointer.x >= config.paddingLeft &&
        pointer.x <= config.width - config.paddingRight &&
        pointer.y >= config.paddingTop &&
        pointer.y <= config.height - config.paddingBottom;

    if (!insidePlot) return;

    event.preventDefault();

    const current = getCurrentGraphBounds(config);

    const xRange = current.xMax - current.xMin;
    const yRange = current.yMax - current.yMin;

    const xRatio =
        (pointer.x - config.paddingLeft) / config.chartWidth;

    const yRatio =
        (pointer.y - config.paddingTop) / config.chartHeight;

    const anchorTime =
        current.xMin + xRatio * xRange;

    const anchorValue =
        current.yMax - yRatio * yRange;

    const factor = event.deltaY < 0 ? 0.80 : 1.25;

    /*
       Zoom limits are based on the selected time range.

       This allows 24H, 7D and 30D to zoom independently
       without using measurement boundaries as pan limits.
    */

    const selectedDuration =
        RESPONSE_RANGES[selectedResponseRange].duration;

    const newXRange = clampGraphValue(
        xRange * factor,
        1000,
        selectedDuration
    );

    const newYRange = clampGraphValue(
        yRange * factor,
        1,
        Math.max(config.baseChartMax - config.baseChartMin, 1)
    );

    const newBounds = {
        xMin: anchorTime - xRatio * newXRange,
        xMax: anchorTime + (1 - xRatio) * newXRange,

        yMax: anchorValue + yRatio * newYRange,
        yMin: anchorValue - (1 - yRatio) * newYRange
    };

    saveGraphBounds(newBounds, config);

    renderResponseChart(currentResponseHistory);
}


/* =========================================
   18. FREE GRAPH PANNING
========================================= */

/*
   The plotting rectangle remains fixed.

   Only the graph coordinate bounds move.

   Horizontal movement:
   - Drag left to move towards later measurements.
   - Drag right to move towards earlier measurements.

   Vertical movement:
   - Drag upwards to move towards higher response times.
   - Drag downwards to move towards lower response times.

   A very small additional downward movement is allowed.

   The SVG clipPath prevents graph content from escaping
   the fixed plotting rectangle.
*/

function handleGraphPointerDown(event) {
    if (event.button !== 0) return;

    const svg = event.target.closest?.(".response-chart-svg");

    if (!svg || !graphPlotConfig) return;

    if (event.target.closest?.(".response-chart-point")) {
        return;
    }

    const config = graphPlotConfig;
    const pointer = getSVGPointerPosition(event, svg);

    if (!pointer) return;

    const insidePlot =
        pointer.x >= config.paddingLeft &&
        pointer.x <= config.width - config.paddingRight &&
        pointer.y >= config.paddingTop &&
        pointer.y <= config.height - config.paddingBottom;

    if (!insidePlot) return;

    const bounds = getCurrentGraphBounds(config);
    const rect = svg.getBoundingClientRect();

    graphPan = {
        pointerId: event.pointerId,

        startClientX: event.clientX,
        startClientY: event.clientY,

        startBounds: { ...bounds },

        chartWidth: config.chartWidth,
        chartHeight: config.chartHeight,

        svgWidth: config.width,
        svgHeight: config.height,

        screenWidth: rect.width,
        screenHeight: rect.height
    };

    /*
       Capture the pointer on the permanent chart container,
       not the SVG that gets replaced during rendering.
    */

    elements.responseChart.setPointerCapture(event.pointerId);

    svg.classList.add("is-panning");

    event.preventDefault();
}

function applyGraphPointerMove(event) {
    if (!graphPan || event.pointerId !== graphPan.pointerId) {
        return;
    }

    const pan = graphPan;

    if (!graphPlotConfig) return;

    const deltaX =
        (event.clientX - pan.startClientX) *
        (pan.svgWidth / Math.max(pan.screenWidth, 1));

    const deltaY =
        (event.clientY - pan.startClientY) *
        (pan.svgHeight / Math.max(pan.screenHeight, 1));

    const original = pan.startBounds;

    const timeRange = original.xMax - original.xMin;
    const valueRange = original.yMax - original.yMin;

    const timeShift =
        -(deltaX / pan.chartWidth) * timeRange;

    /*
       Slightly reduce vertical drag sensitivity.
       This makes small downward adjustments easier
       and prevents the graph from moving too far at once.
    */

    const verticalSensitivity = 0.95;

    const valueShift =
        (deltaY / pan.chartHeight) *
        valueRange *
        verticalSensitivity;

    const newBounds = {
        xMin: original.xMin + timeShift,
        xMax: original.xMax + timeShift,

        yMin: original.yMin + valueShift,
        yMax: original.yMax + valueShift
    };

    graphZoom = { ...newBounds };

    renderResponseChart(currentResponseHistory);

    elements.responseChart
        .querySelector(".response-chart-svg")
        ?.classList.add("is-panning");

    event.preventDefault();
}

function handleGraphPointerMove(event) {
    if (!graphPan || event.pointerId !== graphPan.pointerId) {
        return;
    }

    pendingGraphPointerEvent = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        preventDefault: () => event.preventDefault()
    };

    if (graphAnimationFrame) return;

    graphAnimationFrame = requestAnimationFrame(() => {
        graphAnimationFrame = null;

        if (!pendingGraphPointerEvent) return;

        const latestEvent = pendingGraphPointerEvent;
        pendingGraphPointerEvent = null;

        applyGraphPointerMove(latestEvent);
    });

    event.preventDefault();
}

function handleGraphPointerUp(event) {
    if (!graphPan || event.pointerId !== graphPan.pointerId) {
        return;
    }

    if (graphAnimationFrame) {
        cancelAnimationFrame(graphAnimationFrame);
        graphAnimationFrame = null;
    }

    if (pendingGraphPointerEvent) {
        applyGraphPointerMove(pendingGraphPointerEvent);
        pendingGraphPointerEvent = null;
    }

    graphPan = null;

    if (
        elements.responseChart.hasPointerCapture?.(event.pointerId)
    ) {
        elements.responseChart.releasePointerCapture(event.pointerId);
    }

    elements.responseChart
        .querySelectorAll(".response-chart-svg")
        .forEach(svg => svg.classList.remove("is-panning"));
}


/* =========================================
   19. GRAPH INTERACTION STYLES
========================================= */

function installGraphZoomStyles() {
    if (getElement("ldGraphZoomStyles")) return;

    const style = document.createElement("style");

    style.id = "ldGraphZoomStyles";

    style.textContent = `
        .response-chart-svg {
            cursor: grab;
            user-select: none;
            touch-action: none;
            overflow: hidden;
            display: block;
            width: 100%;
        }

        .response-chart-svg.is-panning {
            cursor: grabbing !important;
        }

        .response-chart-svg .response-chart-point {
            cursor: pointer;
        }

        .response-chart-svg .response-chart-point:hover {
            filter: brightness(1.2);
        }

        .response-chart-svg .response-chart-point.selected {
            stroke: #A855F7;
            stroke-width: 4;
            filter: brightness(1.3);
        }

        .response-reset-zoom {
            margin-left: 5px;
        }

        .response-reset-zoom:disabled {
            opacity: 0.4;
            cursor: not-allowed;
        }

        .response-chart-zoom-hint {
            padding: 8px 12px;
            color: #9992A8;
            font-size: 11px;
            text-align: center;
        }

        .response-chart-stage {
            position: relative;
            width: 100%;
            overflow: hidden;
        }

        .response-chart-tooltip {
            pointer-events: none;
        }
    `;

    document.head.appendChild(style);
}


/* =========================================
   20. RESPONSE HISTORY GRAPH
========================================= */

function renderResponseChart(records) {
    if (!elements.responseChart) return;

    if (Array.isArray(records)) {
        currentResponseHistory = records;
    }

    const now = Date.now();

    const filteredRecords = getFilteredResponseHistory(
        currentResponseHistory,
        selectedResponseRange
    );

    const validRecords = filteredRecords
        .filter(record =>
            record.checked_at &&
            record.is_online === true &&
            record.response_time_ms !== null &&
            Number.isFinite(Number(record.response_time_ms))
        )
        .sort((a, b) =>
            new Date(a.checked_at) - new Date(b.checked_at)
        );

    const rangeLabel = RESPONSE_RANGES[selectedResponseRange].label;

    const rangeButtons = `
        <div class="response-chart-toolbar">

            <div class="response-chart-heading">
                <span class="response-chart-kicker">RESPONSE HISTORY</span>
                <span class="response-chart-period">${rangeLabel}</span>
            </div>

            <div class="response-range-selector" role="group">

                ${Object.keys(RESPONSE_RANGES).map(key => `
                    <button
                        type="button"
                        class="response-range-button ${selectedResponseRange === key ? "active" : ""}"
                        data-response-range="${key}"
                        aria-pressed="${selectedResponseRange === key}"
                    >
                        ${key.toUpperCase()}
                    </button>
                `).join("")}

                <button
                    type="button"
                    class="response-range-button response-reset-zoom"
                    data-reset-response-zoom
                    ${graphZoom ? "" : "disabled"}
                >
                    Reset Zoom
                </button>

            </div>

        </div>
    `;

    elements.responseChart._responsePoints = [];

    setText(
        elements.responseHistoryCount,
        `${validRecords.length} RECORDS`
    );

    if (!validRecords.length) {
        graphPlotConfig = null;
        graphZoom = null;

        elements.responseChart.innerHTML = `
            ${rangeButtons}

            <div class="response-chart-empty">
                <div class="empty-icon">◈</div>
                <h3>No Response Measurements</h3>
                <p>No successful response-time measurements are available for the selected period.</p>
            </div>
        `;

        setText(elements.graphAverage, "-- ms");
        return;
    }

    /*
       Fixed SVG dimensions.

       These dimensions never change when panning.
       Only the graph coordinate bounds change.
    */

    const width = 1000;
    const height = 380;

    const paddingLeft = 68;
    const paddingRight = 30;
    const paddingTop = 32;
    const paddingBottom = 48;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const values = validRecords.map(record =>
        Number(record.response_time_ms)
    );

    const timestamps = validRecords.map(record =>
        new Date(record.checked_at).getTime()
    );

    const minimumValue = Math.min(...values);
    const maximumValue = Math.max(...values);

    const spread = Math.max(maximumValue - minimumValue, 50);
    const zoomPadding = Math.max(spread * 0.25, 20);

    const baseChartMin = Math.max(
        0,
        Math.floor((minimumValue - zoomPadding) / 25) * 25
    );

    const baseChartMax = Math.max(
        baseChartMin + 50,
        Math.ceil((maximumValue + zoomPadding) / 25) * 25
    );

    /*
       Each selected range receives its own time window.

       24H starts at local midnight.
       7D covers the previous seven days.
       30D covers the previous thirty days.
    */

    const baseTimeStart = selectedResponseRange === "24h"
        ? getStartOfToday().getTime()
        : now - RESPONSE_RANGES[selectedResponseRange].duration;

    const baseTimeEnd = now;

    const baseBounds = {
        xMin: baseTimeStart,
        xMax: baseTimeEnd,
        yMin: baseChartMin,
        yMax: baseChartMax
    };

    graphPlotConfig = {
        width,
        height,
        paddingLeft,
        paddingRight,
        paddingTop,
        paddingBottom,
        chartWidth,
        chartHeight,

        baseTimeStart,
        baseTimeEnd,
        baseChartMin,
        baseChartMax
    };

    /*
       Preserve the current zoom and free-pan position.

       Changing between 24H, 7D and 30D resets the view
       through setResponseRange().
    */

    const currentBounds = graphZoom
        ? { ...graphZoom }
        : { ...baseBounds };

    const isOriginalView =
        Math.abs(currentBounds.xMin - baseTimeStart) < 1 &&
        Math.abs(currentBounds.xMax - baseTimeEnd) < 1 &&
        Math.abs(currentBounds.yMin - baseChartMin) < 0.1 &&
        Math.abs(currentBounds.yMax - baseChartMax) < 0.1;

    graphZoom = isOriginalView ? null : currentBounds;

    const timeStart = currentBounds.xMin;
    const timeEnd = currentBounds.xMax;
    const chartMin = currentBounds.yMin;
    const chartMax = currentBounds.yMax;

    const timeRange = Math.max(timeEnd - timeStart, 1);
    const valueRange = Math.max(chartMax - chartMin, 0.1);

    graphPlotConfig = {
        ...graphPlotConfig,

        timeStart,
        timeEnd,
        chartMin,
        chartMax
    };

    function getX(record) {
        const timestamp = new Date(record.checked_at).getTime();

        return paddingLeft +
            ((timestamp - timeStart) / timeRange) * chartWidth;
    }

    function getY(record) {
        const value = Number(record.response_time_ms);

        return paddingTop + chartHeight -
            ((value - chartMin) / valueRange) * chartHeight;
    }

    /*
       Keep all valid measurements available for rendering.
       SVG clipping handles anything outside the plot area.
    */

    const points = validRecords.map((record, index) => ({
        x: getX(record),
        y: getY(record),
        value: Number(record.response_time_ms),
        date: record.checked_at,
        index
    }));

    const linePath = points.map((point, index) =>
        `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`
    ).join(" ");

    const areaPath = points.length
        ? `${linePath} L ${points[points.length - 1].x} ${paddingTop + chartHeight} L ${points[0].x} ${paddingTop + chartHeight} Z`
        : "";

    const gridLines = Array.from({ length: 6 }, (_, index) => {
        const ratio = index / 5;
        const y = paddingTop + chartHeight * ratio;
        const value = chartMax - (chartMax - chartMin) * ratio;

        return `
            <line
                x1="${paddingLeft}"
                y1="${y}"
                x2="${width - paddingRight}"
                y2="${y}"
                class="response-grid-line"
            />

            <text
                x="${paddingLeft - 12}"
                y="${y + 4}"
                class="response-axis-label"
                text-anchor="end"
            >
                ${Math.round(value)}
            </text>
        `;
    }).join("");

    const tickLabels = Array.from({ length: 5 }, (_, index) => {
        const ratio = index / 4;
        const timestamp = timeStart + timeRange * ratio;

        return `
            <text
                x="${paddingLeft + chartWidth * ratio}"
                y="${height - 12}"
                class="response-axis-label"
                text-anchor="${index === 0 ? "start" : index === 4 ? "end" : "middle"}"
            >
                ${escapeHTML(formatGraphDate(timestamp, selectedResponseRange))}
            </text>
        `;
    }).join("");

    const circles = points.map(point => `
        <circle
            class="response-chart-point"
            data-point-index="${point.index}"
            cx="${point.x}"
            cy="${point.y}"
            r="5"
            fill="#8B35E8"
            stroke="#F5F2FA"
            stroke-width="2"
            tabindex="0"
            focusable="true"
            role="button"
            aria-label="${Math.round(point.value)} milliseconds at ${escapeHTML(formatDate(point.date))}"
        />
    `).join("");

    const visibleValues = points
        .filter(point =>
            point.x >= paddingLeft &&
            point.x <= width - paddingRight &&
            point.y >= paddingTop &&
            point.y <= height - paddingBottom
        )
        .map(point => point.value);

    const average = visibleValues.length
        ? visibleValues.reduce((total, value) => total + value, 0) / visibleValues.length
        : 0;

    const zoomStatus = graphZoom
        ? "Drag to move freely • Scroll to zoom • Reset Zoom to return to the full view"
        : "Drag to move freely • Scroll to zoom in and out";

    elements.responseChart.innerHTML = `
        ${rangeButtons}

        <div class="response-chart-stage">

            <svg
                viewBox="0 0 ${width} ${height}"
                width="100%"
                role="group"
                aria-label="Interactive website response time history graph"
                class="response-chart-svg"
            >

                <defs>

                    <linearGradient
                        id="ldGraphGradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                    >
                        <stop offset="0%" stop-color="#8B35E8" stop-opacity="0.30"/>
                        <stop offset="100%" stop-color="#8B35E8" stop-opacity="0.01"/>
                    </linearGradient>

                    <!-- Fixed plotting area -->

                    <clipPath id="ldGraphPlotClip">
                        <rect
                            x="${paddingLeft}"
                            y="${paddingTop}"
                            width="${chartWidth}"
                            height="${chartHeight}"
                        />
                    </clipPath>

                </defs>

                <!-- Fixed chart grid -->

                ${gridLines}

                <!-- Graph contents clipped to the fixed plotting area -->

                <g clip-path="url(#ldGraphPlotClip)">

                    <path
                        d="${areaPath}"
                        class="response-chart-area"
                        fill="url(#ldGraphGradient)"
                    />

                    <path
                        d="${linePath}"
                        class="response-chart-line"
                        fill="none"
                        stroke="#8B35E8"
                        stroke-width="3"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    />

                    ${circles}

                </g>

                <!-- Fixed axis labels -->

                ${tickLabels}

            </svg>

            <div
                class="response-chart-tooltip"
                id="responseChartTooltip"
                role="status"
                hidden
            >
                <span class="response-tooltip-label">RESPONSE TIME</span>
                <strong id="responseTooltipValue">-- ms</strong>
                <span id="responseTooltipDate">--</span>
            </div>

        </div>

        <div class="response-chart-zoom-hint">
            ${escapeHTML(zoomStatus)}
        </div>

        <div
            class="selected-response-measurement"
            id="selectedResponseMeasurement"
            hidden
        >

            <div class="selected-response-main">
                <span class="selected-response-label">SELECTED MEASUREMENT</span>

                <strong
                    id="selectedResponseValue"
                    class="selected-response-value"
                >
                    -- ms
                </strong>

                <span
                    id="selectedResponseDate"
                    class="selected-response-date"
                >
                    Select a graph point to view its measurement.
                </span>
            </div>

            <div class="selected-response-type">
                <span class="status-indicator online"></span>
                RESPONSE TIME
            </div>

        </div>

        <div class="response-chart-footer">
            <span>${visibleValues.length} visible measurements</span>
            <span>Average: <strong>${formatResponseTime(average)}</strong></span>
        </div>
    `;

    elements.responseChart._responsePoints = points;

    setText(
        elements.graphAverage,
        visibleValues.length ? formatResponseTime(average) : "-- ms"
    );
}


/* =========================================
   21. GRAPH TOOLTIP
========================================= */

function showResponseTooltip(pointElement) {
    if (!elements.responseChart || !pointElement) return;

    const points = elements.responseChart._responsePoints || [];
    const index = Number(pointElement.dataset.pointIndex);
    const point = points[index];

    if (!point) return;

    const tooltip = getElement("responseChartTooltip");
    const tooltipValue = getElement("responseTooltipValue");
    const tooltipDate = getElement("responseTooltipDate");

    const stage = elements.responseChart.querySelector(
        ".response-chart-stage"
    );

    if (!tooltip || !stage) return;

    setText(tooltipValue, formatResponseTime(point.value));
    setText(tooltipDate, formatDate(point.date));

    const pointRect = pointElement.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();

    const pointX =
        pointRect.left + pointRect.width / 2 - stageRect.left;

    const pointY =
        pointRect.top + pointRect.height / 2 - stageRect.top;

    const tooltipWidth = tooltip.offsetWidth || 180;

    const safeX = Math.max(
        tooltipWidth / 2 + 8,
        Math.min(pointX, stageRect.width - tooltipWidth / 2 - 8)
    );

    tooltip.style.left = `${safeX}px`;
    tooltip.style.top = `${Math.max(pointY, 75)}px`;

    tooltip.hidden = false;
}

function hideResponseTooltip() {
    const tooltip = getElement("responseChartTooltip");

    if (tooltip) tooltip.hidden = true;
}


/* =========================================
   22. GRAPH POINT SELECTION
========================================= */

function selectResponsePoint(index) {
    if (!elements.responseChart) return;

    const points = elements.responseChart._responsePoints;

    if (!points || !points[index]) return;

    const point = points[index];

    const panel = getElement("selectedResponseMeasurement");
    const value = getElement("selectedResponseValue");
    const date = getElement("selectedResponseDate");

    if (!panel) return;

    panel.hidden = false;

    setText(value, formatResponseTime(point.value));
    setText(date, formatDate(point.date));

    elements.responseChart
        .querySelectorAll(".response-chart-point")
        .forEach(circle => circle.classList.remove("selected"));

    const selectedCircle = elements.responseChart.querySelector(
        `[data-point-index="${index}"]`
    );

    if (selectedCircle) {
        selectedCircle.classList.add("selected");
    }

    hideResponseTooltip();
}


/* =========================================
   23. GRAPH EVENT LISTENERS
========================================= */

if (elements.responseChart) {

    elements.responseChart.addEventListener("click", event => {
        const resetButton = event.target.closest?.(
            "[data-reset-response-zoom]"
        );

        if (resetButton) {
            resetResponseZoom(true);
            return;
        }

        const rangeButton = event.target.closest?.(
            "[data-response-range]"
        );

        if (rangeButton) {
            setResponseRange(rangeButton.dataset.responseRange);
            return;
        }

        const point = event.target.closest?.(
            ".response-chart-point"
        );

        if (point) {
            const index = Number(point.dataset.pointIndex);

            if (Number.isInteger(index)) {
                selectResponsePoint(index);
            }
        }
    });

    elements.responseChart.addEventListener(
        "wheel",
        handleGraphWheel,
        { passive: false }
    );

    elements.responseChart.addEventListener(
        "pointerdown",
        handleGraphPointerDown
    );

    elements.responseChart.addEventListener(
        "pointermove",
        handleGraphPointerMove
    );

    elements.responseChart.addEventListener(
        "pointerup",
        handleGraphPointerUp
    );

    elements.responseChart.addEventListener(
        "pointercancel",
        handleGraphPointerUp
    );

    elements.responseChart.addEventListener(
        "lostpointercapture",
        handleGraphPointerUp
    );

    elements.responseChart.addEventListener("pointerover", event => {
        const point = event.target.closest?.(".response-chart-point");

        if (point) showResponseTooltip(point);
    });

    elements.responseChart.addEventListener("pointerout", event => {
        const point = event.target.closest?.(".response-chart-point");

        if (!point) return;

        if (
            event.relatedTarget &&
            point.contains(event.relatedTarget)
        ) return;

        hideResponseTooltip();
    });

    elements.responseChart.addEventListener("focusin", event => {
        const point = event.target.closest?.(".response-chart-point");

        if (point) showResponseTooltip(point);
    });

    elements.responseChart.addEventListener("focusout", event => {
        const point = event.target.closest?.(".response-chart-point");

        if (point) hideResponseTooltip();
    });

    elements.responseChart.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;

        const point = event.target.closest?.(".response-chart-point");

        if (!point) return;

        event.preventDefault();

        const index = Number(point.dataset.pointIndex);

        if (Number.isInteger(index)) {
            selectResponsePoint(index);
        }
    });
}


/* =========================================
   24. MONITORING EVENT HISTORY
========================================= */

function renderMonitoringEvents(records) {
    if (!elements.monitoringEvents) return;

    if (!Array.isArray(records) || !records.length) {
        elements.monitoringEvents.innerHTML = `
            <div class="empty-state">
                <h3>No Monitoring Events</h3>
                <p>Monitoring events will appear here once checks have been recorded.</p>
            </div>
        `;

        setText(elements.eventCount, "0 EVENTS");
        return;
    }

    const recentRecords = [...records]
        .sort((a, b) =>
            new Date(b.checked_at) - new Date(a.checked_at)
        )
        .slice(0, 20);

    setText(elements.eventCount, `${recentRecords.length} EVENTS`);

    elements.monitoringEvents.innerHTML = recentRecords.map(record => {
        const online = record.is_online === true;
        const statusClass = online ? "online" : "offline";

        const statusText = online
            ? "Successful Check"
            : "Failed Check";

        const httpStatus = record.status_code !== null
            ? `HTTP ${escapeHTML(record.status_code)}`
            : "No HTTP response";

        const response = record.response_time_ms !== null
            ? formatResponseTime(Number(record.response_time_ms))
            : "N/A";

        const error = record.error
            ? `
                <p style="margin-top:7px;color:#F07183;font-size:11px;">
                    ${escapeHTML(record.error)}
                </p>
            `
            : "";

        return `
            <article class="website-card">

                <div class="website-card-main">
                    <div class="website-card-icon">${online ? "✓" : "×"}</div>

                    <div class="website-information">
                        <h3>${statusText}</h3>
                        <p>${escapeHTML(formatDate(record.checked_at))}</p>
                        ${error}
                    </div>
                </div>

                <div class="website-card-details">
                    <div class="website-metric">
                        <span>HTTP STATUS</span>
                        <strong>${httpStatus}</strong>
                    </div>

                    <div class="website-metric">
                        <span>RESPONSE TIME</span>
                        <strong>${response}</strong>
                    </div>
                </div>

                <div class="website-card-status">
                    <span class="status-indicator ${statusClass}"></span>
                    <span class="status-text ${statusClass}">
                        ${online ? "Successful" : "Failed"}
                    </span>
                </div>

            </article>
        `;
    }).join("");
}


/* =========================================
   25. LOAD WEBSITE DETAILS
========================================= */

async function loadWebsiteDetails(websiteId) {
    const website = getWebsiteById(websiteId);

    if (!website) return;

    selectedWebsiteId = websiteId;

    const requestToken = ++detailLoadToken;

    detailIsLoading = true;

    resetResponseZoom(false);

    showPage("detail");
    renderDetailCurrentStatus();

    setText(elements.uptime24h, "Loading...");
    setText(elements.uptime7d, "Loading...");
    setText(elements.uptime30d, "Loading...");
    setText(elements.averageResponse, "Loading...");

    setText(elements.successfulChecks, "--");
    setText(elements.failedChecks, "--");

    currentResponseHistory = [];
    selectedResponseRange = "24h";
    graphPlotConfig = null;

    if (elements.responseChart) {
        elements.responseChart._responsePoints = [];

        elements.responseChart.innerHTML = `
            <div class="empty-state">
                <h3>Loading Response History</h3>
                <p>Retrieving recorded monitoring measurements.</p>
            </div>
        `;
    }

    if (elements.monitoringEvents) {
        elements.monitoringEvents.innerHTML = `
            <div class="empty-state">
                <h3>Loading Monitoring Events</h3>
                <p>Retrieving recent monitoring activity.</p>
            </div>
        `;
    }

    try {
        const [statistics, history, recentEvents] = await Promise.all([
            fetchWebsiteStatistics(websiteId),
            fetchResponseHistory(websiteId),
            fetchRecentMonitoringEvents(websiteId)
        ]);

        if (
            requestToken !== detailLoadToken ||
            selectedWebsiteId !== websiteId ||
            currentPage !== "detail"
        ) return;

        renderWebsiteStatistics(statistics);
        renderResponseChart(history);
        renderMonitoringEvents(recentEvents);

        detailCache.set(websiteId, {
            statistics,
            history,
            updatedAt: new Date()
        });

        setText(elements.detailLastUpdated, formatDate(new Date()));

        console.log(
            `[LD Systems] Website details loaded for ${website.name}.`
        );

    } catch (error) {
        console.error("[LD Systems] Website detail error:", error);

        if (
            requestToken !== detailLoadToken ||
            selectedWebsiteId !== websiteId ||
            currentPage !== "detail"
        ) return;

        if (elements.responseChart) {
            elements.responseChart.innerHTML = `
                <div class="empty-state">
                    <h3>Unable to Load Response History</h3>
                    <p>${escapeHTML(error.message)}</p>
                </div>
            `;
        }

        if (elements.monitoringEvents) {
            elements.monitoringEvents.innerHTML = `
                <div class="empty-state">
                    <h3>Unable to Load Monitoring Events</h3>
                    <p>Check the database permissions and RPC functions.</p>
                </div>
            `;
        }

    } finally {
        if (requestToken === detailLoadToken) {
            detailIsLoading = false;
        }
    }
}


/* =========================================
   26. REFRESH DETAIL PAGE
========================================= */

async function refreshDetailPage() {
    if (!selectedWebsiteId || detailIsLoading) return;

    const websiteId = selectedWebsiteId;

    if (elements.detailRefreshButton) {
        elements.detailRefreshButton.disabled = true;

        elements.detailRefreshButton.innerHTML =
            `<span class="refresh-icon">↻</span> Updating...`;
    }

    try {
        await refreshMonitoringData();

        if (
            selectedWebsiteId !== websiteId ||
            currentPage !== "detail"
        ) return;

        await loadWebsiteDetails(websiteId);

    } finally {
        if (elements.detailRefreshButton) {
            elements.detailRefreshButton.disabled = false;

            elements.detailRefreshButton.innerHTML =
                `<span class="refresh-icon">↻</span> Refresh Data`;
        }
    }
}


/* =========================================
   27. PAGE NAVIGATION
========================================= */

function showPage(pageName) {
    const pages = {
        overview: getElement("overview"),
        websites: getElement("websitesPage"),
        information: getElement("informationPage"),
        detail: getElement("websiteDetailPage")
    };

    if (!pages[pageName]) return;

    Object.entries(pages).forEach(([name, page]) => {
        if (page) page.hidden = name !== pageName;
    });

    document.querySelectorAll(".nav-item[data-page]").forEach(item => {
        item.classList.toggle(
            "active",
            item.dataset.page === pageName
        );
    });

    const breadcrumbNames = {
        overview: "Overview",
        websites: "Websites",
        information: "Information",
        detail: selectedWebsiteId
            ? getWebsiteById(selectedWebsiteId)?.name || "Website Details"
            : "Website Details"
    };

    setText(
        getElement("breadcrumbPage"),
        breadcrumbNames[pageName] || "Overview"
    );

    currentPage = pageName;

    if (pageName !== "detail") {
        history.replaceState(null, "", `#${pageName}`);
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


/* =========================================
   28. WEBSITE DETAIL BUTTONS
========================================= */

function handleWebsiteDetailClick(event) {
    const button = event.target.closest?.(".website-detail-button");

    if (!button) return;

    const websiteId = button.dataset.websiteId;

    if (websiteId) loadWebsiteDetails(websiteId);
}

if (elements.websiteList) {
    elements.websiteList.addEventListener(
        "click",
        handleWebsiteDetailClick
    );
}

if (elements.websiteDirectoryList) {
    elements.websiteDirectoryList.addEventListener(
        "click",
        handleWebsiteDetailClick
    );
}


/* =========================================
   29. SIDEBAR NAVIGATION
========================================= */

document.querySelectorAll(".nav-item[data-page]").forEach(item => {
    item.addEventListener("click", event => {
        event.preventDefault();

        selectedWebsiteId = null;

        detailLoadToken++;
        detailIsLoading = false;

        resetResponseZoom(false);

        showPage(item.dataset.page);
    });
});


/* =========================================
   30. BACK TO WEBSITES
========================================= */

if (elements.detailBackButton) {
    elements.detailBackButton.addEventListener("click", () => {
        selectedWebsiteId = null;

        detailLoadToken++;
        detailIsLoading = false;

        resetResponseZoom(false);

        showPage("websites");
    });
}


/* =========================================
   31. REFRESH BUTTONS
========================================= */

if (elements.refreshButton) {
    elements.refreshButton.addEventListener(
        "click",
        refreshMonitoringData
    );
}

if (elements.websitePageRefreshButton) {
    elements.websitePageRefreshButton.addEventListener(
        "click",
        refreshMonitoringData
    );
}

if (elements.detailRefreshButton) {
    elements.detailRefreshButton.addEventListener(
        "click",
        refreshDetailPage
    );
}


/* =========================================
   32. SEARCH AND FILTER
========================================= */

if (elements.websiteSearch) {
    elements.websiteSearch.addEventListener(
        "input",
        renderWebsites
    );
}

if (elements.websiteStatusFilter) {
    elements.websiteStatusFilter.addEventListener(
        "change",
        renderWebsites
    );
}


/* =========================================
   33. BROWSER BACK / FORWARD
========================================= */

window.addEventListener("hashchange", () => {
    const requestedPage = window.location.hash.replace("#", "");

    if (["overview", "websites", "information"].includes(requestedPage)) {
        selectedWebsiteId = null;

        detailLoadToken++;
        detailIsLoading = false;

        resetResponseZoom(false);

        showPage(requestedPage);

    } else {
        selectedWebsiteId = null;

        detailLoadToken++;
        detailIsLoading = false;

        resetResponseZoom(false);

        showPage("overview");
    }
});


/* =========================================
   34. AUTOMATIC DETAIL REFRESH
========================================= */

async function refreshAutomaticDetailData() {
    if (
        currentPage !== "detail" ||
        !selectedWebsiteId ||
        detailIsLoading
    ) return;

    const websiteId = selectedWebsiteId;

    detailIsLoading = true;

    try {
        const statistics = await fetchWebsiteStatistics(websiteId);

        if (
            currentPage !== "detail" ||
            selectedWebsiteId !== websiteId
        ) return;

        renderWebsiteStatistics(statistics);

        detailCache.set(websiteId, {
            ...detailCache.get(websiteId),
            statistics,
            updatedAt: new Date()
        });

        setText(elements.detailLastUpdated, formatDate(new Date()));

    } catch (error) {
        console.error(
            "[LD Systems] Automatic detail refresh failed:",
            error
        );

    } finally {
        detailIsLoading = false;
    }
}


/* =========================================
   35. MINUTELY RESPONSE GRAPH REFRESH
========================================= */

async function refreshResponseGraph() {
    if (
        currentPage !== "detail" ||
        !selectedWebsiteId ||
        graphIsLoading
    ) return;

    const websiteId = selectedWebsiteId;

    graphIsLoading = true;

    try {
        const history = await fetchResponseHistory(websiteId);

        if (
            currentPage !== "detail" ||
            selectedWebsiteId !== websiteId
        ) return;

        currentResponseHistory = history;

        /*
           Preserve the current zoom and free-pan position
           when new monitoring measurements are retrieved.
        */

        renderResponseChart(history);

        detailCache.set(websiteId, {
            ...detailCache.get(websiteId),
            history,
            updatedAt: new Date()
        });

        console.log(
            "[LD Systems] Response graph refreshed.",
            history.length,
            "measurements retrieved."
        );

    } catch (error) {
        console.error(
            "[LD Systems] Response graph refresh failed:",
            error
        );

    } finally {
        graphIsLoading = false;
    }
}


/* =========================================
   36. AUTOMATIC MIDNIGHT RESET
========================================= */

function scheduleMidnightGraphReset() {
    if (midnightResetTimer) {
        clearTimeout(midnightResetTimer);
    }

    const nextMidnight = getNextMidnight();

    midnightResetTimer =
        setTimeout(async () => {

            console.log(
                "[LD Systems] Midnight reached. Starting a new monitoring day."
            );

            if (
                currentPage === "detail" &&
                selectedWebsiteId &&
                selectedResponseRange === "24h"
            ) {
                resetResponseZoom(false);

                await refreshResponseGraph();
            }

            scheduleMidnightGraphReset();

        }, nextMidnight.getTime() - Date.now());
}


/* =========================================
   37. AUTOMATIC REFRESH TIMERS
========================================= */

function startAutomaticRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    if (recentEventsTimer) clearInterval(recentEventsTimer);
    if (graphRefreshTimer) clearInterval(graphRefreshTimer);
    if (midnightResetTimer) clearTimeout(midnightResetTimer);

    refreshTimer = setInterval(async () => {
        await refreshMonitoringData();
        await refreshAutomaticDetailData();
    }, REFRESH_INTERVAL);

    recentEventsTimer = setInterval(
        refreshRecentMonitoringEvents,
        RECENT_EVENTS_REFRESH_INTERVAL
    );

    graphRefreshTimer = setInterval(
        refreshResponseGraph,
        GRAPH_REFRESH_INTERVAL
    );

    scheduleMidnightGraphReset();
}


/* =========================================
   38. INITIALISE APPLICATION
========================================= */

async function initialiseApplication() {
    console.log(
        "%c LETHAL DYNAMICS STUDIOS SYSTEMS ",
        "background: #35105C; color: #FFFFFF; padding: 8px; font-weight: bold;"
    );

    console.log(
        "[LD Systems] Initialising central monitoring dashboard..."
    );

    installGraphZoomStyles();

    initialiseWebsites();

    const requestedPage = window.location.hash.replace("#", "");

    if (["overview", "websites", "information"].includes(requestedPage)) {
        showPage(requestedPage);
    } else {
        showPage("overview");
    }

    await refreshMonitoringData();

    startAutomaticRefresh();

    console.log(
        "[LD Systems] Dashboard initialised."
    );
}


/* =========================================
   39. START APPLICATION
========================================= */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initialiseApplication
    );
} else {
    initialiseApplication();
}

