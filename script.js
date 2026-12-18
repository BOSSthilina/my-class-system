// ========================================================
// ⚙️ GLOBAL CONFIGURATION & VARIABLES
// ========================================================
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbybyvl6GtFlgpUgx4N9kY7X_tXnY5-inbSsjcUyuhXtEw4Dy1wH0Jo3HYH3X0M8WVt3/exec";
const API_TOKEN = "ThilinaMaths@2026_Secure";

let students = [];
const monthsOrder = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let bulkQueue = [];
let bulkCurrentIndex = 0;
let bulkSkipped = 0; // FIX: phone number naththam skip unu ganana denna

function cleanPhoneNumber(phone) {
    if (!phone) return "";
    let cleaned = String(phone).replace(/\D/g, '');
    if (cleaned.startsWith('0')) {
        cleaned = '94' + cleaned.substring(1);
    }
    return cleaned;
}

// Active (non-archived) students helper
function getActiveStudents() {
    return students.filter(s => !s.archived);
}

// ========================================================
// 📥 DATA LOADING & SAVING (Google Apps Script Integration)
// ========================================================
async function loadData() {
    try {
        const res = await fetch(`${SCRIPT_URL}?token=${encodeURIComponent(API_TOKEN)}`);
        const data = await res.json();
        if (Array.isArray(data)) {
            students = data;
            renderStudents();
            checkBirthdays();
            if (typeof renderArchivedList === "function") {
                renderArchivedList();
            }
        } else if (data.error) {
            alert("⚠️ ආරක්ෂක දෝෂයක් (Security Error): " + data.error);
            console.error("Security Error:", data.error);
        }
    } catch (error) {
        console.error("Data Load Error:", error);
    }
}

async function saveData() {
    try {
        // FIX: "application/json" + no-cors = preflight fail wena nisa data save wenne ne.
        // "text/plain" simple request ekak nisa preflight eka yawanne ne — Apps Script
        // eka e.postData.contents walinma JSON eka read karannam.
        await fetch(`${SCRIPT_URL}?token=${encodeURIComponent(API_TOKEN)}`, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify(students)
        });
    } catch (error) {
        console.error("Data Save Error:", error);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    let currentMonthName = monthsOrder[new Date().getMonth()];
    let monthSelectEl = document.getElementById("monthSelect");
    if (monthSelectEl) {
        monthSelectEl.value = currentMonthName;
    }

    if (localStorage.getItem("theme") === "dark") {
        document.body.classList.add("dark-mode");
        let toggleBtn = document.querySelector(".dark-mode-toggle");
        if (toggleBtn) toggleBtn.innerText = "☀️";
    }

    loadData().then(() => {
        showSection('summarySection');
    }).catch(err => {
        console.error("Data loading error: ", err);
        showSection('summarySection');
    });
});

// ========================================================
// 🖥️ NAVIGATION & UI CONTROLLERS
// ========================================================
function showSection(sectionId) {
    document.querySelectorAll('.nav-section').forEach(section => {
        section.style.display = 'none';
    });
    let activeSection = document.getElementById(sectionId);
    if (activeSection) {
        activeSection.style.display = 'block';
    }

    const navButtons = document.querySelectorAll('.navbar button, .nav-btn');
    navButtons.forEach(btn => {
        let onclickAttr = btn.getAttribute('onclick') || "";
        if (onclickAttr.includes(`'${sectionId}'`) || onclickAttr.includes(`"${sectionId}"`)) {
            btn.classList.add("active");
        } else if (btn.classList.contains("nav-btn")) {
            btn.classList.remove("active");
        }
    });

    if (sectionId === "promoteSection" && typeof renderArchivedList === "function") {
        renderArchivedList();
    }
}

// ========================================================
// 👥 STUDENT RENDERING & CORE MANAGEMENT
// ========================================================
function renderStudents() {
    let list = document.getElementById("studentList");
    if (!list) return;

    let search = document.getElementById("searchBar").value.toLowerCase();
    let month = document.getElementById("monthSelect").value;
    let selectedGrade = document.getElementById("gradeFilter").value;
    let selectedGroup = document.getElementById("groupFilter").value;
    list.innerHTML = "";

    let currentMonthIdx = monthsOrder.indexOf(month);
    let activeStudents = getActiveStudents();

    // FIX: filter wada karanakota summary label eka "Filtered result" wenawa
    let isFiltered = (search !== "") || (selectedGrade !== "All") || (selectedGroup !== "All");

    let filteredList = activeStudents.filter(s => {
        let matchesSearch = (s.name || "").toLowerCase().includes(search);
        let matchesGrade = (selectedGrade === "All") || (s.grade === selectedGrade);
        let studentGroup = s.group || s.class || s.classGroup || "";
        let matchesGroup = (selectedGroup === "All") || (studentGroup === selectedGroup);

        let isAvailableInMonth = true;
        if (s.joinedMonth) {
            let joinedIdx = monthsOrder.indexOf(s.joinedMonth);
            if (currentMonthIdx < joinedIdx) {
                isAvailableInMonth = false;
            }
        }
        return matchesSearch && matchesGrade && matchesGroup && isAvailableInMonth;
    });

    filteredList.forEach((s) => {
        let sIdx = students.indexOf(s);
        let sameGradeStudents = activeStudents.filter(st => st.grade === s.grade);
        let rankedInGrade = [...sameGradeStudents].sort((a, b) => (b.marks?.[month] || 0) - (a.marks?.[month] || 0));
        // FIX: duplicate names wala rank eka galanawa nam — object reference eken compare karanawa
        let rank = rankedInGrade.findIndex(rs => rs === s) + 1;

        if (!s.attendance) s.attendance = {};
        if (!s.attendance[month]) s.attendance[month] = ["-", "-", "-", "-"];
        if (!s.fees) s.fees = {};
        if (!s.marks) s.marks = {};

        let isPaid = s.fees[month] === "Paid";
        let score = s.marks[month] || 0;

        let card = document.createElement("div");
        card.className = "student-card";
        card.style.borderLeft = isPaid ? "8px solid #27ae60" : "8px solid #e74c3c";

        let badge = "";
        if (score > 0) {
            if (rank === 1) badge = "🥇 1st Place";
            else if (rank === 2) badge = "🥈 2nd Place";
            else if (rank === 3) badge = "🥉 3rd Place";
        }

        card.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <h3>#${rank} - ${s.name} <span style="font-size:12px; color:#3498db;">(${s.grade || 'N/A'})</span></h3>
                ${badge ? `<span style="background:#f1c40f; color:black; padding:2px 8px; border-radius:10px; font-size:11px; font-weight:bold;">${badge}</span>` : ""}
            </div>
            <small>${s.group} | Fee: Rs.${s.fee}</small>
            ${isPaid && s.paymentDates && s.paymentDates[month] ? `<div style="font-size:11px; color:#27ae60; margin-top:3px;">✅ Paid on: ${s.paymentDates[month]}</div>` : ''}

            <div style="margin:10px 0;">
                ${s.attendance[month].map((a, i) => `<button class="att-btn ${a==='P'?'present':a==='A'?'absent':''}" onclick="mark(${sIdx},'${month}',${i})">${a}</button>`).join('')}
            </div>

            <div style="display:flex; gap:5px; margin-bottom:10px;">
                <input type="number" id="m-${sIdx}" value="${score}" placeholder="Marks" style="width:70px; margin:0; padding:5px;">
                <button onclick="saveMarks(${sIdx}, '${month}')" style="background:#34495e; width:auto; padding:5px 10px; font-size:12px;">Add Marks</button>
            </div>

            <div style="display:flex; gap:5px; margin-bottom:10px; flex-wrap:wrap;">
                <button onclick="togglePaid(${sIdx}, '${month}')" style="background:${isPaid?'#95a5a6':'#2ecc71'}; font-size:12px; padding:8px;">
                    ${isPaid ? 'Paid ✅' : 'Mark as Paid'}
                </button>
                <button onclick="send3WeekRemind(${sIdx}, '${month}')" style="background:#f39c12; font-size:12px; padding:8px;">⚠️ Remind</button>
                <button onclick="sendProgress(${sIdx}, '${month}')" style="background:#3498db; font-size:12px; padding:8px;">📊 Rank</button>
                <button onclick="send4WeekRemind(${sIdx}, '${month}')" style="background:#c0392b; font-size:12px; padding:8px;">🚨 4 Week Alert</button>
                <button onclick="downloadReportCard(${sIdx}, '${month}')" style="background:#16a085; font-size:12px; padding:8px; color:white; border:none; border-radius:4px; cursor:pointer;">📄 PDF Report</button>
                <button onclick="toggleExcused(${sIdx}, '${month}')" style="background:${s.fees[month]==='Excused'?'#8e44ad':'#9b59b6'}; font-size:12px; padding:8px; color:white; border:none; border-radius:4px; cursor:pointer;">
                ${s.fees[month] === 'Excused' ? '🚫 Excused' : 'Skip Pending'}
                </button>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px; border-top: 1px dashed #ddd; padding-top: 8px;">
                <button onclick="editStudent(${sIdx})" style="background:none; color:gray; border:none; font-size:11px; cursor:pointer;">📝 Edit Details</button>
                <button onclick="deleteStudent(${sIdx})" style="background:none; color:#e74c3c; border:none; font-size:11px; cursor:pointer; font-weight:bold;">🗑 Remove Student</button>
            </div>
        `;
        list.appendChild(card);
    });

    updatePendingList();
    updateIncomeSummary(filteredList, isFiltered);
}

async function saveMarks(sIdx, month) {
    if (!students[sIdx].marks) students[sIdx].marks = {};
    students[sIdx].marks[month] = document.getElementById(`m-${sIdx}`).value;
    await saveData();
    renderStudents();
}

async function mark(sIdx, month, wIdx) {
    let curr = students[sIdx].attendance[month][wIdx];
    students[sIdx].attendance[month][wIdx] = curr === "P" ? "A" : curr === "A" ? "-" : "P";
    await saveData();
    renderStudents();
}

function send3WeekRemind(idx, month) {
    let s = students[idx];
    let phone = cleanPhoneNumber(s.phone);
    if (!phone) { alert("දුරකථන අංකයක් නැත!"); return; }

    let msg = `දෙමාපියන්ගේ අවධානය පිණිසයි,\n\n` +
              `ඔබගේ දරුවා (*${s.name}*) *${month}* මාසය සඳහා පන්ති ගාස්තු ගෙවා ඇති බව පද්ධතියේ සටහන්ව නොමැත.\n\n` +
              `කරුණාකර ඒ පිළිබඳව සොයා බලන්න. ස්තූතියි!`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
}

function sendProgress(idx, month) {
    let s = students[idx];
    let phone = cleanPhoneNumber(s.phone);
    if (!phone) { alert("දුරකථන අංකයක් නැත!"); return; }

    let score = s.marks?.[month] || 0;
    let sameGradeStudents = getActiveStudents().filter(st => st.grade === s.grade);
    let rankedInGrade = [...sameGradeStudents].sort((a, b) => (b.marks?.[month] || 0) - (a.marks?.[month] || 0));

    // FIX: duplicate names — object reference eken compare
    let rank = rankedInGrade.findIndex(rs => rs === s) + 1;
    let first = rankedInGrade[0] ? (rankedInGrade[0].marks?.[month] || 0) : "0";
    let second = rankedInGrade[1] ? (rankedInGrade[1].marks?.[month] || 0) : "0";
    let third = rankedInGrade[2] ? (rankedInGrade[2].marks?.[month] || 0) : "0";

    let msg = `ශිෂ්‍යයා/ශිෂ්‍යාව: *${s.name}*\n` +
              `ශ්‍රේණිය: *${s.grade || 'N/A'}*\n` +
              `--------------------------\n` +
              `🏆 ඔබගේ දරුවා ලබාගත් ලකුණු: *${score}*\n` +
              `📊 පන්තියේ ස්ථානය (Rank): *${rank}*\n\n` +
              `📈 පන්තියේ ඉහළම දක්ෂතා (${s.grade}):\n` +
              `- 🥇 1 වන ස්ථානය: ${first}\n` +
              `- 🥈 2 වන ස්ථානය: ${second}\n` +
              `- 🥉 3 වන ස්ථානය: ${third}\n` +
              `--------------------------\n\n` +
              `ස්තුතියි!\n*Excellence Maths Class*`;

    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
}

// ========================================================
// 🚀 BULK QUEUE CONTROLLER & ACTIONS
// ========================================================
function startBulkQueue(list, title) {
    if (list.length === 0) {
        alert("ලිස්ට් එකේ යවන්න ළමයි කවුරුත් නැත!");
        return;
    }
    bulkQueue = list;
    bulkCurrentIndex = 0;
    bulkSkipped = 0;

    let modalTitle = document.getElementById("bulkModalTitle");
    if (modalTitle) modalTitle.innerText = title;

    let bulkModal = document.getElementById("bulkModal");
    if (bulkModal) bulkModal.style.display = "flex";

    updateBulkModalUI();
}

function updateBulkModalUI() {
    let total = bulkQueue.length;
    let current = bulkCurrentIndex;
    let percentage = total > 0 ? Math.round((current / total) * 100) : 0;

    let progressBar = document.getElementById("bulkProgressBar");
    if (progressBar) progressBar.style.width = percentage + "%";

    let statusDiv = document.getElementById("bulkModalStatus");
    let sendBtn = document.getElementById("bulkSendBtn");

    if (current < total) {
        let item = bulkQueue[current];
        if (statusDiv) {
            statusDiv.innerHTML = `<b>Progress:</b> (${current + 1}/${total}) sent<br>` +
                                  (bulkSkipped > 0 ? `<b style="color:#e67e22;">Skipped (no phone): ${bulkSkipped}</b><br>` : "") +
                                  `<b>Next Student:</b> ${item.student.name} (${item.student.phone || 'No phone'})`;
        }
        if (sendBtn) {
            sendBtn.style.display = "block";
            sendBtn.innerText = `🚀 Send to ${item.student.name}`;
        }
    } else {
        // FIX: phone naththam skip unu aya count ekath pennanawa
        if (statusDiv) {
            statusDiv.innerHTML = `<b>✅ සියලුම මැසේජ් යවා අවසන්!</b>` +
                                  (bulkSkipped > 0 ? `<br><span style="color:#e67e22;">⚠️ Phone number නැති නිසා ${bulkSkipped} දෙනෙක් skip කළා</span>` : "");
        }
        if (sendBtn) sendBtn.style.display = "none";
    }
}

function sendNextBulkMessage() {
    if (bulkCurrentIndex < bulkQueue.length) {
        let item = bulkQueue[bulkCurrentIndex];
        let phone = cleanPhoneNumber(item.student.phone);
        if (phone) {
            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(item.message)}`, '_blank');
        } else {
            bulkSkipped++;
        }
        bulkCurrentIndex++;
        updateBulkModalUI();
    }
}

function closeBulkModal() {
    let bulkModal = document.getElementById("bulkModal");
    if (bulkModal) bulkModal.style.display = "none";
    bulkQueue = [];
    bulkCurrentIndex = 0;
    bulkSkipped = 0;
}

// ========================================================
// 🎂 BIRTHDAY & BULK MESSAGING ACTIONS
// ========================================================
function sendBulkBirthdaysModal() {
    let today = new Date();
    let dateStr = (today.getMonth() + 1).toString().padStart(2, '0') + "-" + today.getDate().toString().padStart(2, '0');

    // FIX: includes() walata wada exact match — "2009-12-05" eke "09-12" substring eka
    // Sep 12 eke false alert ekak denne ne. slice(5) = "MM-DD" exact compare.
    let birthdaysToday = getActiveStudents().filter(s => {
        let bDay = s.birthday || s.dob || "";
        return bDay.slice(5) === dateStr;
    });

    let queue = birthdaysToday.map(s => {
        let msg = `🌟 *HAPPY BIRTHDAY!* 🌟\n\n` +
                  `ආදරණීය *${s.name}*,\n` +
                  `ඔබට ලැබුවාවූ උපන්දිනය වාසනාවන්ත, සතුට පිරුණු සුබ උපන්දිනයක් වේවා කියා ප්‍රාර්ථනා කරමි! 🎂✨\n\n` +
                  `ඉදිරි අධ්‍යාපන කටයුතු සහ සියලු හීන සැබෑ වේවා!\n\n` +
                  `මීට,\n*Thilina Sir*`;
        return { student: s, message: msg };
    });

    startBulkQueue(queue, "🎉 Birthday Wishes Queue");
}

function send4WeekRemind(idx, month) {
    let s = students[idx];
    let phone = cleanPhoneNumber(s.phone);
    if (!phone) {
        alert("මෙම සිසුවාට දුරකථන අංකයක් ඇතුළත් කර නැත!");
        return;
    }

    let msg = `ආදරණීය දෙමාපියනි, 🙏\n\n` +
              `ඔබගේ දරුවා (*${s.name}*) අපගේ පන්තියට නිතරම සහභාගී වන අයුරු දැකීම සතුටකි. ` +
              `කෙසේ වෙතත්, පසුගිය *${month}* මාසයට අදාළ පන්ති ගාස්තු ගෙවීම් පිළිබඳව තවමත් අපගේ පද්ධතියේ යාවත්කාලීන වී නැති බව කාරුණිකව මතක් කර සිටිමු.\n\n` +
              `ඔබ දැනටමත් එම ගෙවීම සිදු කර ඇත්නම්, කරුණාකර මෙම පණිවිඩය නොසලකා හරින්න. ` +
              `කිසියම් අපහසුතාවක් ඇත්නම් අපව දැනුවත් කරන මෙන් ඉල්ලා සිටිමි.\n\n` +
              `ස්තූතියි! 🌸\n*Excellence Maths Class*`;

    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
}

function sendBulkProgress() {
    let month = document.getElementById("monthSelect").value;
    let search = document.getElementById("searchBar").value.toLowerCase();
    let selectedGrade = document.getElementById("gradeFilter").value;
    let selectedGroup = document.getElementById("groupFilter").value;
    let currentMonthIdx = monthsOrder.indexOf(month);
    let activeStudents = getActiveStudents();

    let filtered = activeStudents.filter(s => {
        let matchesSearch = (s.name || "").toLowerCase().includes(search);
        let matchesGrade = (selectedGrade === "All") || (s.grade === selectedGrade);
        let studentGroup = s.group || s.class || s.classGroup || "";
        let matchesGroup = (selectedGroup === "All") || (studentGroup === selectedGroup);

        let isAvailableInMonth = true;
        if (s.joinedMonth) {
            let joinedIdx = monthsOrder.indexOf(s.joinedMonth);
            if (currentMonthIdx < joinedIdx) isAvailableInMonth = false;
        }
        return matchesSearch && matchesGrade && matchesGroup && isAvailableInMonth;
    });

    let queue = filtered.map(s => {
        let score = s.marks?.[month] || 0;
        let sameGradeStudents = activeStudents.filter(st => st.grade === s.grade);
        let rankedInGrade = [...sameGradeStudents].sort((a, b) => (b.marks?.[month] || 0) - (a.marks?.[month] || 0));
        let rank = rankedInGrade.findIndex(rs => rs === s) + 1;
        let first = rankedInGrade[0]?.marks?.[month] || 0;
        let second = rankedInGrade[1]?.marks?.[month] || 0;
        let third = rankedInGrade[2]?.marks?.[month] || 0;

        let msg = `ශිෂ්‍යයා/ශිෂ්‍යාව: *${s.name}*\n` +
                  `ශ්‍රේණිය: *${s.grade || 'N/A'}*\n` +
                  `--------------------------\n` +
                  `🏆 ඔබගේ දරුවා ලබාගත් ලකුණු: *${score}*\n` +
                  `📊 පන්තියේ ස්ථානය (Rank): *${rank}*\n\n` +
                  `📈 පන්තියේ ඉහළම දක්ෂතා (${s.grade}):\n` +
                  `- 🥇 1 වන ස්ථානය: ${first}\n` +
                  `- 🥈 2 වන ස්ථානය: ${second}\n` +
                  `- 🥉 3 වන ස්ථානය: ${third}\n` +
                  `--------------------------\n\n` +
                  `ස්තුතියි!\n*Excellence Maths Class*`;

        return { student: s, message: msg };
    });

    startBulkQueue(queue, "📊 Bulk Progress Reports");
}

function sendBulk3WeekReminders() {
    let month = document.getElementById("monthSelect").value;
    let search = document.getElementById("searchBar").value.toLowerCase();
    let selectedGrade = document.getElementById("gradeFilter").value;
    let selectedGroup = document.getElementById("groupFilter").value;
    let currentMonthIdx = monthsOrder.indexOf(month);

    let filtered = getActiveStudents().filter(s => {
        let matchesSearch = (s.name || "").toLowerCase().includes(search);
        let matchesGrade = (selectedGrade === "All") || (s.grade === selectedGrade);
        let studentGroup = s.group || s.class || s.classGroup || "";
        let matchesGroup = (selectedGroup === "All") || (studentGroup === selectedGroup);

        let attendanceCount = (s.attendance?.[month] || []).filter(a => a === "P").length;
        let isUnpaid = (s.fees?.[month] !== "Paid" && s.fees?.[month] !== "Excused");

        let isAvailableInMonth = true;
        if (s.joinedMonth) {
            let joinedIdx = monthsOrder.indexOf(s.joinedMonth);
            if (currentMonthIdx < joinedIdx) isAvailableInMonth = false;
        }
        return matchesSearch && matchesGrade && matchesGroup && attendanceCount >= 3 && isUnpaid && isAvailableInMonth;
    });

    let queue = filtered.map(s => {
        let msg = `දෙමාපියන්ගේ අවධානය පිණිසයි,\n\n` +
                  `ඔබගේ දරුවා (*${s.name}*) *${month}* මාසයේ සති 3ක් හෝ ඊට වැඩි ප්‍රමාණයක් පන්තියට පැමිණ ඇතත්, අදාළ මාසය සඳහා ගාස්තු ගෙවා ඇති බව පද්ධතියේ සටහන්ව නොමැත.\n\n` +
                  `කරුණාකර ඒ පිළිබඳව සොයා බලන්න. ස්තූතියි!`;
        return { student: s, message: msg };
    });

    startBulkQueue(queue, "⚠️ 3-Week Reminders");
}

function sendBulk4WeekReminders() {
    let month = document.getElementById("monthSelect").value;
    let currentMonthIdx = monthsOrder.indexOf(month);

    let filtered = getActiveStudents().filter(s => {
        let attendanceCount = (s.attendance?.[month] || []).filter(a => a === "P").length;
        let isUnpaid = (s.fees?.[month] !== "Paid" && s.fees?.[month] !== "Excused");

        let isAvailableInMonth = true;
        if (s.joinedMonth) {
            let joinedIdx = monthsOrder.indexOf(s.joinedMonth);
            if (currentMonthIdx < joinedIdx) isAvailableInMonth = false;
        }
        return attendanceCount >= 4 && isUnpaid && isAvailableInMonth;
    });

    let queue = filtered.map(s => {
        let msg = `*විශේෂ මතක් කිරීමයි - Excellence Maths Class*\n\n` +
                  `දරුවා: *${s.name}*\n` +
                  `ඔබගේ දරුවා ${month} මාසයේ සති 4ක්ම පන්තියට පැමිණ ඇතත්, ගාස්තු ගෙවා ඇති බව සටහන්ව නැත. කරුණාකර මේ පිළිබඳව සොයා බලන්න. ස්තූතියි!`;
        return { student: s, message: msg };
    });

    startBulkQueue(queue, "🚨 4-Week Alerts");
}

function sendCustomBulkMessage() {
    let msgText = document.getElementById("customBulkMsg").value.trim();
    if (msgText === "") {
        alert("කරුණාකර යැවීමට අවශ්‍ය මැසේජ් එක ඇතුළත් කරන්න!");
        return;
    }

    let month = document.getElementById("monthSelect").value;
    let search = document.getElementById("searchBar").value.toLowerCase();
    let selectedGrade = document.getElementById("gradeFilter").value;
    let selectedGroup = document.getElementById("groupFilter").value;
    let currentMonthIdx = monthsOrder.indexOf(month);

    let filtered = getActiveStudents().filter(s => {
        let matchesSearch = (s.name || "").toLowerCase().includes(search);
        let matchesGrade = (selectedGrade === "All") || (s.grade === selectedGrade);
        let studentGroup = s.group || s.class || s.classGroup || "";
        let matchesGroup = (selectedGroup === "All") || (studentGroup === selectedGroup);

        let isAvailableInMonth = true;
        if (s.joinedMonth) {
            let joinedIdx = monthsOrder.indexOf(s.joinedMonth);
            if (currentMonthIdx < joinedIdx) isAvailableInMonth = false;
        }
        return matchesSearch && matchesGrade && matchesGroup && isAvailableInMonth;
    });

    let queue = filtered.map(s => {
        let formattedMsg = `ආදරණීය දෙමාපියන්ගේ / දරුවාගේ (*${s.name}*) අවධානය පිණිසයි,\n\n` +
                           `${msgText}\n\n` +
                           `ස්තූතියි!\n*Thilina Sir*`;
        return { student: s, message: formattedMsg };
    });

    startBulkQueue(queue, "📢 Custom Notice Broadcast");
}

// ========================================================
// 📊 PENDING LIST & INCOME SUMMARY
// ========================================================
function updatePendingList() {
    let month = document.getElementById("monthSelect").value;
    let selectedGrade = document.getElementById("gradeFilter").value;
    let selectedGroup = document.getElementById("groupFilter").value;
    let display = document.getElementById("pendingDisplay");
    if (!display) return;
    display.innerHTML = "";

    let currentMonthIdx = monthsOrder.indexOf(month);
    let activeStudents = getActiveStudents();

    let groupsToShow = (selectedGroup === "All")
        ? [...new Set(activeStudents.map(s => s.group || s.class || s.classGroup).filter(g => g && g.trim() !== ""))]
        : [selectedGroup];

    groupsToShow.forEach(groupName => {
        let unpaid = activeStudents.filter(s => {
            let studentGroup = s.group || s.class || s.classGroup || "";
            let matchesGroup = studentGroup === groupName;
            let matchesGrade = (selectedGrade === "All") || (s.grade === selectedGrade);
            let isUnpaid = (!s.fees || (s.fees[month] !== "Paid" && s.fees[month] !== "Excused"));

            let isAvailableInMonth = true;
            if (s.joinedMonth) {
                let joinedIdx = monthsOrder.indexOf(s.joinedMonth);
                if (currentMonthIdx < joinedIdx) isAvailableInMonth = false;
            }
            return matchesGroup && matchesGrade && isUnpaid && isAvailableInMonth;
        });

        if (unpaid.length > 0) {
            let namesList = unpaid.map((s, i) => `${i+1}. ${s.name} (${s.grade || 'N/A'})`).join("\n");
            let waMsg = `*⚠️ PENDING PAYMENTS - ${groupName} ${selectedGrade !== "All" ? `(${selectedGrade})` : ""}*\n` +
                        `*Month:* ${month}\n` +
                        `--------------------------\n` +
                        `${namesList}\n` +
                        `--------------------------\n` +
                        `කරුණාකර ගාස්තු ගෙවා ඇත්නම් දැනුම් දෙන්න. ස්තූතියි!`;

            let safeMsg = encodeURIComponent(waMsg).replace(/"/g, '&quot;');

            let div = document.createElement("div");
            div.style.padding = "10px";
            div.style.borderBottom = "1px solid #ddd";
            div.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <small><b>📌 ${groupName} ${selectedGrade !== "All" ? `(${selectedGrade})` : ""}</b></small>
                    <span style="font-size:10px; color:#e74c3c; font-weight:bold;">${unpaid.length} Pending</span>
                </div>
                <pre style="font-size:11px; background:#f9f9f9; padding:8px; border-radius:4px; margin:8px 0; border:1px solid #eee; color: black;">${namesList}</pre>
                <button class="copy-pending-btn" data-msg="${safeMsg}" style="background:#25D366; font-size:11px; padding:6px; width:100%; border-radius:5px; color:white; border:none; cursor:pointer;">📋 Copy ${groupName} List</button>
            `;

            div.querySelector(".copy-pending-btn").addEventListener("click", function() {
                copyToClipboard(this.getAttribute("data-msg"));
            });

            display.appendChild(div);
        }
    });

    if (display.innerHTML === "") {
        display.innerHTML = "<p style='font-size:12px; color:gray; text-align:center; padding:10px;'>තෝරාගත් ශ්‍රේණිය/පන්තිය සඳහා සියලුම දෙනා ගෙවීම් කර ඇත. ✅</p>";
    }
}

// FIX: isFiltered parameter ekak — filter wada karanakota label eka "Filtered result" wenawa
function updateIncomeSummary(dataToShow, isFiltered) {
    let listToCalculate = dataToShow || getActiveStudents();
    let month = document.getElementById("monthSelect").value;
    let summaryMonthLabel = document.getElementById("summaryMonth");
    if (summaryMonthLabel) summaryMonthLabel.innerText = month;

    let totalExpected = 0;
    let totalCollected = 0;
    let counts = {};

    listToCalculate.forEach(s => {
        if (s.archived) return;
        let fee = parseFloat(s.fee) || 0;
        if (!s.fees || s.fees[month] !== "Excused") {
            totalExpected += fee;
        }
        if (s.fees && s.fees[month] === "Paid") {
            totalCollected += fee;
        }
        let g = s.grade || "N/A";
        counts[g] = (counts[g] || 0) + 1;
    });

    let totalPending = totalExpected - totalCollected;

    let te = document.getElementById("totalExpected");
    let tc = document.getElementById("totalCollected");
    let tp = document.getElementById("totalPending");
    let tsc = document.getElementById("totalStudentsCount");
    let tsl = document.getElementById("studentsLabelSub");

    if (te) te.innerText = `Rs. ${totalExpected.toLocaleString()}`;
    if (tc) tc.innerText = `Rs. ${totalCollected.toLocaleString()}`;
    if (tp) tp.innerText = `Rs. ${totalPending.toLocaleString()}`;
    if (tsc) tsc.innerText = listToCalculate.filter(s => !s.archived).length;
    if (tsl) tsl.innerText = isFiltered ? "Filtered result" : "Enrolled";

    let gradeHtml = Object.keys(counts)
        .sort()
        .map(g => `<span>${g}: ${counts[g]}</span>`)
        .join("");

    let gc = document.getElementById("gradeCounts");
    if (gc) gc.innerHTML = gradeHtml;
}

// ========================================================
// 💳 PAYMENTS, EXCUSED & STUDENT MANIPULATION
// ========================================================
async function togglePaid(idx, month) {
    let s = students[idx];
    if (!s.fees) s.fees = {};
    if (!s.paymentDates) s.paymentDates = {};

    if (s.fees[month] === "Paid") {
        s.fees[month] = "Unpaid";
        delete s.paymentDates[month];
    } else {
        s.fees[month] = "Paid";
        let now = new Date();
        let dateString = now.toLocaleDateString('en-GB') + " - " + now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        s.paymentDates[month] = dateString;

        let phone = cleanPhoneNumber(s.phone);
        if (phone) {
            let receiptNo = "RCPT-" + Date.now().toString().slice(-6);
            let msg = `━━━━━━━━━━━━━━━━━━━━\n🌟 *EXCELLENCE MATHS CLASS* 🌟\n━━━━━━━━━━━━━━━━━━━━\n*DATE:* ${dateString}\n*RECEIPT NO:* #${receiptNo}\n━━━━━━━━━━━━━━━━━━━━\n*NAME:* ${s.name}\n*GRADE:* ${s.grade || 'N/A'}\n*MONTH:* ${month}\n*FEE:* Rs. ${s.fee}.00\n━━━━━━━━━━━━━━━━━━━━\n*STATUS:* ✅ *SUCCESSFULLY PAID*\n━━━━━━━━━━━━━━━━━━━━\nස්තූතියි! පන්තියේදී හමුවෙමු.`;
            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
        }
    }

    await saveData();
    renderStudents();
}

async function toggleExcused(idx, month) {
    let s = students[idx];
    if (!s.fees) s.fees = {};
    s.fees[month] = s.fees[month] === 'Excused' ? 'Unpaid' : 'Excused';
    await saveData();
    renderStudents();
}

function editStudent(idx) {
    let s = students[idx];
    document.getElementById("studentName").value = s.name;
    document.getElementById("studentDOB").value = s.dob || s.birthday || "";
    document.getElementById("parentPhone").value = s.phone;
    document.getElementById("studentGrade").value = s.grade || "";
    document.getElementById("group").value = s.group;
    document.getElementById("monthlyFee").value = s.fee;
    document.getElementById("editIdx").value = idx;

    document.getElementById("formTitle").innerText = "📝 Edit Student";

    // FIX: form eka fill unath user Student List ekema innawa — form section eka open karanawa
    showSection('addStudentSection');
    window.scrollTo(0, 0);
}

async function addOrUpdateStudent() {
    let name = document.getElementById("studentName").value;
    let dob = document.getElementById("studentDOB").value;
    let phone = document.getElementById("parentPhone").value;
    let grade = document.getElementById("studentGrade").value;
    let group = document.getElementById("group").value;
    let fee = document.getElementById("monthlyFee").value;
    let editIdx = document.getElementById("editIdx").value;

    let currentMonth = document.getElementById("monthSelect").value;

    if (name === "" || phone === "") { alert("සම්පූර්ණ විස්තර ඇතුළත් කරන්න"); return; }

    if (editIdx === "") {
        students.push({
            name, phone, grade, group, fee, dob, birthday: dob,
            joinedMonth: currentMonth,
            marks: {}, attendance: {}, fees: {}
        });
    } else {
        let existingJoinedMonth = students[editIdx].joinedMonth || currentMonth;

        students[editIdx].name = name;
        students[editIdx].dob = dob;
        students[editIdx].birthday = dob;
        students[editIdx].phone = phone;
        students[editIdx].grade = grade;
        students[editIdx].group = group;
        students[editIdx].fee = fee;
        students[editIdx].joinedMonth = existingJoinedMonth;

        if (!students[editIdx].marks) students[editIdx].marks = {};
        if (!students[editIdx].attendance) students[editIdx].attendance = {};
        if (!students[editIdx].fees) students[editIdx].fees = {};

        document.getElementById("editIdx").value = "";
        document.getElementById("formTitle").innerText = "+ Add Student";
    }

    await saveData();
    renderStudents();
    checkBirthdays();

    document.getElementById("studentName").value = "";
    document.getElementById("studentDOB").value = "";
    document.getElementById("parentPhone").value = "";
    document.getElementById("monthlyFee").value = "";
}

async function deleteStudent(idx) {
    let s = students[idx];
    if (confirm(`ඔබට "${s.name}" ශිෂ්‍යයාව පද්ධතියෙන් ඉවත් කිරීමට අවශ්‍ය බව සහතිකද?`)) {
        students.splice(idx, 1);
        await saveData();
        renderStudents();
        checkBirthdays();
    }
}

// ========================================================
// 🎂 BIRTHDAYS & NOTIFICATIONS
// ========================================================
function checkBirthdays() {
    let today = new Date();
    let dateStr = (today.getMonth() + 1).toString().padStart(2, '0') + "-" + today.getDate().toString().padStart(2, '0');
    let alertDiv = document.getElementById("birthdayAlert");
    if (!alertDiv) return;

    // FIX: slice(5) exact match — "2009-12-05" eke "09-12" false positive eka nathara
    let birthdaysToday = getActiveStudents().filter(s => {
        let bDay = s.birthday || s.dob || "";
        return bDay.slice(5) === dateStr;
    });

    if (birthdaysToday.length > 0) {
        let itemsHtml = birthdaysToday.map(s => {
            let sIdx = students.indexOf(s);
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; background:white; padding:10px 12px; margin-top:8px; border-radius:8px; border:1px solid #ffe0b2; color:black;">
                    <div>
                        <b style="font-size:14px;">🎂 ${s.name}</b> <br>
                        <small style="color:gray;">📞 ${s.phone || 'No phone'}</small>
                    </div>
                    <button onclick="sendSingleBirthdayWish(${sIdx})" style="background:#25D366; color:white; border:none; padding:8px 14px; border-radius:6px; cursor:pointer; font-weight:bold; font-size:12px;">
                        📲 Wish ${s.name.split(' ')[0]}
                    </button>
                </div>
            `;
        }).join("");

        alertDiv.innerHTML = `
            <div style="background:#fff3e0; padding:15px; border-radius:12px; border:1px dashed #ff9800;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <h4 style="margin:0; color:#e67e22; font-size:15px;">🎉 Today's Birthdays (${birthdaysToday.length}) 🎂</h4>
                    <button onclick="sendBulkBirthdaysModal()" style="background:#8e44ad; color:white; border:none; padding:6px 12px; border-radius:6px; cursor:pointer; font-weight:bold; font-size:12px;">
                        🚀 Send All (Modal)
                    </button>
                </div>
                ${itemsHtml}
            </div>
        `;
        alertDiv.style.display = "block";
    } else {
        alertDiv.style.display = "none";
    }
}

function sendSingleBirthdayWish(idx) {
    let s = students[idx];
    let phone = cleanPhoneNumber(s.phone);
    if (!phone) {
        alert("මෙම සිසුවාට දුරකථන අංකයක් ඇතුළත් කර නැත!");
        return;
    }
    let msg = `🌟 *HAPPY BIRTHDAY!* 🌟\n\n` +
              `ආදරණීය *${s.name}*,\n` +
              `ඔබට ලැබුවාවූ උපන්දිනය වාසනාවන්ත, සතුට පිරුණු සුබ උපන්දිනයක් වේවා කියා ප්‍රාර්ථනා කරමි! 🎂✨\n\n` +
              `ඉදිරි අධ්‍යාපන කටයුතු සහ සියලු හීන සැබෑ වේවා!\n\n` +
              `මීට,\n*Thilina Sir*`;

    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
}

// ========================================================
// 📁 BACKUP, UTILITIES & PDF REPORT GENERATION
// ========================================================
function exportToExcel() {
    // FIX: CSV injection / quotes escape — names wala " thiyenawa nam CSV break wenne ne
    const esc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    let csvContent = "data:text/csv;charset=utf-8,\uFEFFName,Phone,Grade,Group,Monthly Fee\n";
    getActiveStudents().forEach(s => {
        csvContent += `${esc(s.name)},${esc(s.phone)},${esc(s.grade)},${esc(s.group)},${esc(s.fee)}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "Student_List_Backup.csv");
    document.body.appendChild(link);
    link.click();
    link.remove();
}

function exportJSONBackup() {
    let dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(students, null, 2));
    let downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `Class_Manager_Backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
}

function importJSONBackup(event) {
    let file = event.target.files[0];
    if (!file) return;

    let reader = new FileReader();
    reader.onload = async function(e) {
        try {
            let importedData = JSON.parse(e.target.result);
            if (Array.isArray(importedData)) {
                if (confirm("ඔබට තහවුරුද? දැනට ඇති Data සියල්ල වෙනුවට මෙම Backup එක Load වේ!")) {
                    students = importedData;
                    await saveData();
                    renderStudents();
                    checkBirthdays();
                    if (typeof renderArchivedList === "function") renderArchivedList();
                    alert("Data successfully restored! (දත්ත සාර්ථකව Restore කරන ලදී!)");
                    event.target.value = "";
                }
            } else {
                alert("Invalid data format. Please upload a valid Backup JSON.");
            }
        } catch (error) {
            alert("Error reading file! (ෆයිල් එක කියවීමේදී දෝෂයක්!)");
            console.error("Import Error:", error);
        }
    };
    reader.readAsText(file);
}

function downloadReportCard(idx, month) {
    let s = students[idx];
    let score = s.marks?.[month] || 0;

    let attendanceArray = s.attendance?.[month] || ["-", "-", "-", "-"];
    let presentCount = attendanceArray.filter(a => a === "P").length;

    let sameGradeStudents = getActiveStudents().filter(st => st.grade === s.grade);
    let rankedInGrade = [...sameGradeStudents].sort((a, b) => (b.marks?.[month] || 0) - (a.marks?.[month] || 0));
    let rank = rankedInGrade.findIndex(rs => rs === s) + 1;

    let printDiv = document.createElement("div");
    printDiv.style.padding = "30px";
    printDiv.style.fontFamily = "sans-serif";
    printDiv.style.color = "#333";
    printDiv.innerHTML = `
        <div style="text-align: center; border-bottom: 2px solid #2980b9; padding-bottom: 10px; margin-bottom: 20px;">
            <h1 style="color: #2980b9; margin: 0;">EXCELLENCE MATHS CLASS</h1>
            <h3 style="margin: 5px 0;">Student Progress Report - ${month}</h3>
        </div>
        <div style="font-size: 16px; line-height: 1.8;">
            <p><b>Student Name:</b> ${s.name}</p>
            <p><b>Grade:</b> ${s.grade || 'N/A'}</p>
            <p><b>Group/Class:</b> ${s.group || 'N/A'}</p>
        </div>
        <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
            <tr style="background: #f2f2f2;">
                <th style="border: 1px solid #ddd; padding: 12px; text-align: left;">Subject / Criteria</th>
                <th style="border: 1px solid #ddd; padding: 12px; text-align: center;">Details</th>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 12px;">Monthly Marks</td>
                <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-weight: bold; font-size: 18px;">${score}</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 12px;">Class Rank</td>
                <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-weight: bold;">${rank}</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 12px;">Attendance</td>
                <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-weight: bold;">${presentCount} / 4 Days</td>
            </tr>
            <tr>
                <td style="border: 1px solid #ddd; padding: 12px;">Fee Status</td>
                <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-weight: bold; color: ${s.fees?.[month] === "Paid" ? "green" : "red"};">${s.fees?.[month] || "Unpaid"}</td>
            </tr>
        </table>
        <div style="margin-top: 60px; text-align: right;">
            <p>.......................................</p>
            <p><b>Thilina Sir (Signature)</b></p>
        </div>
    `;

    let opt = {
        margin: 10,
        filename: `${s.name}_${month}_Report.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(printDiv).save();
}

function copyToClipboard(encodedMsg) {
    navigator.clipboard.writeText(decodeURIComponent(encodedMsg)).then(() => alert("Copied!"));
}

function toggleDarkMode() {
    document.body.classList.toggle("dark-mode");
    const btn = document.querySelector(".dark-mode-toggle");

    if (document.body.classList.contains("dark-mode")) {
        btn.innerText = "☀️";
        localStorage.setItem("theme", "dark");
    } else {
        btn.innerText = "🌙";
        localStorage.setItem("theme", "light");
    }
}

// ========================================================
// 🎓 BULK GRADE PROMOTION & ARCHIVE SYSTEM
// ========================================================
async function promoteAllGrades() {
    if (!Array.isArray(students) || students.length === 0) {
        alert("සිසුන්ගේ දත්ත හමු නොවීය.");
        return;
    }

    const promotionRules = {
        "Grade 6":  { nextGrade: "Grade 7",  inputId: "feeGrade7" },
        "Grade 7":  { nextGrade: "Grade 8",  inputId: "feeGrade8" },
        "Grade 8":  { nextGrade: "Grade 9",  inputId: "feeGrade9" },
        "Grade 9":  { nextGrade: "Grade 10", inputId: "feeGrade10" },
        "Grade 10": { nextGrade: "Grade 11", inputId: "feeGrade11" }
    };

    const candidates = students.filter(s => !s.archived && Boolean(promotionRules[(s.grade || "").trim()]));
    if (candidates.length === 0) {
        alert("මාරු කිරීමට ගැලපෙන Grade දත්ත හමු නොවීය.");
        return;
    }

    if (!confirm(`සිසුන් ${candidates.length} දෙනෙකු ඊළඟ ශ්‍රේණිවලට මාරු කර ගාස්තු යාවත්කාලීන කරන්නද?`)) {
        return;
    }

    // FIX: localStorage quota error (5MB+) catch karanawa — promote eka madata hang wenne ne
    const backupSnapshot = JSON.stringify(students);
    try {
        localStorage.setItem("class_manager_pre_promote_backup", backupSnapshot);
    } catch (e) {
        console.warn("Undo backup save failed (storage full):", e);
        if (!confirm("⚠️ Undo backup එක save වෙන්නේ නැත (data එක ලොකුයි). ඒ වුණත් Promote එක continue කරන්නද?")) {
            return;
        }
    }

    let promotedCount = 0;
    students.forEach(student => {
        if (student.archived) return;

        const currentGrade = (student.grade || "").trim();
        const rule = promotionRules[currentGrade];
        if (!rule) return;

        const inputEl = document.getElementById(rule.inputId);
        const rawFee = inputEl ? inputEl.value.trim() : "";
        const nextFee = rawFee !== "" ? rawFee : (student.fee ?? "");

        if (typeof student.group === "string" && student.group.includes(currentGrade)) {
            student.group = student.group.replaceAll(currentGrade, rule.nextGrade);
        }

        student.grade = rule.nextGrade;
        student.fee = String(nextFee);
        promotedCount++;
    });

    await saveData();
    renderStudents();
    renderArchivedList();
    alert(`සාර්ථකයි! සිසුන් ${promotedCount} දෙනෙක් update වුණා.`);
}

// FIX: "2026 set" kiyana O/L studentsfah archive karanna checkbox option ekak
async function archiveGrade11Students() {
    if (!Array.isArray(students) || students.length === 0) return;

    const include2026Set = document.getElementById("archive2026Set")?.checked || false;

    const grade11Active = students.filter(s => !s.archived && (s.grade || "").trim() === "Grade 11");
    const set2026Active = include2026Set
        ? students.filter(s => !s.archived && (s.grade || "").trim() === "2026 set")
        : [];

    const totalToArchive = grade11Active.length + set2026Active.length;
    if (totalToArchive === 0) {
        alert("Archive කිරීමට active Grade 11 / 2026 set සිසුන් නැත.");
        return;
    }

    const label = include2026Set ? "Grade 11 + 2026 set" : "Grade 11";
    if (!confirm(`${label} සිසුන් ${totalToArchive} දෙනෙක් Passed / Archived ලෙස වෙන් කරන්නද?`)) return;

    const yearLabel = new Date().getFullYear();
    [...grade11Active, ...set2026Active].forEach(s => {
        s.archived = true;
        s.archivedYear = yearLabel;
    });

    await saveData();
    renderStudents();
    renderArchivedList();
    alert(`සිසුන් ${totalToArchive} දෙනෙක් Archive කරන ලදී.`);
}

async function unarchiveStudent(index) {
    if (!students[index]) return;
    delete students[index].archived;
    delete students[index].archivedYear;

    await saveData();
    renderStudents();
    renderArchivedList();
}

function toggleArchivedList() {
    const box = document.getElementById("archivedListBox");
    if (!box) return;
    box.style.display = (box.style.display === "none") ? "block" : "none";
    renderArchivedList();
}

function renderArchivedList() {
    const countEl = document.getElementById("archivedCount");
    const box = document.getElementById("archivedListBox");
    if (!Array.isArray(students)) return;

    const archivedItems = students
        .map((s, idx) => ({ s, idx }))
        .filter(item => item.s.archived);

    if (countEl) countEl.innerText = archivedItems.length;
    if (!box) return;

    if (archivedItems.length === 0) {
        box.innerHTML = `<p style="font-size:13px; color:var(--text-muted);">Archived සිසුන් කිසිවෙකු නැත.</p>`;
        return;
    }

    box.innerHTML = archivedItems.map(({ s, idx }) => `
        <div class="student-card" style="opacity:0.9;">
            <h3>${s.name || "Unnamed"} <span>Archived ${s.archivedYear || ""}</span></h3>
            <small>Grade: ${s.grade || "-"} | Group: ${s.group || "-"} | Phone: ${s.phone || "-"}</small>
            <button type="button" onclick="unarchiveStudent(${idx})" style="width:auto; padding:8px 14px; font-size:13px; background:#16a34a;">
                ♻️ Restore to Active
            </button>
        </div>
    `).join("");
}

async function restorePrePromoteBackup() {
    const saved = localStorage.getItem("class_manager_pre_promote_backup");
    if (!saved) {
        alert("Undo කිරීමට backup එකක් සොයාගත නොහැක.");
        return;
    }
    if (!confirm("Promote කිරීමට පෙර තිබූ data නැවත restore කරන්නද?")) return;

    students = JSON.parse(saved);
    await saveData();
    renderStudents();
    renderArchivedList();
    alert("පෙර තිබූ දත්ත නැවත restore කරන ලදී.");
}
