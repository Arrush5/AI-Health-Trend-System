// ==========================================
// 1. GLOBAL STATE & CONFIGURATION
// ==========================================
const API_BASE_URL = "http://127.0.0.1:8000";
let currentCarerId = null;
let currentCarerName = null;
let assignedResidents = [];

// DOM Elements - Screens
const loginScreen = document.getElementById("login-screen");
const registerScreen = document.getElementById("register-screen");
const appScreen = document.getElementById("app-screen");

// DOM Elements - Text & Errors
const loginError = document.getElementById("login-error");
const registerMessage = document.getElementById("register-message");
const displayCarerName = document.getElementById("display-carer-name");

// ==========================================
// 2. AUTHENTICATION (LOGIN, REGISTER, LOGOUT)
// ==========================================

// --- Login Logic ---
document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault(); 
    
    const carerId = document.getElementById("login-id").value;
    const password = document.getElementById("login-password").value;
    
    try {
        const response = await fetch(`${API_BASE_URL}/carers/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ carer_id: carerId, password: password })
        });

        if (response.ok) {
            const data = await response.json();
            
            // Save state
            currentCarerId = data.carer_id;
            currentCarerName = data.carer_name;
            assignedResidents = data.assigned_residents;

            // Update UI
            displayCarerName.textContent = `Logged in as: ${currentCarerName}`;
            populateDropdowns();
            await loadDashboard();

            // Switch Screens
            loginScreen.classList.remove("active");
            loginScreen.classList.add("hidden");
            appScreen.classList.remove("hidden");
            appScreen.classList.add("active");
        } else {
            loginError.textContent = "Invalid Carer ID or Password.";
        }
    } catch (error) {
        loginError.textContent = "Cannot connect to server. Is FastAPI running?";
    }
});

// --- Screen Toggles (Login vs Register) ---
document.getElementById("go-to-register").addEventListener("click", () => {
    loginScreen.classList.remove("active");
    loginScreen.classList.add("hidden");
    registerScreen.classList.remove("hidden");
    registerScreen.classList.add("active");
    registerMessage.textContent = "";
});

document.getElementById("go-to-login").addEventListener("click", () => {
    registerScreen.classList.remove("active");
    registerScreen.classList.add("hidden");
    loginScreen.classList.remove("hidden");
    loginScreen.classList.add("active");
    loginError.textContent = "";
});

// --- Register Logic ---
document.getElementById("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    registerMessage.style.color = "var(--text-main)";
    registerMessage.textContent = "Creating account...";

    const name = document.getElementById("reg-name").value;
    const carerId = document.getElementById("reg-id").value;
    const password = document.getElementById("reg-password").value;
    const residentsStr = document.getElementById("reg-residents").value;

    const residentsArray = residentsStr.split(",").map(res => res.trim()).filter(res => res !== "");

    const payload = {
        carer_id: carerId,
        password: password,
        name: name,
        assigned_residents: residentsArray
    };

    try {
        const response = await fetch(`${API_BASE_URL}/carers/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            registerMessage.style.color = "var(--success-color)";
            registerMessage.textContent = "Account created! Redirecting to login...";
            document.getElementById("register-form").reset();
            
            setTimeout(() => {
                document.getElementById("go-to-login").click();
            }, 2000);
            
        } else {
            const errorData = await response.json();
            registerMessage.style.color = "var(--danger-color)";
            registerMessage.textContent = ` ${errorData.detail}`;
        }
    } catch (error) {
        registerMessage.style.color = "var(--danger-color)";
        registerMessage.textContent = "Cannot connect to server.";
    }
});

// --- Logout Logic ---
document.getElementById("logout-btn").addEventListener("click", () => {
    currentCarerId = null;
    assignedResidents = [];
    appScreen.classList.remove("active");
    appScreen.classList.add("hidden");
    loginScreen.classList.remove("hidden");
    loginScreen.classList.add("active");
    document.getElementById("login-password").value = "";
});


// ==========================================
// 3. UI TAB NAVIGATION & HELPERS
// ==========================================
const tabBtns = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");

tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        tabBtns.forEach(b => b.classList.remove("active"));
        tabContents.forEach(c => {
            c.classList.remove("active");
            c.classList.add("hidden");
        });

        btn.classList.add("active");
        const targetId = btn.getAttribute("data-target");
        const targetContent = document.getElementById(targetId);
        targetContent.classList.remove("hidden");
        targetContent.classList.add("active");

        if (targetId === "tab-dashboard") loadDashboard();
    });
});

function populateDropdowns() {
    const logSelect = document.getElementById("log-resident");
    const reportSelect = document.getElementById("report-resident");
    const historySelect = document.getElementById("history-resident");
    const archiveSelect = document.getElementById("archive-resident");
    
    if (logSelect) logSelect.innerHTML = "";
    if (reportSelect) reportSelect.innerHTML = "";
    if (historySelect) historySelect.innerHTML = "";
    if (archiveSelect) archiveSelect.innerHTML = "";
    
    assignedResidents.forEach(resId => {
        if (logSelect) logSelect.innerHTML += `<option value="${resId}">${resId}</option>`;
        if (reportSelect) reportSelect.innerHTML += `<option value="${resId}">${resId}</option>`;
        if (historySelect) historySelect.innerHTML += `<option value="${resId}">${resId}</option>`;
        if (archiveSelect) archiveSelect.innerHTML += `<option value="${resId}">${resId}</option>`;
    });
}

// ==========================================
// 4. DASHBOARD & RESIDENT REGISTRATION
// ==========================================

async function loadDashboard() {
    const container = document.getElementById("dashboard-table-container");
    container.innerHTML = "<p>Loading resident data...</p>";

    try {
        const response = await fetch(`${API_BASE_URL}/carers/${currentCarerId}/dashboard`);
        if (response.ok) {
            const data = await response.json();
            const summary = data.dashboard_summary;
            
            if (summary.length === 0) {
                container.innerHTML = "<p>No residents assigned.</p>";
                return;
            }

            let tableHTML = `
                <table class="ehr-table">
                    <thead>
                        <tr>
                            <th>Resident ID</th>
                            <th>AI Alert Status</th>
                        </tr>
                    </thead>
                    <tbody>
            `;
            
            summary.forEach(row => {
                tableHTML += `
                    <tr>
                        <td><strong>${row["Resident ID"]}</strong></td>
                        <td>${row["Current Status"]}</td>
                    </tr>
                `;
            });
            
            tableHTML += `</tbody></table>`;
            container.innerHTML = tableHTML;
        }
    } catch (error) {
        container.innerHTML = "<p style='color:red;'>Failed to load dashboard.</p>";
    }
}

document.getElementById("add-resident-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msgDiv = document.getElementById("add-res-message");
    msgDiv.textContent = "Registering...";
    msgDiv.style.color = "var(--text-main)";

    const resId = document.getElementById("new-res-id").value;
    
    const payload = {
        resident_id: resId,
        name: document.getElementById("new-res-name").value,
        age: parseInt(document.getElementById("new-res-age").value),
        baseline_fluid_intake_ml: parseInt(document.getElementById("new-res-fluid").value),
        admission_date: document.getElementById("new-res-date").value
    };

    try {
        const response = await fetch(`${API_BASE_URL}/residents/?carer_id=${currentCarerId}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            msgDiv.textContent = `Resident ${resId} successfully registered and assigned to you!`;
            msgDiv.style.color = "var(--success-color)";
            document.getElementById("add-resident-form").reset();
            
            if (!assignedResidents.includes(resId)) {
                assignedResidents.push(resId);
                populateDropdowns(); 
                loadDashboard(); 
            }
        } else {
            const errorData = await response.json();
            msgDiv.textContent = `Error: ${errorData.detail}`;
            msgDiv.style.color = "var(--danger-color)";
        }
    } catch (error) {
        msgDiv.textContent = "Connection failed.";
        msgDiv.style.color = "var(--danger-color)";
    }
});


// ==========================================
// 5. RECORD SHIFT LOG (DUAL DATABASE SAVE)
// ==========================================
document.getElementById("log-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msgDiv = document.getElementById("log-message");
    msgDiv.textContent = "Saving records...";
    msgDiv.style.color = "var(--text-main)";

    // 1. Get standard clinical fields
    const residentId = document.getElementById("log-resident").value;
    const shift = document.getElementById("log-shift").value;
    const fluid = document.getElementById("log-fluid").value;
    const appetite = document.getElementById("log-appetite").value;
    const mood = document.getElementById("log-mood").value;
    const notes = document.getElementById("log-notes").value; // Grab narrative notes
    
    const flagsSelect = document.getElementById("log-flags");
    const selectedFlags = Array.from(flagsSelect.selectedOptions).map(opt => opt.value);

    // Get social fields
    const activityCategory = document.getElementById("log-activity").value;
    const engagementLevel = document.getElementById("log-engagement").value;

    // 2. Generate Base Info
    const today = new Date();
    const offset = today.getTimezoneOffset() * 60000;
    const localISOTime = (new Date(today - offset)).toISOString().split('T')[0];
    
    // 3. Prepare the Physical Payload
    const physicalLogId = `${residentId}-${localISOTime}-${shift}`;
    const physicalPayload = {
        log_id: physicalLogId,
        resident_id: residentId,
        recording_date: localISOTime,
        shift: shift,
        fluid_intake_ml: parseInt(fluid) || 0,
        appetite_status: appetite,
        mood: mood,
        behavior_flags: selectedFlags,
        narrative_notes: notes,
        logged_by: currentCarerId
    };

    // console.log("Physical Payload:", physicalPayload); // Uncomment to debug

    try {
        const physicalResponse = await fetch(`${API_BASE_URL}/logs/physical`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(physicalPayload)
        });

        if (!physicalResponse.ok) {
            const err = await physicalResponse.json();
            throw new Error(err.detail || "Failed to save physical log.");
        }

        // 4. Save Social Log (if applicable)
        // 4. Save Social Log (if applicable)
        if (activityCategory !== "None") {
            const socialLogId = `${residentId}-${localISOTime}-${shift}-Social`;
            const socialPayload = {
                log_id: socialLogId,
                resident_id: residentId,
                recording_date: localISOTime,
                shift: shift, // <--- ADD THIS LINE
                activity_category: activityCategory,
                engagement_level: engagementLevel,
                social_mood: mood, 
                narrative_notes: notes, 
                logged_by: currentCarerId
            };

            const socialResponse = await fetch(`${API_BASE_URL}/logs/social`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(socialPayload)
            });

            if (!socialResponse.ok) throw new Error("Failed to save social log.");
        }

        // 5. Success UI
        msgDiv.textContent = activityCategory !== "None" 
            ? `Successfully saved both Physical and Social records for ${shift} shift!`
            : `Successfully saved Physical record for ${shift} shift!`;
        msgDiv.style.color = "var(--success-color)";
        
        // Reset optional fields for the next entry
        document.getElementById("log-notes").value = "";
        document.getElementById("log-activity").value = "None";
        document.getElementById("log-engagement").value = "N/A";
        flagsSelect.selectedIndex = -1; 

    } catch (error) {
        msgDiv.textContent = `Error: ${error.message}`;
        msgDiv.style.color = "var(--danger-color)";
    }
});


// ==========================================
// 6. ON-DEMAND AI REPORTS
// ==========================================
const reportDateInput = document.getElementById("report-date");
if (reportDateInput) {
    reportDateInput.value = new Date().toISOString().split('T')[0];
}

document.getElementById("fetch-report-btn").addEventListener("click", async () => {
    const residentId = document.getElementById("report-resident").value;
    const reportType = document.getElementById("report-type").value;
    const targetDate = document.getElementById("report-date").value;
    const outputDiv = document.getElementById("report-output");
    
    if(!targetDate) {
        alert("Please select a valid date.");
        return;
    }

    outputDiv.classList.remove("hidden");
    outputDiv.innerHTML = "<em> Analyzing logs and generating custom report... Please wait...</em>";

    try {
        const response = await fetch(`${API_BASE_URL}/reports/${residentId}/ondemand?target_date=${targetDate}&timeframe=${reportType}`);
        
        if (response.ok) {
            const data = await response.json();
            
            let formattedText = data.report_text
                .replace(/\n/g, '<br>')
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/### (.*?)(<br>|$)/g, '<h3 style="color:var(--primary-color); margin-top:20px; margin-bottom:10px;">$1</h3>');
                
            outputDiv.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <p style="margin:0; font-size: 0.9rem; color: var(--text-muted);">Target Date: ${data.generation_date}</p>
                        <p style="margin:5px 0 0 0; font-weight: bold;">Generated: ${data.generated_at}</p>
                    </div>
                    <span style="background:#e0e7ff; color:var(--primary-color); padding:5px 12px; border-radius:20px; font-weight:700; font-size:0.85rem; letter-spacing:0.5px;">
                        ${data.timeframe.toUpperCase()} REPORT
                    </span>
                </div>
                <hr style="margin: 15px 0; border: 0; border-top: 1px solid var(--border-color);">
                <div style="line-height: 1.8;">${formattedText}</div>
            `;
        } else {
            const errorData = await response.json();
            outputDiv.innerHTML = `<p style='color: var(--danger-color); font-weight:bold;'> ${errorData.detail}</p>`;
        }
    } catch (error) {
        outputDiv.innerHTML = "<p style='color: var(--danger-color);'> Error connecting to the AI server.</p>";
    }
});


// ==========================================
// 7. UNIFIED EHR HISTORY & CSV EXPORT (Merged Rows)
// ==========================================
const historyDateInput = document.getElementById("history-date");
if (historyDateInput) {
    historyDateInput.value = new Date().toISOString().split('T')[0];
}

let currentLoadedLogs = [];

document.getElementById("fetch-history-btn").addEventListener("click", async () => {
    const residentId = document.getElementById("history-resident").value;
    const timeframe = document.getElementById("history-type").value;
    const targetDate = document.getElementById("history-date").value;
    const outputDiv = document.getElementById("history-output");
    const exportBtn = document.getElementById("export-csv-btn");
    
    if(!targetDate) return;

    outputDiv.classList.remove("hidden");
    exportBtn.classList.add("hidden"); 
    outputDiv.innerHTML = "<em>Retrieving merged medical and social records...</em>";

    try {
        const response = await fetch(`${API_BASE_URL}/logs/${residentId}/history?target_date=${targetDate}&timeframe=${timeframe}`);
        
        if (response.ok) {
            const data = await response.json();
            currentLoadedLogs = data.logs; 
            
            let html = `<h3 style="margin-bottom: 15px; color: var(--primary-color);">${currentLoadedLogs.length} Records Found</h3>`;
            html += `
                <div style="overflow-x: auto;">
                    <table class="ehr-table">
                        <thead>
                            <tr>
                                <th>Date & Shift</th>
                                <th>Fluids (ml)</th>
                                <th>Appetite</th>
                                <th>Activity</th>
                                <th>Engagement</th>
                                <th>Mood & Flags</th>
                                <th>Narrative Notes</th>
                            </tr>
                        </thead>
                        <tbody>
            `;
            
            currentLoadedLogs.forEach(log => {
                // Smart Flag Formatting
                let flags = '';
                if (log.flags && log.flags.length > 0) {
                    const formattedFlags = log.flags.map(flag => {
                        if (flag === "Highly Sociable") {
                            // Positive flags get green text and a star
                            return `<span style="color: var(--success-color); font-weight: bold; font-size: 0.8rem;"> ${flag}</span>`;
                        } else {
                            // Warning flags get red text and an alert
                            return `<span style="color: var(--danger-color); font-weight: bold; font-size: 0.8rem;"> ${flag}</span>`;
                        }
                    });
                    flags = `<br>${formattedFlags.join('&nbsp; | &nbsp;')}`;
                }
                const safeNotes = (log.notes && log.notes.trim() !== "") ? log.notes : '<span style="color: #9ca3af;">No notes recorded</span>';
                
                html += `
                    <tr>
                        <td style="white-space: nowrap;">
                            <strong>${log.date}</strong><br>
                            <span style="color: var(--text-muted); font-size: 0.85rem;">${log.shift}</span><br>
                            <span style="color: var(--text-muted); font-size: 0.70rem;">By: ${log.logged_by}</span>
                        </td>
                        <td><strong>${log.fluids}</strong></td>
                        <td>${log.appetite}</td>
                        <td>${log.activity}</td>
                        <td>${log.engagement}</td>
                        <td><strong>${log.mood}</strong>${flags}</td>
                        <td style="max-width: 250px;"><em>${safeNotes}</em></td>
                    </tr>
                `;
            });
            
            html += `</tbody></table></div>`;
            outputDiv.innerHTML = html;
            exportBtn.classList.remove("hidden");
            
        } else {
            const errorData = await response.json();
            outputDiv.innerHTML = `<p style='color: var(--danger-color); font-weight:bold;'> ${errorData.detail}</p>`;
            currentLoadedLogs = [];
        }
    } catch (error) {
        outputDiv.innerHTML = "<p style='color: var(--danger-color);'> Error connecting to the server.</p>";
    }
});

document.getElementById("export-csv-btn").addEventListener("click", () => {
    if (currentLoadedLogs.length === 0) return;
    
    // Updated CSV Headers for the split fields
    let csvContent = "Date,Shift,Logged By,Fluids (ml),Appetite,Activity,Engagement,Mood,Behavior Flags,Narrative Notes\n";
    
    currentLoadedLogs.forEach(log => {
        const flags = log.flags ? log.flags.join('; ') : '';
        const notes = log.notes ? `"${log.notes.replace(/"/g, '""')}"` : '';
        
        const row = [
            log.date,
            log.shift,
            log.logged_by,
            log.fluids,
            log.appetite,
            log.activity,
            log.engagement,
            log.mood,
            `"${flags}"`,
            notes
        ];
        csvContent += row.join(",") + "\n";
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    
    const resident = document.getElementById("history-resident").value;
    const timeframe = document.getElementById("history-type").value;
    
    link.setAttribute("href", url);
    link.setAttribute("download", `${resident}_Complete_History_${timeframe}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});

// ==========================================
// 8. SAVED REPORTS ARCHIVE
// ==========================================
document.getElementById("fetch-archive-btn").addEventListener("click", async () => {
    const residentId = document.getElementById("archive-resident").value;
    const outputDiv = document.getElementById("archive-output");
    
    outputDiv.classList.remove("hidden");
    outputDiv.innerHTML = "<em>Retrieving historical reports...</em>";

    try {
        const response = await fetch(`${API_BASE_URL}/reports/${residentId}/history`);
        
        if (response.ok) {
            const data = await response.json();
            const reports = data.reports;
            
            let html = `<h3 style="margin-bottom: 15px; color: var(--primary-color);">${reports.length} Reports Found</h3>`;
            html += `<div style="display: flex; flex-direction: column; gap: 20px;">`;
            
            reports.forEach(report => {
                // Clean up the markdown
                let formattedText = report.report_text
                    .replace(/\n/g, '<br>')
                    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                    .replace(/### (.*?)(<br>|$)/g, '<h4 style="color:var(--primary-color); margin-top:15px; margin-bottom:5px;">$1</h4>');
                
                const reportType = report.report_type || "Legacy Report";
                const badgeColor = reportType.includes("10 PM") ? "#dcfce7" : "#e0e7ff";
                const textColor = reportType.includes("10 PM") ? "#166534" : "#3730a3";

                html += `
                    <div style="background: white; padding: 25px; border-radius: 8px; border-left: 5px solid ${textColor}; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px;">
                            <div>
                                <strong style="font-size: 1.1rem; display: block; margin-bottom: 5px;">${report.generated_at || report.generation_date}</strong>
                                <span style="color: var(--text-muted); font-size: 0.85rem;">Target Date: ${report.generation_date}</span>
                            </div>
                            <span style="background: ${badgeColor}; color: ${textColor}; padding: 4px 10px; border-radius: 12px; font-weight: 700; font-size: 0.8rem;">
                                ${reportType}
                            </span>
                        </div>
                        <div style="background: #f8fafc; padding: 15px; border-radius: 6px; font-size: 0.95rem; border: 1px solid var(--border-color);">
                            ${formattedText}
                        </div>
                    </div>
                `;
            });
            
            html += `</div>`;
            outputDiv.innerHTML = html;
        } else {
            const errorData = await response.json();
            outputDiv.innerHTML = `<p style='color: var(--danger-color); font-weight:bold;'>❌ ${errorData.detail}</p>`;
        }
    } catch (error) {
        outputDiv.innerHTML = "<p style='color: var(--danger-color);'>❌ Error connecting to the server.</p>";
    }
});

// ==========================================
// 9. SMART TIME-BASED ALERTS
// ==========================================

function showToast(title, message, type="info") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    
    const toast = document.createElement("div");
    const bgColor = type === "warning" ? "#fef2f2" : "#eff6ff";
    const borderColor = type === "warning" ? "#ef4444" : "#3b82f6";
    const textColor = type === "warning" ? "#991b1b" : "#1e40af";
    //const icon = type === "warning" ? "⚠️" : "⏰";

    toast.style.cssText = `background: ${bgColor}; border-left: 4px solid ${borderColor}; color: ${textColor}; padding: 15px 20px; border-radius: 4px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); width: 320px; transition: opacity 0.5s; position: relative;`;

    toast.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 5px; display: flex; align-items: center; gap: 8px; font-size: 1.05rem;">
            ${title}
        </div>
        <div style="font-size: 0.9rem; line-height: 1.4;">${message}</div>
        <button onclick="this.parentElement.remove()" style="position: absolute; top: 10px; right: 10px; background: none; border: none; cursor: pointer; font-size: 18px; color: ${textColor};">&times;</button>
    `;

    container.appendChild(toast);
}

// Track the last triggered alert so we don't spam them 30 times in the same minute
let lastAlertTriggered = "";

// The Heartbeat: Checks the time every 30 seconds
setInterval(async () => {
    // Only run if a carer is actually logged in!
    if (!currentCarerId) return;

    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const timeString = `${hours}:${minutes}`;

    // If we already fired an alert this exact minute, skip it
    if (lastAlertTriggered === timeString) return;

    // --- 10:30 AM: MORNING REMINDER ---
    if (hours === 10 && minutes === 30) {
        showToast(
            "Morning Check-in", 
            "Friendly reminder to start logging the Morning shift vitals and activities for your residents!"
        );
        lastAlertTriggered = timeString;
    }

    // --- 9:00 PM (21:00): MISSING LOGS AUDIT ---
    if (hours === 21 && minutes === 0) {
        lastAlertTriggered = timeString;
        try {
            const response = await fetch(`${API_BASE_URL}/carers/${currentCarerId}/missing-logs`);
            if (response.ok) {
                const data = await response.json();
                
                if (data.missing_logs.length > 0) {
                    // Build a list of the missing residents
                    let msg = "The following shifts are still missing today:<br><ul style='margin-top: 8px; padding-left: 20px; margin-bottom: 5px;'>";
                    data.missing_logs.forEach(item => {
                        msg += `<li><strong>${item.resident_id}</strong>: <span style="opacity: 0.9;">${item.missing_shifts.join(", ")}</span></li>`;
                    });
                    msg += "</ul>Please complete these before nightfall!";
                    
                    showToast("Missing Shift Logs", msg, "warning");
                } else {
                    // Reward them if they did their job perfectly!
                    showToast("Audit Complete", "Great job! All Day and Evening shifts are fully logged for your residents.", "info");
                }
            }
        } catch (e) {
            console.error("Failed to fetch missing logs for 9 PM audit.");
        }
    }
}, 30000);