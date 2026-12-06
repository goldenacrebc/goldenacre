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

function renderTeamSheet(root, team) {
    root.innerHTML = ""; // Clear existing content

    const fixture = document.createElement("p");
    fixture.className = "team-fixture";
    fixture.append(createOpponentBadge(team.opponent));
    addTextElement(fixture, "span", "team-opponent-name", team.opponent || "Opponent");

    const venue = document.createElement("span");
    venue.className = `team-venue ${team.venue}`;
    venue.textContent = team.venue === "home" ? "Home" : "Away";
    fixture.append(venue);
    root.append(fixture);

    const rinks = document.createElement("div");
    rinks.className = "draws-row tier-1 team-rinks";

    const positions = [
        ["Lead", "lead"],
        ["Second", "second"],
        ["Third", "third"],
        ["Skip", "skip"]
    ];

    team.rinks.forEach((players, index) => {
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

    root.append(rinks);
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

            const team = teamSheetsData?.[teamId];
            if (!team) {
                console.error(`Missing team sheet data for "${teamId}".`);
                return;
            }

            renderTeamSheet(root, team);
        });
    } catch (err) {
        console.error("Error loading team sheets:", err);
    }
});
