
/* =========================================
   LETHAL DYNAMICS STUDIOS SYSTEMS
   Main JavaScript - Version 3.5

   Centralised Supabase Monitoring
   Website Directory
   Uptime Statistics
   Interactive Response History Graph
   24H / 7D / 30D Graph Filters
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

const DEGRADED_RESPONSE_TIME = 2000;

const STATS_FUNCTION = "ld_get_website_stats";

const HISTORY_DAYS = 30;

const HISTORY_LIMIT = 10000;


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
let refreshTimer = null;

let currentPage = "overview";
let selectedWebsiteId = null;

let selectedResponseRange = "24h";
let currentResponseHistory = [];

const websiteResults = new Map();
const detailCache = new Map();

const RESPONSE_RANGES = {
    "24h": {
        label: "24 Hours",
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
    if (element) {
        element.textContent = value;
    }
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

    if (Number.isNaN(parsedDate.getTime())) {
        return "";
    }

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

    if (!dates.length) return null;

    return new Date(Math.max(...dates));
}


function getStatusInformation(status) {
    const statuses = {
        online: {
            label: "Operational",
            class: "online"
        },

        degraded: {
            label: "Degraded",
            class: "warning"
        },

        offline: {
            label: "Offline",
            class: "offline"
        },

        unknown: {
            label: "Unknown",
            class: "warning"
        },

        pending: {
            label: "Awaiting Data",
            class: "warning"
        }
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

    if (response.status === 204) {
        return null;
    }

    return response.json();
}


/* =========================================
   7. FETCH LATEST MONITORING RESULTS
========================================= */

async function fetchMonitoringData() {
    const parameters = new URLSearchParams({
        select: "website_id,is_online,status_code,response_time_ms,error,checked_at",
        order: "checked_at.desc",
        limit: "1000"
    });

    return supabaseRequest(
        `/rest/v1/${DATABASE_TABLE}?${parameters.toString()}`
    );
}


/* =========================================
   8. FETCH WEBSITE STATISTICS
========================================= */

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


/* =========================================
   9. FETCH 30 DAYS OF RESPONSE HISTORY
========================================= */

async function fetchResponseHistory(websiteId) {
    const startDate = new Date(
        Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000
    );

    const parameters = new URLSearchParams({
        select: "website_id,is_online,status_code,response_time_ms,error,checked_at",
        website_id: `eq.${websiteId}`,
        checked_at: `gte.${startDate.toISOString()}`,
        order: "checked_at.asc",
        limit: String(HISTORY_LIMIT)
    });

    return supabaseRequest(
        `/rest/v1/${DATABASE_TABLE}?${parameters.toString()}`
    );
}


/* =========================================
   10. INITIALISE WEBSITES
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
   11. PROCESS MONITORING RESULTS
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
        } else if (
            statusCode !== null &&
            statusCode >= 400
        ) {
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
   12. REFRESH MAIN MONITORING DATA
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
   13. UPDATE MAIN STATISTICS
========================================= */

function updateStatistics() {
    const results = Array.from(websiteResults.values());

    const online = results.filter(
        website => website.status === "online"
    ).length;

    const degraded = results.filter(
        website => website.status === "degraded"
    ).length;

    const offline = results.filter(
        website => website.status === "offline"
    ).length;

    setText(elements.total, results.length);
    setText(elements.online, online);
    setText(elements.degraded, degraded);
    setText(elements.offline, offline);

    setText(elements.websiteCount, results.length);
    setText(elements.directoryWebsiteCount, results.length);
}


/* =========================================
   14. GLOBAL SYSTEM STATUS
========================================= */

function updateGlobalStatus() {
    const results = Array.from(websiteResults.values());

    if (!results.length) {
        setText(elements.globalStatus, "No Websites Registered");

        setText(
            elements.globalDescription,
            "There are currently no registered websites."
        );

        setText(elements.globalLabel, "NO WEBSITES");

        setGlobalIndicator("warning");

        return;
    }

    const online = results.filter(
        website => website.status === "online"
    ).length;

    const degraded = results.filter(
        website => website.status === "degraded"
    ).length;

    const offline = results.filter(
        website => website.status === "offline"
    ).length;

    const unknown = results.filter(
        website =>
            website.status === "unknown" ||
            website.status === "pending"
    ).length;

    if (offline > 0) {
        setText(elements.globalStatus, "System Issues Detected");

        setText(
            elements.globalDescription,
            `${offline} website(s) are currently offline.`
        );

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


/* =========================================
   15. GLOBAL STATUS INDICATOR
========================================= */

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
   16. WEBSITE CARD GENERATOR
========================================= */

function createWebsiteCard(website) {
    const statusInformation =
        getStatusInformation(website.status);

    const responseTime =
        formatResponseTime(website.responseTime);

    const statusCode = website.statusCode !== null
        ? `HTTP ${escapeHTML(website.statusCode)}`
        : "N/A";

    const lastChecked =
        formatDate(website.lastChecked);

    return `
        <article class="website-card">

            <div class="website-card-main">

                <div class="website-card-icon">
                    ◈
                </div>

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
                    <strong>${responseTime}</strong>
                </div>

                <div class="website-metric">
                    <span>HTTP STATUS</span>
                    <strong>${statusCode}</strong>
                </div>

                <div class="website-metric">
                    <span>LAST CHECKED</span>
                    <strong>${escapeHTML(lastChecked)}</strong>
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


/* =========================================
   17. RENDER WEBSITE DIRECTORY
========================================= */

function renderWebsites() {
    const results = Array.from(websiteResults.values());

    if (elements.websiteList) {
        elements.websiteList.innerHTML = results.length
            ? results.map(createWebsiteCard).join("")
            : `
                <div class="empty-state">
                    <div class="empty-icon">◈</div>
                    <h3>No Websites Registered</h3>
                    <p>
                        There are currently no registered websites
                        with LD Systems.
                    </p>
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

    elements.websiteDirectoryList.innerHTML =
        filteredResults.length
            ? filteredResults.map(createWebsiteCard).join("")
            : `
                <div class="empty-state directory-empty">
                    <div class="empty-icon">⌕</div>
                    <h3>No Matching Websites</h3>
                    <p>
                        Try changing your search or selecting
                        a different status filter.
                    </p>
                </div>
            `;

    setText(
        elements.websiteResultsCount,
        `${filteredResults.length} of ${results.length} websites`
    );
}


/* =========================================
   18. REFRESH BUTTON STATES
========================================= */

function setRefreshButtonState(loading) {
    const buttons = [
        elements.refreshButton,
        elements.websitePageRefreshButton
    ];

    buttons.forEach(button => {
        if (!button) return;

        button.disabled = loading;

        button.innerHTML = loading
            ? `<span class="refresh-icon">↻</span> Updating...`
            : `<span class="refresh-icon">↻</span> Refresh Data`;
    });
}


/* =========================================
   19. WEBSITE DETAIL: CURRENT STATUS
========================================= */

function renderDetailCurrentStatus() {
    if (!selectedWebsiteId) return;

    const website = websiteResults.get(selectedWebsiteId);

    if (!website) return;

    const statusInformation =
        getStatusInformation(website.status);

    setText(elements.detailName, website.name);
    setText(elements.detailDescription, website.description);

    setText(elements.detailStatus, statusInformation.label);

    setText(
        elements.detailStatusLabel,
        statusInformation.label.toUpperCase()
    );

    let description;

    if (website.status === "online") {
        description =
            "The latest monitoring result indicates that this website is responding normally.";
    } else if (website.status === "offline") {
        description =
            "The latest monitoring result indicates that this website is not responding.";
    } else if (website.status === "degraded") {
        description =
            "The website is responding but may be experiencing performance or HTTP issues.";
    } else {
        description =
            "Waiting for a valid monitoring result.";
    }

    setText(elements.detailStatusDescription, description);

    if (elements.detailStatusIndicator) {
        elements.detailStatusIndicator.className =
            `status-indicator ${statusInformation.class}`;
    }

    if (elements.detailUrl) {
        elements.detailUrl.href = website.url;
        elements.detailUrl.textContent = website.url;
    }

    setText(
        elements.detailLastChecked,
        formatDate(website.lastChecked)
    );
}


/* =========================================
   20. UPTIME STATISTICS
========================================= */

function formatUptime(value) {
    if (value === null || value === undefined) {
        return "N/A";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "N/A";
    }

    return `${number.toFixed(2)}%`;
}


function renderWebsiteStatistics(stats) {
    if (Array.isArray(stats)) {
        stats = stats[0];
    }

    if (!stats) {
        throw new Error("No statistics were returned.");
    }

    setText(
        elements.uptime24h,
        formatUptime(stats.uptime_24h)
    );

    setText(
        elements.uptime7d,
        formatUptime(stats.uptime_7d)
    );

    setText(
        elements.uptime30d,
        formatUptime(stats.uptime_30d)
    );

    const average = stats.average_response_time;

    setText(
        elements.averageResponse,
        average !== null && average !== undefined
            ? formatResponseTime(Number(average))
            : "N/A"
    );

    setText(
        elements.successfulChecks,
        stats.successful_checks ?? 0
    );

    setText(
        elements.failedChecks,
        stats.failed_checks ?? 0
    );
}


/* =========================================
   21. RESPONSE HISTORY RANGE FILTER
========================================= */

function getFilteredResponseHistory(records, range) {
    const rangeInformation = RESPONSE_RANGES[range];

    if (!rangeInformation) return [];

    const cutoff = Date.now() - rangeInformation.duration;

    return records.filter(record => {
        if (!record.checked_at) return false;

        const timestamp = new Date(record.checked_at).getTime();

        return (
            Number.isFinite(timestamp) &&
            timestamp >= cutoff
        );
    });
}


function setResponseRange(range) {
    if (!RESPONSE_RANGES[range]) return;

    selectedResponseRange = range;

    renderResponseChart(currentResponseHistory);
}


/* =========================================
   22. INTERACTIVE RESPONSE TIME GRAPH
========================================= */

function renderResponseChart(records) {
    if (!elements.responseChart) return;

    if (Array.isArray(records)) {
        currentResponseHistory = records;
    }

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
            new Date(a.checked_at).getTime() -
            new Date(b.checked_at).getTime()
        );

    const rangeLabel =
        RESPONSE_RANGES[selectedResponseRange].label;

    const rangeButtons = `
        <div class="response-chart-toolbar">

            <div class="response-chart-heading">
                <span class="response-chart-kicker">RESPONSE HISTORY</span>
                <span class="response-chart-period">${rangeLabel}</span>
            </div>

            <div class="response-range-selector" role="group" aria-label="Response history time range">

                ${Object.entries(RESPONSE_RANGES).map(([key, value]) => `
                    <button
                        type="button"
                        class="response-range-button ${selectedResponseRange === key ? "active" : ""}"
                        data-response-range="${key}"
                        aria-pressed="${selectedResponseRange === key}"
                    >
                        ${key.toUpperCase()}
                    </button>
                `).join("")}

            </div>

        </div>
    `;

    if (elements.responseChart) {
        elements.responseChart._responsePoints = [];
    }

    setText(
        elements.responseHistoryCount,
        `${validRecords.length} RECORDS`
    );

    if (validRecords.length === 0) {
        elements.responseChart.innerHTML = `
            ${rangeButtons}

            <div class="response-chart-empty">
                <div class="empty-icon">◈</div>
                <h3>No Response Measurements</h3>
                <p>
                    No successful response-time measurements
                    are available for the selected period.
                </p>
            </div>
        `;

        setText(elements.graphAverage, "-- ms");

        return;
    }

    const width = 900;
    const height = 290;

    const paddingLeft = 58;
    const paddingRight = 24;
    const paddingTop = 28;
    const paddingBottom = 42;

    const chartWidth =
        width - paddingLeft - paddingRight;

    const chartHeight =
        height - paddingTop - paddingBottom;

    const values = validRecords.map(record =>
        Number(record.response_time_ms)
    );

    const maxValue = Math.max(...values, 100);

    const chartMax =
        Math.max(100, Math.ceil(maxValue / 50) * 50);

    const firstTime =
        new Date(validRecords[0].checked_at).getTime();

    const lastTime =
        new Date(validRecords[validRecords.length - 1].checked_at).getTime();

    const timeRange = Math.max(lastTime - firstTime, 1);

    function getX(record) {
        const time = new Date(record.checked_at).getTime();

        return paddingLeft +
            ((time - firstTime) / timeRange) * chartWidth;
    }

    function getY(record) {
        const value = Number(record.response_time_ms);

        return paddingTop +
            chartHeight -
            (value / chartMax) * chartHeight;
    }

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

    const areaPath =
        `${linePath} L ${points[points.length - 1].x} ${paddingTop + chartHeight} L ${points[0].x} ${paddingTop + chartHeight} Z`;

    const gridLines = [0, 1, 2, 3, 4].map(index => {
        const y =
            paddingTop + (chartHeight / 4) * index;

        const value =
            chartMax - (chartMax / 4) * index;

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

    const tickLabels = [0, 1, 2, 3, 4].map(index => {
        const ratio = index / 4;
        const timestamp = firstTime + timeRange * ratio;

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
            r="4.5"
            fill="#8B35E8"
            stroke="#F5F2FA"
            stroke-width="1.5"
            tabindex="0"
            focusable="true"
            role="button"
            aria-label="${Math.round(point.value)} milliseconds at ${escapeHTML(formatDate(point.date))}"
        />
    `).join("");

    const average = values.reduce(
        (total, value) => total + value,
        0
    ) / values.length;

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
                        <stop
                            offset="0%"
                            stop-color="#8B35E8"
                            stop-opacity="0.27"
                        />

                        <stop
                            offset="100%"
                            stop-color="#8B35E8"
                            stop-opacity="0.01"
                        />
                    </linearGradient>
                </defs>

                ${gridLines}

                <path
                    d="${areaPath}"
                    class="response-chart-area"
                    fill="url(#ldGraphGradient)"
                />

                <path
                    d="${linePath}"
                    class="response-chart-line"
                />

                ${circles}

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

        <div
            class="selected-response-measurement"
            id="selectedResponseMeasurement"
            hidden
        >

            <div class="selected-response-main">

                <span class="selected-response-label">
                    SELECTED MEASUREMENT
                </span>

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
            <span>
                ${validRecords.length} successful measurements
            </span>

            <span>
                Average: <strong>${formatResponseTime(average)}</strong>
            </span>
        </div>
    `;

    elements.responseChart._responsePoints = points;

    setText(
        elements.graphAverage,
        formatResponseTime(average)
    );
}


/* =========================================
   23. GRAPH TOOLTIP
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
        Math.min(
            pointX,
            stageRect.width - tooltipWidth / 2 - 8
        )
    );

    tooltip.style.left = `${safeX}px`;
    tooltip.style.top = `${Math.max(pointY, 75)}px`;

    tooltip.hidden = false;
}


function hideResponseTooltip() {
    const tooltip = getElement("responseChartTooltip");

    if (tooltip) {
        tooltip.hidden = true;
    }
}


/* =========================================
   24. GRAPH POINT SELECTION
========================================= */

function selectResponsePoint(index) {
    if (!elements.responseChart) return;

    const points = elements.responseChart._responsePoints;

    if (!points || !points[index]) return;

    const point = points[index];

    const measurementPanel =
        getElement("selectedResponseMeasurement");

    const measurementValue =
        getElement("selectedResponseValue");

    const measurementDate =
        getElement("selectedResponseDate");

    if (!measurementPanel) return;

    measurementPanel.hidden = false;

    setText(
        measurementValue,
        formatResponseTime(point.value)
    );

    setText(
        measurementDate,
        formatDate(point.date)
    );

    elements.responseChart
        .querySelectorAll(".response-chart-point")
        .forEach(circle => {
            circle.classList.remove("selected");
        });

    const selectedCircle =
        elements.responseChart.querySelector(
            `[data-point-index="${index}"]`
        );

    if (selectedCircle) {
        selectedCircle.classList.add("selected");
    }

    hideResponseTooltip();
}


/* =========================================
   25. GRAPH INTERACTION EVENTS
========================================= */

if (elements.responseChart) {

    elements.responseChart.addEventListener("click", event => {

        const rangeButton = event.target.closest?.(
            ".response-range-button"
        );

        if (rangeButton) {
            const range = rangeButton.dataset.responseRange;

            if (range) {
                setResponseRange(range);
            }

            return;
        }

        const point = event.target.closest?.(
            ".response-chart-point"
        );

        if (!point) return;

        const index = Number(point.dataset.pointIndex);

        if (Number.isInteger(index)) {
            selectResponsePoint(index);
        }
    });


    elements.responseChart.addEventListener("pointerover", event => {
        const point = event.target.closest?.(
            ".response-chart-point"
        );

        if (point) {
            showResponseTooltip(point);
        }
    });


    elements.responseChart.addEventListener("pointerout", event => {
        const point = event.target.closest?.(
            ".response-chart-point"
        );

        if (!point) return;

        if (
            event.relatedTarget &&
            point.contains(event.relatedTarget)
        ) {
            return;
        }

        hideResponseTooltip();
    });


    elements.responseChart.addEventListener("focusin", event => {
        const point = event.target.closest?.(
            ".response-chart-point"
        );

        if (point) {
            showResponseTooltip(point);
        }
    });


    elements.responseChart.addEventListener("focusout", event => {
        const point = event.target.closest?.(
            ".response-chart-point"
        );

        if (point) {
            hideResponseTooltip();
        }
    });


    elements.responseChart.addEventListener("keydown", event => {
        if (
            event.key !== "Enter" &&
            event.key !== " "
        ) {
            return;
        }

        const point = event.target.closest?.(
            ".response-chart-point"
        );

        if (!point) return;

        event.preventDefault();

        const index = Number(point.dataset.pointIndex);

        if (Number.isInteger(index)) {
            selectResponsePoint(index);
        }
    });

}


/* =========================================
   26. MONITORING EVENT HISTORY
========================================= */

function renderMonitoringEvents(records) {
    if (!elements.monitoringEvents) return;

    if (!Array.isArray(records) || records.length === 0) {
        elements.monitoringEvents.innerHTML = `
            <div class="empty-state">
                <h3>No Monitoring Events</h3>
                <p>
                    Monitoring events will appear here once checks
                    have been recorded.
                </p>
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

    setText(
        elements.eventCount,
        `${recentRecords.length} EVENTS`
    );

    elements.monitoringEvents.innerHTML =
        recentRecords.map(record => {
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
                    <p style="
                        margin-top:7px;
                        color:#F07183;
                        font-size:11px;
                    ">
                        ${escapeHTML(record.error)}
                    </p>
                `
                : "";

            return `
                <article class="website-card">

                    <div class="website-card-main">

                        <div class="website-card-icon">
                            ${online ? "✓" : "×"}
                        </div>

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
   27. LOAD WEBSITE DETAIL PAGE
========================================= */

async function loadWebsiteDetails(websiteId) {
    if (detailIsLoading) return;

    const website = getWebsiteById(websiteId);

    if (!website) return;

    selectedWebsiteId = websiteId;
    detailIsLoading = true;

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
        console.log(
            `[LD Systems] Loading detail page for ${website.name}`
        );

        const [statistics, history] = await Promise.all([
            fetchWebsiteStatistics(websiteId),
            fetchResponseHistory(websiteId)
        ]);

        if (
            selectedWebsiteId !== websiteId ||
            currentPage !== "detail"
        ) {
            return;
        }

        renderWebsiteStatistics(statistics);
        renderResponseChart(history);
        renderMonitoringEvents(history);

        detailCache.set(websiteId, {
            statistics,
            history,
            updatedAt: new Date()
        });

        setText(
            elements.detailLastUpdated,
            formatDate(new Date())
        );

        console.log(
            `[LD Systems] Website details loaded for ${website.name}.`
        );

    } catch (error) {
        console.error(
            "[LD Systems] Website detail error:",
            error
        );

        if (
            selectedWebsiteId !== websiteId ||
            currentPage !== "detail"
        ) {
            return;
        }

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
                    <p>
                        Check the database permissions and RPC functions.
                    </p>
                </div>
            `;
        }

    } finally {
        detailIsLoading = false;
    }
}


/* =========================================
   28. REFRESH DETAIL PAGE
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
        ) {
            return;
        }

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
   29. PAGE NAVIGATION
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
        if (page) {
            page.hidden = name !== pageName;
        }
    });

    document.querySelectorAll(
        ".nav-item[data-page]"
    ).forEach(item => {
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
        history.replaceState(
            null,
            "",
            `#${pageName}`
        );
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


/* =========================================
   30. WEBSITE DETAIL BUTTON EVENTS
========================================= */

function handleWebsiteDetailClick(event) {
    const button = event.target.closest?.(
        ".website-detail-button"
    );

    if (!button) return;

    const websiteId = button.dataset.websiteId;

    if (!websiteId) return;

    loadWebsiteDetails(websiteId);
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
   31. SIDEBAR NAVIGATION
========================================= */

document.querySelectorAll(
    ".nav-item[data-page]"
).forEach(item => {
    item.addEventListener("click", event => {
        event.preventDefault();

        selectedWebsiteId = null;

        showPage(item.dataset.page);
    });
});


/* =========================================
   32. BACK TO WEBSITES
========================================= */

if (elements.detailBackButton) {
    elements.detailBackButton.addEventListener("click", () => {
        selectedWebsiteId = null;

        showPage("websites");
    });
}


/* =========================================
   33. REFRESH BUTTONS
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
   34. SEARCH AND FILTER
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
   35. BROWSER BACK / FORWARD
========================================= */

window.addEventListener("hashchange", () => {
    const requestedPage =
        window.location.hash.replace("#", "");

    if (
        ["overview", "websites", "information"]
            .includes(requestedPage)
    ) {
        selectedWebsiteId = null;

        showPage(requestedPage);
    } else {
        selectedWebsiteId = null;

        showPage("overview");
    }
});


/* =========================================
   36. AUTOMATIC DETAIL REFRESH
========================================= */

async function refreshAutomaticDetailData() {
    if (
        currentPage !== "detail" ||
        !selectedWebsiteId ||
        detailIsLoading
    ) {
        return;
    }

    const websiteId = selectedWebsiteId;

    detailIsLoading = true;

    try {
        const [statistics, history] = await Promise.all([
            fetchWebsiteStatistics(websiteId),
            fetchResponseHistory(websiteId)
        ]);

        if (
            currentPage !== "detail" ||
            selectedWebsiteId !== websiteId
        ) {
            return;
        }

        renderWebsiteStatistics(statistics);
        renderResponseChart(history);
        renderMonitoringEvents(history);

        detailCache.set(websiteId, {
            statistics,
            history,
            updatedAt: new Date()
        });

        setText(
            elements.detailLastUpdated,
            formatDate(new Date())
        );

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
   37. AUTOMATIC REFRESH
========================================= */

function startAutomaticRefresh() {
    if (refreshTimer) {
        clearInterval(refreshTimer);
    }

    refreshTimer = setInterval(async () => {
        await refreshMonitoringData();

        await refreshAutomaticDetailData();

    }, REFRESH_INTERVAL);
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

    initialiseWebsites();

    const requestedPage =
        window.location.hash.replace("#", "");

    if (
        ["overview", "websites", "information"]
            .includes(requestedPage)
    ) {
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
