
const DATABASE_PATH = "data/historical_players.json";
const ADVANCED_DATABASE_PATH = "data/advanced_stats.json";
const CAREER_POSITION_ELIGIBILITY_PATH = "data/career_position_eligibility.json";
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

const positions = ["PG", "SG", "SF", "PF", "C"];

const spinButton = document.getElementById("spinButton");
const teamNameElement = document.getElementById("teamName");
const teamDecadeElement = document.getElementById("teamDecade");
const spinResult = document.getElementById("spinResult");


// ----------------------------------------
// LOAD DATABASES
// ----------------------------------------

async function loadDatabase() {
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

        spinButton.disabled = false;
        spinButton.textContent = "SPIN THE WHEEL";

    } catch (error) {
        console.error("Database loading failed:", error);

        teamNameElement.textContent = "DATABASE ERROR";
        teamDecadeElement.textContent = "CHECK CONSOLE";

        spinButton.textContent = "RETRY LOADING";
        spinButton.disabled = false;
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
// SPIN
// ----------------------------------------

function spin() {
    if (awaitingPlayerPick) return;

    if (teamGroups.length === 0) {
        loadDatabase();
        return;
    }

    awaitingPlayerPick = true;
    spinButton.disabled = true;
    spinButton.textContent = "SPINNING...";

    let counter = 0;
    const totalSpins = 18;

    const animation = setInterval(() => {
        const randomGroup =
            teamGroups[Math.floor(Math.random() * teamGroups.length)];

        teamNameElement.textContent = randomGroup.teamName;
        teamDecadeElement.textContent = `${randomGroup.decade}s`;

        counter++;

        if (counter >= totalSpins) {
            clearInterval(animation);

            const finalGroup =
                teamGroups[Math.floor(Math.random() * teamGroups.length)];

            selectedGroup = finalGroup;
            activePlayer = null;

            displaySelection(finalGroup);

            spinButton.disabled = true;
            spinButton.textContent = "PICK A PLAYER";

            console.log("Selected:", finalGroup);
        }

    }, 90);
}


// ----------------------------------------
// DISPLAY SELECTED TEAM
// ----------------------------------------

function displaySelection(group) {
    teamNameElement.textContent = group.teamName;

    teamDecadeElement.textContent =
        `${group.decade}s | ${group.players.length} PLAYERS`;

    spinResult.classList.remove("revealed");
    void spinResult.offsetWidth;
    spinResult.classList.add("revealed");

    sortColumn = "points";
    sortDirection = "desc";

    renderPlayerSection();
    document.querySelector(".hero").hidden = true;
}


// ----------------------------------------
// CREATE PLAYER SECTION
// ----------------------------------------

function renderPlayerSection() {
    let section = document.getElementById("playerSection");
    const lineup = document.getElementById("homeLineup");

    if (!section) {
        section = document.createElement("section");
        section.id = "playerSection";
        section.className = "player-section";

        document.querySelector("main").appendChild(section);
    }

    section.innerHTML = `
        <div class="player-heading">
            <div>
                <p class="player-eyebrow">THE ROSTER</p>
                <h2>${escapeHTML(selectedGroup.teamName)}</h2>
                <p class="player-subtitle">
                    ${selectedGroup.decade}s ·
                    ${selectedGroup.players.length} PLAYERS AVAILABLE
                </p>
            </div>
        </div>

        <div id="selectionLineupHost"></div>

        <div class="reroll-controls" aria-label="Roster rerolls">
            <p>For this starting five: one team reroll and one decade reroll total.</p>
            <button type="button" id="rerollTeamButton">CHANGE TEAM</button>
            <button type="button" id="rerollDecadeButton">CHANGE DECADE</button>
        </div>

        <div class="player-controls">
            <input
                type="text"
                id="playerSearch"
                placeholder="Search players..."
                autocomplete="off"
            >
            <select id="mobileSort" aria-label="Sort players">
                <option value="points">Sort: PPG</option>
                <option value="reboundsTotal">Sort: RPG</option>
                <option value="assists">Sort: APG</option>
                <option value="steals">Sort: SPG</option>
                <option value="blocks">Sort: BPG</option>
                <option value="fieldGoalsPercentage">Sort: FG%</option>
                <option value="threePointersPercentage">Sort: 3P%</option>
                <option value="freeThrowsPercentage">Sort: FT%</option>
                <option value="defRtg">Sort: DEF RTG</option>
                <option value="offRtg">Sort: OFF RTG</option>
            </select>
            <span id="playerResultCount"></span>
        </div>

        <div class="player-table-wrapper">
            <table class="player-table">
                <thead>
                    <tr>
                        <th data-sort="name">PLAYER</th>
                        <th data-sort="teamTenure">FIRST–LAST</th>
                        <th data-sort="gamesPlayed">GP</th>
                        <th data-sort="points">PPG</th>
                        <th data-sort="reboundsTotal">RPG</th>
                        <th data-sort="assists">APG</th>
                        <th data-sort="steals">SPG</th>
                        <th data-sort="blocks">BPG</th>
                        <th data-sort="fieldGoalsPercentage">FG%</th>
                        <th data-sort="threePointersPercentage">3P%</th>
                        <th data-sort="freeThrowsPercentage">FT%</th>
                        <th data-sort="defRtg">DEF RTG</th>
                        <th data-sort="offRtg">OFF RTG</th>
                        <th data-sort="usagePct">USG%</th>
                        <th data-sort="trueShootingPct">TS%</th>
                        <th data-sort="defReboundPct">DREB%</th>
                        <th data-sort="assistPct">AST%</th>
                        <th data-sort="pie">PIE</th>
                    </tr>
                </thead>

                <tbody id="playerTableBody"></tbody>
            </table>
        </div>
    `;

    document.getElementById("selectionLineupHost").appendChild(lineup);

    const rerollTeamButton = document.getElementById("rerollTeamButton");
    const rerollDecadeButton = document.getElementById("rerollDecadeButton");
    rerollTeamButton.textContent = `CHANGE TEAM (${rerollsLeft.team} LEFT)`;
    rerollDecadeButton.textContent = `CHANGE DECADE (${rerollsLeft.decade} LEFT)`;
    rerollTeamButton.disabled = rerollsLeft.team < 1 || getRerollCandidates("team").length === 0;
    rerollDecadeButton.disabled = rerollsLeft.decade < 1 || getRerollCandidates("decade").length === 0;
    rerollTeamButton.addEventListener("click", () => rerollSelection("team"));
    rerollDecadeButton.addEventListener("click", () => rerollSelection("decade"));

    document.getElementById("lineupInstruction").textContent =
        "Choose a player, then click one of their highlighted open positions.";

    document.getElementById("playerSearch")
        .addEventListener("input", renderPlayerRows);

    document.getElementById("mobileSort")
        .addEventListener("change", event => {
            sortColumn = event.target.value;
            sortDirection = "desc";
            renderPlayerRows();
        });

    section.querySelectorAll("th[data-sort]").forEach(header => {
        header.addEventListener("click", () => {
            const column = header.dataset.sort;

            if (sortColumn === column) {
                sortDirection =
                    sortDirection === "desc" ? "asc" : "desc";
            } else {
                sortColumn = column;
                sortDirection = "desc";
            }

            renderPlayerRows();
        });
    });

    document.getElementById("playerTableBody")
        .addEventListener("click", event => {
            const row = event.target.closest("tr");
            const nameCell = row?.querySelector("[data-player-id]");

            if (!nameCell) return;

            const player = selectedGroup.players.find(
                p => String(p.personId) === nameCell.dataset.playerId
            );

            if (player) selectPlayerForLineup(player);
        });

    renderPlayerRows();

    section.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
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
    selectedGroup = candidates[Math.floor(Math.random() * candidates.length)];
    activePlayer = null;
    renderLineup();
    displaySelection(selectedGroup);
}


// ----------------------------------------
// SELECT PLAYER FOR A STARTING FIVE SLOT
// ----------------------------------------

function selectPlayerForLineup(player) {
    activePlayer = player;
    renderLineup();
    renderPlayerRows();
    document.getElementById("lineupInstruction").textContent =
        `Click an open position for ${player.firstName} ${player.lastName}.`;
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
    const isNewPlayer = !positions.some(currentPosition =>
        selectedPlayers[currentPosition] &&
        String(selectedPlayers[currentPosition].personId) === playerId
    );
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
    selectedPlayers[position] = activePlayer;

    activePlayer = null;
    // A position swap is not a new pick. Keep the current spin locked until
    // a player who is not already in the starting five is added.
    if (isNewPlayer) awaitingPlayerPick = false;

    renderLineup();
    if (!isNewPlayer) {
        renderPlayerRows();
        spinButton.disabled = awaitingPlayerPick;
        spinButton.textContent = awaitingPlayerPick ? "PICK A PLAYER" : "SPIN AGAIN";
        document.getElementById("lineupInstruction").textContent =
            previousPosition
                ? `${playerName} moved to ${position}; ${previousPosition} is open. Choose a new player below to unlock the next spin.`
                : `${playerName} is already in ${position}. Choose a new player below to unlock the next spin.`;
        return;
    }

    const hero = document.querySelector(".hero");
    hero.appendChild(document.getElementById("homeLineup"));
    document.getElementById("playerSection")?.remove();
    hero.hidden = false;
    const full = positions.every(pos => selectedPlayers[pos]);
    spinButton.disabled = full;
    spinButton.textContent = full ? "STARTING FIVE COMPLETE" : "SPIN AGAIN";
    document.getElementById("lineupInstruction").textContent = full
        ? "Your starting five is locked in."
        : "Spin again for a roster, or click a filled eligible slot to move that player and open their old position.";
    document.querySelector(".hero").scrollIntoView({ behavior: "smooth", block: "start" });
}


// ----------------------------------------
// ----------------------------------------
// RENDER LINEUP
// ----------------------------------------

function renderLineup() {
    const slotsContainer = document.getElementById("lineupSlots");

    if (!slotsContainer) return;

    const eligible = activePlayer
        ? careerPositionEligibility[String(activePlayer.personId)]?.positions || []
        : [];

    slotsContainer.innerHTML = positions.map(position => {
        const player = selectedPlayers[position];
        const canAssignToSlot = Boolean(
            activePlayer &&
            eligible.includes(position) &&
            (!player || String(player.personId) === String(activePlayer.personId))
        );

        if (!player || canAssignToSlot) {
            return `
                <${canAssignToSlot ? "button" : "div"}
                    class="lineup-slot ${player ? "filled-slot" : "empty-slot"} ${canAssignToSlot ? "position-target" : ""}"
                    ${canAssignToSlot ? `data-assign-position="${position}"` : ""}
                    ${canAssignToSlot ? `aria-label="Move ${escapeHTML(activePlayer.firstName)} ${escapeHTML(activePlayer.lastName)} to ${position}"` : ""}
                >
                    <span class="slot-position">${position}</span>
                    ${player ? `
                        <span class="slot-player-name">${escapeHTML(player.firstName)}<br>${escapeHTML(player.lastName)}</span>
                        <span class="slot-player-positions">${careerPositionEligibility[String(player.personId)]?.positions?.join(" · ") || ""}</span>
                    ` : `
                        <span class="slot-plus">${canAssignToSlot ? "✓" : "+"}</span>
                        <span class="slot-empty-text">${canAssignToSlot ? "ADD PLAYER" : "EMPTY SLOT"}</span>
                    `}
                </${canAssignToSlot ? "button" : "div"}>
            `;
        }

        const playerPositions = careerPositionEligibility[String(player.personId)]?.positions || [];

        const canReuse = playerPositions.some(eligiblePosition => eligiblePosition !== position);

        return `
            <${canReuse ? "button" : "div"}
                class="lineup-slot filled-slot ${canReuse ? "reusable-slot" : ""}"
                ${canReuse ? `data-reuse-player="${position}" aria-label="Use ${escapeHTML(player.firstName)} ${escapeHTML(player.lastName)} in another eligible position"` : ""}
            >
                <span class="slot-position">${position}</span>

                <span class="slot-player-name">
                    ${escapeHTML(player.firstName)}<br>
                    ${escapeHTML(player.lastName)}
                </span>
                <span class="slot-player-positions">${playerPositions.join(" · ")}</span>
            </${canReuse ? "button" : "div"}>
        `;
    }).join("");

    const filled = positions.filter(
        position => selectedPlayers[position] !== null
    ).length;

    document.getElementById("lineupCount").textContent =
        `${filled} / 5 FILLED`;

    renderLineupProjection(filled);

    slotsContainer.querySelectorAll("[data-assign-position]")
        .forEach(button => button.addEventListener("click", () => {
            assignPlayer(button.dataset.assignPosition);
        }));

    slotsContainer.querySelectorAll("[data-reuse-player]")
        .forEach(button => button.addEventListener("click", () => {
            activePlayer = selectedPlayers[button.dataset.reusePlayer];
            renderLineup();
            displaySelection(selectedGroup);
        }));
}


// ----------------------------------------
// PROJECTED TEAM WINS
// ----------------------------------------

const winFeatureInputs = {
    extensionPlayerWinsTotal: { label: "EXT WINS", read: getExtensionPlayerWins },
    fieldGoalsPercentage: { label: "FG%", read: p => p.averages?.fieldGoalsPercentage == null ? null : p.averages.fieldGoalsPercentage / 100 },
    threePointersPercentage: { label: "3P%", read: p => p.averages?.threePointersPercentage == null ? null : p.averages.threePointersPercentage / 100 },
    freeThrowsPercentage: { label: "FT%", read: p => p.averages?.freeThrowsPercentage == null ? null : p.averages.freeThrowsPercentage / 100 },
    estimatedDefensiveRating: { label: "DEF RTG", read: p => getAdvancedStats(p).defRtg },
    estimatedOffensiveRating: { label: "OFF RTG", read: p => getAdvancedStats(p).offRtg },
    usagePercentage: { label: "USG%", read: p => getAdvancedStats(p).usagePct },
    trueShootingPercentage: { label: "TS%", read: p => getAdvancedStats(p).trueShootingPct },
    defensiveReboundPercentage: { label: "DREB%", read: p => getAdvancedStats(p).defReboundPct },
    assistPercentage: { label: "AST%", read: p => getAdvancedStats(p).assistPct },
    playerImpactEstimate: { label: "PIE", read: p => getAdvancedStats(p).pie }
};

const summedWinFeatures = new Set([
    "extensionPlayerWinsTotal",
    "fieldGoalsPercentage", "threePointersPercentage", "freeThrowsPercentage",
    "usagePercentage", "trueShootingPercentage", "defensiveReboundPercentage",
    "assistPercentage", "playerImpactEstimate"
]);

function getExtensionPlayerWins(player) {
    const formula = winModel?.extension_formula;
    const stats = player.averages;
    if (!formula || !stats) return null;

    const score = formula.score.points * Number(stats.points || 0) +
        formula.score.reboundsTotal * Number(stats.reboundsTotal || 0) +
        formula.score.assists * Number(stats.assists || 0) +
        formula.score.steals * Number(stats.steals || 0) +
        formula.score.blocks * Number(stats.blocks || 0) +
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
    const roster = positions.map(position => {
        const player = selectedPlayers[position];
        return `${position}: ${player.firstName} ${player.lastName}`;
    }).join("\n");
    return `My 82-0 starting five${selectedGroup ? ` — ${selectedGroup.teamName}, ${selectedGroup.decade}s` : ""}\nProjected record: ${wins}–${82 - wins}\n\n${roster}`;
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

function renderLineupProjection(filled) {
    const projection = document.getElementById("lineupProjection");
    if (!projection) return;
    projection.hidden = filled !== positions.length;
    if (projection.hidden) return;

    const wins = calculateLineupWins();
    if (wins == null) {
        projection.innerHTML = "<strong>WIN ESTIMATE UNAVAILABLE</strong>";
        return;
    }

    const losses = 82 - wins;
    const holdoutMae = Number(winModel.holdout_mae_wins);
    const coefficients = Object.entries(winModel.features).map(([feature, item]) => {
        const input = winFeatureInputs[feature];
        const coefficient = Number(item.coefficient_standardized || 0);
        const sign = coefficient > 0 ? "+" : "";
        return `<li><span>${escapeHTML(input?.label || feature)}</span><strong>${sign}${coefficient.toFixed(2)}</strong></li>`;
    }).join("");

    projection.innerHTML = `
        <div class="projection-result">
            <span class="projection-label">PROJECTED 82-GAME RECORD</span>
            <strong>${wins}–${losses}</strong>
        </div>
        <p class="projection-caption">Data-trained estimate for this five. Actual results depend on minutes, bench depth, health, and how players fit together.</p>
        <details class="projection-details">
            <summary>How the estimate and stat weights work</summary>
            <p>The base score sums the five individual player-win estimates from your Draft Advisor. The model calibrates that total to real team seasons and adds advanced-stat adjustments. Percentage and contribution stats are summed across the five; offensive and defensive ratings are averaged. Missing advanced stats are treated as neutral.</p>
            <p class="projection-validation">Draft Advisor base: score = 0.32521·PPG + 0.72390·RPG + 0.58465·APG + 0.53248·SPG + 0.87274·BPG + 5.30583; player wins = clamp(0.81916·score − 8.58778, 0, 82).</p>
            <p>Each listed weight is the change in projected team wins for a one-standard-deviation increase in that feature, with the other features held constant.</p>
            <ul class="projection-weights">${coefficients}</ul>
            <p class="projection-validation">Trained on ${Number(winModel.training_team_seasons).toLocaleString()} team-seasons from ${winModel.training_seasons?.[0]}–${winModel.training_seasons?.[1]}; held out ${Number(winModel.holdout_team_seasons).toLocaleString()} team-seasons from ${winModel.holdout_seasons?.[0]}–${winModel.holdout_seasons?.[1]}. Holdout mean absolute error: ${Number.isFinite(holdoutMae) ? holdoutMae.toFixed(1) : "—"} wins.</p>
            <p class="projection-validation">Weights are fitted together, so a negative coefficient describes the independent association after overlapping stats are accounted for; it does not mean the stat is bad by itself.</p>
            <p class="projection-validation">Perfect seasons are harder to reach: predictions above 80 wins are gently discounted, so the raw estimate must reach about 84 wins before rounding to 82–0.</p>
        </details>
        <div class="share-actions">
            <button type="button" class="share-button" id="shareLineupButton">SHARE TEAM</button>
            <button type="button" class="share-button whatsapp-share-button" id="whatsappShareButton">SHARE TO WHATSAPP</button>
        </div>
        <p class="share-status" id="shareStatus" aria-live="polite"></p>
        <button type="button" class="play-again-button" id="playAgainButton">PLAY AGAIN</button>
    `;
    document.getElementById("shareLineupButton")
        .addEventListener("click", shareLineup);
    document.getElementById("whatsappShareButton")
        .addEventListener("click", shareOnWhatsApp);
    document.getElementById("playAgainButton")
        .addEventListener("click", startNewRun);
}

function startNewRun() {
    selectedPlayers = Object.fromEntries(positions.map(position => [position, null]));
    activePlayer = null;
    awaitingPlayerPick = false;
    selectedGroup = null;
    rerollsLeft = { team: 1, decade: 1 };

    const hero = document.querySelector(".hero");
    hero.appendChild(document.getElementById("homeLineup"));
    document.getElementById("playerSection")?.remove();
    hero.hidden = false;

    teamNameElement.textContent = "???";
    teamDecadeElement.textContent = "SPIN TO REVEAL";
    spinResult.classList.remove("revealed");
    spinButton.disabled = teamGroups.length === 0;
    spinButton.textContent = teamGroups.length === 0 ? "LOADING DATABASE..." : "SPIN THE WHEEL";
    document.getElementById("lineupInstruction").textContent = "Spin to choose your first player.";
    renderLineup();
    hero.scrollIntoView({ behavior: "smooth", block: "start" });
}


// ----------------------------------------
// SORT AND DISPLAY PLAYERS
// ----------------------------------------

function renderPlayerRows() {
    const search = document.getElementById("playerSearch")
        .value.toLowerCase().trim();

    const tbody = document.getElementById("playerTableBody");

    let players = [...selectedGroup.players];

    players = players.filter(player => {
        const name =
            `${player.firstName} ${player.lastName}`.toLowerCase();

        return name.includes(search);
    });

    function getSortValue(player) {
        if (sortColumn === "name") {
            return `${player.firstName} ${player.lastName}`.toLowerCase();
        }

        if (sortColumn === "teamTenure") {
            return player.teamTenure || null;
        }

        if (sortColumn === "gamesPlayed") {
            return player.gamesPlayed;
        }

        const advancedFields = [
            "defRtg",
            "offRtg",
            "usagePct",
            "trueShootingPct",
            "defReboundPct",
            "assistPct",
            "pie"
        ];

        if (advancedFields.includes(sortColumn)) {
            return getAdvancedStats(player, selectedGroup)[sortColumn] ?? null;
        }

        return player.averages[sortColumn] ?? null;
    }

    players.sort((a, b) => {
        const valueA = getSortValue(a);
        const valueB = getSortValue(b);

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

    const format = value =>
        value == null ? "—" : Number(value).toFixed(1);

    const formatPercentage = value =>
        value == null
            ? "—"
            : `${(Number(value) * 100).toFixed(1)}%`;

    tbody.innerHTML = players.map(player => {
        const stats = player.averages;
        const advanced = getAdvancedStats(player, selectedGroup);

        const isSelected = positions.some(position =>
            selectedPlayers[position] &&
            String(selectedPlayers[position].personId) === String(player.personId)
        );
        const eligiblePositions = careerPositionEligibility[String(player.personId)]?.positions || [];
        const isActive = activePlayer && String(activePlayer.personId) === String(player.personId);

        return `
            <tr class="${isSelected ? "selected-player-row" : ""} ${isActive ? "active-player-row" : ""}">
                <td
                    class="player-name ${isSelected ? "lineup-player" : ""} ${isActive ? "active-player" : ""}"
                    data-player-id="${escapeHTML(player.personId)}"
                    title="Click to choose an open eligible position"
                >
                    ${escapeHTML(player.firstName)}
                    ${escapeHTML(player.lastName)}
                    ${isSelected ? '<span class="selected-mark"> ✓</span>' : ""}
                    <br><span class="player-position-list">${eligiblePositions.length ? eligiblePositions.join(" · ") : "NO VERIFIED POSITIONS"}</span>
                </td>

                <td class="tenure-cell" data-label="Seasons">
                    ${escapeHTML(player.teamTenure || "—")}
                </td>

                <td data-label="GP">${format(player.gamesPlayed)}</td>
                <td data-label="PPG">${format(stats.points)}</td>
                <td data-label="RPG">${format(stats.reboundsTotal)}</td>
                <td data-label="APG">${format(stats.assists)}</td>
                <td data-label="SPG">${format(stats.steals)}</td>
                <td data-label="BPG">${format(stats.blocks)}</td>

                <td data-label="FG%">${format(stats.fieldGoalsPercentage)}</td>
                <td data-label="3P%">${format(stats.threePointersPercentage)}</td>
                <td data-label="FT%">${format(stats.freeThrowsPercentage)}</td>

                <td data-label="DEF RTG">${format(advanced.defRtg)}</td>
                <td data-label="OFF RTG">${format(advanced.offRtg)}</td>
                <td data-label="USG%">${formatPercentage(advanced.usagePct)}</td>
                <td data-label="TS%">${formatPercentage(advanced.trueShootingPct)}</td>
                <td data-label="DREB%">${formatPercentage(advanced.defReboundPct)}</td>
                <td data-label="AST%">${formatPercentage(advanced.assistPct)}</td>
                <td data-label="PIE">${formatPercentage(advanced.pie)}</td>
            </tr>
        `;
    }).join("");

    document.getElementById("playerResultCount").textContent =
        `SHOWING ${players.length} / ${selectedGroup.players.length}`;

    document.querySelectorAll(".player-table th[data-sort]")
        .forEach(header => {
            const active = header.dataset.sort === sortColumn;

            header.classList.toggle("active-sort", active);
            header.textContent = header.textContent.replace(/ [↑↓]$/, "");

            if (active) {
                header.textContent +=
                    sortDirection === "desc" ? " ↓" : " ↑";
            }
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

spinButton.disabled = true;
spinButton.textContent = "LOADING DATABASE...";

loadDatabase();
