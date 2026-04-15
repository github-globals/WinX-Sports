function openModal(modalId) {
  qs(`#${modalId}`).classList.remove("hidden");
}

function closeModal(modalId) {
  qs(`#${modalId}`).classList.add("hidden");
}

function populateSeasonGenerationOptions(selectedValues) {
  const team = getCurrentTeam();
  const target = qs("#seasonEditGenerationNames");
  if (!team || !target) return;

  const values = Array.isArray(selectedValues) ? [...selectedValues] : [];
  if (!values.includes("00")) {
    values.push("00");
  }

  target.innerHTML = generations
    .filter((item) => item.teamCode === team.teamCode)
    .sort((a, b) => {
      if (a.generationName === "00") return 1;
      if (b.generationName === "00") return -1;
      return Number(a.entranceYear) - Number(b.entranceYear);
    })
    .map((item) => {
      const isFixedGeneration = item.generationName === "00";
      const checked =
        isFixedGeneration || values.includes(item.generationName)
          ? " checked"
          : "";
      const disabled = isFixedGeneration ? " disabled" : "";
      return `
        <label class="season-generation-check-item">
          <input
            type="checkbox"
            name="seasonEditGenerationNames"
            value="${escapeHtml(item.generationName)}"${checked}${disabled}
          />
          <span>${escapeHtml(item.generationName)}期生</span>
        </label>
      `;
    })
    .join("");
}

function syncMemberRoleOptions(prefix) {
  const type = qs(`#${prefix}Type`).value;
  const roleSelect = qs(`#${prefix}Role`);
  const currentValue = roleSelect.value;
  const membership = getCurrentMembership();
  const includeAdmin = isAdminMembership(membership);

  if (type === "選手") {
    roleSelect.innerHTML = buildRoleOptionsHtml({ playerOnly: true });
    roleSelect.value = "player";
    return;
  }

  roleSelect.innerHTML = buildRoleOptionsHtml({
    includeAdmin,
    selectedValue: currentValue,
  });

  roleSelect.value = isStaffRoleSelectable(currentValue)
    ? currentValue
    : "staff";
}

function toggleMemberPlayerFields(prefix) {
  const type = qs(`#${prefix}Type`).value;
  const isPlayer = type === "選手";

  [
    `#${prefix}JerseyNumber`,
    `#${prefix}Generation`,
    `#${prefix}ThrowingHand`,
    `#${prefix}BattingSide`,
    `#${prefix}PrimaryPosition`,
    `#${prefix}SecondaryPosition`,
  ].forEach((selector) => {
    const target = qs(selector);
    if (!target) return;
    target.disabled = !isPlayer;
    if (!isPlayer) {
      target.value = "";
    }
  });
}

function applyMemberTypeUi(prefix) {
  syncMemberRoleOptions(prefix);
  toggleMemberPlayerFields(prefix);
}

function getMemberFormData(prefix) {
  const type = qs(`#${prefix}Type`).value;
  const fullName = qs(`#${prefix}FullName`).value.trim();

  if (!fullName) {
    setMemberActionStatus("氏名を入力してください。", "error");
    return null;
  }

  return {
    type,
    role: qs(`#${prefix}Role`).value,
    fullName,
    jerseyNumber:
      type === "選手" ? qs(`#${prefix}JerseyNumber`).value.trim() || "-" : "-",
    generation:
      type === "選手" ? qs(`#${prefix}Generation`).value.trim() || "-" : "-",
    throwingHand:
      type === "選手" ? qs(`#${prefix}ThrowingHand`).value || "-" : "-",
    battingSide:
      type === "選手" ? qs(`#${prefix}BattingSide`).value || "-" : "-",
    primaryPosition:
      type === "選手" ? qs(`#${prefix}PrimaryPosition`).value || "-" : "-",
    secondaryPosition:
      type === "選手" ? qs(`#${prefix}SecondaryPosition`).value || "-" : "-",
    status: qs(`#${prefix}Status`).value,
    note: qs(`#${prefix}Note`).value.trim(),
  };
}

function applyTeamStatusFieldVisibility() {
  const membership = getCurrentMembership();
  const teamStatusRow = qs("#teamEditStatusRow");
  const teamStatus = qs("#teamEditStatus");

  if (!teamStatusRow || !teamStatus) return;

  const isAdmin = isAdminMembership(membership);
  teamStatusRow.classList.toggle("hidden", !isAdmin);
  teamStatus.disabled = !isAdmin;
}

function applyTeamCodeFieldVisibility() {
  const membership = getCurrentMembership();
  const teamCodeRow = qs("#teamEditCodeRow");

  if (!teamCodeRow) return;

  const isAdmin = isAdminMembership(membership);
  teamCodeRow.classList.toggle("hidden", !isAdmin);
}

function fillTeamEditModal(team) {
  qs("#teamEditName").value = team.teamName;
  qs("#teamEditSport").value = team.sport;
  qs("#teamEditCode").value = team.teamCode;
  qs("#teamEditPrefecture").value = team.prefecture;
  qs("#teamEditCity").value = team.city || "";
  qs("#teamEditCategory").value = team.category;
  qs("#teamEditStatus").value = team.status;
  qs("#teamEditFoundedYear").value = team.foundedYear;
  qs("#teamEditNote").value = team.note || "";
  qs("#teamEditModalTitle").textContent = "チーム情報編集";
  applyTeamStatusFieldVisibility();
  applyTeamCodeFieldVisibility();
}

function clearSeasonEditModal() {
  qs("#seasonEditIndex").value = "";
  qs("#seasonEditName").value = "";
  qs("#seasonEditYear").value = "";
  qs("#seasonEditStartDate").value = "";
  qs("#seasonEditEndDate").value = "";
  populateSeasonGenerationOptions([]);
  qs("#seasonEditStatus").value = "有効";
  qs("#seasonEditModalTitle").textContent = "シーズン新規追加";
}

function fillSeasonEditModal(seasonIndex) {
  const item = seasons[seasonIndex];

  qs("#seasonEditIndex").value = String(seasonIndex);
  qs("#seasonEditName").value = item.seasonName;
  qs("#seasonEditYear").value = item.year;
  qs("#seasonEditStartDate").value = toDateInputValue(item.startDate);
  qs("#seasonEditEndDate").value = toDateInputValue(item.endDate);
  populateSeasonGenerationOptions(item.generationNames || []);
  qs("#seasonEditStatus").value = item.status;
  qs("#seasonEditModalTitle").textContent = "シーズン編集";
}

function buildMemberFromCsvRow(teamCode, row) {
  const type = (row[0] || "").trim() || "選手";
  const fullName = (row[1] || "").trim();
  const jerseyNumber = (row[2] || "").trim();
  const generation = (row[3] || "").trim();
  const role = (row[4] || "").trim();
  const throwingHand = (row[5] || "").trim();
  const battingSide = (row[6] || "").trim();
  const primaryPosition = (row[7] || "").trim();
  const secondaryPosition = (row[8] || "").trim();
  const status = (row[9] || "").trim() || "有効";
  const note = (row[10] || "").trim();

  if (!fullName) {
    return null;
  }

  const isPlayer = type === "選手";

  return {
    teamCode,
    type,
    fullName,
    jerseyNumber: isPlayer ? jerseyNumber || "-" : "-",
    generation: isPlayer ? generation || "-" : "-",
    role: role || (isPlayer ? "player" : "staff"),
    throwingHand: isPlayer ? throwingHand || "-" : "-",
    battingSide: isPlayer ? battingSide || "-" : "-",
    primaryPosition: isPlayer ? primaryPosition || "-" : "-",
    secondaryPosition: isPlayer ? secondaryPosition || "-" : "-",
    status,
    note,
  };
}
