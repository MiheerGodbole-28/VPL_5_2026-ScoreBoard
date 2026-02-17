// ========================================
// FIREBASE CONFIGURATION
// ======================================== 
// REPLACE THIS CONFIG WITH YOUR FIREBASE PROJECT CONFIG
const firebaseConfig = {
  apiKey: "AIzaSyAtxGy1OathV74xTUwulJcFxelfZCtXqq8",
  authDomain: "vpl-scoreboard.firebaseapp.com",
  projectId: "vpl-scoreboard",
  storageBucket: "vpl-scoreboard.firebasestorage.app",
  messagingSenderId: "906901715138",
  appId: "1:906901715138:web:f4ebbde389226fc61b235b",
  measurementId: "G-50C5TG99E6"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// ========================================
// GLOBAL VARIABLES
// ========================================
let currentUser = null;
let isAdmin = false;
let refreshTimer = null;
let currentMatchId = null;
let currentScoringMatch = null;
let lastBalls = [];

// ========================================
// INITIALIZATION
// ========================================
document.addEventListener('DOMContentLoaded', function() {
    console.log('Cricket Tournament App Initialized');
    
    // Auth state observer
    auth.onAuthStateChanged(function(user) {
        if (user) {
            currentUser = user;
            isAdmin = true;
            showAdminUI();
            stopAutoRefresh();
            loadAllData();
        } else {
            currentUser = null;
            isAdmin = false;
            hideAdminUI();
            startAutoRefresh();
            loadPublicData();
        }
    });

    // Event Listeners
    setupEventListeners();
    
    // Load initial data
    loadPublicData();
});

// ========================================
// EVENT LISTENERS SETUP
// ========================================
function setupEventListeners() {
    // Navigation tabs
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const tab = this.getAttribute('data-tab');
            switchTab(tab);
        });
    });

    // Mobile menu toggle
    document.getElementById('mobileMenuToggle').addEventListener('click', toggleMobileMenu);

    // Login/Logout
    document.getElementById('loginBtn').addEventListener('click', openLoginModal);
    document.getElementById('logoutBtn').addEventListener('click', logout);
    document.querySelector('.close-modal').addEventListener('click', closeLoginModal);
    document.getElementById('loginForm').addEventListener('submit', handleLogin);

    // Team Management
    document.getElementById('addTeamForm').addEventListener('submit', handleAddTeam);
    document.getElementById('addPlayerForm').addEventListener('submit', handleAddPlayer);

    // Match Management
    document.getElementById('addMatchForm').addEventListener('submit', handleAddMatch);

    // Scoring Interface
    document.getElementById('scoringMatchSelect').addEventListener('change', handleScoringMatchSelect);
    document.getElementById('confirmTossBtn').addEventListener('click', confirmToss);
    document.getElementById('startInningsBtn').addEventListener('click', startInnings);
    document.getElementById('endInningsBtn').addEventListener('click', endInnings);
    document.getElementById('endMatchBtn').addEventListener('click', endMatch);
    document.getElementById('confirmBatsmenBtn').addEventListener('click', confirmBatsmen);
    document.getElementById('confirmBowlerBtn').addEventListener('click', confirmBowler);
    document.getElementById('strikeChangeBtn').addEventListener('click', changeStrike);
    document.getElementById('changeBowlerBtn').addEventListener('click', showChangeBowler);
    document.getElementById('wicketBtn').addEventListener('click', showWicketModal);
    document.getElementById('undoBtn').addEventListener('click', undoLastBall);
    document.getElementById('cancelWicketBtn').addEventListener('click', closeWicketModal);
    document.getElementById('wicketForm').addEventListener('submit', handleWicket);

    // Run buttons
    document.querySelectorAll('.run-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const runs = parseInt(this.getAttribute('data-runs'));
            recordBall(runs, false, null);
        });
    });

    // Extra buttons
    document.querySelectorAll('.extra-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const extraType = this.getAttribute('data-extra');
            handleExtra(extraType);
        });
    });

    // Close modal on outside click
    window.addEventListener('click', function(e) {
        const loginModal = document.getElementById('loginModal');
        if (e.target === loginModal) {
            closeLoginModal();
        }
    });
}

// ========================================
// MOBILE MENU TOGGLE
// ========================================
function toggleMobileMenu() {
    const nav = document.getElementById('mainNav');
    const toggle = document.getElementById('mobileMenuToggle');
    
    nav.classList.toggle('mobile-open');
    toggle.classList.toggle('active');
}

// ========================================
// TAB SWITCHING
// ========================================
function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

    document.getElementById(tabName + 'Tab').classList.add('active');
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

    document.getElementById('mainNav').classList.remove('mobile-open');
    document.getElementById('mobileMenuToggle').classList.remove('active');

    if (tabName === 'live') loadLiveMatches();
    else if (tabName === 'points') loadPointsTable();
    else if (tabName === 'stats') loadStats();
    else if (tabName === 'previous') loadPreviousMatches();
    else if (tabName === 'teams') loadTeamsManagement();
    else if (tabName === 'matches') loadMatchesManagement();
    else if (tabName === 'scoring') loadScoringInterface();
}

// ========================================
// UI VISIBILITY CONTROL
// ========================================
function showAdminUI() {
    document.getElementById('loginBtn').classList.add('hidden');
    document.getElementById('logoutBtn').classList.remove('hidden');
    document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden'));
    document.getElementById('refreshIndicator').classList.add('hidden');
}

function hideAdminUI() {
    document.getElementById('loginBtn').classList.remove('hidden');
    document.getElementById('logoutBtn').classList.add('hidden');
    document.querySelectorAll('.admin-only').forEach(el => el.classList.add('hidden'));
    document.getElementById('refreshIndicator').classList.remove('hidden');
}

// ========================================
// AUTHENTICATION
// ========================================
function openLoginModal() {
    document.getElementById('loginModal').classList.remove('hidden');
}

function closeLoginModal() {
    document.getElementById('loginModal').classList.add('hidden');
    document.getElementById('loginForm').reset();
    document.getElementById('loginMessage').textContent = '';
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    const messageEl = document.getElementById('loginMessage');

    try {
        await auth.signInWithEmailAndPassword(email, password);
        messageEl.style.color = 'green';
        messageEl.textContent = 'Login successful!';
        setTimeout(closeLoginModal, 1000);
    } catch (error) {
        messageEl.style.color = 'red';
        messageEl.textContent = 'Login failed: ' + error.message;
    }
}

async function logout() {
    try {
        await auth.signOut();
        switchTab('live');
    } catch (error) {
        console.error('Logout error:', error);
    }
}

// ========================================
// AUTO-REFRESH FOR PUBLIC USERS
// ========================================
function startAutoRefresh() {
    let countdown = 30;
    const timerEl = document.getElementById('refreshTimer');
    
    refreshTimer = setInterval(() => {
        countdown--;
        timerEl.textContent = countdown;
        if (countdown <= 0) {
            loadPublicData();
            if (currentMatchId) showMatchDetails(currentMatchId);
            countdown = 30;
        }
    }, 1000);
}

function stopAutoRefresh() {
    if (refreshTimer) {
        clearInterval(refreshTimer);
        refreshTimer = null;
    }
}

// ========================================
// DATA LOADING
// ========================================
function loadPublicData() {
    loadLiveMatches();
    loadPointsTable();
}

function loadAllData() {
    loadPublicData();
    if (isAdmin) {
        loadTeamsManagement();
        loadMatchesManagement();
        loadScoringInterface();
    }
}

// ========================================
// UTILITY FUNCTIONS
// ========================================
function formatDate(timestamp) {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function calculateStrikeRate(runs, balls) {
    if (balls === 0) return '0.00';
    return ((runs / balls) * 100).toFixed(2);
}

function calculateEconomy(runs, balls) {
    if (balls === 0) return '0.00';
    const overs = balls / 6;
    return (runs / overs).toFixed(2);
}

function formatOvers(balls) {
    const completeOvers = Math.floor(balls / 6);
    const remainingBalls = balls % 6;
    return `${completeOvers}.${remainingBalls}`;
}

function showMessage(message, type = 'info') {
    alert(message);
}

// ========================================
// TEAM MANAGEMENT
// ========================================
async function handleAddTeam(e) {
    e.preventDefault();
    const teamName = document.getElementById('teamName').value;
    const teamShortName = document.getElementById('teamShortName').value.toUpperCase();

    try {
        await db.collection('teams').add({
            name: teamName,
            shortName: teamShortName,
            players: [],
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        showMessage('Team added successfully!');
        document.getElementById('addTeamForm').reset();
        loadTeamsManagement();
    } catch (error) {
        showMessage('Error adding team: ' + error.message);
    }
}

async function handleAddPlayer(e) {
    e.preventDefault();
    const teamId = document.getElementById('playerTeamSelect').value;
    const playerName = document.getElementById('playerName').value;
    const playerRole = document.getElementById('playerRole').value;

    try {
        const teamRef = db.collection('teams').doc(teamId);
        await teamRef.update({
            players: firebase.firestore.FieldValue.arrayUnion({
                name: playerName,
                role: playerRole,
                id: Date.now().toString()
            })
        });
        showMessage('Player added successfully!');
        document.getElementById('addPlayerForm').reset();
        loadTeamsManagement();
    } catch (error) {
        showMessage('Error adding player: ' + error.message);
    }
}

async function loadTeamsManagement() {
    try {
        const teamsSnapshot = await db.collection('teams').orderBy('name').get();
        
        const playerTeamSelect = document.getElementById('playerTeamSelect');
        const matchTeam1Select = document.getElementById('matchTeam1');
        const matchTeam2Select = document.getElementById('matchTeam2');
        
        // Reset dropdowns
        playerTeamSelect.innerHTML = '<option value="">-- Select Team --</option>';
        matchTeam1Select.innerHTML = '<option value="">-- Select Team 1 --</option>';
        matchTeam2Select.innerHTML = '<option value="">-- Select Team 2 --</option>';

        const teamsList = document.getElementById('teamsList');
        teamsList.innerHTML = '';

        let teamIndex = 0; // Counter for Teams
        teamsSnapshot.forEach(doc => {
            const team = doc.data();
            const teamId = doc.id;
            teamIndex++; // Increment Team Number

            const option1 = new Option(team.name, teamId);
            const option2 = new Option(team.name, teamId);
            const option3 = new Option(team.name, teamId);
            playerTeamSelect.add(option1);
            matchTeam1Select.add(option2);
            matchTeam2Select.add(option3);

            const teamItem = document.createElement('div');
            teamItem.className = 'team-item';
            
            // UPDATED LOGIC BELOW:
            // 1. Team Name is numbered (e.g., "1. Mumbai Indians")
            // 2. Player list is numbered using (p, i) index (e.g., "1. Rohit Sharma")
            // 3. Removed the '•' character
            
            teamItem.innerHTML = `
                <h4>${teamIndex}. ${team.name} (${team.shortName})</h4>
                <div class="players-list">
                    <strong>Players:</strong>
                    ${team.players && team.players.length > 0 
                        ? team.players.map((p, i) => `<div class="player-name">${i + 1}. ${p.name} - ${p.role}</div>`).join('')
                        : '<div class="player-name">No players added yet</div>'
                    }
                </div>
            `;
            teamsList.appendChild(teamItem);
        });

    } catch (error) {
        console.error('Error loading teams:', error);
    }
}

// ========================================
// MATCH MANAGEMENT
// ========================================
async function handleAddMatch(e) {
    e.preventDefault();
    const team1Id = document.getElementById('matchTeam1').value;
    const team2Id = document.getElementById('matchTeam2').value;
    const overs = parseInt(document.getElementById('matchOvers').value);
    const dateTime = document.getElementById('matchDateTime').value;
    const venue = document.getElementById('matchVenue').value;

    if (team1Id === team2Id) {
        showMessage('Please select different teams!');
        return;
    }

    try {
        const team1Doc = await db.collection('teams').doc(team1Id).get();
        const team2Doc = await db.collection('teams').doc(team2Id).get();
        const team1 = team1Doc.data();
        const team2 = team2Doc.data();

        await db.collection('matches').add({
            team1: { id: team1Id, name: team1.name, shortName: team1.shortName },
            team2: { id: team2Id, name: team2.name, shortName: team2.shortName },
            totalOvers: overs,
            dateTime: new Date(dateTime),
            venue: venue,
            status: 'upcoming',
            currentInnings: 0,
            innings: [],
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        showMessage('Match created successfully!');
        document.getElementById('addMatchForm').reset();
        loadMatchesManagement();
    } catch (error) {
        showMessage('Error creating match: ' + error.message);
    }
}

async function loadMatchesManagement() {
    try {
        const matchesSnapshot = await db.collection('matches').get();
        const matchesList = document.getElementById('matchesList');
        matchesList.innerHTML = '';

        if (matchesSnapshot.empty) {
            matchesList.innerHTML = '<p>No matches created yet</p>';
            return;
        }

        const matches = [];
        matchesSnapshot.forEach(doc => matches.push({ id: doc.id, data: doc.data() }));

        matches.sort((a, b) => {
            const dateA = a.data.dateTime?.toDate() || new Date(a.data.dateTime);
            const dateB = b.data.dateTime?.toDate() || new Date(b.data.dateTime);
            return dateB - dateA;
        });

        matches.forEach(matchObj => {
            const match = matchObj.data;
            const matchItem = document.createElement('div');
            matchItem.className = 'match-item';
            
            let statusBadge = match.status === 'live' ? '<span class="match-status live">LIVE</span>' : 
                             match.status === 'completed' ? '<span class="match-status completed">COMPLETED</span>' : 
                             '<span class="match-status upcoming">UPCOMING</span>';

            matchItem.innerHTML = `
                <h4>${match.team1.name} vs ${match.team2.name}</h4>
                ${statusBadge}
                <p><strong>Venue:</strong> ${match.venue}</p>
                <p><strong>Date:</strong> ${formatDate(match.dateTime)}</p>
            `;
            matchesList.appendChild(matchItem);
        });
    } catch (error) {
        console.error('Error loading matches:', error);
    }
}
// ========================================
// LIVE MATCHES DISPLAY
// ========================================
async function loadLiveMatches() {
    try {
        const matchesSnapshot = await db.collection('matches')
            .where('status', 'in', ['live', 'upcoming'])
            .get();

        const liveMatchesList = document.getElementById('liveMatchesList');
        liveMatchesList.innerHTML = '';

        if (matchesSnapshot.empty) {
            liveMatchesList.innerHTML = '<p style="color: white; text-align: center; padding: 20px;">No live or upcoming matches</p>';
            return;
        }

        const matches = [];
        matchesSnapshot.forEach(doc => matches.push({ id: doc.id, data: doc.data() }));

        matches.sort((a, b) => {
            const dateA = a.data.dateTime?.toDate() || new Date(a.data.dateTime);
            const dateB = b.data.dateTime?.toDate() || new Date(b.data.dateTime);
            return dateA - dateB;
        });

        matches.forEach(matchObj => {
            const match = matchObj.data;
            const matchId = matchObj.id;

            const matchCard = document.createElement('div');
            matchCard.className = `match-card ${match.status === 'live' ? 'live' : ''}`;
            matchCard.onclick = () => showMatchDetails(matchId);

            let statusBadge = match.status === 'live' ? '<span class="match-status live">● LIVE</span>' : '<span class="match-status upcoming">UPCOMING</span>';

            let team1Score = '-', team2Score = '-';
            if (match.innings && match.innings.length > 0) {
                const innings1 = match.innings[0];
                team1Score = `${innings1.runs}/${innings1.wickets} (${formatOvers(innings1.balls)})`;
                if (match.innings.length > 1) {
                    const innings2 = match.innings[1];
                    team2Score = `${innings2.runs}/${innings2.wickets} (${formatOvers(innings2.balls)})`;
                }
            }

            matchCard.innerHTML = `
                ${statusBadge}
                <h4>${match.team1.name} vs ${match.team2.name}</h4>
                <div class="team-row"><span class="team-name">${match.team1.shortName}</span><span class="team-score">${team1Score}</span></div>
                <div class="team-row"><span class="team-name">${match.team2.shortName}</span><span class="team-score">${team2Score}</span></div>
                <p style="font-size: 12px; color: #666; margin-top: 10px;">${match.venue}</p>
            `;
            liveMatchesList.appendChild(matchCard);
        });
    } catch (error) {
        console.error('Error loading live matches:', error);
    }
}

async function showMatchDetails(matchId) {
    try {
        currentMatchId = matchId;
        const matchDoc = await db.collection('matches').doc(matchId).get();
        if (!matchDoc.exists) { showMessage('Match not found'); return; }

        const match = matchDoc.data();
        document.getElementById('matchDetails').classList.remove('hidden');
        document.getElementById('matchTitle').textContent = `${match.team1.name} vs ${match.team2.name}`;
        
        const statusEl = document.getElementById('matchStatus');
        statusEl.textContent = match.status.toUpperCase();
        statusEl.className = `match-status ${match.status}`;

        if (match.innings && match.innings.length > 0) {
            const innings1 = match.innings[0];
            document.getElementById('team1Name').textContent = match.team1.name;
            document.getElementById('team1Score').textContent = `${innings1.runs}/${innings1.wickets}`;
            document.getElementById('team1Overs').textContent = `(${formatOvers(innings1.balls)} ov)`;

            if (match.innings.length > 1) {
                const innings2 = match.innings[1];
                document.getElementById('team2Name').textContent = match.team2.name;
                document.getElementById('team2Score').textContent = `${innings2.runs}/${innings2.wickets}`;
                document.getElementById('team2Overs').textContent = `(${formatOvers(innings2.balls)} ov)`;
            } else {
                document.getElementById('team2Name').textContent = match.team2.name;
                document.getElementById('team2Score').textContent = '-';
                document.getElementById('team2Overs').textContent = '';
            }
        } else {
            document.getElementById('team1Name').textContent = match.team1.name;
            document.getElementById('team1Score').textContent = '-';
            document.getElementById('team1Overs').textContent = '';
            document.getElementById('team2Name').textContent = match.team2.name;
            document.getElementById('team2Score').textContent = '-';
            document.getElementById('team2Overs').textContent = '';
        }

        loadBallCommentary(matchId);
        loadBattingScorecard(match);
        loadBowlingScorecard(match);
        document.getElementById('matchDetails').scrollIntoView({ behavior: 'smooth' });

    } catch (error) {
        console.error('Error showing match details:', error);
    }
}

async function loadBallCommentary(matchId) {
    try {
        const ballsSnapshot = await db.collection('matches').doc(matchId).collection('balls')
            .orderBy('timestamp', 'desc').limit(20).get();
        const commentaryList = document.getElementById('ballCommentary');
        commentaryList.innerHTML = '';
        if (ballsSnapshot.empty) { commentaryList.innerHTML = '<p>No balls bowled yet</p>'; return; }
        ballsSnapshot.forEach(doc => {
            const ball = doc.data();
            const commentaryItem = document.createElement('div');
            commentaryItem.className = 'commentary-item';
            commentaryItem.innerHTML = `<div class="ball-info">${formatOvers(ball.overBall)} - ${ball.bowler} to ${ball.batsman}</div><div class="ball-desc">${ball.description}</div>`;
            commentaryList.appendChild(commentaryItem);
        });
    } catch (error) {
        console.error('Error loading commentary:', error);
    }
}

// ========================================
// SCORECARD RENDERING (UPDATED WITH EXTRAS)
// ========================================
function loadBattingScorecard(match) {
    const tableBody = document.getElementById('battingTableBody');
    const tableFooter = document.getElementById('battingTableFooter');
    tableBody.innerHTML = '';
    tableFooter.innerHTML = '';

    if (!match.innings || match.innings.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align: center;">No batting data yet</td></tr>';
        return;
    }

    const currentInnings = match.innings[match.currentInnings - 1] || match.innings[match.innings.length - 1];
    if (!currentInnings.batsmen || currentInnings.batsmen.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align: center;">No batting data yet</td></tr>';
        return;
    }

    currentInnings.batsmen.forEach(batsman => {
        const row = document.createElement('tr');
        if (batsman.isStriker) row.classList.add('striker');
        row.innerHTML = `
            <td>${batsman.name}</td>
            <td>${batsman.runs}</td>
            <td>${batsman.balls}</td>
            <td>${batsman.fours || 0}</td>
            <td>${batsman.sixes || 0}</td>
            <td>${calculateStrikeRate(batsman.runs, batsman.balls)}</td>
            <td>${batsman.status || (batsman.isOut ? 'Out' : 'Not Out')}</td>
        `;
        tableBody.appendChild(row);
    });

    // --- NEW EXTRAS ROW IN FOOTER ---
    const extrasTotal = currentInnings.extras || 0;
    const w = currentInnings.wides || 0;
    const nb = currentInnings.noballs || 0;
    const b = currentInnings.byes || 0;
    const lb = currentInnings.legbyes || 0;

    tableFooter.innerHTML = `
        <tr>
            <td colspan="7" style="border-top: 2px solid #ddd;">
                <strong>Extras: ${extrasTotal}</strong> 
                <span style="font-size: 0.9em; color: #666;">(W: ${w}, NB: ${nb}, B: ${b}, LB: ${lb})</span>
                <span style="float:right; font-size: 1.1em;">Total: ${currentInnings.runs}/${currentInnings.wickets}</span>
            </td>
        </tr>
    `;
}

function loadBowlingScorecard(match) {
    const tableBody = document.getElementById('bowlingTableBody');
    tableBody.innerHTML = '';

    if (!match.innings || match.innings.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align: center;">No bowling data yet</td></tr>';
        return;
    }

    const currentInnings = match.innings[match.currentInnings - 1] || match.innings[match.innings.length - 1];
    if (!currentInnings.bowlers || currentInnings.bowlers.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align: center;">No bowling data yet</td></tr>';
        return;
    }

    currentInnings.bowlers.forEach(bowler => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${bowler.name}</td>
            <td>${formatOvers(bowler.balls)}</td>
            <td>${bowler.maidens || 0}</td>
            <td>${bowler.runs}</td>
            <td>${bowler.wickets}</td>
            <td>${bowler.extrasCount || 0}</td>
            <td>${calculateEconomy(bowler.runs, bowler.balls)}</td>
        `;
        tableBody.appendChild(row);
    });
}

// ========================================
// POINTS TABLE
// ========================================
async function loadPointsTable() {
    try {
        const teamsSnapshot = await db.collection('teams').get();
        const matchesSnapshot = await db.collection('matches').where('status', '==', 'completed').get();
        const pointsData = {};

        teamsSnapshot.forEach(doc => {
            const team = doc.data();
            pointsData[doc.id] = {
                name: team.name, played: 0, won: 0, lost: 0, tied: 0, points: 0, nrr: 0,
                totalRunsScored: 0, totalBallsFaced: 0, totalRunsConceded: 0, totalBallsBowled: 0
            };
        });

        matchesSnapshot.forEach(doc => {
            const match = doc.data();
            if (!match.innings || match.innings.length < 2) return;
            const t1 = match.team1.id, t2 = match.team2.id;
            const i1 = match.innings[0], i2 = match.innings[1];

            pointsData[t1].played++; pointsData[t2].played++;
            pointsData[t1].totalRunsScored += i1.runs; pointsData[t1].totalBallsFaced += i1.balls;
            pointsData[t1].totalRunsConceded += i2.runs; pointsData[t1].totalBallsBowled += i2.balls;

            pointsData[t2].totalRunsScored += i2.runs; pointsData[t2].totalBallsFaced += i2.balls;
            pointsData[t2].totalRunsConceded += i1.runs; pointsData[t2].totalBallsBowled += i1.balls;

            if (match.winningTeam === 'tie') {
                pointsData[t1].tied++; pointsData[t2].tied++;
                pointsData[t1].points++; pointsData[t2].points++;
            } else if (match.winningTeam === t1 || match.winningTeam === match.team1.name) {
                pointsData[t1].won++; pointsData[t2].lost++;
                pointsData[t1].points += 2;
            } else {
                pointsData[t2].won++; pointsData[t1].lost++;
                pointsData[t2].points += 2;
            }
        });

        Object.keys(pointsData).forEach(id => {
            const t = pointsData[id];
            if (t.played > 0) {
                const rr = t.totalBallsFaced > 0 ? (t.totalRunsScored / (t.totalBallsFaced/6)) : 0;
                const rc = t.totalBallsBowled > 0 ? (t.totalRunsConceded / (t.totalBallsBowled/6)) : 0;
                t.nrr = rr - rc;
            }
        });

        const sortedTeams = Object.values(pointsData).sort((a, b) => b.points !== a.points ? b.points - a.points : b.nrr - a.nrr);
        const tableBody = document.getElementById('pointsTableBody');
        tableBody.innerHTML = '';
        sortedTeams.forEach((team, i) => {
            const row = document.createElement('tr');
            row.innerHTML = `<td>${i + 1}</td><td>${team.name}</td><td>${team.played}</td><td>${team.won}</td><td>${team.lost}</td><td>${team.tied}</td><td>${team.nrr.toFixed(3)}</td><td><strong>${team.points}</strong></td>`;
            tableBody.appendChild(row);
        });

    } catch (error) { console.error('Error loading points:', error); }
}
// ========================================
// SCORING INTERFACE SETUP
// ========================================
async function loadScoringInterface() {
    try {
        const matchesSnapshot = await db.collection('matches')
            .where('status', 'in', ['upcoming', 'live'])
            .get();

        const scoringMatchSelect = document.getElementById('scoringMatchSelect');
        scoringMatchSelect.innerHTML = '<option value="">-- Select Match --</option>';

        if (matchesSnapshot.empty) {
            console.log('No matches found with status upcoming or live');
            return;
        }

        const matches = [];
        matchesSnapshot.forEach(doc => matches.push({ id: doc.id, data: doc.data() }));

        matches.sort((a, b) => {
            const dateA = a.data.dateTime?.toDate() || new Date(a.data.dateTime);
            const dateB = b.data.dateTime?.toDate() || new Date(b.data.dateTime);
            return dateA - dateB;
        });

        matches.forEach(match => {
            scoringMatchSelect.add(new Option(
                `${match.data.team1.name} vs ${match.data.team2.name} - ${match.data.venue}`,
                match.id
            ));
        });
    } catch (error) {
        console.error('Error loading scoring interface:', error);
    }
}

async function handleScoringMatchSelect(e) {
    const matchId = e.target.value;
    if (!matchId) {
        document.getElementById('scoringInterface').classList.add('hidden');
        return;
    }

    try {
        const matchDoc = await db.collection('matches').doc(matchId).get();
        if (!matchDoc.exists) { showMessage('Match not found'); return; }

        currentScoringMatch = { id: matchId, data: matchDoc.data() };

        document.getElementById('scoringInterface').classList.remove('hidden');
        document.getElementById('scoringMatchTitle').textContent = 
            `${currentScoringMatch.data.team1.name} vs ${currentScoringMatch.data.team2.name}`;

        if (currentScoringMatch.data.status === 'live') {
            document.getElementById('tossSelection').classList.add('hidden');
            document.getElementById('startInningsBtn').classList.add('hidden');
            document.getElementById('endInningsBtn').classList.remove('hidden');
            document.getElementById('endMatchBtn').classList.remove('hidden');
            if (currentScoringMatch.data.tossWinner) displayTossInfo();
            loadCurrentInningsState();
        } else {
            if (!currentScoringMatch.data.tossWinner) {
                document.getElementById('tossSelection').classList.remove('hidden');
                document.getElementById('tossInfoDisplay').classList.add('hidden');
                document.getElementById('startInningsBtn').classList.add('hidden');
                document.getElementById('endInningsBtn').classList.add('hidden');
                document.getElementById('endMatchBtn').classList.add('hidden');
                document.getElementById('scoringControls').classList.add('hidden');
                
                const tossWinnerSelect = document.getElementById('tossWinnerSelect');
                tossWinnerSelect.innerHTML = '<option value="">-- Select Toss Winner --</option>';
                tossWinnerSelect.add(new Option(currentScoringMatch.data.team1.name, 'team1'));
                tossWinnerSelect.add(new Option(currentScoringMatch.data.team2.name, 'team2'));
            } else {
                document.getElementById('tossSelection').classList.add('hidden');
                displayTossInfo();
                document.getElementById('startInningsBtn').classList.remove('hidden');
                document.getElementById('endInningsBtn').classList.add('hidden');
                document.getElementById('endMatchBtn').classList.add('hidden');
                document.getElementById('scoringControls').classList.add('hidden');
            }
        }
        updateScoringDisplay();
    } catch (error) {
        console.error('Error loading match for scoring:', error);
    }
}

// ========================================
// TOSS CONFIRMATION
// ========================================
async function confirmToss() {
    if (!currentScoringMatch) return;
    const tossWinner = document.getElementById('tossWinnerSelect').value;
    const tossDecision = document.getElementById('tossDecisionSelect').value;

    if (!tossWinner || !tossDecision) { showMessage('Please select both toss winner and decision'); return; }

    try {
        const match = currentScoringMatch.data;
        let tossWinnerTeamName = tossWinner === 'team1' ? match.team1.name : match.team2.name;
        let battingFirstTeam, bowlingFirstTeam;
        
        if (tossDecision === 'bat') {
            battingFirstTeam = tossWinner;
            bowlingFirstTeam = tossWinner === 'team1' ? 'team2' : 'team1';
        } else {
            bowlingFirstTeam = tossWinner;
            battingFirstTeam = tossWinner === 'team1' ? 'team2' : 'team1';
        }

        await db.collection('matches').doc(currentScoringMatch.id).update({
            tossWinner: tossWinner,
            tossWinnerName: tossWinnerTeamName,
            tossDecision: tossDecision,
            battingFirstTeam: battingFirstTeam,
            bowlingFirstTeam: bowlingFirstTeam
        });

        const updatedMatchDoc = await db.collection('matches').doc(currentScoringMatch.id).get();
        currentScoringMatch.data = updatedMatchDoc.data();

        document.getElementById('tossSelection').classList.add('hidden');
        displayTossInfo();
        document.getElementById('startInningsBtn').classList.remove('hidden');
        showMessage('Toss confirmed! You can now start the innings.');

    } catch (error) {
        console.error('Error confirming toss:', error);
        showMessage('Error confirming toss: ' + error.message);
    }
}

function displayTossInfo() {
    const match = currentScoringMatch.data;
    if (!match.tossWinner) return;
    const tossInfoDisplay = document.getElementById('tossInfoDisplay');
    const tossInfoText = document.getElementById('tossInfoText');
    const decision = match.tossDecision === 'bat' ? 'elected to bat' : 'elected to bowl';
    tossInfoText.textContent = `${match.tossWinnerName} won the toss and ${decision}`;
    tossInfoDisplay.classList.remove('hidden');
}

// ========================================
// START INNINGS (Initializes Extras Counters)
// ========================================
async function startInnings() {
    if (!currentScoringMatch) return;

    try {
        const match = currentScoringMatch.data;
        if (!match.tossWinner) { showMessage('Please confirm toss details first'); return; }
        
        const newInningsNumber = (match.innings?.length || 0) + 1;
        let battingTeamId, bowlingTeamId, battingTeamName, bowlingTeamName;
        
        if (newInningsNumber === 1) {
            if (match.battingFirstTeam === 'team1') {
                battingTeamId = match.team1.id; bowlingTeamId = match.team2.id;
                battingTeamName = match.team1.name; bowlingTeamName = match.team2.name;
            } else {
                battingTeamId = match.team2.id; bowlingTeamId = match.team1.id;
                battingTeamName = match.team2.name; bowlingTeamName = match.team1.name;
            }
        } else {
            if (match.battingFirstTeam === 'team1') {
                battingTeamId = match.team2.id; bowlingTeamId = match.team1.id;
                battingTeamName = match.team2.name; bowlingTeamName = match.team1.name;
            } else {
                battingTeamId = match.team1.id; bowlingTeamId = match.team2.id;
                battingTeamName = match.team1.name; bowlingTeamName = match.team2.name;
            }
        }

        const battingTeamDoc = await db.collection('teams').doc(battingTeamId).get();
        const bowlingTeamDoc = await db.collection('teams').doc(bowlingTeamId).get();
        
        const battingTeam = battingTeamDoc.data();
        const newInnings = {
            inningsNumber: newInningsNumber,
            battingTeamId: battingTeamId,
            battingTeamName: battingTeamName,
            bowlingTeamId: bowlingTeamId,
            bowlingTeamName: bowlingTeamName,
            runs: 0,
            wickets: 0,
            balls: 0,
            extras: 0,
            // Initializes counters for extras breakdown
            wides: 0,
            noballs: 0,
            byes: 0,
            legbyes: 0,
            batsmen: [],
            bowlers: [],
            striker: null,
            nonStriker: null,
            currentBowler: null
        };

        await db.collection('matches').doc(currentScoringMatch.id).update({
            status: 'live',
            currentInnings: newInningsNumber,
            innings: firebase.firestore.FieldValue.arrayUnion(newInnings)
        });

        const updatedMatchDoc = await db.collection('matches').doc(currentScoringMatch.id).get();
        currentScoringMatch.data = updatedMatchDoc.data();

        document.getElementById('startInningsBtn').classList.add('hidden');
        document.getElementById('batsmenSelection').classList.remove('hidden');
        
        const strikerSelect = document.getElementById('strikerSelect');
        const nonStrikerSelect = document.getElementById('nonStrikerSelect');
        strikerSelect.innerHTML = '<option value="">-- Select Striker --</option>';
        nonStrikerSelect.innerHTML = '<option value="">-- Select Non-Striker --</option>';

        battingTeam.players.forEach(player => {
            strikerSelect.add(new Option(player.name, player.id));
            nonStrikerSelect.add(new Option(player.name, player.id));
        });

        showMessage('Innings started! Please select opening batsmen.');

    } catch (error) {
        console.error('Error starting innings:', error);
        showMessage('Error starting innings: ' + error.message);
    }
}

async function confirmBatsmen() {
    const strikerId = document.getElementById('strikerSelect').value;
    const nonStrikerId = document.getElementById('nonStrikerSelect').value;

    if (!strikerId || !nonStrikerId || strikerId === nonStrikerId) {
        showMessage('Please select two different batsmen');
        return;
    }

    try {
        const strikerName = document.getElementById('strikerSelect').selectedOptions[0].text;
        const nonStrikerName = document.getElementById('nonStrikerSelect').selectedOptions[0].text;
        const match = currentScoringMatch.data;
        const currentInnings = match.innings[match.currentInnings - 1];

        currentInnings.batsmen.push({
            id: strikerId, name: strikerName, runs: 0, balls: 0, fours: 0, sixes: 0,
            isOut: false, isStriker: true, status: 'Not Out'
        });

        currentInnings.batsmen.push({
            id: nonStrikerId, name: nonStrikerName, runs: 0, balls: 0, fours: 0, sixes: 0,
            isOut: false, isStriker: false, status: 'Not Out'
        });

        currentInnings.striker = strikerId;
        currentInnings.nonStriker = nonStrikerId;

        await db.collection('matches').doc(currentScoringMatch.id).update({ innings: match.innings });
        const updatedMatchDoc = await db.collection('matches').doc(currentScoringMatch.id).get();
        currentScoringMatch.data = updatedMatchDoc.data();

        document.getElementById('batsmenSelection').classList.add('hidden');
        document.getElementById('bowlerSelection').classList.remove('hidden');

        const bowlingTeamId = currentInnings.bowlingTeamId;
        const bowlingTeamDoc = await db.collection('teams').doc(bowlingTeamId).get();
        const bowlingTeam = bowlingTeamDoc.data();
        const bowlerSelect = document.getElementById('bowlerSelect');
        bowlerSelect.innerHTML = '<option value="">-- Select Bowler --</option>';

        bowlingTeam.players.forEach(player => bowlerSelect.add(new Option(player.name, player.id)));

    } catch (error) {
        console.error('Error confirming batsmen:', error);
        showMessage('Error: ' + error.message);
    }
}

async function confirmBowler() {
    const bowlerId = document.getElementById('bowlerSelect').value;
    if (!bowlerId) { showMessage('Please select a bowler'); return; }

    try {
        const bowlerName = document.getElementById('bowlerSelect').selectedOptions[0].text;
        const match = currentScoringMatch.data;
        const currentInnings = match.innings[match.currentInnings - 1];

        let bowler = currentInnings.bowlers.find(b => b.id === bowlerId);
        if (!bowler) {
            bowler = { id: bowlerId, name: bowlerName, runs: 0, wickets: 0, balls: 0, maidens: 0, extrasCount: 0 };
            currentInnings.bowlers.push(bowler);
        }

        currentInnings.currentBowler = bowlerId;

        await db.collection('matches').doc(currentScoringMatch.id).update({ innings: match.innings });
        const updatedMatchDoc = await db.collection('matches').doc(currentScoringMatch.id).get();
        currentScoringMatch.data = updatedMatchDoc.data();

        document.getElementById('bowlerSelection').classList.add('hidden');
        document.getElementById('currentPlayers').classList.remove('hidden');
        document.getElementById('scoringControls').classList.remove('hidden');
        document.getElementById('endInningsBtn').classList.remove('hidden');
        document.getElementById('endMatchBtn').classList.remove('hidden');

        updateScoringDisplay();
        lastBalls = [];

    } catch (error) {
        console.error('Error confirming bowler:', error);
        showMessage('Error: ' + error.message);
    }
}

function loadCurrentInningsState() {
    document.getElementById('scoringControls').classList.remove('hidden');
    document.getElementById('currentPlayers').classList.remove('hidden');
    updateScoringDisplay();
}