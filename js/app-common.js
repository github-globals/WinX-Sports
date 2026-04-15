function qs(selector) {
  return document.querySelector(selector);
}

function qsa(selector) {
  return Array.from(document.querySelectorAll(selector));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getCurrentUser() {
  if (!state.session?.loginId) return null;
  return WinXAuth.findUserByLoginId(state.session.loginId);
}

function getTeamByCode(teamCode) {
  return teams.find((team) => team.teamCode === teamCode) || null;
}

function getCurrentTeam() {
  if (!state.session?.teamCode) return null;
  return getTeamByCode(state.session.teamCode);
}

function getCurrentMembership() {
  const user = getCurrentUser();
  if (!user || !state.session?.teamCode) return null;
  return (
    user.memberships.find((item) => item.teamCode === state.session.teamCode) ||
    null
  );
}

const WINX_AUTH_PERMISSIONS = {
  ADMIN_ONLY: "admin_only",
  TEAM_SETTINGS_EDIT: "team_settings_edit",
  STAFF_ONLY: "staff_only",
  PLAYER_ONLY: "player_only",
};

const WINX_AUTH_ROLE_MAP = {
  admin: [
    WINX_AUTH_PERMISSIONS.ADMIN_ONLY,
    WINX_AUTH_PERMISSIONS.TEAM_SETTINGS_EDIT,
    WINX_AUTH_PERMISSIONS.STAFF_ONLY,
  ],
  manager: [
    WINX_AUTH_PERMISSIONS.TEAM_SETTINGS_EDIT,
    WINX_AUTH_PERMISSIONS.STAFF_ONLY,
  ],
  coach: [WINX_AUTH_PERMISSIONS.STAFF_ONLY],
  staff: [WINX_AUTH_PERMISSIONS.STAFF_ONLY],
  player: [WINX_AUTH_PERMISSIONS.PLAYER_ONLY],
};

function hasWinXAuthPermission(membership, permission) {
  if (!membership?.role || !permission) return false;
  return (WINX_AUTH_ROLE_MAP[membership.role] || []).includes(permission);
}

function hasPerm(permission, membership = getCurrentMembership()) {
  return hasWinXAuthPermission(membership, permission);
}

function getMembershipRole(membership = getCurrentMembership()) {
  return membership?.role || "";
}

function isWinXAuthRole(target, roleCode) {
  const membership = typeof target === "string" ? { role: target } : target;
  return getMembershipRole(membership) === roleCode;
}

function isAdminMembership(membership = getCurrentMembership()) {
  return hasPerm(WINX_AUTH_PERMISSIONS.ADMIN_ONLY, membership);
}

function isPlayerMembership(membership = getCurrentMembership()) {
  return hasPerm(WINX_AUTH_PERMISSIONS.PLAYER_ONLY, membership);
}

function canViewAccountPassword(membership = getCurrentMembership()) {
  return hasPerm(WINX_AUTH_PERMISSIONS.TEAM_SETTINGS_EDIT, membership);
}

function canManageOperationalNotices(membership = getCurrentMembership()) {
  return hasPerm(WINX_AUTH_PERMISSIONS.STAFF_ONLY, membership);
}

function getMemberTypeByRole(roleCode) {
  return isWinXAuthRole(roleCode, "player") ? "選手" : "スタッフ";
}

function isStaffRoleSelectable(roleCode) {
  return ["staff", "coach", "manager", "admin"].includes(
    String(roleCode || ""),
  );
}

function getAllowedMenus() {
  const membership = getCurrentMembership();
  if (!membership) return [];

  if (isPlayerMembership(membership)) {
    return ["top", "members", "accounts"];
  }

  return roleMenus[membership.role] || ["top"];
}

function getStatusBadgeClass(value) {
  let className = "status-success";

  if (
    ["未ログイン", "初期", "閲覧", "自分のみ", "休部", "未発行"].includes(value)
  ) {
    className = "status-warning";
  }
  if (["無効", "退部", "引退"].includes(value)) {
    className = "status-danger";
  }

  return className;
}

function buildStatusBadgeHtml(value) {
  return `<span class="status-badge ${getStatusBadgeClass(value)}">${escapeHtml(value)}</span>`;
}

function setStatusBadge(target, value) {
  target.innerHTML = buildStatusBadgeHtml(value);
}

function getRoleNameLabel(teamCode, roleCode) {
  const rolePermissions = getTeamRolePermissions(teamCode);
  return rolePermissions[roleCode]?.roleName || roleCode || "-";
}

function getMaskedPassword(password) {
  const length = String(password || "").length;
  return "●".repeat(length || 8);
}

function generateNextLoginId(role) {
  const prefix = String(role || "player").trim() || "player";
  const matchedNumbers = WinXAuth.users
    .map((user) => String(user.loginId || ""))
    .map((loginId) => {
      const match = loginId.match(new RegExp(`^${prefix}(\\d{4})$`));
      return match ? Number(match[1]) : null;
    })
    .filter((value) => value !== null);

  const nextNumber =
    (matchedNumbers.length ? Math.max(...matchedNumbers) : 0) + 1;
  return `${prefix}${String(nextNumber).padStart(4, "0")}`;
}

function generateInitialPassword(loginId) {
  const normalizedLoginId = String(loginId || "").trim();
  const suffix = normalizedLoginId.slice(-4).padStart(4, "0");
  return `WinX@${suffix}`;
}

function isFourDigitYear(value) {
  return /^\d{4}$/.test(String(value).trim());
}

function normalizeSlashDate(value) {
  return String(value).trim().replaceAll("-", "/");
}

function toDateInputValue(value) {
  return String(value).trim().replaceAll("/", "-");
}

function isValidSlashDate(value) {
  const normalized = normalizeSlashDate(value);

  if (!/^\d{4}\/\d{2}\/\d{2}$/.test(normalized)) {
    return false;
  }

  const [year, month, day] = normalized.split("/").map(Number);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function compareSlashDates(startDate, endDate) {
  const normalizedStartDate = normalizeSlashDate(startDate);
  const normalizedEndDate = normalizeSlashDate(endDate);

  if (normalizedStartDate === normalizedEndDate) {
    return 0;
  }

  return normalizedStartDate < normalizedEndDate ? -1 : 1;
}

function setActionStatus(selector, message, type) {
  const status = qs(selector);
  if (!status) return;
  status.textContent = message;
  status.classList.remove("hidden");
  status.classList.remove("action-status-success", "action-status-error");
  status.classList.add(
    type === "error" ? "action-status-error" : "action-status-success",
  );
}

function clearActionStatus(selector) {
  const status = qs(selector);
  if (!status) return;
  status.textContent = "";
  status.classList.add("hidden");
  status.classList.remove("action-status-success", "action-status-error");
}

function setAccountActionStatus(message, type) {
  setActionStatus("#accountActionStatus", message, type);
}

function clearAccountActionStatus() {
  clearActionStatus("#accountActionStatus");
}

function setMemberActionStatus(message, type) {
  setActionStatus("#memberActionStatus", message, type);
}

function clearMemberActionStatus() {
  clearActionStatus("#memberActionStatus");
}

function setAppsActionStatus(message, type) {
  setActionStatus("#appsActionStatus", message, type);
}

function clearAppsActionStatus() {
  clearActionStatus("#appsActionStatus");
}

function setNoticeActionStatus(message, type) {
  setActionStatus("#noticeActionStatus", message, type);
}

function clearNoticeActionStatus() {
  clearActionStatus("#noticeActionStatus");
}

function setRoleActionStatus(message, type) {
  setActionStatus("#roleActionStatus", message, type);
}

function clearRoleActionStatus() {
  clearActionStatus("#roleActionStatus");
}

function setGenerationActionStatus(message, type) {
  setActionStatus("#generationActionStatus", message, type);
}

function clearGenerationActionStatus() {
  clearActionStatus("#generationActionStatus");
}

function setSeasonActionStatus(message, type) {
  setActionStatus("#seasonActionStatus", message, type);
}

function clearSeasonActionStatus() {
  clearActionStatus("#seasonActionStatus");
}

function setTeamActionStatus(message, type) {
  setActionStatus("#teamActionStatus", message, type);
}

function clearTeamActionStatus() {
  clearActionStatus("#teamActionStatus");
}

function clearOtherActionStatuses(activeViewId) {
  const clearMap = {
    team: clearTeamActionStatus,
    members: clearMemberActionStatus,
    accounts: clearAccountActionStatus,
    roles: clearRoleActionStatus,
    generations: clearGenerationActionStatus,
    seasons: clearSeasonActionStatus,
    apps: clearAppsActionStatus,
    notices: clearNoticeActionStatus,
  };

  Object.entries(clearMap).forEach(([viewId, clearFn]) => {
    if (viewId !== activeViewId) {
      clearFn();
    }
  });
}

function escapeCsvCell(value) {
  const normalized = String(value ?? "");
  if (
    normalized.includes(",") ||
    normalized.includes('"') ||
    normalized.includes("\n") ||
    normalized.includes("\r")
  ) {
    return `"${normalized.replaceAll('"', '""')}"`;
  }
  return normalized;
}

function downloadCsvFile(filename, rows) {
  const csvText = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF" + csvText], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const nextChar = line[index + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  result.push(current);
  return result;
}

function parseCsvText(text) {
  return String(text)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => parseCsvLine(line));
}

function scheduleActionStatusClear(selector, timerKey) {
  if (state[timerKey]) {
    clearTimeout(state[timerKey]);
  }

  state[timerKey] = setTimeout(function () {
    clearActionStatus(selector);
    state[timerKey] = null;
  }, 5000);
}

function scheduleMemberActionStatusClear() {
  scheduleActionStatusClear("#memberActionStatus", "memberActionStatusTimer");
}

function scheduleAccountActionStatusClear() {
  scheduleActionStatusClear("#accountActionStatus", "accountActionStatusTimer");
}

function scheduleTeamActionStatusClear() {
  scheduleActionStatusClear("#teamActionStatus", "teamActionStatusTimer");
}

function scheduleGenerationActionStatusClear() {
  scheduleActionStatusClear(
    "#generationActionStatus",
    "generationActionStatusTimer",
  );
}

function scheduleRoleActionStatusClear() {
  scheduleActionStatusClear("#roleActionStatus", "roleActionStatusTimer");
}

function scheduleNoticeActionStatusClear() {
  scheduleActionStatusClear("#noticeActionStatus", "noticeActionStatusTimer");
}

function scheduleSeasonActionStatusClear() {
  scheduleActionStatusClear("#seasonActionStatus", "seasonActionStatusTimer");
}

function scheduleAppsActionStatusClear() {
  scheduleActionStatusClear("#appsActionStatus", "appsActionStatusTimer");
}

const ROLE_PERMISSION_STORAGE_KEY = "winxSportsRolePermissions";

function getDefaultRoleDefinitions() {
  return [
    { roleName: "開発元", roleCode: "admin" },
    { roleName: "監督", roleCode: "manager" },
    { roleName: "コーチ", roleCode: "coach" },
    { roleName: "マネージャー", roleCode: "staff" },
    { roleName: "選手", roleCode: "player" },
  ];
}

function buildRoleOptionsHtml(options = {}) {
  const {
    includeAdmin = false,
    selectedValue = "",
    playerOnly = false,
  } = options;

  if (playerOnly) {
    return `<option value="player">player</option>`;
  }

  const roleDefinitions = getDefaultRoleDefinitions().filter((item) => {
    if (!includeAdmin && item.roleCode === "admin") {
      return false;
    }
    return item.roleCode !== "player";
  });

  return roleDefinitions
    .map((item) => {
      const selected = item.roleCode === selectedValue ? " selected" : "";
      return `<option value="${escapeHtml(item.roleCode)}"${selected}>${escapeHtml(item.roleCode === "staff" ? "staff" : item.roleCode)}</option>`;
    })
    .join("");
}

function getDefaultRolePermissions() {
  return {
    admin: {
      roleName: "開発元",
      roleCode: "admin",
      scorebook: "全権限",
      learning: "全権限",
      mental: "全権限",
    },
    manager: {
      roleName: "監督",
      roleCode: "manager",
      scorebook: "全権限",
      learning: "全権限",
      mental: "全権限",
    },
    coach: {
      roleName: "コーチ",
      roleCode: "coach",
      scorebook: "編集可",
      learning: "閲覧",
      mental: "閲覧",
    },
    staff: {
      roleName: "マネージャー",
      roleCode: "staff",
      scorebook: "閲覧",
      learning: "閲覧",
      mental: "閲覧",
    },
    player: {
      roleName: "選手",
      roleCode: "player",
      scorebook: "閲覧",
      learning: "閲覧",
      mental: "自分のみ",
    },
  };
}

function loadRolePermissionStore() {
  try {
    return JSON.parse(
      localStorage.getItem(ROLE_PERMISSION_STORAGE_KEY) || "{}",
    );
  } catch (error) {
    return {};
  }
}

function saveRolePermissionStore(store) {
  localStorage.setItem(ROLE_PERMISSION_STORAGE_KEY, JSON.stringify(store));
}

function getTeamRolePermissions(teamCode) {
  const defaults = getDefaultRolePermissions();
  const store = loadRolePermissionStore();
  const saved = store[teamCode] || {};

  Object.keys(defaults).forEach((roleCode) => {
    if (!saved[roleCode]) {
      saved[roleCode] = defaults[roleCode];
      return;
    }

    saved[roleCode] = {
      ...defaults[roleCode],
      ...saved[roleCode],
    };
  });

  return saved;
}

function saveTeamRolePermissions(teamCode, permissions) {
  const store = loadRolePermissionStore();
  store[teamCode] = permissions;
  saveRolePermissionStore(store);
}

function getTeamRoleMemberCount(teamCode, roleCode) {
  return WinXAuth.users.filter((user) => {
    return user.memberships.some((membership) => {
      return membership.teamCode === teamCode && membership.role === roleCode;
    });
  }).length;
}

function fillRoleEditModal(roleCode) {
  const team = getCurrentTeam();
  if (!team) return;

  const permissions = getTeamRolePermissions(team.teamCode);
  const item = permissions[roleCode];
  if (!item) return;

  qs("#roleEditRoleCode").value = item.roleCode;
  qs("#roleEditName").value = item.roleName;
  qs("#roleEditType").value = item.roleCode;
  qs("#roleEditScorebook").value = item.scorebook;
  qs("#roleEditLearning").value = item.learning;
  qs("#roleEditMental").value = item.mental;
  qs("#roleEditModalTitle").textContent = "権限編集";
}

function createAccountForMember(member) {
  const role = member.role || "player";
  const loginId = generateNextLoginId(role);
  const initialPassword = generateInitialPassword(loginId);

  const duplicateAccount = WinXAuth.users.some((user) => {
    return (
      user.fullName === member.fullName &&
      user.memberships.some(
        (membership) => membership.teamCode === member.teamCode,
      )
    );
  });

  if (duplicateAccount) {
    return;
  }

  WinXAuth.users.push({
    userId: Date.now() + Math.floor(Math.random() * 1000),
    loginId,
    password: initialPassword,
    fullName: member.fullName,
    accountStatus: "有効",
    lastLoginAt: "-",
    memberships: [
      {
        teamCode: member.teamCode,
        role,
        primary: true,
      },
    ],
  });
}
