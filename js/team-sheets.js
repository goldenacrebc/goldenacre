function addTextElement(parent, tagName, className, text) {
    const element = document.createElement(tagName);
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
}

function getOpponentClubName(opponent) {
    return String(opponent || "Opponent")
        .trim()
        .replace(/^(?:vs?|versus)\.?\s+/i, "")
        .replace(/\s+(?:bowling\s+club|b\.?\s*c\.?)$/i, "")
        .trim() || "Opponent";
}

function createOpponentBadge(opponent) {
    const clubName = getOpponentClubName(opponent);
    const slug = clubName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const extensions = ["png", "jpg", "jpeg", "webp"];
    const badge = document.createElement("img");
    let extensionIndex = 0;

    badge.className = "team-opponent-badge";
    badge.alt = `${clubName} badge`;
    badge.addEventListener("error", () => {
        extensionIndex += 1;
        if (extensionIndex < extensions.length) {
            badge.src = `bowling_badges/${slug}.${extensions[extensionIndex]}`;
            return;
        }

        const initials = clubName
            .split(/\s+/)
            .map(word => word[0])
            .filter(Boolean)
            .join("")
            .substring(0, 3)
            .toUpperCase();
        const placeholder = document.createElement("span");
        placeholder.className = "team-opponent-badge team-opponent-badge-placeholder";
        placeholder.textContent = initials || "BC";
        placeholder.setAttribute("role", "img");
        placeholder.setAttribute("aria-label", `${clubName} badge unavailable`);
        badge.replaceWith(placeholder);
    });
    badge.src = `bowling_badges/${slug}.${extensions[extensionIndex]}`;
    return badge;
}

function getClubDateKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(date);
    const dateParts = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

function isValidMatchDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function formatMatchDate(value) {
    if (!isValidMatchDate(value)) return "Match date not set";
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC"
    }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function createTeamSheetRecord(team, isArchived = false) {
    const record = document.createElement("article");
    record.className = `team-sheet-record${isArchived ? " archived" : ""}`;

    const fixture = document.createElement("div");
    fixture.className = "team-fixture";
    fixture.append(createOpponentBadge(team.opponent));

    const opponentDetails = document.createElement("div");
    opponentDetails.className = "team-opponent-details";
    addTextElement(opponentDetails, "span", "team-opponent-name", team.opponent || "Opponent");

    const matchDate = addTextElement(opponentDetails, "time", "team-match-date", formatMatchDate(team.date));
    if (isValidMatchDate(team.date)) matchDate.dateTime = team.date;
    fixture.append(opponentDetails);

    const venue = document.createElement("span");
    venue.className = `team-venue ${team.venue}`;
    venue.textContent = team.venue === "home" ? "Home" : "Away";
    fixture.append(venue);
    record.append(fixture);

    const rinks = document.createElement("div");
    rinks.className = "draws-row tier-1 team-rinks";

    const positions = [
        ["Lead", "lead"],
        ["Second", "second"],
        ["Third", "third"],
        ["Skip", "skip"]
    ];

    (Array.isArray(team.rinks) ? team.rinks : []).forEach((players, index) => {
        const card = document.createElement("div");
        card.className = "draw-card";

        const header = document.createElement("div");
        header.className = "draw-card-header";
        addTextElement(header, "h3", "", `Rink ${index + 1}`);
        card.append(header);

        const list = document.createElement("ul");
        list.className = "rink-list";

        positions.forEach(([label, key]) => {
            const row = document.createElement("li");
            row.className = "rink-row";
            addTextElement(row, "span", "rink-position", label);
            addTextElement(row, "span", "rink-player", players[key] || "");
            list.append(row);
        });

        card.append(list);
        rinks.append(card);
    });

    record.append(rinks);
    return record;
}

function renderTeamSheet(root, teamId, teamSheetsData) {
    root.replaceChildren();

    const currentSheet = teamSheetsData?.[teamId];
    const archive = Array.isArray(teamSheetsData?.archive) ? teamSheetsData.archive : [];
    const archivedSheets = archive.filter(sheet => sheet?.team === teamId);
    const isCurrentSheetPast = currentSheet && isValidMatchDate(currentSheet.date) &&
        currentSheet.date < getClubDateKey();
    const pastSheets = archivedSheets.slice();
    if (isCurrentSheetPast) pastSheets.push(currentSheet);
    pastSheets.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    const currentHeading = document.createElement("h3");
    currentHeading.className = "team-sheet-section-heading";
    currentHeading.textContent = "Upcoming Team Sheet";
    root.append(currentHeading);

    if (currentSheet && !isCurrentSheetPast) {
        root.append(createTeamSheetRecord(currentSheet));
    } else {
        addTextElement(root, "p", "team-sheet-no-upcoming", "No upcoming team sheet published.");
    }

    if (pastSheets.length) {
        const archiveSection = document.createElement("details");
        archiveSection.className = "team-sheet-archive";
        addTextElement(archiveSection, "summary", "", `Past Team Sheets (${pastSheets.length})`);

        const archiveList = document.createElement("div");
        archiveList.className = "team-sheet-archive-list";
        pastSheets.forEach(sheet => archiveList.append(createTeamSheetRecord(sheet, true)));
        archiveSection.append(archiveList);
        root.append(archiveSection);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    try {
        const response = await fetch('team-sheets.json');
        if (!response.ok) throw new Error("Could not load team-sheets.json");
        const teamSheetsData = await response.json();

        const roots = [
            ["firsts-team-sheet", "firsts"],
            ["seconds-team-sheet", "seconds"]
        ];

        roots.forEach(([rootId, teamId]) => {
            const root = document.getElementById(rootId);
            if (!root) return;

            renderTeamSheet(root, teamId, teamSheetsData);
        });
    } catch (err) {
        console.error("Error loading team sheets:", err);
    }
});
