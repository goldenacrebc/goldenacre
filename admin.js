(function() {
    const supabaseUrl = 'https://xprnfaadcqlxeamoywjs.supabase.co';
    const supabaseKey = 'sb_publishable_FLKn6BtisIoFBvS7lFjVFg_fRuprjea';
    const supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);
    window.adminSupabaseClient = supabaseClient;
    let editingTeamSheetKey = null;

    async function findOpponentBadgeUrl(opponent) {
        const clubName = String(opponent || '')
            .trim()
            .replace(/^(?:vs?|versus)\.?\s+/i, '')
            .replace(/\s+(?:bowling\s+club|b\.?\s*c\.?)$/i, '')
            .trim();
        const slug = clubName.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!slug) return null;

        for (const extension of ['png', 'jpg', 'jpeg', 'webp']) {
            const badgeUrl = new URL(`bowling_badges/${slug}.${extension}`, window.location.href);
            const response = await fetch(badgeUrl.href, { method: 'HEAD' });
            if (response.ok) return badgeUrl.href;
        }

        return null;
    }

    function setTeamSheetEditMode(teamKey) {
        editingTeamSheetKey = teamKey;
        const publishButton = document.querySelector('#form-teams [data-type="teams"]');
        const cancelButton = document.getElementById('cancel-team-sheet-edit');
        const isEditing = Boolean(teamKey);
        if (publishButton) publishButton.textContent = teamKey ? "Save Team Sheet Changes" : "Publish Team Sheet Live";
        if (cancelButton) cancelButton.hidden = !isEditing;
        if (teamTarget) teamTarget.disabled = isEditing;
        teamSheetEditButtons.forEach(button => {
            button.disabled = isEditing;
        });
    }

    function hasClubMatchDatePassed(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
        const [year, month, day] = value.split('-').map(Number);
        const matchDate = new Date(Date.UTC(year, month - 1, day));
        if (matchDate.getUTCFullYear() !== year ||
            matchDate.getUTCMonth() !== month - 1 ||
            matchDate.getUTCDate() !== day) return false;

        const parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/London',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(new Date());
        const clubDateParts = Object.fromEntries(parts.map(part => [part.type, part.value]));
        const clubDate = `${clubDateParts.year}-${clubDateParts.month}-${clubDateParts.day}`;
        return value < clubDate;
    }

    const teamTarget = document.getElementById('team-target');
    const teamSheetEditStatus = document.getElementById('team-sheet-edit-status');
    const teamSheetEditButtons = document.querySelectorAll('[data-team-sheet-edit]');
    const cancelTeamSheetButton = document.getElementById('cancel-team-sheet-edit');

    teamSheetEditButtons.forEach(button => {
        button.addEventListener('click', async () => {
            const teamKey = button.dataset.teamSheetEdit;
            teamTarget.value = teamKey;
            teamSheetEditButtons.forEach(editButton => {
                editButton.disabled = true;
            });
            teamSheetEditStatus.style.backgroundColor = '#e0f2fe';
            teamSheetEditStatus.style.color = '#0369a1';
            teamSheetEditStatus.innerText = `Loading the published ${teamKey === 'firsts' ? '1st XVI' : '2nd XVI'} sheet...`;

            try {
                const response = await fetch(`team-sheets.json?edit=${Date.now()}`, { cache: 'no-store' });
                if (!response.ok) throw new Error(`Could not load team sheets (${response.status}).`);

                const teamSheets = await response.json();
                const sheet = teamSheets?.[teamKey];
                if (!sheet) {
                    throw new Error(`No published ${teamKey === 'firsts' ? '1st XVI' : '2nd XVI'} sheet was found.`);
                }

                if (hasClubMatchDatePassed(sheet.date)) {
                    setTeamSheetEditMode(null);
                    teamSheetEditStatus.style.backgroundColor = '#fef3c7';
                    teamSheetEditStatus.style.color = '#92400e';
                    teamSheetEditStatus.innerText = `The ${teamKey === 'firsts' ? '1st XVI' : '2nd XVI'} match date (${sheet.date}) has passed. Its sheet is in Past Team Sheets and cannot be edited here.`;
                    return;
                }

                document.getElementById('team-opponent').value = sheet.opponent || '';
                document.getElementById('team-match-date').value = sheet.date || '';
                document.getElementById('team-venue').value = sheet.venue || 'home';

                document.querySelectorAll('.rink-input').forEach(input => {
                    const rink = sheet.rinks?.[Number(input.dataset.rink)];
                    input.value = rink?.[input.dataset.pos] || '';
                });

                setTeamSheetEditMode(teamKey);
                const teamName = teamKey === 'firsts' ? '1st XVI' : '2nd XVI';
                teamSheetEditStatus.innerText = `Loaded ${teamName}: ${sheet.opponent || 'opponent not set'}; match date ${sheet.date || 'not set'}. Edit the fields below, then choose "Save Team Sheet Changes".`;
            } catch (error) {
                setTeamSheetEditMode(null);
                teamSheetEditStatus.style.backgroundColor = '#fee2e2';
                teamSheetEditStatus.style.color = '#dc2626';
                teamSheetEditStatus.innerText = `Error: ${error.message}`;
            }
        });
    });

    if (cancelTeamSheetButton) {
        cancelTeamSheetButton.addEventListener('click', () => {
            document.getElementById('form-teams').reset();
            setTeamSheetEditMode(null);
            teamSheetEditStatus.innerText = "Editing cancelled. The form is clear and ready for a new sheet.";
        });
    }

    async function checkAdminAuth() {
        const { data: { user }, error } = await supabaseClient.auth.getUser();
        if (error || !user || user.email !== 'admin@goldenacre.local') {
            await supabaseClient.auth.signOut();
            window.location.replace('admin_login.html');
        }
    }
    checkAdminAuth();

    window.switchTab = function(tabId) {
        document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
        document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
        
        document.getElementById(tabId).classList.add('active');
        event.currentTarget.classList.add('active');
    };

    const adminModalBackdrop = document.getElementById('admin-modal-backdrop');
    let activeAdminCard = null;
    let adminModalTrigger = null;

    function closeAdminModal() {
        if (!activeAdminCard) return;

        activeAdminCard.classList.remove('open');
        activeAdminCard.removeAttribute('aria-modal');
        document.body.classList.remove('admin-modal-open');
        adminModalBackdrop.hidden = true;
        activeAdminCard = null;

        if (adminModalTrigger?.isConnected) adminModalTrigger.focus();
        adminModalTrigger = null;
    }

    document.querySelectorAll('#modules-tab .admin-card-custom').forEach(card => {
        const heading = card.querySelector('h3');
        if (!heading) return;

        const headingId = `${card.id}-title`;
        heading.id = headingId;
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-labelledby', headingId);

        const closeButton = document.createElement('button');
        closeButton.type = 'button';
        closeButton.className = 'admin-modal-close';
        closeButton.textContent = 'Close';
        closeButton.setAttribute('aria-label', `Close ${heading.textContent.trim()}`);
        closeButton.addEventListener('click', closeAdminModal);
        card.insertBefore(closeButton, heading);
    });

    adminModalBackdrop.addEventListener('click', closeAdminModal);
    document.addEventListener('keydown', event => {
        if (!activeAdminCard) return;

        if (event.key === 'Escape') {
            closeAdminModal();
            return;
        }

        if (event.key === 'Tab') {
            const focusableElements = activeAdminCard.querySelectorAll(
                'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            );
            const firstElement = focusableElements[0];
            const lastElement = focusableElements[focusableElements.length - 1];

            if (!firstElement) {
                event.preventDefault();
            } else if (event.shiftKey && document.activeElement === firstElement) {
                event.preventDefault();
                lastElement.focus();
            } else if (!event.shiftKey && document.activeElement === lastElement) {
                event.preventDefault();
                firstElement.focus();
            }
        }
    });

    window.toggleCard = function(cardId) {
        const card = document.getElementById(cardId);
        const isOpen = activeAdminCard === card;
        
        document.querySelectorAll('#modules-tab .admin-card-custom').forEach(c => c.classList.remove('open'));
        activeAdminCard?.removeAttribute('aria-modal');
        activeAdminCard = null;
        document.body.classList.remove('admin-modal-open');
        adminModalBackdrop.hidden = true;
        
        if (!isOpen) {
            card.classList.add('open');
            card.setAttribute('aria-modal', 'true');
            activeAdminCard = card;
            adminModalTrigger = document.activeElement;
            document.body.classList.add('admin-modal-open');
            adminModalBackdrop.hidden = false;
            card.querySelector('.admin-modal-close').focus();
        } else {
            if (adminModalTrigger?.isConnected) adminModalTrigger.focus();
            adminModalTrigger = null;
        }

        if (isOpen) return;

        if (cardId === 'archive-news-card') {
            window.loadArchiveList();
        } else if (cardId === 'calendar-manager-card') {
            switchCalSubTab('add');
        } else if (cardId === 'broadcast-card') {
            loadBroadcastManageList();
        } else if (cardId === 'sponsors-card') {
            setupImagePreview('sponsor-image', 'sponsor-upload-text', 'sponsor-preview-box', 'sponsor-preview-img');
            loadSponsorManageList();
        } else if (cardId === 'gallery-manager-card') {
            setupImagePreview('gallery-image', 'gallery-upload-text', 'gallery-preview-box', 'gallery-preview-img');
        }
    };

    // Calendar Sub-Tab Switcher
    window.switchCalSubTab = function(subTab) {
        if (subTab === 'add') {
            document.getElementById('cal-section-add').style.display = 'block';
            document.getElementById('cal-section-manage').style.display = 'none';
            document.getElementById('cal-subtab-add').classList.add('active');
            document.getElementById('cal-subtab-manage').classList.remove('active');
        } else {
            document.getElementById('cal-section-add').style.display = 'none';
            document.getElementById('cal-section-manage').style.display = 'block';
            document.getElementById('cal-subtab-manage').classList.add('active');
            document.getElementById('cal-subtab-add').classList.remove('active');
            loadCalendarManageList();
        }
    };

    function setupImagePreview(inputId, textId, boxId, imgId) {
        const input = document.getElementById(inputId);
        const text = document.getElementById(textId);
        const box = document.getElementById(boxId);
        const img = document.getElementById(imgId);

        if (!input) return;

        input.addEventListener('change', () => {
            const file = input.files[0];
            if (file) {
                text.innerText = `Selected: ${file.name}`;
                const reader = new FileReader();
                reader.onload = (e) => {
                    img.src = e.target.result;
                    box.style.display = 'block';
                };
                reader.readAsDataURL(file);
            } else {
                text.innerText = "Click or drag an image file here to attach";
                box.style.display = 'none';
            }
        });
    }

    setupImagePreview('internal-image', 'internal-upload-text', 'internal-preview-box', 'internal-preview-img');
    setupImagePreview('external-image', 'external-upload-text', 'external-preview-box', 'external-preview-img');
    setupImagePreview('club-image', 'club-upload-text', 'club-preview-box', 'club-preview-img');

    function fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    function decodeBase64Utf8(base64Str) {
        const binString = atob(base64Str.replace(/\s/g, ''));
        const bytes = Uint8Array.from(binString, (m) => m.codePointAt(0));
        return new TextDecoder().decode(bytes);
    }

    function encodeUtf8Base64(str) {
        const bytes = new TextEncoder().encode(str);
        const binString = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join("");
        return btoa(binString);
    }

    let cachedEventsList = [];
    let cachedFixturesList = [];

    window.toggleCalTeamField = function() {
        const typeSelect = document.getElementById('cal-entry-type');
        const teamGroup = document.getElementById('cal-team-group');
        if (typeSelect && teamGroup) {
            teamGroup.style.display = typeSelect.value === 'fixtures' ? 'block' : 'none';
        }
    };

    async function loadCalendarManageList() {
        const container = document.getElementById('cal-manage-list-container');
        if (!container) return;
        container.innerHTML = `<p style="color: var(--text-muted); text-align: center; margin: 20px 0;">Fetching events and fixtures...</p>`;

        try {
            const { data: tokenData, error: tokenError } = await supabaseClient
                .from('settings').select('value').eq('key', 'github_token').single();
            if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

            const githubToken = tokenData.value;
            const owner = "goldenacrebc";
            const repo = "goldenacre";

            const [resEvents, resFixtures] = await Promise.all([
                fetch(`https://api.github.com/repos/${owner}/${repo}/contents/events.json`, { headers: { "Authorization": `token ${githubToken}` } }),
                fetch(`https://api.github.com/repos/${owner}/${repo}/contents/fixtures.json`, { headers: { "Authorization": `token ${githubToken}` } })
            ]);

            cachedEventsList = resEvents.ok ? JSON.parse(decodeBase64Utf8((await resEvents.json()).content)) : [];
            cachedFixturesList = resFixtures.ok ? JSON.parse(decodeBase64Utf8((await resFixtures.json()).content)) : [];

            if ((!cachedEventsList || cachedEventsList.length === 0) && (!cachedFixturesList || cachedFixturesList.length === 0)) {
                container.innerHTML = `<p style="color: var(--text-muted); text-align: center; margin: 20px 0;">No calendar items found.</p>`;
                return;
            }

            let html = '<h5 style="margin: 0 0 8px 0; color: var(--brand-green);">🏆 Match Fixtures (fixtures.json)</h5>';
            if (cachedFixturesList.length === 0) {
                html += `<p style="font-size:0.8rem; color:var(--text-muted); margin-bottom: 12px;">No fixtures currently listed.</p>`;
            } else {
                cachedFixturesList.forEach((fix, index) => {
                    html += `
                        <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px; border-bottom: 1px solid var(--border-color); background: #fff; margin-bottom: 6px; border-radius: 6px;">
                            <div>
                                <span style="font-size: 0.72rem; background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 4px; font-weight: bold; text-transform: uppercase;">${fix.team || 'Fixture'}</span>
                                <strong>${fix.date}</strong> - ${fix.title} <span style="font-size: 0.75rem; color: var(--text-muted);">(${fix.time || '6:30 pm'})</span>
                                <div style="font-size: 0.8rem; color: var(--text-muted);">${fix.location || 'Goldenacre'} · ${fix.notify === false ? '🔕 Reminders off' : fix.notify === '4hr' ? '🔔 4-hour reminder only' : '🔔 4 & 2-hour reminders'}</div>
                            </div>
                            <div style="display: flex; gap: 8px; align-items: center;">
                                <button type="button" onclick="startCalendarEdit(${index}, 'fixtures')" style="background-color: var(--brand-green); color: white; border: none; padding: 4px 10px; border-radius: 4px; font-size: 0.8rem; cursor: pointer;">Edit</button>
                                <label style="cursor: pointer; font-size: 0.8rem; font-weight: 600; color: #dc2626; display: flex; align-items: center; gap: 4px;">
                                    <input type="checkbox" class="cal-delete-checkbox" data-source="fixtures" data-index="${index}"> Delete
                                </label>
                            </div>
                        </div>
                    `;
                });
            }

            html += '<h5 style="margin: 16px 0 8px 0; color: var(--brand-green);">🎉 Social Events & Activities (events.json)</h5>';
            if (cachedEventsList.length === 0) {
                html += `<p style="font-size:0.8rem; color:var(--text-muted);">No social events currently listed.</p>`;
            } else {
                cachedEventsList.forEach((ev, index) => {
                    html += `
                        <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px; border-bottom: 1px solid var(--border-color); background: #fff; margin-bottom: 6px; border-radius: 6px;">
                            <div>
                                <span style="font-size: 0.72rem; background: #fef3c7; color: #92400e; padding: 2px 6px; border-radius: 4px; font-weight: bold; text-transform: uppercase;">${ev.type || 'Social'}</span>
                                <strong>${ev.date}</strong> - ${ev.title} <span style="font-size: 0.75rem; color: var(--text-muted);">(${ev.time || 'All Day'})</span>
                                <div style="font-size: 0.8rem; color: var(--text-muted);">${ev.location || 'Goldenacre'} · ${ev.notify === false ? '🔕 Reminders off' : ev.notify === '4hr' ? '🔔 4-hour reminder only' : '🔔 4 & 2-hour reminders'}</div>
                            </div>
                            <div style="display: flex; gap: 8px; align-items: center;">
                                <button type="button" onclick="startCalendarEdit(${index}, 'events')" style="background-color: var(--brand-green); color: white; border: none; padding: 4px 10px; border-radius: 4px; font-size: 0.8rem; cursor: pointer;">Edit</button>
                                <label style="cursor: pointer; font-size: 0.8rem; font-weight: 600; color: #dc2626; display: flex; align-items: center; gap: 4px;">
                                    <input type="checkbox" class="cal-delete-checkbox" data-source="events" data-index="${index}"> Delete
                                </label>
                            </div>
                        </div>
                    `;
                });
            }

            container.innerHTML = html;

        } catch (err) {
            container.innerHTML = `<p style="color: #dc2626; text-align: center; margin: 20px 0;">Error loading entries: ${err.message}</p>`;
        }
    }

    window.startCalendarEdit = function(index, source) {
        const list = source === 'fixtures' ? cachedFixturesList : cachedEventsList;
        const item = list[index];
        if (!item) return;

        document.getElementById('cal-edit-index').value = index;
        document.getElementById('cal-edit-source').value = source;
        document.getElementById('cal-entry-type').value = source;
        document.getElementById('cal-entry-type').disabled = true;

        toggleCalTeamField();

        if (source === 'fixtures') {
            document.getElementById('cal-event-team').value = item.team || '1st 16';
        }

        document.getElementById('cal-event-title').value = item.title || '';
        document.getElementById('cal-event-date').value = item.date || '';
        document.getElementById('cal-event-time').value = item.time || '';
        document.getElementById('cal-event-location').value = item.location || '';
        document.getElementById('cal-event-desc').value = item.description || '';
        document.getElementById('cal-event-notify').value = item.notify === false ? 'none' : item.notify === '4hr' ? '4hr' : 'both';

        document.getElementById('btn-publish-calendar').textContent = "Save Changes Live";
        document.getElementById('btn-cancel-cal-edit').style.display = 'block';

        switchCalSubTab('add');
    };

    window.cancelCalendarEdit = function() {
        document.getElementById('form-calendar-add').reset();
        document.getElementById('cal-edit-index').value = '';
        document.getElementById('cal-edit-source').value = 'events';
        document.getElementById('cal-entry-type').disabled = false;
        toggleCalTeamField();
        document.getElementById('btn-publish-calendar').textContent = "Publish Entry Live";
        document.getElementById('btn-cancel-cal-edit').style.display = 'none';
        document.getElementById('status-calendar-add').textContent = '';
    };

    const formCalAdd = document.getElementById('form-calendar-add');
    if (formCalAdd) {
        formCalAdd.addEventListener('submit', async (e) => {
            e.preventDefault();
            const statusMsg = document.getElementById('status-calendar-add');
            const btn = document.getElementById('btn-publish-calendar');
            const editIndexVal = document.getElementById('cal-edit-index').value;
            const isEditing = editIndexVal !== '';
            const sourceType = document.getElementById('cal-entry-type').value;

            statusMsg.style.backgroundColor = '#e0f2fe';
            statusMsg.style.color = '#0369a1';
            statusMsg.innerText = isEditing ? "Saving changes live..." : "Publishing entry live...";
            btn.disabled = true;

            try {
                const title = document.getElementById('cal-event-title').value.trim();
                const date = document.getElementById('cal-event-date').value;
                const time = document.getElementById('cal-event-time').value.trim();
                const location = document.getElementById('cal-event-location').value.trim();
                const description = document.getElementById('cal-event-desc').value.trim();
                const team = document.getElementById('cal-event-team').value;
                const notifyChoice = document.getElementById('cal-event-notify').value;
                const notify = notifyChoice === 'none' ? false : notifyChoice === '4hr' ? '4hr' : true;

                const { data: tokenData, error: tokenError } = await supabaseClient
                    .from('settings').select('value').eq('key', 'github_token').single();
                if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

                const githubToken = tokenData.value;
                const owner = "goldenacrebc";
                const repo = "goldenacre";
                const branch = "main";
                const targetFile = sourceType === 'fixtures' ? 'fixtures.json' : 'events.json';
                const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${targetFile}`;

                const getRes = await fetch(fileUrl, {
                    headers: { "Authorization": `token ${githubToken}` }
                });
                if (!getRes.ok) throw new Error(`Failed to fetch ${targetFile}`);

                const fileData = await getRes.json();
                let list = JSON.parse(decodeBase64Utf8(fileData.content));

                const updatedObj = {
                    date: date,
                    title: title,
                    time: time,
                    location: location,
                    description: description,
                    notify: notify
                };

                if (sourceType === 'fixtures') {
                    updatedObj.team = team;
                }

                if (isEditing) {
                    const idx = parseInt(editIndexVal);
                    list[idx] = updatedObj;
                } else {
                    list.push(updatedObj);
                }

                list.sort((a, b) => new Date(a.date) - new Date(b.date));

                const commitRes = await fetch(fileUrl, {
                    method: "PUT",
                    headers: {
                        "Authorization": `token ${githubToken}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: isEditing ? `Admin portal: updated ${sourceType} entry ${title}` : `Admin portal: added ${sourceType} entry ${title} on ${date}`,
                        content: encodeUtf8Base64(JSON.stringify(list, null, 2)),
                        sha: fileData.sha,
                        branch: branch
                    })
                });

                if (!commitRes.ok) throw new Error("Failed to commit changes to GitHub.");

                statusMsg.style.backgroundColor = '#dcfce7';
                statusMsg.style.color = '#16a34a';
                statusMsg.innerText = isEditing ? "Successfully updated entry live!" : "Successfully published entry live!";
                
                cancelCalendarEdit();
                btn.disabled = false;

            } catch (err) {
                statusMsg.style.backgroundColor = '#fee2e2';
                statusMsg.style.color = '#dc2626';
                statusMsg.innerText = "Error: " + err.message;
                btn.disabled = false;
            }
        });
    }

    const btnExecCalDel = document.getElementById('btn-execute-cal-delete');
    if (btnExecCalDel) {
        btnExecCalDel.addEventListener('click', async () => {
            const statusMsg = document.getElementById('status-calendar-manage');
            const btn = document.getElementById('btn-execute-cal-delete');

            statusMsg.style.backgroundColor = '#e0f2fe';
            statusMsg.style.color = '#0369a1';
            statusMsg.innerText = "Removing selected entries...";
            btn.disabled = true;

            try {
                const checkedBoxes = document.querySelectorAll('.cal-delete-checkbox:checked');
                if (checkedBoxes.length === 0) {
                    throw new Error("Please select at least one entry to delete.");
                }

                const { data: tokenData, error: tokenError } = await supabaseClient
                    .from('settings').select('value').eq('key', 'github_token').single();
                if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

                const githubToken = tokenData.value;
                const owner = "goldenacrebc";
                const repo = "goldenacre";
                const branch = "main";

                const deletions = { events: [], fixtures: [] };
                checkedBoxes.forEach(cb => {
                    const src = cb.getAttribute('data-source');
                    const idx = parseInt(cb.getAttribute('data-index'));
                    deletions[src].push(idx);
                });

                for (const src of ['events', 'fixtures']) {
                    if (deletions[src].length === 0) continue;

                    const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${src}.json`;
                    const getRes = await fetch(fileUrl, { headers: { "Authorization": `token ${githubToken}` } });
                    if (!getRes.ok) continue;

                    const fileData = await getRes.json();
                    let list = JSON.parse(decodeBase64Utf8(fileData.content));

                    list = list.filter((_, idx) => !deletions[src].includes(idx));

                    await fetch(fileUrl, {
                        method: "PUT",
                        headers: {
                            "Authorization": `token ${githubToken}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            message: `Admin portal: removed ${deletions[src].length} ${src} entry/entries`,
                            content: encodeUtf8Base64(JSON.stringify(list, null, 2)),
                            sha: fileData.sha,
                            branch: branch
                        })
                    });
                }

                statusMsg.style.backgroundColor = '#dcfce7';
                statusMsg.style.color = '#16a34a';
                statusMsg.innerText = "Successfully deleted selected entries! Refreshing list...";
                btn.disabled = false;
                loadCalendarManageList();

            } catch (err) {
                statusMsg.style.backgroundColor = '#fee2e2';
                statusMsg.style.color = '#dc2626';
                statusMsg.innerText = "Error: " + err.message;
                btn.disabled = false;
            }
        });
    }

    // Broadcast Push Alert Form Handler
    const broadcastForm = document.getElementById('form-broadcast');
    if (broadcastForm) {
        broadcastForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const statusMsg = document.getElementById('status-broadcast');
            const btn = document.getElementById('btn-publish-broadcast');

            statusMsg.style.backgroundColor = '#e0f2fe';
            statusMsg.style.color = '#0369a1';
            statusMsg.innerText = "Broadcasting alert live...";
            btn.disabled = true;

            try {
                const title = document.getElementById('broadcast-title').value.trim();
                const message = document.getElementById('broadcast-message').value.trim();

                const { data: tokenData, error: tokenError } = await supabaseClient
                    .from('settings').select('value').eq('key', 'github_token').single();
                if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

                const owner = "goldenacrebc";
                const repo = "goldenacre";
                const branch = "main";
                const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/notifications.json`;

                const getRes = await fetch(fileUrl, {
                    headers: { "Authorization": `token ${tokenData.value}` }
                });
                if (!getRes.ok) throw new Error("Failed to fetch notifications.json");

                const fileData = await getRes.json();
                let alertsList = JSON.parse(decodeBase64Utf8(fileData.content));

                alertsList.unshift({
                    id: Date.now(),
                    date: new Date().toISOString().split('T')[0],
                    title: title,
                    message: message,
                    active: true
                });

                const commitRes = await fetch(fileUrl, {
                    method: "PUT",
                    headers: {
                        "Authorization": `token ${tokenData.value}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: `Admin portal: published urgent broadcast alert - ${title}`,
                        content: encodeUtf8Base64(JSON.stringify(alertsList, null, 2)),
                        sha: fileData.sha,
                        branch: branch
                    })
                });

                if (!commitRes.ok) throw new Error("Failed to commit broadcast to GitHub.");

                statusMsg.style.backgroundColor = '#dcfce7';
                statusMsg.style.color = '#16a34a';
                statusMsg.innerText = "Alert successfully broadcasted live!";
                broadcastForm.reset();
                btn.disabled = false;
                loadBroadcastManageList();

            } catch (err) {
                statusMsg.style.backgroundColor = '#fee2e2';
                statusMsg.style.color = '#dc2626';
                statusMsg.innerText = "Error: " + err.message;
                btn.disabled = false;
            }
        });
    }

    async function loadBroadcastManageList() {
        const container = document.getElementById('broadcast-manage-list');
        if (!container) return;
        container.innerHTML = `<p style="color: var(--text-muted); text-align: center; font-size: 0.85rem; margin: 10px 0;">Fetching alerts...</p>`;

        try {
            const { data: tokenData, error: tokenError } = await supabaseClient
                .from('settings').select('value').eq('key', 'github_token').single();
            if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

            const owner = "goldenacrebc";
            const repo = "goldenacre";
            const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/notifications.json`;

            const getRes = await fetch(fileUrl, {
                headers: { "Authorization": `token ${tokenData.value}` }
            });
            if (!getRes.ok) throw new Error("Failed to fetch notifications.json");

            const fileData = await getRes.json();
            let alertsList = JSON.parse(decodeBase64Utf8(fileData.content));

            if (!alertsList || alertsList.length === 0) {
                container.innerHTML = `<p style="color: var(--text-muted); text-align: center; font-size: 0.85rem; margin: 10px 0;">No broadcasts found.</p>`;
                return;
            }

            let html = '';
            alertsList.forEach((alert, index) => {
                html += `
                    <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px; border-bottom: 1px solid var(--border-color); background: #fff; margin-bottom: 6px; border-radius: 6px; font-size: 0.85rem;">
                        <div>
                            <strong>${alert.title}</strong> 
                            <span style="font-size: 0.7rem; background: ${alert.active ? '#fee2e2' : '#f1f5f9'}; color: ${alert.active ? '#991b1b' : '#64748b'}; padding: 2px 6px; border-radius: 4px; margin-left: 6px; font-weight: bold;">
                                ${alert.active ? 'ACTIVE LIVE' : 'Inactive'}
                            </span>
                            <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">${alert.message}</div>
                        </div>
                        <label style="cursor: pointer; font-weight: 600; font-size: 0.8rem; display: flex; align-items: center; gap: 6px; background: #f8fafc; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px;">
                            <input type="checkbox" class="broadcast-toggle-checkbox" data-index="${index}" ${alert.active ? 'checked' : ''}>
                            <span>${alert.active ? 'Active' : 'Enable'}</span>
                        </label>
                    </div>
                `;
            });
            container.innerHTML = html;

        } catch (err) {
            container.innerHTML = `<p style="color: #dc2626; text-align: center; font-size: 0.85rem; margin: 10px 0;">Error: ${err.message}</p>`;
        }
    }

    const executeBroadcastBtn = document.getElementById('btn-execute-broadcast-changes');
    if (executeBroadcastBtn) {
        executeBroadcastBtn.addEventListener('click', async () => {
            const statusMsg = document.getElementById('status-broadcast-manage');
            const btn = document.getElementById('btn-execute-broadcast-changes');

            statusMsg.style.backgroundColor = '#e0f2fe';
            statusMsg.style.color = '#0369a1';
            statusMsg.innerText = "Updating broadcast statuses live...";
            btn.disabled = true;

            try {
                const { data: tokenData, error: tokenError } = await supabaseClient
                    .from('settings').select('value').eq('key', 'github_token').single();
                if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

                const owner = "goldenacrebc";
                const repo = "goldenacre";
                const branch = "main";
                const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/notifications.json`;

                const getRes = await fetch(fileUrl, {
                    headers: { "Authorization": `token ${tokenData.value}` }
                });
                if (!getRes.ok) throw new Error("Failed to fetch notifications.json");

                const fileData = await getRes.json();
                let alertsList = JSON.parse(decodeBase64Utf8(fileData.content));

                const checkboxes = document.querySelectorAll('.broadcast-toggle-checkbox');
                checkboxes.forEach(cb => {
                    const idx = parseInt(cb.getAttribute('data-index'));
                    if (alertsList[idx] !== undefined) {
                        alertsList[idx].active = cb.checked;
                        if (cb.checked) {
                            alertsList[idx].date = new Date().toISOString().split('T')[0];
                        }
                    }
                });

                alertsList.sort((a, b) => (b.active === a.active) ? 0 : b.active ? 1 : -1);

                const commitRes = await fetch(fileUrl, {
                    method: "PUT",
                    headers: {
                        "Authorization": `token ${tokenData.value}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: `Admin portal: updated broadcast alert toggle statuses`,
                        content: encodeUtf8Base64(JSON.stringify(alertsList, null, 2)),
                        sha: fileData.sha,
                        branch: branch
                    })
                });

                if (!commitRes.ok) throw new Error("Failed to commit changes to GitHub.");

                statusMsg.style.backgroundColor = '#dcfce7';
                statusMsg.style.color = '#16a34a';
                statusMsg.innerText = "Successfully updated live alert statuses!";
                btn.disabled = false;
                loadBroadcastManageList();

            } catch (err) {
                statusMsg.style.backgroundColor = '#fee2e2';
                statusMsg.style.color = '#dc2626';
                statusMsg.innerText = "Error: " + err.message;
                btn.disabled = false;
            }
        });
    }

    // --- SPONSORS MANAGER FUNCTIONS ---
    async function loadSponsorManageList() {
        const container = document.getElementById('sponsor-manage-list');
        if (!container) return;
        container.innerHTML = `<p style="color: var(--text-muted); text-align: center; font-size: 0.85rem; margin: 10px 0;">Fetching sponsors...</p>`;

        try {
            const { data: tokenData, error: tokenError } = await supabaseClient
                .from('settings').select('value').eq('key', 'github_token').single();
            if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

            const owner = "goldenacrebc";
            const repo = "goldenacre";
            const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/sponsors.json`;

            const getRes = await fetch(fileUrl, {
                headers: { "Authorization": `token ${tokenData.value}` }
            });
            if (!getRes.ok) throw new Error("Failed to fetch sponsors.json");

            const fileData = await getRes.json();
            let sponsorsList = JSON.parse(decodeBase64Utf8(fileData.content));

            if (!sponsorsList || sponsorsList.length === 0) {
                container.innerHTML = `<p style="color: var(--text-muted); text-align: center; font-size: 0.85rem; margin: 10px 0;">No commercial sponsors found.</p>`;
                return;
            }

            let html = '';
            sponsorsList.forEach((sponsor, index) => {
                html += `
                    <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px; border-bottom: 1px solid var(--border-color); background: #fff; margin-bottom: 6px; border-radius: 6px; font-size: 0.85rem;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <img src="${sponsor.image}" alt="" style="height: 30px; width: auto; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 4px; padding: 2px;">
                            <div>
                                <strong>${sponsor.name}</strong>
                                <div style="font-size: 0.75rem; color: var(--text-muted);"><a href="${sponsor.url}" target="_blank">${sponsor.url}</a></div>
                            </div>
                        </div>
                        <label style="cursor: pointer; font-weight: 600; font-size: 0.8rem; color: #dc2626; display: flex; align-items: center; gap: 4px;">
                            <input type="checkbox" class="sponsor-delete-checkbox" data-index="${index}"> Remove
                        </label>
                    </div>
                `;
            });
            container.innerHTML = html;

        } catch (err) {
            container.innerHTML = `<p style="color: #dc2626; text-align: center; font-size: 0.85rem; margin: 10px 0;">Error: ${err.message}</p>`;
        }
    }

    const sponsorForm = document.getElementById('form-sponsor');
    if (sponsorForm) {
        sponsorForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const statusMsg = document.getElementById('status-sponsor');
            const btn = document.getElementById('btn-publish-sponsor');

            statusMsg.style.backgroundColor = '#e0f2fe';
            statusMsg.style.color = '#0369a1';
            statusMsg.innerText = "Uploading sponsor logo and publishing live...";
            btn.disabled = true;

            try {
                const name = document.getElementById('sponsor-name').value.trim();
                const url = document.getElementById('sponsor-url').value.trim();
                const imageFile = document.getElementById('sponsor-image').files[0];

                const { data: tokenData, error: tokenError } = await supabaseClient
                    .from('settings').select('value').eq('key', 'github_token').single();
                if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

                const githubToken = tokenData.value;
                const owner = "goldenacrebc";
                const repo = "goldenacre";
                const branch = "main";

                const fileName = `sponsor-${Date.now()}-${imageFile.name.replace(/\s+/g, '-')}`;
                const photoPath = `photos/${fileName}`;
                const photoBase64 = await fileToBase64(imageFile);

                const photoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${photoPath}`, {
                    method: "PUT",
                    headers: {
                        "Authorization": `token ${githubToken}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: `Admin upload: added sponsor logo ${fileName}`,
                        content: photoBase64,
                        branch: branch
                    })
                });

                if (!photoRes.ok) throw new Error("Failed to upload sponsor logo to GitHub.");

                const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/sponsors.json`;
                const getRes = await fetch(fileUrl, {
                    headers: { "Authorization": `token ${githubToken}` }
                });
                if (!getRes.ok) throw new Error("Failed to fetch sponsors.json");

                const fileData = await getRes.json();
                let sponsorsList = JSON.parse(decodeBase64Utf8(fileData.content));

                sponsorsList.push({
                    name: name,
                    url: url,
                    image: photoPath
                });

                const commitRes = await fetch(fileUrl, {
                    method: "PUT",
                    headers: {
                        "Authorization": `token ${githubToken}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: `Admin portal: added sponsor ${name}`,
                        content: encodeUtf8Base64(JSON.stringify(sponsorsList, null, 2)),
                        sha: fileData.sha,
                        branch: branch
                    })
                });

                if (!commitRes.ok) throw new Error("Failed to commit new sponsor to GitHub.");

                statusMsg.style.backgroundColor = '#dcfce7';
                statusMsg.style.color = '#16a34a';
                statusMsg.innerText = "Sponsor successfully published live!";
                sponsorForm.reset();
                document.getElementById('sponsor-preview-box').style.display = 'none';
                document.getElementById('sponsor-upload-text').innerText = "Click or drag logo image file here";
                btn.disabled = false;
                loadSponsorManageList();

            } catch (err) {
                statusMsg.style.backgroundColor = '#fee2e2';
                statusMsg.style.color = '#dc2626';
                statusMsg.innerText = "Error: " + err.message;
                btn.disabled = false;
            }
        });
    }

    const executeSponsorDeleteBtn = document.getElementById('btn-execute-sponsor-delete');
    if (executeSponsorDeleteBtn) {
        executeSponsorDeleteBtn.addEventListener('click', async () => {
            const statusMsg = document.getElementById('status-sponsor-manage');
            const btn = document.getElementById('btn-execute-sponsor-delete');

            statusMsg.style.backgroundColor = '#e0f2fe';
            statusMsg.style.color = '#0369a1';
            statusMsg.innerText = "Removing selected sponsors...";
            btn.disabled = true;

            try {
                const checkboxes = document.querySelectorAll('.sponsor-delete-checkbox:checked');
                if (checkboxes.length === 0) {
                    throw new Error("Please select at least one sponsor to remove.");
                }

                const deleteIndices = Array.from(checkboxes).map(cb => parseInt(cb.getAttribute('data-index')));

                const { data: tokenData, error: tokenError } = await supabaseClient
                    .from('settings').select('value').eq('key', 'github_token').single();
                if (tokenError || !tokenData) throw new Error("Could not retrieve GitHub token.");

                const owner = "goldenacrebc";
                const repo = "goldenacre";
                const branch = "main";
                const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/sponsors.json`;

                const getRes = await fetch(fileUrl, {
                    headers: { "Authorization": `token ${githubToken}` }
                });
                if (!getRes.ok) throw new Error("Failed to fetch sponsors.json");

                const fileData = await getRes.json();
                let sponsorsList = JSON.parse(decodeBase64Utf8(fileData.content));

                sponsorsList = sponsorsList.filter((_, idx) => !deleteIndices.includes(idx));

                const commitRes = await fetch(fileUrl, {
                    method: "PUT",
                    headers: {
                        "Authorization": `token ${githubToken}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: `Admin portal: removed ${deleteIndices.length} sponsor(s)`,
                        content: encodeUtf8Base64(JSON.stringify(sponsorsList, null, 2)),
                        sha: fileData.sha,
                        branch: branch
                    })
                });

                if (!commitRes.ok) throw new Error("Failed to commit sponsor removal to GitHub.");

                statusMsg.style.backgroundColor = '#dcfce7';
                statusMsg.style.color = '#16a34a';
                statusMsg.innerText = "Successfully removed selected sponsors! Refreshing list...";
                btn.disabled = false;
                loadSponsorManageList();

            } catch (err) {
                statusMsg.style.backgroundColor = '#fee2e2';
                statusMsg.style.color = '#dc2626';
                statusMsg.innerText = "Error: " + err.message;
                btn.disabled = false;
            }
        });
    }

    document.querySelectorAll('.btn-publish').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            const type = btn.getAttribute('data-type');
            const form = btn.closest('form');
            const statusMsg = form.querySelector('.status-msg-custom');
            let teamSheetWasEditing = false;
            let teamSheetPushDetails = null;

            statusMsg.style.backgroundColor = '#e0f2fe';
            statusMsg.style.color = '#0369a1';
            statusMsg.innerText = "Authenticating with secure vault...";
            btn.disabled = true;

            try {
                const { data: tokenData, error: tokenError } = await supabaseClient
                    .from('settings')
                    .select('value')
                    .eq('key', 'github_token')
                    .single();

                if (tokenError || !tokenData) {
                    throw new Error("Could not retrieve GitHub token from secure storage.");
                }

                const githubToken = tokenData.value;
                const owner = "goldenacrebc";
                const repo = "goldenacre";
                const branch = "main";

                let targetFile = "";
                if (type === 'internal-news' || type === 'external-news' || type === 'club-news') targetFile = 'news.json';
                else if (type === 'events') targetFile = 'events.json';
                else if (type === 'fixtures') targetFile = 'fixtures.json';
                else if (type === 'teams') targetFile = 'team-sheets.json';

                let imageUrl = "logo.jpeg";
                if (type === 'internal-news' || type === 'external-news' || type === 'club-news') {
                    const newsPrefix = type.replace('-news', '');
                    const fileInputId = `${newsPrefix}-image`;
                    const imageFile = document.getElementById(fileInputId).files[0];
                    if (imageFile) {
                        statusMsg.innerText = "Uploading photo to GitHub repository...";
                        const fileName = `${Date.now()}-${imageFile.name.replace(/\s+/g, '-')}`;
                        const photoPath = `photos/${fileName}`;
                        const photoBase64 = await fileToBase64(imageFile);

                        const photoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${photoPath}`, {
                            method: "PUT",
                            headers: {
                                "Authorization": `token ${githubToken}`,
                                "Content-Type": "application/json"
                            },
                            body: JSON.stringify({
                                message: `Admin upload: added photo ${fileName}`,
                                content: photoBase64,
                                branch: branch
                            })
                        });

                        if (!photoRes.ok) throw new Error("Failed to upload photo to GitHub repository.");
                        imageUrl = photoPath;
                    }
                }

                statusMsg.innerText = "Fetching current file data...";
                const fileUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${targetFile}`;
                const getRes = await fetch(fileUrl, {
                    headers: { "Authorization": `token ${githubToken}` }
                });
                
                if (!getRes.ok) throw new Error(`Failed to fetch file (${getRes.status})`);
                
                const fileData = await getRes.json();
                let existingContent = JSON.parse(decodeBase64Utf8(fileData.content));
                let commitMessage = "";

                if (type === 'teams') {
                    const teamKey = document.getElementById('team-target').value;
                    const opponent = document.getElementById('team-opponent').value.trim();
                    const date = document.getElementById('team-match-date').value;
                    const venue = document.getElementById('team-venue').value;
                    const isEditing = editingTeamSheetKey === teamKey;

                    const rinks = [0, 1, 2, 3].map(rinkIdx => {
                        const lead = document.querySelector(`.rink-input[data-rink="${rinkIdx}"][data-pos="lead"]`).value.trim();
                        const second = document.querySelector(`.rink-input[data-rink="${rinkIdx}"][data-pos="second"]`).value.trim();
                        const third = document.querySelector(`.rink-input[data-rink="${rinkIdx}"][data-pos="third"]`).value.trim();
                        const skip = document.querySelector(`.rink-input[data-rink="${rinkIdx}"][data-pos="skip"]`).value.trim();
                        return { lead, second, third, skip };
                    });

                    if (existingContent.archive !== undefined && !Array.isArray(existingContent.archive)) {
                        throw new Error("The saved team-sheet archive has an unsupported format.");
                    }
                    existingContent.archive = existingContent.archive || [];

                    const previousSheet = existingContent[teamKey];
                    const nextSheet = { opponent, date, venue, rinks };
                    const isUnchanged = previousSheet &&
                        previousSheet.opponent === nextSheet.opponent &&
                        previousSheet.date === nextSheet.date &&
                        previousSheet.venue === nextSheet.venue &&
                        JSON.stringify(previousSheet.rinks) === JSON.stringify(nextSheet.rinks);

                    if (previousSheet && !isEditing && !isUnchanged) {
                        existingContent.archive.push({ ...previousSheet, team: teamKey });
                    }

                    existingContent[teamKey] = nextSheet;

                    teamSheetWasEditing = isEditing;
                    if (!isEditing && !isUnchanged) {
                        teamSheetPushDetails = {
                            teamName: teamKey === 'firsts' ? '1st XVI' : '2nd XVI',
                            opponent,
                            date,
                            venue
                        };
                    }
                    commitMessage = `${isEditing ? "Edited" : "Published"} ${teamKey} team sheet vs ${opponent} on ${date}`;
                } else if (type === 'internal-news' || type === 'external-news' || type === 'club-news') {
                    const newsPrefix = type.replace('-news', '');
                    const title = document.getElementById(`${newsPrefix}-title`).value.trim();
                    const content = document.getElementById(`${newsPrefix}-content`).value.trim();
                    const category = newsPrefix;
                    const modalSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

                    existingContent.unshift({
                        title: title,
                        description: content,
                        category: category,
                        tag: "latest",
                        image: imageUrl,
                        modal: modalSlug
                    });
                    commitMessage = `Admin portal update: added ${category} news ${title}`;
                } else if (type === 'events') {
                    const title = document.getElementById('event-title').value.trim();
                    const eventType = document.getElementById('event-type').value;
                    const eventTag = document.getElementById('event-tag').value.trim();
                    const time = document.getElementById('event-time').value.trim();
                    const location = document.getElementById('event-location').value.trim();
                    const content = document.getElementById('event-desc').value.trim();
                    const notifyChoice = document.getElementById('event-notify').value;
                    const notify = notifyChoice === 'none' ? false : notifyChoice === '4hr' ? '4hr' : true;

                    const newEventObj = {
                        date: new Date().toISOString().split('T')[0],
                        title: title,
                        time: time,
                        location: location,
                        description: content,
                        type: eventType,
                        notify: notify
                    };

                    if (eventTag) {
                        newEventObj.tag = eventTag;
                    }

                    existingContent.unshift(newEventObj);
                    commitMessage = `Admin portal update: added ${eventType} event ${title}`;
                } else if (type === 'fixtures') {
                    const team = document.getElementById('fixture-team').value;
                    const date = document.getElementById('fixture-date').value;
                    const title = document.getElementById('fixture-title').value.trim();
                    const time = document.getElementById('fixture-time').value.trim();
                    const location = document.getElementById('fixture-location').value.trim();
                    const content = document.getElementById('fixture-desc').value.trim();
                    const notifyChoice = document.getElementById('fixture-notify').value;
                    const notify = notifyChoice === 'none' ? false : notifyChoice === '4hr' ? '4hr' : true;

                    existingContent.unshift({
                        date: date,
                        team: team,
                        title: title,
                        time: time,
                        location: location,
                        description: content || `${team} Match Fixture`,
                        notify: notify
                    });

                    existingContent.sort((a, b) => new Date(a.date) - new Date(b.date));
                    commitMessage = `Admin portal update: added ${team} fixture vs ${title} on ${date}`;
                }

                statusMsg.innerText = "Committing update to GitHub...";
                const commitRes = await fetch(fileUrl, {
                    method: "PUT",
                    headers: {
                        "Authorization": `token ${githubToken}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: commitMessage,
                        content: encodeUtf8Base64(JSON.stringify(existingContent, null, 2)),
                        sha: fileData.sha,
                        branch: branch
                    })
                });

                if (!commitRes.ok) throw new Error(`Failed to commit changes (${commitRes.status})`);

                let pushMessage = '';
                let pushWarning = false;
                if (type === 'teams' && teamSheetPushDetails) {
                    statusMsg.style.backgroundColor = '#e0f2fe';
                    statusMsg.style.color = '#0369a1';
                    statusMsg.innerText = 'Team sheet published. Sending a push alert to subscribed devices...';

                    try {
                        const matchDate = new Intl.DateTimeFormat('en-GB', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                            timeZone: 'UTC'
                        }).format(new Date(`${teamSheetPushDetails.date}T12:00:00Z`));
                        const opponentName = teamSheetPushDetails.opponent
                            .trim()
                            .replace(/^(?:vs?|versus)\.?\s+/i, '') || 'Opponent';
                        const venue = teamSheetPushDetails.venue === 'home' ? 'Home' : 'Away';
                        let opponentBadgeUrl = null;
                        let badgeWarning = '';
                        try {
                            opponentBadgeUrl = await findOpponentBadgeUrl(teamSheetPushDetails.opponent);
                            if (!opponentBadgeUrl) {
                                badgeWarning = ' The opponent badge was not found; the alert was sent without it.';
                                pushWarning = true;
                            }
                        } catch (badgeError) {
                            console.warn('Could not load the opponent badge for the push alert:', badgeError);
                            badgeWarning = ' The opponent badge could not be checked; the alert was sent without it.';
                            pushWarning = true;
                        }

                        const { data, error } = await supabaseClient.functions.invoke('send-push', {
                            body: {
                                title: 'New Team Sheet Published',
                                body: `${teamSheetPushDetails.teamName} — ${venue} vs ${opponentName} — ${matchDate}. It may take a minute to appear on the website. Open the Members Area to view it.`,
                                url: '/members_secure.html',
                                ...(opponentBadgeUrl ? { icon: opponentBadgeUrl, image: opponentBadgeUrl } : {})
                            }
                        });
                        if (error) throw new Error(error.message || 'Push notification service failed.');
                        if (typeof data?.sent !== 'number') {
                            throw new Error('The push service did not confirm how many devices received the alert.');
                        }

                        const failed = typeof data.failed === 'number' ? data.failed : 0;
                        if (data.sent === 0 && failed === 0) {
                            pushMessage = ' No devices are currently subscribed to push alerts.';
                            pushWarning = true;
                        } else if (data.sent === 0) {
                            pushMessage = ` Push alert could not be delivered to ${failed} subscribed device${failed === 1 ? '' : 's'}.`;
                            pushWarning = true;
                        } else {
                            pushMessage = ` Push alert sent to ${data.sent} subscribed device${data.sent === 1 ? '' : 's'}.${badgeWarning}`;
                            if (failed > 0) {
                                pushMessage += ` ${failed} device${failed === 1 ? '' : 's'} could not be reached.`;
                                pushWarning = true;
                            }
                        }
                    } catch (notificationError) {
                        console.error('Team sheet published, but push notification failed:', notificationError);
                        pushMessage = ` Push alert could not be sent: ${notificationError.message}`;
                        pushWarning = true;
                    }
                }

                statusMsg.style.backgroundColor = '#dcfce7';
                statusMsg.style.color = '#16a34a';
                statusMsg.innerText = type === 'teams'
                    ? `${teamSheetWasEditing ? "Team sheet updated" : "Team sheet published"} successfully. Please allow 1-2 mins for site feeds to refresh.${pushMessage}`
                    : "Successfully published live! Please allow 1-2 mins for site feeds to refresh.";
                if (pushWarning) {
                    statusMsg.style.backgroundColor = '#fef3c7';
                    statusMsg.style.color = '#92400e';
                }
                if (type === 'teams') setTeamSheetEditMode(null);
                form.reset();
                if (type === 'internal-news') {
                    document.getElementById('internal-preview-box').style.display = 'none';
                    document.getElementById('internal-upload-text').innerText = "Click or drag an image file here to attach";
                } else if (type === 'external-news') {
                    document.getElementById('external-preview-box').style.display = 'none';
                    document.getElementById('external-upload-text').innerText = "Click or drag an image file here to attach";
                } else if (type === 'club-news') {
                    document.getElementById('club-preview-box').style.display = 'none';
                    document.getElementById('club-upload-text').innerText = "Click or drag an image file here to attach";
                }
                btn.disabled = false;

            } catch (err) {
                console.error("Publishing error:", err);
                statusMsg.style.backgroundColor = '#fee2e2';
                statusMsg.style.color = '#dc2626';
                statusMsg.innerText = "Error: " + err.message;
                btn.disabled = false;
            }
        });
    });

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            await supabaseClient.auth.signOut();
            window.location.replace('index.html');
        });
    }
})();
