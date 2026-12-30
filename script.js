
const DATABASE_PATH = "data/historical_players.json";
const ADVANCED_DATABASE_PATH = "data/advanced_stats.json";
const CAREER_POSITION_ELIGIBILITY_PATH = "data/career_position_eligibility.json?v=namesakes-v1";
const WIN_MODEL_PATH = "data/win_model.json?v=extension-wins-v3";

let teamGroups = [];
let advancedDatabase = {};
let careerPositionEligibility = {};
let winModel = null;
let selectedGroup = null;
let selectedPlayers = {
    PG: null,
    SG: null,
    SF: null,
    PF: null,
    C: null
};

let activePlayer = null;
let awaitingPlayerPick = false;
let sortColumn = "points";
let sortDirection = "desc";
let rerollsLeft = { team: 1, decade: 1 };
let lastAddedPosition = null;
let lastAnimatedRecord = "";
// The franchise you play as; picked before the first spin.
let myTeam = null;
let choosingTeam = false;

const positions = ["PG", "SG", "SF", "PF", "C"];

const POSITION_NAMES = {
    PG: "Point guard",
    SG: "Shooting guard",
    SF: "Small forward",
    PF: "Power forward",
    C: "Center"
};

const spinButton = document.getElementById("spinButton");
const teamNameElement = document.getElementById("teamName");
const teamDecadeElement = document.getElementById("teamDecade");
const spinResult = document.getElementById("spinResult");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");


// ----------------------------------------
// TEAM COLORS
// ----------------------------------------

// [main, trim] per franchise, plus older identities that wore other colors.
const FRANCHISE_COLORS = {
    1610612737: ["#E03A3E", "#FDB927"],
    1610612738: ["#007A33", "#BA9653"],
    1610612739: ["#860038", "#FDBB30"],
    1610612740: ["#0C2340", "#C8A96E"],
    1610612741: ["#CE1141", "#F4F4F4"],
    1610612742: ["#00538C", "#B8C4CA"],
    1610612743: ["#0E2240", "#FEC524"],
    1610612744: ["#1D428A", "#FFC72C"],
    1610612745: ["#CE1141", "#C4CED4"],
    1610612746: ["#1D428A", "#E2203A"],
    1610612747: ["#552583", "#FDB927"],
    1610612748: ["#98002E", "#F9A01B"],
    1610612749: ["#00471B", "#EEE1C6"],
    1610612750: ["#0C2340", "#78BE20"],
    1610612751: ["#2A2A2A", "#F4F4F4"],
    1610612752: ["#006BB6", "#F58426"],
    1610612753: ["#0077C0", "#C4CED4"],
    1610612754: ["#002D62", "#FDBB30"],
    1610612755: ["#006BB6", "#ED174C"],
    1610612756: ["#1D1160", "#E56020"],
    1610612757: ["#E03A3E", "#F4F4F4"],
    1610612758: ["#5A2D81", "#C4CED4"],
    1610612759: ["#2B2B2B", "#C4CED4"],
    1610612760: ["#007AC1", "#EF3B24"],
    1610612761: ["#CE1141", "#A1A1A4"],
    1610612762: ["#002B5C", "#F9A01B"],
    1610612763: ["#5D76A9", "#F5B112"],
    1610612764: ["#002B5C", "#E31837"],
    1610612765: ["#C8102E", "#4A90E2"],
    1610612766: ["#1D1160", "#00A7B5"]
};

const HISTORICAL_COLORS = {
    "Baltimore Bullets": ["#E35205", "#4A90E2"],
    "Charlotte Bobcats": ["#1D5FA6", "#F26532"],
    "Cincinnati Royals": ["#1E4FA3", "#E8E8E8"],
    "Kansas City Kings": ["#C8102E", "#7FB2E5"],
    "Minneapolis Lakers": ["#1D428A", "#FDB927"],
    "New Jersey Nets": ["#002A60", "#E01E38"],
    "New Orleans Hornets": ["#00788C", "#FDB927"],
    "San Diego Clippers": ["#1D6FB8", "#F58426"],
    "San Diego Rockets": ["#00653A", "#FDB927"],
    "Seattle SuperSonics": ["#00653A", "#FFC200"],
    "St. Louis Hawks": ["#C8102E", "#E8E8E8"],
    "Syracuse Nationals": ["#C8102E", "#4A90E2"],
    "Vancouver Grizzlies": ["#00A3AD", "#C27C2E"],
    "Washington Bullets": ["#C8102E", "#7FB2E5"]
};

function teamStyle(teamId, teamName) {
    const [main, trim] = HISTORICAL_COLORS[teamName] || FRANCHISE_COLORS[teamId] || ["#FF8A1F", "#FFC247"];
    return `--team:${main};--team-2:${trim}`;
}

function groupFor(player) {
    return teamGroups.find(group =>
        String(group.teamId) === String(player.teamId) && group.decade === player.decade
    );
}

function playerTeamStyle(player) {
    return teamStyle(player.teamId, groupFor(player)?.teamName);
}


// ----------------------------------------
// THE LEAGUE (today's 30 franchises)
// ----------------------------------------

// [team id, abbreviation, city, nickname] by division. The first three divisions are the East.
const DIVISIONS = {
    Atlantic: [[1610612738, "BOS", "Boston", "Celtics"], [1610612751, "BKN", "Brooklyn", "Nets"], [1610612752, "NYK", "New York", "Knicks"], [1610612755, "PHI", "Philadelphia", "76ers"], [1610612761, "TOR", "Toronto", "Raptors"]],
    Central: [[1610612741, "CHI", "Chicago", "Bulls"], [1610612739, "CLE", "Cleveland", "Cavaliers"], [1610612765, "DET", "Detroit", "Pistons"], [1610612754, "IND", "Indiana", "Pacers"], [1610612749, "MIL", "Milwaukee", "Bucks"]],
    Southeast: [[1610612737, "ATL", "Atlanta", "Hawks"], [1610612766, "CHA", "Charlotte", "Hornets"], [1610612748, "MIA", "Miami", "Heat"], [1610612753, "ORL", "Orlando", "Magic"], [1610612764, "WAS", "Washington", "Wizards"]],
    Northwest: [[1610612743, "DEN", "Denver", "Nuggets"], [1610612750, "MIN", "Minnesota", "Timberwolves"], [1610612760, "OKC", "Oklahoma City", "Thunder"], [1610612757, "POR", "Portland", "Trail Blazers"], [1610612762, "UTA", "Utah", "Jazz"]],
    Pacific: [[1610612744, "GSW", "Golden State", "Warriors"], [1610612746, "LAC", "Los Angeles", "Clippers"], [1610612747, "LAL", "Los Angeles", "Lakers"], [1610612756, "PHX", "Phoenix", "Suns"], [1610612758, "SAC", "Sacramento", "Kings"]],
    Southwest: [[1610612742, "DAL", "Dallas", "Mavericks"], [1610612745, "HOU", "Houston", "Rockets"], [1610612763, "MEM", "Memphis", "Grizzlies"], [1610612740, "NOP", "New Orleans", "Pelicans"], [1610612759, "SAS", "San Antonio", "Spurs"]]
};

const LEAGUE_TEAMS = Object.entries(DIVISIONS).flatMap(([division, members], index) =>
    members.map(([id, abbreviation, city, name]) => ({
        id,
        abbreviation,
        name,
        fullName: `${city} ${name}`,
        division,
        conference: index < 3 ? "East" : "West",
        style: teamStyle(id, `${city} ${name}`)
    }))
).sort((a, b) => a.fullName.localeCompare(b.fullName));


// ----------------------------------------
// FORMATTING
// ----------------------------------------

function isNumber(value) {
    return value != null && value !== "" && Number.isFinite(Number(value));
}

const formatNumber = value => isNumber(value) ? Number(value).toFixed(1) : "—";
const formatPercent = value => isNumber(value) ? `${Number(value).toFixed(1)}%` : "—";
const formatRate = value => isNumber(value) ? `${(Number(value) * 100).toFixed(1)}%` : "—";

function initials(player) {
    return `${player.firstName?.[0] || ""}${player.lastName?.[0] || ""}`.toUpperCase();
}

function shortDecade(decade) {
    return `’${String(decade).slice(2)}s`;
}

// "1970-71 to 1975-76" -> "1970–76"
function seasonsLabel(tenure) {
    const match = /^(\d{4})-\d{2} to (\d{4})-\d{2}$/.exec(tenure || "");
    if (!match) return tenure || "";
    const end = String(Number(match[2]) + 1);
    return `${match[1]}–${end.slice(0, 2) === match[1].slice(0, 2) ? end.slice(2) : end}`;
}


// ----------------------------------------
// LOAD DATABASES
// ----------------------------------------

async function loadDatabase() {
    document.body.classList.add("is-loading");
    document.body.classList.remove("load-failed");
    try {
        spinButton.disabled = true;
        spinButton.textContent = "LOADING DATABASE...";

        const [historicalResponse, advancedResponse, eligibilityResponse, winModelResponse] =
            await Promise.all([
                fetch(DATABASE_PATH),
                fetch(ADVANCED_DATABASE_PATH),
                fetch(CAREER_POSITION_ELIGIBILITY_PATH),
                fetch(WIN_MODEL_PATH)
            ]);

        if (!historicalResponse.ok || !advancedResponse.ok || !eligibilityResponse.ok || !winModelResponse.ok) {
            throw new Error("Could not load databases.");
        }

        const [historicalData, advancedData, eligibilityData, winModelData] = await Promise.all([
            historicalResponse.json(),
            advancedResponse.json(),
            eligibilityResponse.json(),
            winModelResponse.json()
        ]);

        teamGroups = Object.values(historicalData).filter(
            group =>
                group.teamId &&
                group.teamName &&
                group.players?.length > 0
        );

        advancedDatabase = advancedData;
        careerPositionEligibility = eligibilityData;
        winModel = winModelData;
        renderLineup();

        console.log("82-0 DATABASE LOADED");
        console.log("Historical combinations:", teamGroups.length);
        console.log("Advanced combinations:", Object.keys(advancedDatabase).length);

        resetScoreboard();
        readySpinButton();

    } catch (error) {
        console.error("Database loading failed:", error);

        // The scoreboard shows this even while you are picking a team.
        document.body.classList.add("load-failed");
        teamNameElement.textContent = "COULDN'T LOAD";
        teamDecadeElement.textContent = "CHECK YOUR CONNECTION";

        spinButton.textContent = "RETRY LOADING";
        spinButton.disabled = false;
    } finally {
        document.body.classList.remove("is-loading");
    }
}


// ----------------------------------------
// ADVANCED STATISTICS
// ----------------------------------------

function getAdvancedStats(player, group = selectedGroup) {
    if (!group && (!player.teamId || player.decade == null)) return {};
    const groupKey = `${player.teamId || group.teamId}_${player.decade ?? group.decade}`;
    const advancedGroup = advancedDatabase[groupKey];

    if (!advancedGroup || !player.personId) {
        return {};
    }

    return advancedGroup.players[String(player.personId)]?.stats || {};
}


// ----------------------------------------
// VIEW STATE
// ----------------------------------------

// "board" shows the court; "roster" shows the spun roster (side by side on desktop).
function setView(view) {
    document.body.dataset.view = view;
}

function setInstruction(text) {
    for (const id of ["lineupInstruction", "rosterHint"]) {
        const element = document.getElementById(id);
        if (element) element.textContent = text;
    }
}

function idleInstruction() {
    if (awaitingPlayerPick) return "Tap a player to draft him, then choose his position.";
    if (positions.every(position => selectedPlayers[position])) return "Your starting five is locked in.";
    if (positions.some(position => selectedPlayers[position])) {
        return "Spin for your next pick, or tap a player on the court to move him.";
    }
    return "Spin to choose your first player.";
}


// ----------------------------------------
// PICK YOUR TEAM
// ----------------------------------------

function readySpinButton() {
    // After a failed load the button stays on RETRY LOADING.
    if (document.body.classList.contains("load-failed")) return;
    const needsTeam = !myTeam || choosingTeam;
    spinButton.disabled = teamGroups.length === 0 || needsTeam;
    spinButton.textContent = teamGroups.length === 0 ? "LOADING DATABASE..." : needsTeam ? "PICK YOUR TEAM" : "SPIN THE WHEEL";
}

// Before the first spin: the team grid, or the team you picked with a way to change it.
function renderTeamPick() {
    const section = document.getElementById("teamPick");
    const choosing = !myTeam || choosingTeam;
    document.body.dataset.team = choosing ? "choose" : "set";
    document.getElementById("courtTeam").textContent = myTeam ? myTeam.fullName : "Your dynasty";

    if (!choosing) {
        section.innerHTML = `
            <div class="team-bar" style="${myTeam.style}">
                <span class="team-badge">${myTeam.abbreviation}</span>
                <p><small>Playing as</small><b>${myTeam.fullName}</b></p>
                <button type="button" class="team-change" data-change-team>Change</button>
            </div>
        `;
        return;
    }

    const tiles = conference => LEAGUE_TEAMS.filter(team => team.conference === conference).map(team => `
        <button type="button" class="team-tile${team === myTeam ? " is-picked" : ""}" data-team-id="${team.id}" style="${team.style};--len:${team.name.length}" aria-pressed="${team === myTeam}" aria-label="${team.fullName}">
            <b>${team.abbreviation}</b><small>${team.name}</small>
        </button>
    `).join("");
    section.innerHTML = `
        <p class="eyebrow">Play as</p>
        <h2>Pick your team</h2>
        <p class="team-conference">East</p>
        <div class="team-grid">${tiles("East")}</div>
        <p class="team-conference">West</p>
        <div class="team-grid">${tiles("West")}</div>
    `;
}

function handleTeamPick(event) {
    const tile = event.target.closest("[data-team-id]");
    const change = event.target.closest("[data-change-team]");
    if (!tile && !change) return;

    choosingTeam = Boolean(change);
    if (tile) myTeam = LEAGUE_TEAMS.find(team => String(team.id) === tile.dataset.teamId);
    renderTeamPick();
    readySpinButton();
    if (change) {
        document.querySelector("#teamPick .is-picked")?.focus({ preventScroll: true });
    } else {
        window.scrollTo({ top: 0, behavior: "auto" });
    }
}


// ----------------------------------------
// SPIN
// ----------------------------------------

function showOnScoreboard(group, withPlayerCount) {
    teamNameElement.textContent = group.teamName;
    teamDecadeElement.textContent = withPlayerCount
        ? `${group.decade}s · ${group.players.length} PLAYERS`
        : `${group.decade}s`;
    spinResult.setAttribute("style", teamStyle(group.teamId, group.teamName));
}

function resetScoreboard() {
    teamNameElement.textContent = "???";
    teamDecadeElement.textContent = "SPIN TO REVEAL";
    spinResult.classList.remove("revealed");
    spinResult.removeAttribute("style");
    spinResult.removeAttribute("data-spin");
}

function revealOnScoreboard(group) {
    showOnScoreboard(group, true);
    spinResult.classList.remove("revealed");
    void spinResult.offsetWidth;
    spinResult.classList.add("revealed");
}

function spin() {
    if (awaitingPlayerPick || !myTeam) return;

    if (teamGroups.length === 0) {
        loadDatabase();
        return;
    }

    awaitingPlayerPick = true;
    // The team is locked in once drafting starts.
    document.body.dataset.team = "locked";
    runSpinAnimation(teamGroups);
}

// Flashes random picks from the pool on the scoreboard, lands on one,
// then opens its roster. Used by the main spin and by both rerolls.
// mode "team" keeps the decade still, "decade" keeps the team still.
function runSpinAnimation(pool, mode = "all") {
    spinButton.disabled = true;
    spinButton.textContent = "SPINNING...";
    spinResult.classList.remove("revealed");
    spinResult.dataset.spin = mode;
    document.body.classList.add("is-spinning");
    spinResult.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });

    let counter = 0;
    const totalSpins = 18;

    const animation = setInterval(() => {
        const randomGroup =
            pool[Math.floor(Math.random() * pool.length)];

        showOnScoreboard(randomGroup, false);

        counter++;

        if (counter >= totalSpins) {
            clearInterval(animation);

            const finalGroup =
                pool[Math.floor(Math.random() * pool.length)];

            selectedGroup = finalGroup;
            activePlayer = null;

            document.body.classList.remove("is-spinning");
            revealOnScoreboard(finalGroup);
            spinButton.textContent = "PICK A PLAYER";

            console.log("Selected:", finalGroup);

            // Let the reveal land before the roster takes over the screen.
            setTimeout(() => {
                if (selectedGroup === finalGroup && awaitingPlayerPick) displaySelection(finalGroup);
            }, reducedMotion.matches ? 0 : 700);
        }

    }, 90);
}


// ----------------------------------------
// DISPLAY SELECTED TEAM
// ----------------------------------------

function displaySelection(group) {
    revealOnScoreboard(group);

    sortColumn = "points";
    sortDirection = "desc";

    setView("roster");
    renderPlayerSection();
}


// ----------------------------------------
// ROSTER
// ----------------------------------------

const SORT_OPTIONS = [
    { key: "points", label: "PTS", name: "points" },
    { key: "reboundsTotal", label: "REB", name: "rebounds" },
    { key: "assists", label: "AST", name: "assists" },
    { key: "steals", label: "STL", name: "steals" },
    { key: "blocks", label: "BLK", name: "blocks" },
    { key: "fieldGoalsPercentage", label: "FG%", name: "field goal %", percent: true },
    { key: "threePointersPercentage", label: "3P%", name: "3-point %", percent: true },
    { key: "freeThrowsPercentage", label: "FT%", name: "free throw %", percent: true },
    { key: "gamesPlayed", label: "GP", name: "games played", count: true },
    { key: "offRtg", label: "OFF RTG", name: "offensive rating", advanced: true },
    { key: "defRtg", label: "DEF RTG", name: "defensive rating", advanced: true, lowerIsBetter: true },
    { key: "trueShootingPct", label: "TS%", name: "true shooting %", advanced: true, rate: true },
    { key: "usagePct", label: "USG%", name: "usage %", advanced: true, rate: true },
    { key: "assistPct", label: "AST%", name: "assist %", advanced: true, rate: true },
    { key: "defReboundPct", label: "DREB%", name: "defensive rebound %", advanced: true, rate: true },
    { key: "pie", label: "PIE", name: "player impact", advanced: true, rate: true },
    { key: "name", label: "NAME", name: "name", text: true }
];

const CARD_STATS = [
    ["points", "PTS"], ["reboundsTotal", "REB"], ["assists", "AST"], ["steals", "STL"], ["blocks", "BLK"]
];
const CARD_SHOOTING = [
    ["fieldGoalsPercentage", "FG"], ["threePointersPercentage", "3P"], ["freeThrowsPercentage", "FT"]
];
const CARD_ADVANCED = [
    ["offRtg", "ORTG"], ["defRtg", "DRTG"], ["trueShootingPct", "TS"], ["pie", "PIE"],
    ["usagePct", "USG"], ["assistPct", "AST%"], ["defReboundPct", "DREB"]
];
const ALWAYS_SHOWN_ADVANCED = new Set(["offRtg", "defRtg", "trueShootingPct", "pie"]);

function sortOption(key) {
    return SORT_OPTIONS.find(option => option.key === key) || SORT_OPTIONS[0];
}

function sortValue(player, key) {
    if (key === "name") return `${player.firstName} ${player.lastName}`.toLowerCase();
    if (key === "gamesPlayed") return player.gamesPlayed ?? null;
    if (sortOption(key).advanced) {
        // Same cutoff as the win model: cameo ratings sort last instead of on top.
        const entry = advancedDatabase[`${player.teamId}_${player.decade}`]?.players[String(player.personId)];
        return entry?.minutesPlayed >= MIN_MODEL_MINUTES ? entry.stats[key] ?? null : null;
    }
    return player.averages?.[key] ?? null;
}

function formatStat(option, value) {
    if (option.count) return isNumber(value) ? String(value) : "—";
    if (option.rate) return formatRate(value);
    if (option.percent) return formatPercent(value);
    return formatNumber(value);
}

// Best first: lower is better for defensive rating; names run A to Z.
function defaultDirection(option) {
    return option.text || option.lowerIsBetter ? "asc" : "desc";
}

function directionLabel(option) {
    if (option.text) return sortDirection === "asc" ? "A to Z" : "Z to A";
    const label = sortDirection === "desc" ? "high to low" : "low to high";
    const notes = [
        option.lowerIsBetter ? "lower is better" : "",
        option.advanced ? `under ${MIN_MODEL_MINUTES} min last` : ""
    ].filter(Boolean);
    return notes.length ? `${label} (${notes.join(", ")})` : label;
}

function renderPlayerSection() {
    let section = document.getElementById("playerSection");

    if (!section) {
        section = document.createElement("section");
        section.id = "playerSection";
        section.className = "roster";
        section.setAttribute("aria-labelledby", "rosterTitle");

        document.getElementById("mainColumn").appendChild(section);
    }

    const group = selectedGroup;
    const filled = positions.filter(position => selectedPlayers[position]).length;
    // Only offer sorts this roster has data for (no steals before 1973-74, etc.).
    const options = SORT_OPTIONS.filter(option =>
        option.text || group.players.some(player => sortValue(player, option.key) != null)
    );

    section.innerHTML = `
        <header class="roster-head" style="${teamStyle(group.teamId, group.teamName)}">
            <p class="eyebrow">Pick ${Math.min(filled + 1, positions.length)} of 5 · The roster</p>
            <h2 id="rosterTitle">${escapeHTML(group.teamName)}</h2>
            <p class="roster-meta">${group.decade}s · ${group.players.length} players</p>
            <div class="reroll-row" role="group" aria-label="Rerolls for this starting five">
                <button type="button" class="chip-button" id="rerollTeamButton"></button>
                <button type="button" class="chip-button" id="rerollDecadeButton"></button>
            </div>
            <div class="strip" id="rosterStrip" aria-label="Your starting five"></div>
            <p class="roster-hint" id="rosterHint"></p>
        </header>

        <div class="roster-controls">
            <label class="search">
                <span class="visually-hidden">Search players</span>
                <input
                    type="search"
                    id="playerSearch"
                    placeholder="Search ${group.players.length} players"
                    autocomplete="off"
                    enterkeyhint="search"
                >
            </label>
            <div class="sort-chips" id="sortChips" role="group" aria-label="Sort players">
                ${options.map(option => `<button type="button" class="sort-chip" data-sort="${option.key}">${option.label}</button>`).join("")}
            </div>
        </div>

        <p class="result-count" id="playerResultCount"></p>
        <div class="player-list" id="playerList"></div>
    `;

    const rerollTeamButton = document.getElementById("rerollTeamButton");
    const rerollDecadeButton = document.getElementById("rerollDecadeButton");
    rerollTeamButton.innerHTML = `<span aria-hidden="true">↻</span> New team <small>${rerollsLeft.team} left</small>`;
    rerollDecadeButton.innerHTML = `<span aria-hidden="true">↻</span> New decade <small>${rerollsLeft.decade} left</small>`;
    rerollTeamButton.disabled = rerollsLeft.team < 1 || getRerollCandidates("team").length === 0;
    rerollDecadeButton.disabled = rerollsLeft.decade < 1 || getRerollCandidates("decade").length === 0;
    rerollTeamButton.addEventListener("click", () => rerollSelection("team"));
    rerollDecadeButton.addEventListener("click", () => rerollSelection("decade"));

    document.getElementById("rosterStrip").addEventListener("click", handleLineupClick);

    document.getElementById("playerSearch")
        .addEventListener("input", renderPlayerRows);

    document.getElementById("sortChips")
        .addEventListener("click", event => {
            const chip = event.target.closest("[data-sort]");
            if (!chip) return;

            const option = sortOption(chip.dataset.sort);
            if (sortColumn === option.key) {
                sortDirection = sortDirection === "desc" ? "asc" : "desc";
            } else {
                sortColumn = option.key;
                sortDirection = defaultDirection(option);
            }

            renderPlayerRows();
        });

    document.getElementById("playerList")
        .addEventListener("click", event => {
            const card = event.target.closest("[data-player-id]");
            if (!card || card.disabled) return;

            const player = selectedGroup.players.find(
                p => String(p.personId) === card.dataset.playerId
            );

            if (player) selectPlayerForLineup(player);
        });

    renderLineup();
    renderPlayerRows();
    setInstruction(idleInstruction());

    window.scrollTo({ top: 0, behavior: "auto" });
}

function getRerollCandidates(kind) {
    if (!selectedGroup) return [];

    return teamGroups.filter(group => {
        if (kind === "decade") {
            return String(group.teamId) === String(selectedGroup.teamId) &&
                group.decade !== selectedGroup.decade;
        }

        return group.decade === selectedGroup.decade &&
            String(group.teamId) !== String(selectedGroup.teamId);
    });
}

function rerollSelection(kind) {
    if (!rerollsLeft[kind]) return;

    const candidates = getRerollCandidates(kind);
    if (candidates.length === 0) return;

    rerollsLeft[kind] -= 1;
    activePlayer = null;

    // Go back to the scoreboard and spin through only the allowed teams or decades.
    document.getElementById("playerSection")?.remove();
    setView("board");
    renderLineup();
    document.getElementById("pickLabel").textContent =
        kind === "team" ? "New team · same decade" : "New decade · same team";
    window.scrollTo({ top: 0, behavior: "auto" });
    runSpinAnimation(candidates, kind);
}

function playerCardHTML(player, sortKey) {
    const id = String(player.personId);
    const stats = player.averages || {};
    const advanced = getAdvancedStats(player, selectedGroup);
    const eligible = careerPositionEligibility[id]?.positions || [];
    const inLineup = positions.some(position =>
        selectedPlayers[position] && String(selectedPlayers[position].personId) === id
    );
    const isActive = Boolean(activePlayer && String(activePlayer.personId) === id);
    const sorted = key => key === sortKey ? ' class="is-sorted"' : "";

    const positionChips = eligible.length
        ? eligible.map(position => `<span class="pos-chip">${escapeHTML(position)}</span>`).join("")
        : '<span class="pos-chip is-none">No position</span>';
    const statCells = CARD_STATS.map(([key, label]) => `
        <span class="pc-stat${key === sortKey ? " is-sorted" : ""}"><b>${formatNumber(stats[key])}</b><small>${label}</small></span>
    `).join("");
    const shooting = CARD_SHOOTING
        .map(([key, label]) => `<span${sorted(key)}>${label} ${formatPercent(stats[key])}</span>`)
        .join("");
    const advancedLine = CARD_ADVANCED
        .filter(([key]) => (ALWAYS_SHOWN_ADVANCED.has(key) || key === sortKey) && isNumber(advanced[key]))
        .map(([key, label]) => `<span${sorted(key)}>${label} ${formatStat(sortOption(key), advanced[key])}</span>`)
        .join("");

    return `
        <button
            type="button"
            class="player-card${isActive ? " is-active" : ""}${inLineup ? " is-in-lineup" : ""}"
            data-player-id="${escapeHTML(id)}"
            aria-pressed="${isActive}"
            ${eligible.length ? "" : "disabled"}
        >
            <span class="pc-head">
                <span class="pc-name">${escapeHTML(player.firstName)}<span class="pc-last">${escapeHTML(player.lastName)}</span></span>
                <span class="pc-positions">${positionChips}</span>
            </span>
            <span class="pc-meta">
                <span>${escapeHTML(seasonsLabel(player.teamTenure))}</span>
                <span${sorted("gamesPlayed")}>${escapeHTML(player.gamesPlayed ?? "—")} GP</span>
                ${isActive ? '<span class="pc-badge is-picked">Selected</span>' : ""}
                ${inLineup ? '<span class="pc-badge is-in">In your five</span>' : ""}
            </span>
            <span class="pc-stats">${statCells}</span>
            <span class="pc-lines">
                <span class="pc-line">${shooting}</span>
                ${advancedLine ? `<span class="pc-line">${advancedLine}</span>` : ""}
            </span>
        </button>
    `;
}


// ----------------------------------------
// SELECT PLAYER FOR A STARTING FIVE SLOT
// ----------------------------------------

function selectPlayerForLineup(player) {
    activePlayer = player;
    renderLineup();
    if (document.getElementById("playerSection")) renderPlayerRows();
    setInstruction(`Choose a position for ${player.firstName} ${player.lastName}.`);
    // The sheet sits at the end of the page; move keyboard focus to it.
    const sheetButton = document.querySelector("#placeSheet [data-assign-position]") ||
        document.querySelector("#placeSheet .sheet-close");
    sheetButton?.focus({ preventScroll: true });
}

function cancelPick() {
    if (!activePlayer) return;

    activePlayer = null;
    renderLineup();
    if (document.getElementById("playerSection")) renderPlayerRows();
    setInstruction(idleInstruction());
}


// ----------------------------------------
// ASSIGN PLAYER TO POSITION
// ----------------------------------------

function assignPlayer(position) {
    if (!activePlayer) return;
    const eligible = careerPositionEligibility[String(activePlayer.personId)]?.positions || [];
    if (!eligible.includes(position)) return;

    if (
        selectedPlayers[position] &&
        String(selectedPlayers[position].personId) !== String(activePlayer.personId)
    ) return;

    const playerId = String(activePlayer.personId);
    // The five keeps the team and decade a player was picked from, even when
    // the same person is chosen again from another roster.
    const lineupCopy = positions.map(currentPosition => selectedPlayers[currentPosition])
        .find(player => player && String(player.personId) === playerId);
    const isNewPlayer = !lineupCopy;
    // Each spin adds exactly one new player; moves never add anyone.
    if (isNewPlayer && !awaitingPlayerPick) return;
    const previousPosition = positions.find(currentPosition =>
        currentPosition !== position &&
        selectedPlayers[currentPosition] &&
        String(selectedPlayers[currentPosition].personId) === playerId
    );
    const playerName = `${activePlayer.firstName} ${activePlayer.lastName}`;
    for (const currentPosition of positions) {
        const currentPlayer = selectedPlayers[currentPosition];
        if (
            currentPosition !== position &&
            currentPlayer &&
            String(currentPlayer.personId) === playerId
        ) {
            selectedPlayers[currentPosition] = null;
        }
    }

    // Move an existing lineup player or add a new one to this position.
    selectedPlayers[position] = lineupCopy || activePlayer;

    activePlayer = null;
    // A position swap is not a new pick. Keep the current spin locked until
    // a player who is not already in the starting five is added.
    if (isNewPlayer) {
        awaitingPlayerPick = false;
        lastAddedPosition = position;
    }

    renderLineup();
    const full = positions.every(pos => selectedPlayers[pos]);
    if (!isNewPlayer) {
        // The roster is only open while a pick is pending.
        if (document.getElementById("playerSection")) renderPlayerRows();
        spinButton.disabled = awaitingPlayerPick || full;
        spinButton.textContent = awaitingPlayerPick ? "PICK A PLAYER" : full ? "STARTING FIVE COMPLETE" : "SPIN AGAIN";
        const moved = previousPosition
            ? `${playerName} moved to ${position}; ${previousPosition} is open.`
            : `${playerName} is already in ${position}.`;
        setInstruction(awaitingPlayerPick
            ? `${moved} Draft a new player below to unlock the next spin.`
            : full ? "Your starting five is locked in." : `${moved} Spin again for your next pick.`);
        return;
    }

    document.getElementById("playerSection")?.remove();
    setView("board");
    resetScoreboard();
    spinButton.disabled = full;
    spinButton.textContent = full ? "STARTING FIVE COMPLETE" : "SPIN AGAIN";
    setInstruction(idleInstruction());
    window.scrollTo({ top: 0, behavior: "auto" });
}


// ----------------------------------------
// RENDER LINEUP (court, roster strip, position sheet)
// ----------------------------------------

function renderLineup() {
    const court = document.getElementById("lineupSlots");

    if (!court) return;

    const eligible = activePlayer
        ? careerPositionEligibility[String(activePlayer.personId)]?.positions || []
        : [];

    const spots = positions.map(position => spotHTML(position, eligible)).join("");
    court.innerHTML = spots;
    const strip = document.getElementById("rosterStrip");
    if (strip) strip.innerHTML = spots;
    lastAddedPosition = null;

    const filled = positions.filter(
        position => selectedPlayers[position] !== null
    ).length;

    document.body.dataset.filled = String(filled);
    document.getElementById("lineupCount").innerHTML = `
        <span class="dots" aria-hidden="true">${positions.map(position =>
            `<i${selectedPlayers[position] ? ' class="on"' : ""}></i>`).join("")}</span>
        <span>${filled}/5</span>
    `;
    document.getElementById("pickLabel").textContent =
        filled === positions.length ? "Lineup complete" : `Pick ${filled + 1} of 5`;

    renderLineupProjection(filled);
    renderPlaceSheet();
}

function spotHTML(position, eligible) {
    const player = selectedPlayers[position];
    const isOwnSlot = Boolean(
        activePlayer && player && String(player.personId) === String(activePlayer.personId)
    );
    const isTarget = Boolean(activePlayer && !player && eligible.includes(position));
    const playerPositions = player
        ? careerPositionEligibility[String(player.personId)]?.positions || []
        : [];
    // Offer a move only when one of the player's other positions is open.
    const canMove = Boolean(
        player && !isOwnSlot &&
        playerPositions.some(other => other !== position && !selectedPlayers[other])
    );

    const classes = ["spot", `spot--${position}`, player ? "is-filled" : "is-empty"];
    if (isTarget) classes.push("is-target");
    if (isOwnSlot) classes.push("is-active");
    if (canMove) classes.push("is-movable");
    if (position === lastAddedPosition) classes.push("just-added");

    const name = player ? `${escapeHTML(player.firstName)} ${escapeHTML(player.lastName)}` : "";
    let action = "";
    if (isTarget) {
        action = `data-assign-position="${position}" aria-label="Place ${escapeHTML(activePlayer.firstName)} ${escapeHTML(activePlayer.lastName)} at ${POSITION_NAMES[position]}"`;
    } else if (isOwnSlot) {
        action = `data-cancel-pick aria-label="Keep ${name} at ${POSITION_NAMES[position]}"`;
    } else if (canMove) {
        action = `data-reuse-player="${position}" aria-label="Move ${name} to another position"`;
    }
    const tag = action ? "button" : "div";

    const ring = player
        ? `<span class="spot-ring" style="${playerTeamStyle(player)}"><span>${escapeHTML(initials(player))}</span><span class="spot-badge">${position}</span></span>`
        : isTarget
            ? `<span class="spot-ring"><span class="spot-plus" aria-hidden="true">+</span><span class="spot-badge">${position}</span></span>`
            : `<span class="spot-ring">${position}</span>`;
    const label = player
        ? `<span class="spot-name" style="--len:${player.lastName.length}">${escapeHTML(player.lastName)}</span><span class="spot-team">${escapeHTML(player.teamAbbreviation || "")} · ${shortDecade(player.decade)}</span>`
        : `<span class="spot-name">${isTarget ? "Place here" : POSITION_NAMES[position]}</span>`;

    return `<${tag} ${tag === "button" ? 'type="button" ' : ""}class="${classes.join(" ")}" ${action}>${ring}${label}</${tag}>`;
}

function renderPlaceSheet() {
    const sheet = document.getElementById("placeSheet");

    if (!activePlayer) {
        sheet.hidden = true;
        sheet.innerHTML = "";
        document.body.classList.remove("has-sheet");
        return;
    }

    const playerId = String(activePlayer.personId);
    const eligible = careerPositionEligibility[playerId]?.positions || [];
    const lineupCopy = positions.map(position => selectedPlayers[position])
        .find(player => player && String(player.personId) === playerId);

    const options = positions.filter(position => eligible.includes(position)).map(position => {
        const occupant = selectedPlayers[position];
        if (!occupant) {
            return `<button type="button" class="sheet-option" data-assign-position="${position}"><b>${position}</b><small>${POSITION_NAMES[position]}</small></button>`;
        }
        const status = String(occupant.personId) === playerId
            ? "His spot"
            : `Taken · ${escapeHTML(occupant.lastName)}`;
        return `<button type="button" class="sheet-option" disabled><b>${position}</b><small>${status}</small></button>`;
    }).join("");

    const hasOpenSpot = eligible.some(position => !selectedPlayers[position]);
    const note = !eligible.length
        ? "No verified position, so he can't be placed."
        : !hasOpenSpot
            ? "All of his positions are taken. Tap a lineup player to move him first."
            : lineupCopy ? "Choose an open position to move him." : "Choose his position to draft him.";

    sheet.innerHTML = `
        <div class="sheet-card" style="${playerTeamStyle(lineupCopy || activePlayer)}">
            <div class="sheet-head">
                <span class="sheet-avatar" aria-hidden="true">${escapeHTML(initials(activePlayer))}</span>
                <div class="sheet-title">
                    <p class="sheet-kicker">${lineupCopy ? "Move player" : "Draft player"}</p>
                    <p class="sheet-name">${escapeHTML(activePlayer.firstName)} ${escapeHTML(activePlayer.lastName)}</p>
                </div>
                <button type="button" class="sheet-close" data-cancel-pick aria-label="Cancel">✕</button>
            </div>
            <div class="sheet-options">${options}</div>
            <p class="sheet-note">${note}</p>
        </div>
    `;
    sheet.hidden = false;
    document.body.classList.add("has-sheet");
}

function handleLineupClick(event) {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;

    if (button.dataset.assignPosition) {
        assignPlayer(button.dataset.assignPosition);
    } else if (button.dataset.reusePlayer) {
        // Moves happen right in the lineup. Reopening the last roster here
        // would let a second new player in without a spin.
        selectPlayerForLineup(selectedPlayers[button.dataset.reusePlayer]);
    } else if (button.hasAttribute("data-cancel-pick")) {
        cancelPick();
    }
}


// ----------------------------------------
// PROJECTED TEAM WINS
// ----------------------------------------

// Ratings from a few garbage-time minutes are extreme (a 3-minute cameo can
// show a 0.0 defensive rating), so the model treats them as missing (neutral).
const MIN_MODEL_MINUTES = 500;

function getModelAdvancedStats(player) {
    const entry = advancedDatabase[`${player.teamId}_${player.decade}`]?.players[String(player.personId)];
    return entry?.minutesPlayed >= MIN_MODEL_MINUTES ? entry.stats : {};
}

const winFeatureInputs = {
    extensionPlayerWinsTotal: { label: "EXT WINS", read: getExtensionPlayerWins },
    fieldGoalsPercentage: { label: "FG%", read: p => p.averages?.fieldGoalsPercentage == null ? null : p.averages.fieldGoalsPercentage / 100 },
    threePointersPercentage: { label: "3P%", read: p => p.averages?.threePointersPercentage == null ? null : p.averages.threePointersPercentage / 100 },
    freeThrowsPercentage: { label: "FT%", read: p => p.averages?.freeThrowsPercentage == null ? null : p.averages.freeThrowsPercentage / 100 },
    estimatedDefensiveRating: { label: "DEF RTG", read: p => getModelAdvancedStats(p).defRtg },
    estimatedOffensiveRating: { label: "OFF RTG", read: p => getModelAdvancedStats(p).offRtg },
    usagePercentage: { label: "USG%", read: p => getModelAdvancedStats(p).usagePct },
    trueShootingPercentage: { label: "TS%", read: p => getModelAdvancedStats(p).trueShootingPct },
    defensiveReboundPercentage: { label: "DREB%", read: p => getModelAdvancedStats(p).defReboundPct },
    assistPercentage: { label: "AST%", read: p => getModelAdvancedStats(p).assistPct },
    playerImpactEstimate: { label: "PIE", read: p => getModelAdvancedStats(p).pie }
};

const summedWinFeatures = new Set([
    "extensionPlayerWinsTotal",
    "fieldGoalsPercentage", "threePointersPercentage", "freeThrowsPercentage",
    "usagePercentage", "trueShootingPercentage", "defensiveReboundPercentage",
    "assistPercentage", "playerImpactEstimate"
]);

// Steals and blocks were not recorded before 1973-74. Those players get the
// league's per-minute rates (1980s on, measured from this data) instead of zero.
const LEAGUE_STEALS_PER_MINUTE = 0.033;
const LEAGUE_BLOCKS_PER_MINUTE = 0.021;

function getExtensionPlayerWins(player) {
    const formula = winModel?.extension_formula;
    const stats = player.averages;
    if (!formula || !stats) return null;

    const minutes = Number(stats.numMinutes || 0);
    const score = formula.score.points * Number(stats.points || 0) +
        formula.score.reboundsTotal * Number(stats.reboundsTotal || 0) +
        formula.score.assists * Number(stats.assists || 0) +
        formula.score.steals * Number(stats.steals ?? LEAGUE_STEALS_PER_MINUTE * minutes) +
        formula.score.blocks * Number(stats.blocks ?? LEAGUE_BLOCKS_PER_MINUTE * minutes) +
        formula.score.intercept;

    return Math.max(0, Math.min(82,
        formula.playerWins.score * score + formula.playerWins.intercept
    ));
}

function calculateLineupWins() {
    if (!winModel?.features) return null;

    const players = positions.map(position => selectedPlayers[position]);
    if (players.some(player => !player)) return null;

    let prediction = Number(winModel.intercept) || 0;
    for (const [feature, modelFeature] of Object.entries(winModel.features)) {
        const input = winFeatureInputs[feature];
        if (!input) continue;
        const mean = Number(modelFeature.mean) || 0;
        const std = Number(modelFeature.std) || 1;
        const values = players.map(player => {
            const value = input.read(player);
            return value == null || value === "" || !Number.isFinite(Number(value))
                ? null
                : Number(value);
        });
        const total = values.reduce((sum, value) => sum + (value ?? 0), 0);
        const missing = values.filter(value => value == null).length;
        const imputedTotal = summedWinFeatures.has(feature)
            ? total + missing * mean / players.length
            : (total + missing * mean) / players.length;
        prediction += ((imputedTotal - mean) / std) * Number(modelFeature.coefficient_standardized || 0);
    }

    // Compress only the optimistic end of the estimate. A raw prediction must
    // reach about 84.3 wins before rounding can produce an 82-0 record.
    const tougherHighEnd = prediction - 0.65 * Math.max(0, prediction - 80);
    return Math.max(0, Math.min(82, Math.round(tougherHighEnd)));
}

function lineupShareMessage() {
    const wins = calculateLineupWins();
    const players = positions.map(position => selectedPlayers[position]);
    const season = simulateSeason(players, wins, myTeam.id);
    // Each pick comes from its own spin, so name every player's own team.
    const roster = players.map((player, index) => {
        const team = groupFor(player);
        return `${positions[index]}: ${player.firstName} ${player.lastName} (${player.decade}s ${team?.teamName || player.teamFullName})`;
    }).join("\n");
    return `My 82-0 starting five as the ${myTeam.fullName}\nProjected record: ${wins}–${82 - wins}, ${ordinal(season.rank)} of ${season.standings.length} in the league\n\n${roster}`;
}

async function shareLineup() {
    const url = `${window.location.origin}${window.location.pathname}`;
    const text = lineupShareMessage();
    try {
        if (navigator.share) {
            try {
                await navigator.share({ title: "My 82-0 Starting Five", text, url });
                return;
            } catch (error) {
                if (error.name === "AbortError") return;
            }
        }
        await navigator.clipboard.writeText(`${text}\n\nBuild yours: ${url}`);
        document.getElementById("shareStatus").textContent = "Team copied to clipboard.";
    } catch (error) {
        document.getElementById("shareStatus").textContent = "Sharing and clipboard are unavailable in this browser.";
    }
}

function shareOnWhatsApp() {
    const url = `${window.location.origin}${window.location.pathname}`;
    const message = `${lineupShareMessage()}\n\nBuild yours: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
}

function recordTier(wins) {
    if (wins >= 82) return { id: "perfect", label: "Perfect season" };
    if (wins >= 70) return { id: "legend", label: "All-time great" };
    if (wins >= 60) return { id: "title", label: "Title favorite" };
    if (wins >= 50) return { id: "contender", label: "Contender" };
    if (wins >= 41) return { id: "playoff", label: "Playoff team" };
    if (wins >= 30) return { id: "playin", label: "Play-in hopeful" };
    return { id: "lottery", label: "Lottery bound" };
}

// The five players' per-game averages added up, category by category.
function teamTotalsHTML(players) {
    const totals = CARD_STATS.map(([key, label]) => {
        const known = players.map(player => player.averages?.[key]).filter(isNumber);
        return {
            label,
            value: known.length ? known.reduce((sum, value) => sum + Number(value), 0) : null,
            missing: players.length - known.length
        };
    });
    // Steals and blocks only exist from 1973-74 on; say who is left out.
    const untracked = Math.max(...totals.map(stat => stat.missing));
    const note = !untracked
        ? ""
        : untracked === players.length
            ? `<p class="team-totals-note">Steals and blocks weren't tracked before 1973–74.</p>`
            : `<p class="team-totals-note">* Steals and blocks weren't tracked before 1973–74, so ${untracked} of the 5 ${untracked === 1 ? "isn't" : "aren't"} counted there.</p>`;

    return `
        <section class="team-totals" aria-label="Team totals per game">
            <p class="team-totals-title">Team totals <span>· per game</span></p>
            <div class="team-totals-grid">
                ${totals.map(stat => `
                    <span class="team-total"><b>${stat.value == null ? "—" : stat.value.toFixed(1)}${stat.missing && stat.value != null ? "*" : ""}</b><small>${stat.label}</small></span>
                `).join("")}
            </div>
            ${note}
        </section>
    `;
}

// ----------------------------------------
// SIMULATED SEASON
// ----------------------------------------

// The projected record played out game by game against the other 29 teams. It is
// seeded by the five and your team, so they always get the same season.
const LEAGUE_POINTS = 114;  // points per team per game in the 2020s NBA
const HOME_EDGE = 2.5;      // home-court advantage, in points
const GAME_SPREAD = 12;     // how far one game's margin strays from the expected margin

function seededRandom(text) {
    let seed = 2166136261;
    for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle(items, random) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

// The NBA schedule: 4 games against each division rival, 4 against six other teams in the
// conference and 3 against the last four, 2 against every team in the other conference.
// That is 82 games for every team, 41 at home.
function leagueSchedule(teams, random) {
    // Number each conference's divisions 0-2 and each division's teams 0-4.
    for (const conference of ["East", "West"]) {
        const divisions = shuffle([...new Set(teams.filter(team => team.conference === conference).map(team => team.division))], random);
        divisions.forEach((division, slot) => {
            shuffle(teams.filter(team => team.division === division), random)
                .forEach((team, seat) => Object.assign(team, { slot, seat }));
        });
    }

    const games = [];
    for (let a = 0; a < teams.length; a++) {
        for (let b = a + 1; b < teams.length; b++) {
            let [home, away] = [a, b];
            let count = 4;
            if (teams[a].conference !== teams[b].conference) {
                count = 2;
            } else if (teams[a].division !== teams[b].division) {
                // A team plays the same seat and the next seat of the following division
                // only three times, and hosts two of those three games.
                if ((teams[b].slot - teams[a].slot + 3) % 3 === 2) [home, away] = [b, a];
                if ((teams[away].seat - teams[home].seat + 5) % 5 <= 1) count = 3;
            }
            for (let game = 0; game < count; game++) games.push(game % 2 ? [away, home] : [home, away]);
        }
    }
    return games;
}

function simulateSeason(players, wins, teamId) {
    const random = seededRandom(`${teamId}|${players.map(player => `${player.personId}:${player.teamId}:${player.decade}`).sort().join("|")}`);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

    // A rating is the expected margin against an average team; a point is worth about 2.7 wins.
    // The other teams spread like real ones, about 4.5 points either side of average.
    const teams = LEAGUE_TEAMS.map(team => ({ ...team, wins: 0, losses: 0, diff: 0, rating: 4.5 * gauss() }));
    const yours = teams.findIndex(team => team.id === teamId);
    const you = Object.assign(teams[yours], { isYou: true, rating: (wins - 41) / 2.7 });
    const record = (team, margin) => {
        if (margin > 0) team.wins++;
        else team.losses++;
        team.diff += margin;
    };

    const games = leagueSchedule(teams, random);
    for (const [home, away] of games) {
        if (home === yours || away === yours) continue;
        // A tie at the end of regulation goes to overtime.
        const margin = Math.round(teams[home].rating - teams[away].rating + HOME_EDGE + GAME_SPREAD * gauss()) ||
            (random() < 0.5 ? 1 : -1);
        record(teams[home], margin);
        record(teams[away], -margin);
    }

    const schedule = shuffle(games.filter(game => game.includes(yours)), random)
        .map(([home, away]) => {
            const atHome = home === yours;
            const opponent = teams[atHome ? away : home];
            const expected = you.rating - opponent.rating + (atHome ? HOME_EDGE : -HOME_EDGE);
            return { opponent, atHome, expected, draw: expected + GAME_SPREAD * gauss() };
        });
    // The games that went best are the wins, so tough road games are the likeliest losses.
    [...schedule].sort((a, b) => b.draw - a.draw).forEach((game, index) => { game.win = index < wins; });

    // Opening night Oct 20, last game Apr 12: mostly every other night, 14 back-to-backs
    // (never three nights running) and a week off for the All-Star break.
    const gaps = Array(80).fill(2);
    for (let placed = 0; placed < 14;) {
        const i = Math.floor(random() * 80);
        if (gaps[i] === 2 && gaps[i - 1] !== 1 && gaps[i + 1] !== 1) { gaps[i] = 1; placed++; }
    }
    for (let placed = 0; placed < 21;) {
        const i = Math.floor(random() * 80);
        if (gaps[i] === 2) { gaps[i] = 3; placed++; }
    }
    gaps.splice(54, 0, 7);

    let day = 0;
    schedule.forEach((game, index) => {
        const fits = margin => margin !== 0 && (margin > 0) === game.win;
        let margin = Math.round(game.draw);
        for (let tries = 0; !fits(margin) && tries < 100; tries++) {
            margin = Math.round(game.expected + GAME_SPREAD * gauss());
        }
        if (!fits(margin)) margin = game.win ? 1 : -1;
        // Both scores together come to about twice the league average, give or take 16.
        game.points = Math.round((2 * LEAGUE_POINTS + 16 * gauss() + margin) / 2);
        game.opponentPoints = game.points - margin;
        record(you, margin);
        record(game.opponent, -margin);
        game.date = new Date(2026, 9, 20 + day);
        day += gaps[index] ?? 0;
    });

    const standings = [...teams].sort((a, b) => b.wins - a.wins || b.diff - a.diff);
    return { games: schedule, standings, rank: standings.indexOf(you) + 1, you };
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const signed = value => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}`;

function ordinal(number) {
    const lastTwo = number % 100;
    return `${number}${lastTwo >= 11 && lastTwo <= 13 ? "th" : ["th", "st", "nd", "rd"][number % 10] || "th"}`;
}

function standingNote(season) {
    const lead = season.rank === 1 ? season.you.wins - season.standings[1].wins : 0;
    const back = season.standings[0].wins - season.you.wins;
    if (lead) return `${plural(lead, "game")} clear`;
    if (back) return `${plural(back, "game")} back`;
    return "tied for the best record";
}

function seasonHTML(season) {
    const { games, standings, you } = season;
    const tally = list => `${list.filter(game => game.win).length}–${list.filter(game => !game.win).length}`;
    const shortDate = date => date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const average = key => games.reduce((sum, game) => sum + game[key], 0) / games.length;
    const scored = average("points");
    const allowed = average("opponentPoints");
    const stats = [
        [scored.toFixed(1), "PPG"],
        [allowed.toFixed(1), "OPP PPG"],
        [signed(scored - allowed), "DIFF"],
        [tally(games.filter(game => game.atHome)), "HOME"],
        [tally(games.filter(game => !game.atHome)), "ROAD"]
    ];

    // Scorecard: every game against each opponent, grouped the way the schedule is.
    const versus = new Map();
    for (const game of games) versus.set(game.opponent, [...(versus.get(game.opponent) || []), game]);
    const opponents = [...versus.keys()].sort((a, b) => a.fullName.localeCompare(b.fullName));
    const otherConference = you.conference === "East" ? "West" : "East";
    const groups = [
        [`${you.division} division`, opponents.filter(team => team.division === you.division)],
        [`${you.conference}ern conference`, opponents.filter(team => team.conference === you.conference && team.division !== you.division)],
        [`${otherConference}ern conference`, opponents.filter(team => team.conference !== you.conference)]
    ];
    const scorecard = groups.map(([title, teams]) => `
        <section class="vs-group">
            <p class="vs-group-head"><span>${title}</span><b>${tally(teams.flatMap(team => versus.get(team)))}</b></p>
            <ul class="vs-list">
                ${teams.map(team => {
                    const series = versus.get(team);
                    const balance = 2 * series.filter(game => game.win).length - series.length;
                    return `
                        <li class="vs-row">
                            <span class="vs-team"><i class="team-dot" style="${team.style}"></i>${escapeHTML(team.name)}</span>
                            <b class="vs-record${balance > 0 ? " is-up" : balance < 0 ? " is-down" : ""}">${tally(series)}</b>
                            <span class="vs-games">${series.map(game => `<span class="vs-game${game.win ? " is-win" : ""}" title="${shortDate(game.date)} · ${game.atHome ? "vs" : "@"} ${escapeHTML(team.name)}"><span class="visually-hidden">${game.win ? "Won" : "Lost"} </span>${game.points}–${game.opponentPoints}</span>`).join("")}</span>
                        </li>
                    `;
                }).join("")}
            </ul>
        </section>
    `).join("");

    const months = [];
    let won = 0;
    games.forEach((game, index) => {
        if (game.win) won++;
        const name = game.date.toLocaleDateString("en-US", { month: "long" });
        if (months[months.length - 1]?.name !== name) months.push({ name, games: [], rows: [] });
        const month = months[months.length - 1];
        month.games.push(game);
        month.rows.push(`
            <li class="game${game.win ? " is-win" : ""}">
                <span class="game-date">${shortDate(game.date)}</span>
                <span class="game-opp"><small>${game.atHome ? "vs" : "@"}</small><i class="team-dot" style="${game.opponent.style}"></i><span>${escapeHTML(game.opponent.name)}</span></span>
                <span class="game-score"><b>${game.win ? "W" : "L"}</b>${game.points}–${game.opponentPoints}</span>
                <span class="game-record">${won}–${index + 1 - won}</span>
            </li>
        `);
    });

    const tab = (key, label) => `<button type="button" class="season-tab${key === "scorecard" ? " is-active" : ""}" data-season-tab="${key}" aria-pressed="${key === "scorecard"}">${label}</button>`;
    const leaderWins = standings[0].wins;
    return `
        <div class="season-head">
            <div>
                <p class="eyebrow">${escapeHTML(you.name)} season</p>
                <h2 id="seasonTitle">82 games</h2>
            </div>
        </div>
        <div class="season-tabs" role="group" aria-label="Season view">
            ${tab("scorecard", "Scorecard")}${tab("games", "Games")}${tab("standings", "Standings")}
        </div>
        <div class="season-stats">
            ${stats.map(([value, label]) => `<span class="season-stat"><b>${value}</b><small>${label}</small></span>`).join("")}
        </div>
        <div class="season-panel" data-season-panel="scorecard">${scorecard}</div>
        <div class="season-panel" data-season-panel="games" hidden>
            ${months.map((month, index) => `
                <details class="season-month"${index === 0 ? " open" : ""}>
                    <summary>
                        <span class="month-name">${month.name}</span>
                        <span class="month-record">${tally(month.games)}</span>
                        <span class="month-dots" aria-hidden="true">${month.games.map(game => `<i${game.win ? ' class="w"' : ""}></i>`).join("")}</span>
                    </summary>
                    <ol class="game-log">${month.rows.join("")}</ol>
                </details>
            `).join("")}
        </div>
        <div class="season-panel" data-season-panel="standings" hidden>
            <table class="standings">
                <thead><tr><th>#</th><th class="standings-team">Team</th><th>W</th><th>L</th><th>GB</th><th>Diff</th></tr></thead>
                <tbody>
                    ${standings.map((team, index) => `
                        <tr${team.isYou ? ' class="is-you"' : ""}>
                            <td>${index + 1}</td>
                            <td class="standings-team"><i class="team-dot" style="${team.style}"></i>${escapeHTML(team.name)}${team.isYou ? '<span class="you-tag">You</span>' : ""}</td>
                            <td>${team.wins}</td>
                            <td>${team.losses}</td>
                            <td>${leaderWins - team.wins || "—"}</td>
                            <td>${signed(team.diff / 82)}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
        <p class="season-note">Simulated to match your projected record on the NBA schedule: 4 games against each division rival, 3 or 4 against the rest of your conference, 2 against the other conference. The same five and team always play the same season.</p>
    `;
}

function renderLineupProjection(filled) {
    const projection = document.getElementById("lineupProjection");
    const seasonSection = document.getElementById("seasonResults");
    if (!projection) return;
    projection.hidden = filled !== positions.length;
    seasonSection.hidden = true;
    if (projection.hidden) {
        lastAnimatedRecord = "";
        return;
    }

    const wins = calculateLineupWins();
    if (wins == null) {
        projection.innerHTML = '<div class="record-card"><p class="record-kicker">Win estimate unavailable</p></div>';
        return;
    }

    const players = positions.map(position => selectedPlayers[position]);
    const season = simulateSeason(players, wins, myTeam.id);
    const losses = 82 - wins;
    const tier = recordTier(wins);
    // Count up only the first time this exact five is shown.
    const recordKey = `${positions.map(position => selectedPlayers[position].personId).join("-")}:${wins}`;
    const animate = recordKey !== lastAnimatedRecord && !reducedMotion.matches;
    lastAnimatedRecord = recordKey;

    const holdoutMae = Number(winModel.holdout_mae_wins);
    const coefficients = Object.entries(winModel.features).map(([feature, item]) => {
        const input = winFeatureInputs[feature];
        const coefficient = Number(item.coefficient_standardized || 0);
        const sign = coefficient > 0 ? "+" : "";
        return `<li><span>${escapeHTML(input?.label || feature)}</span><strong>${sign}${coefficient.toFixed(2)}</strong></li>`;
    }).join("");
    const games = season.games.map((game, index) =>
        `<i class="${game.win ? "w" : "l"}" style="--i:${index}" title="Game ${index + 1}: ${game.win ? "W" : "L"} ${game.points}–${game.opponentPoints} ${game.atHome ? "vs" : "@"} ${escapeHTML(game.opponent.name)}"></i>`
    ).join("");
    const teamTotals = teamTotalsHTML(players);
    const finish = `${ordinal(season.rank)} of ${season.standings.length}`;

    projection.innerHTML = `
        <div class="record-card tier-${tier.id}${animate ? " is-animating" : ""}">
            <p class="record-team"><i class="team-dot" style="${myTeam.style}"></i>${myTeam.fullName}</p>
            <p class="record-kicker">Projected 82-game record</p>
            <p class="visually-hidden">${myTeam.fullName}: ${wins} wins and ${losses} losses. ${tier.label}. Finished ${finish} in the league, ${standingNote(season)}.</p>
            <div class="record-score" aria-hidden="true">
                <span class="record-num"><b id="recordWins">${animate ? 0 : wins}</b><small>Wins</small></span>
                <span class="record-dash">–</span>
                <span class="record-num is-losses"><b id="recordLosses">${animate ? 82 : losses}</b><small>Losses</small></span>
            </div>
            <p class="record-tier" aria-hidden="true">${tier.label}</p>
            <p class="record-rank" aria-hidden="true">Finished <b>${finish}</b> in the league · ${standingNote(season)}</p>
            <div class="season-dots" aria-hidden="true">${games}</div>
            <p class="season-legend" aria-hidden="true"><span class="w">Win</span><span>Loss</span></p>
            ${teamTotals}
            <p class="record-caption">Data-trained estimate for this five. Real results depend on minutes, bench depth, health, and how players fit together.</p>
            <details class="projection-details">
                <summary>How the estimate works</summary>
                <p>The base score sums the five individual player-win estimates from your Draft Advisor. The model calibrates that total to real team seasons and adds advanced-stat adjustments. Percentage and contribution stats are summed across the five; offensive and defensive ratings are averaged. Advanced stats that are missing or come from under ${MIN_MODEL_MINUTES} minutes count as average. Steals and blocks were not recorded before 1973–74, so those players get league-average rates for their minutes.</p>
                <p class="projection-validation">Draft Advisor base: score = 0.32521·PPG + 0.72390·RPG + 0.58465·APG + 0.53248·SPG + 0.87274·BPG + 5.30583; player wins = clamp(0.81916·score − 8.58778, 0, 82).</p>
                <p>Each listed weight is the change in projected team wins for a one-standard-deviation increase in that feature, with the other features held constant.</p>
                <ul class="projection-weights">${coefficients}</ul>
                <p class="projection-validation">Trained on ${Number(winModel.training_team_seasons).toLocaleString()} team-seasons from ${winModel.training_seasons?.[0]}–${winModel.training_seasons?.[1]}; held out ${Number(winModel.holdout_team_seasons).toLocaleString()} team-seasons from ${winModel.holdout_seasons?.[0]}–${winModel.holdout_seasons?.[1]}. Holdout mean absolute error: ${Number.isFinite(holdoutMae) ? holdoutMae.toFixed(1) : "—"} wins.</p>
                <p class="projection-validation">Weights are fitted together, so a negative coefficient describes the independent association after overlapping stats are accounted for; it does not mean the stat is bad by itself.</p>
                <p class="projection-validation">Perfect seasons are harder to reach: predictions above 80 wins are gently discounted, so the raw estimate must reach about 84 wins before rounding to 82–0.</p>
            </details>
            <div class="share-actions">
                <button type="button" class="share-button" id="shareLineupButton">Share team</button>
                <button type="button" class="share-button is-whatsapp" id="whatsappShareButton">WhatsApp</button>
            </div>
            <p class="share-status" id="shareStatus" aria-live="polite"></p>
            <button type="button" class="play-again-button" id="playAgainButton">Play again</button>
        </div>
    `;
    document.getElementById("shareLineupButton")
        .addEventListener("click", shareLineup);
    document.getElementById("whatsappShareButton")
        .addEventListener("click", shareOnWhatsApp);
    document.getElementById("playAgainButton")
        .addEventListener("click", startNewRun);

    seasonSection.innerHTML = seasonHTML(season);
    seasonSection.hidden = false;

    if (animate) countUpRecord(wins);
}

function countUpRecord(wins) {
    const winsElement = document.getElementById("recordWins");
    const lossesElement = document.getElementById("recordLosses");
    const start = performance.now();

    const step = now => {
        if (!winsElement.isConnected) return;
        const progress = Math.min(1, (now - start) / 900);
        const current = Math.round(wins * (1 - Math.pow(1 - progress, 3)));
        winsElement.textContent = current;
        lossesElement.textContent = 82 - current;
        if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

function startNewRun() {
    selectedPlayers = Object.fromEntries(positions.map(position => [position, null]));
    activePlayer = null;
    awaitingPlayerPick = false;
    selectedGroup = null;
    rerollsLeft = { team: 1, decade: 1 };
    lastAddedPosition = null;

    document.getElementById("playerSection")?.remove();
    setView("board");

    resetScoreboard();
    // A new run keeps your team; it can be changed again before the first spin.
    choosingTeam = false;
    renderTeamPick();
    readySpinButton();
    setInstruction(idleInstruction());
    renderLineup();
    window.scrollTo({ top: 0, behavior: "auto" });
}


// ----------------------------------------
// SORT AND DISPLAY PLAYERS
// ----------------------------------------

function renderPlayerRows() {
    const list = document.getElementById("playerList");
    if (!list || !selectedGroup) return;

    const search = document.getElementById("playerSearch")
        .value.toLowerCase().trim();
    const option = sortOption(sortColumn);

    const players = selectedGroup.players
        .filter(player => `${player.firstName} ${player.lastName}`.toLowerCase().includes(search))
        .sort((a, b) => {
            const valueA = sortValue(a, option.key);
            const valueB = sortValue(b, option.key);

            if (valueA == null && valueB == null) return 0;
            if (valueA == null) return 1;
            if (valueB == null) return -1;

            if (typeof valueA === "string") {
                return sortDirection === "asc"
                    ? valueA.localeCompare(valueB)
                    : valueB.localeCompare(valueA);
            }

            return sortDirection === "asc"
                ? valueA - valueB
                : valueB - valueA;
        });

    list.innerHTML = players.length
        ? players.map(player => playerCardHTML(player, option.key)).join("")
        : `<p class="empty-state">No players match “${escapeHTML(search)}”.</p>`;

    document.getElementById("playerResultCount").textContent = search
        ? `${players.length} of ${selectedGroup.players.length} players`
        : `${players.length} players · ${option.name}, ${directionLabel(option)}`;

    document.querySelectorAll("#sortChips [data-sort]").forEach(chip => {
        const chipOption = sortOption(chip.dataset.sort);
        const active = chipOption.key === option.key;
        chip.classList.toggle("is-active", active);
        chip.setAttribute("aria-pressed", String(active));
        chip.textContent = active
            ? `${chipOption.label} ${sortDirection === "desc" ? "↓" : "↑"}`
            : chipOption.label;
    });
}


// ----------------------------------------
// SAFE HTML TEXT
// ----------------------------------------

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}


// ----------------------------------------
// INITIALIZE
// ----------------------------------------

spinButton.addEventListener("click", () => {
    if (teamGroups.length === 0) {
        loadDatabase();
    } else {
        spin();
    }
});

document.getElementById("lineupSlots").addEventListener("click", handleLineupClick);
document.getElementById("placeSheet").addEventListener("click", handleLineupClick);
document.getElementById("teamPick").addEventListener("click", handleTeamPick);
document.getElementById("seasonResults").addEventListener("click", event => {
    const tab = event.target.closest("[data-season-tab]");
    if (!tab) return;
    for (const button of document.querySelectorAll("[data-season-tab]")) {
        button.classList.toggle("is-active", button === tab);
        button.setAttribute("aria-pressed", String(button === tab));
    }
    for (const panel of document.querySelectorAll("[data-season-panel]")) {
        panel.hidden = panel.dataset.seasonPanel !== tab.dataset.seasonTab;
    }
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape") cancelPick();
});

renderTeamPick();
renderLineup();
loadDatabase();
