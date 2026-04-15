function showScreen(screenId) {
  qsa(".screen").forEach((screen) => screen.classList.add("hidden"));
  qs(`#${screenId}`).classList.remove("hidden");
}

function canAccessAppsView(membership) {
  return isAdminMembership(membership);
}

function canAccessRolesView(membership) {
  return isAdminMembership(membership);
}

function showView(viewId) {
  const membership = getCurrentMembership();

  if (viewId === "apps" && !canAccessAppsView(membership)) {
    setAppsActionStatus("この画面は開発元のみ利用できます。");
    return;
  }

  if (viewId === "roles" && !canAccessRolesView(membership)) {
    setRoleActionStatus("この画面は開発元のみ利用できます。", "error");
    return;
  }

  qsa(".view-section").forEach((view) => view.classList.add("hidden"));
  qs(`#view-${viewId}`).classList.remove("hidden");

  clearOtherActionStatuses(viewId);

  qsa(".nav-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewId);
  });
}

function toggleNavButtonsVisibility(buttons, allowedMenus, membership) {
  buttons.forEach((button) => {
    const isAppsMenu = button.dataset.view === "apps";
    const isRolesMenu = button.dataset.view === "roles";
    const shouldHide =
      !allowedMenus.includes(button.dataset.view) ||
      (isAppsMenu && !canAccessAppsView(membership)) ||
      (isRolesMenu && !canAccessRolesView(membership));

    button.classList.toggle("hidden", shouldHide);
  });
}

function renderHeader(team, membership) {
  const isMobile = window.innerWidth <= 768;
  qs("#headerTitle").textContent = isMobile ? "WinX-Sports" : team.teamName;

  const currentUser = getCurrentUser();
  const headerUserName = qs("#headerUserName");
  if (headerUserName) {
    headerUserName.textContent =
      currentUser?.displayName || currentUser?.fullName || "";
  }

  const navButtons = qsa(".nav-btn");
  const mobileNavButtons = qsa(".mobile-nav-btn");
  const allowedMenus = getAllowedMenus();
  const effectiveAllowedMenus = [...allowedMenus];
  const roleExtraMenusMap = {
    player: ["team"],
    coach: ["accounts", "notices"],
    staff: ["members", "accounts", "notices"],
  };
  const extraMenus = roleExtraMenusMap[membership?.role] || [];

  extraMenus.forEach((menu) => {
    if (!effectiveAllowedMenus.includes(menu)) {
      effectiveAllowedMenus.push(menu);
    }
  });

  toggleNavButtonsVisibility(navButtons, effectiveAllowedMenus, membership);
  toggleNavButtonsVisibility(
    mobileNavButtons,
    effectiveAllowedMenus,
    membership,
  );
}

function renderTop(team, membership) {
  const appCardsHtml = buildDashboardAppCards(team);
  qs("#topAppButtons").innerHTML = appCardsHtml;

  const noticesHtml = buildTopNoticeHtml(team, membership);
  qs("#topNotices").innerHTML = noticesHtml;
}

function getNormalizedEnabledApps(team) {
  const enabledApps = team?.enabledApps;

  if (!enabledApps) {
    return {
      physical: true,
      mental: true,
      learning: true,
      scorebook: true,
    };
  }

  return {
    physical: enabledApps.physical !== false,
    mental: enabledApps.mental !== false,
    learning: enabledApps.learning !== false,
    scorebook: enabledApps.scorebook !== false,
  };
}

function buildDashboardAppCards(team) {
  const appDefinitions = [
    {
      key: "physical",
      label: "フィジカル管理システム",
      value: "フィジカル管理",
      description: "日々の身体状態やコンディションの管理を行うシステムです。",
    },
    {
      key: "mental",
      label: "WinX-Mental",
      value: "メンタル管理",
      description: "日々の状態記録と振り返りを行うアプリです。",
    },
    {
      key: "learning",
      label: "WinX-Learning",
      value: "知識学習",
      description: "ルールや戦術の学習、理解度確認を行うアプリです。",
    },
    {
      key: "scorebook",
      label: "WinX-Scorebook",
      value: "試合記録",
      description: "試合の入力、記録、分析を行うアプリです。",
    },
  ];

  const enabledApps = getNormalizedEnabledApps(team);

  return appDefinitions
    .filter((app) => enabledApps[app.key])
    .map((app) => {
      return `
        <article class="app-summary-card">
          <div class="app-summary-title">${app.label}</div>
          <div class="app-summary-value">${app.value}</div>
          <div class="app-summary-sub">${app.description}</div>
          <button class="btn btn-primary js-open-app" data-app="${app.key}">開く</button>
        </article>
      `;
    })
    .join("");
}

function canManageTeamSettings(membership) {
  return hasPerm(WINX_AUTH_PERMISSIONS.TEAM_SETTINGS_EDIT, membership);
}

function getNoticeLevelLabel(level) {
  return level === "attention" ? "注意" : "通常";
}

function getNoticeTargetLabel(target) {
  if (target === "all") return "全体";
  if (target === "admin") return "管理者のみ";
  if (target === "staff") return "スタッフ以上";
  if (target === "player") return "選手のみ";
  return "全体";
}

function canViewOperationalNotice(notice, membership) {
  if (notice.target === "all") return true;
  if (notice.target === "admin") {
    return hasPerm(WINX_AUTH_PERMISSIONS.TEAM_SETTINGS_EDIT, membership);
  }
  if (notice.target === "staff") {
    return hasPerm(WINX_AUTH_PERMISSIONS.STAFF_ONLY, membership);
  }
  if (notice.target === "player") {
    return hasPerm(WINX_AUTH_PERMISSIONS.PLAYER_ONLY, membership);
  }
  return true;
}

function hasTeamMembership(user, teamCode) {
  return user.memberships.some(
    (membership) => membership.teamCode === teamCode,
  );
}

function getTeamUsersByRole(teamCode, role) {
  return WinXAuth.users.filter((user) => {
    return user.memberships.some((membership) => {
      return membership.teamCode === teamCode && membership.role === role;
    });
  });
}

function getTeamRoleDisplay(teamCode, role) {
  const users = getTeamUsersByRole(teamCode, role);
  if (!users.length) return "-";
  return users.map((user) => user.fullName).join(" / ");
}

function getTeamSeasonMemberCount(teamCode) {
  const enabledSeasonYear = getEnabledSeasonYear(teamCode);
  if (!enabledSeasonYear) return 0;

  return members.filter((item) => {
    return (
      item.teamCode === teamCode &&
      isMemberActiveInSeasonYear(teamCode, item, enabledSeasonYear)
    );
  }).length;
}

function getTeamActivePlayerCount(teamCode) {
  return members.filter((item) => {
    return (
      item.teamCode === teamCode &&
      item.role === "player" &&
      item.status === "在籍"
    );
  }).length;
}

function getGenerationMemberCounts(teamCode, generationName) {
  const rows = members.filter((item) => {
    return (
      item.teamCode === teamCode &&
      item.type === "選手" &&
      item.generation === generationName
    );
  });

  return {
    activeCount: rows.filter((item) => item.status === "在籍").length,
    withdrawnCount: rows.filter(
      (item) => item.status === "退部" || item.status === "引退",
    ).length,
    suspendedCount: rows.filter((item) => item.status === "休部").length,
  };
}

function getSeasonMemberCounts(teamCode, season) {
  const targetGenerationNames = season.generationNames || [];
  const rows = members.filter((item) => {
    return (
      item.teamCode === teamCode &&
      item.type === "選手" &&
      targetGenerationNames.includes(item.generation)
    );
  });

  return {
    activeCount: rows.filter((item) => item.status === "在籍").length,
    withdrawnCount: rows.filter(
      (item) => item.status === "退部" || item.status === "引退",
    ).length,
    suspendedCount: rows.filter((item) => item.status === "休部").length,
  };
}

function getTeamOperationalNotices(teamCode) {
  return operationalNotices.filter((item) => item.teamCode === teamCode);
}

function getTeamGenerations(teamCode) {
  return generations.filter((item) => item.teamCode === teamCode);
}

function getTeamSeasons(teamCode) {
  return seasons.filter((item) => item.teamCode === teamCode);
}

function buildTopNoticeHtml(team, membership) {
  const rows = getTeamOperationalNotices(team.teamCode)
    .filter((notice) => notice.status === "公開")
    .filter((notice) => canViewOperationalNotice(notice, membership))
    .sort((a, b) => String(b.postedAt).localeCompare(String(a.postedAt)));

  if (!rows.length) {
    return `<div class="notice-item">現在表示できるお知らせはありません。</div>`;
  }

  return rows
    .map((notice) => {
      return `
        <div class="notice-item notice-item-rich notice-level-${escapeHtml(notice.level)}">
          <div class="notice-item-head">
            <span class="notice-item-title">${escapeHtml(notice.title)}</span>
            <span class="notice-item-date">${escapeHtml(notice.postedAt)}</span>
          </div>
          <div class="notice-item-body">${escapeHtml(notice.body)}</div>
        </div>
      `;
    })
    .join("");
}

function renderNoticeManagement(team, membership) {
  if (!qs("#noticeActionStatus")?.textContent) {
    clearNoticeActionStatus();
  }

  const canEdit = canManageOperationalNotices(membership);
  const rows = getTeamOperationalNotices(team.teamCode);

  qs("#noticeTableSummary").textContent = `登録済み件数：${rows.length}件`;
  qs("#openNoticeCreateBtn").classList.toggle("hidden", !canEdit);

  const createRowHtml =
    canEdit && state.noticeCreateMode
      ? `
        <tr class="notice-card-row notice-card-row-create">
          <td data-label="投稿日">
            <input
              id="noticeCreatePostedAt"
              class="input notice-table-control"
              type="date"
              value="${new Date().toISOString().slice(0, 10)}"
            />
          </td>
          <td data-label="タイトル">
            <input
              id="noticeCreateTitle"
              class="input notice-table-control"
              type="text"
            />
          </td>
          <td data-label="本文">
            <textarea
              id="noticeCreateBody"
              class="textarea notice-table-control notice-table-textarea"
            ></textarea>
          </td>
          <td data-label="レベル">
            <select id="noticeCreateLevel" class="select notice-table-control">
              <option value="info">通常</option>
              <option value="attention">注意</option>
            </select>
          </td>
          <td data-label="対象">
            <select id="noticeCreateTarget" class="select notice-table-control">
              <option value="all">全体</option>
              <option value="admin">管理者のみ</option>
              <option value="staff">スタッフ以上</option>
              <option value="player">選手のみ</option>
            </select>
          </td>
          <td data-label="状態">
            <select id="noticeCreateStatus" class="select notice-table-control">
              <option value="公開">公開</option>
              <option value="下書き">下書き</option>
            </select>
          </td>
          <td data-label="編集" class="notice-card-action-cell">
            <button
              type="button"
              class="btn btn-secondary js-notice-create-cancel notice-table-btn"
            >
              キャンセル
            </button>
          </td>
          <td data-label="削除" class="notice-card-action-cell">
            <button
              type="button"
              class="btn btn-primary js-notice-create notice-table-btn"
            >
              追加
            </button>
          </td>
        </tr>
      `
      : "";

  qs("#noticesTableBody").innerHTML = `
      ${createRowHtml}
      ${rows
        .map((item) => {
          const originalIndex = operationalNotices.indexOf(item);
          const isEditing = state.noticeEditingIndex === originalIndex;

          return `
          <tr class="notice-card-row${isEditing ? " is-editing" : ""}">
            <td data-label="投稿日">
              ${
                isEditing
                  ? `<input id="noticePostedAt-${originalIndex}" class="input notice-table-control" type="date" value="${toDateInputValue(item.postedAt)}" />`
                  : `<span class="notice-table-text">${escapeHtml(item.postedAt)}</span>`
              }
            </td>
            <td data-label="タイトル">
              ${
                isEditing
                  ? `<input id="noticeTitle-${originalIndex}" class="input notice-table-control" type="text" value="${escapeHtml(item.title)}" />`
                  : `<span class="notice-table-text">${escapeHtml(item.title)}</span>`
              }
            </td>
            <td data-label="本文">
              ${
                isEditing
                  ? `<textarea id="noticeBody-${originalIndex}" class="textarea notice-table-control notice-table-textarea">${escapeHtml(item.body || "")}</textarea>`
                  : `<span class="notice-table-text notice-table-text-multiline">${escapeHtml(item.body || "-")}</span>`
              }
            </td>
            <td data-label="レベル">
              ${
                isEditing
                  ? `
                <select id="noticeLevel-${originalIndex}" class="select notice-table-control">
                  <option value="info"${item.level === "info" ? " selected" : ""}>通常</option>
                  <option value="attention"${item.level === "attention" ? " selected" : ""}>注意</option>
                </select>
                `
                  : `<span class="notice-table-text">${escapeHtml(getNoticeLevelLabel(item.level))}</span>`
              }
            </td>
            <td data-label="対象">
              ${
                isEditing
                  ? `
                <select id="noticeTarget-${originalIndex}" class="select notice-table-control">
                  <option value="all"${item.target === "all" ? " selected" : ""}>全体</option>
                  <option value="admin"${item.target === "admin" ? " selected" : ""}>管理者のみ</option>
                  <option value="staff"${item.target === "staff" ? " selected" : ""}>スタッフ以上</option>
                  <option value="player"${item.target === "player" ? " selected" : ""}>選手のみ</option>
                </select>
                `
                  : `<span class="notice-table-text">${escapeHtml(getNoticeTargetLabel(item.target))}</span>`
              }
            </td>
            <td data-label="状態">
              ${
                isEditing
                  ? `
                <select id="noticeStatus-${originalIndex}" class="select notice-table-control">
                  <option value="公開"${item.status === "公開" ? " selected" : ""}>公開</option>
                  <option value="下書き"${item.status === "下書き" ? " selected" : ""}>下書き</option>
                </select>
                `
                  : `<span class="notice-table-text">${escapeHtml(item.status)}</span>`
              }
            </td>
            <td data-label="編集" class="notice-card-action-cell">
              ${
                canEdit
                  ? `
                <button
                  type="button"
                  class="btn ${isEditing ? "btn-secondary js-notice-cancel" : "btn-ghost js-notice-edit"} notice-table-btn"
                  data-notice-index="${originalIndex}"
                >
                  ${isEditing ? "キャンセル" : "編集"}
                </button>
                `
                  : "-"
              }
            </td>
            <td data-label="削除" class="notice-card-action-cell">
              ${
                canEdit
                  ? isEditing
                    ? `
                <button
                  type="button"
                  class="btn btn-primary js-notice-save notice-table-btn"
                  data-notice-index="${originalIndex}"
                >
                  保存
                </button>
                `
                    : `
                <button
                  type="button"
                  class="btn btn-secondary js-notice-delete notice-table-btn"
                  data-notice-index="${originalIndex}"
                >
                  削除
                </button>
                `
                  : "-"
              }
            </td>
          </tr>
        `;
        })
        .join("")}
    `;
}

function renderTeamInfo(team, membership) {
  if (!qs("#teamActionStatus")?.textContent) {
    clearTeamActionStatus();
  }

  const canEdit = canManageTeamSettings(membership);
  const isAdmin = isAdminMembership(membership);

  const teamPageSubtitle = qs("#teamPageSubtitle");
  if (teamPageSubtitle) {
    teamPageSubtitle.textContent = isPlayerMembership(membership)
      ? "チーム基本情報を確認できます。"
      : "チーム基本情報を管理します。";
  }

  const director = getTeamRoleDisplay(team.teamCode, "manager");
  const coaches = getTeamRoleDisplay(team.teamCode, "coach");
  const managers = getTeamRoleDisplay(team.teamCode, "staff");
  const memberCount = getTeamSeasonMemberCount(team.teamCode);
  const activePlayerCount = getTeamActivePlayerCount(team.teamCode);

  qs("#teamInfoList").innerHTML = `
      <div class="team-info-shell">
        <div class="team-info-toolbar">
          ${
            canEdit
              ? `<button type="button" id="teamInfoEditInlineBtn" class="btn btn-primary team-info-edit-btn">編集</button>`
              : ""
          }
        </div>

        <div class="team-info-hero">
          <div class="team-info-hero-main">
            <div class="team-info-hero-title">${escapeHtml(team.teamName)}</div>
            <div class="team-info-hero-meta">
              <span>${escapeHtml(team.sport)}</span>
              <span>・</span>
              <span>${escapeHtml(team.category)}</span>
              <span>・</span>
              <span>${escapeHtml(team.prefecture)}${team.city ? escapeHtml(team.city) : ""}</span>
            </div>
          </div>
        </div>

        <div class="team-info-grid team-info-grid-fluid">
          <div class="team-info-item">
            <div class="team-info-label">チーム名</div>
            <div class="team-info-value">${escapeHtml(team.teamName)}</div>
          </div>
          <div class="team-info-item">
            <div class="team-info-label">創設年</div>
            <div class="team-info-value">${team.foundedYear === "-" ? "-" : `${escapeHtml(team.foundedYear)}年`}</div>
          </div>
          <div class="team-info-item">
            <div class="team-info-label">都道府県</div>
            <div class="team-info-value">${escapeHtml(team.prefecture)}</div>
          </div>
          <div class="team-info-item">
            <div class="team-info-label">市町村</div>
            <div class="team-info-value">${escapeHtml(team.city || "-")}</div>
          </div>

          <div class="team-info-item team-info-item-primary">
            <div class="team-info-label">監督</div>
            <div class="team-info-value">${escapeHtml(director)}</div>
          </div>
          <div class="team-info-item">
            <div class="team-info-label">コーチ</div>
            <div class="team-info-value">${escapeHtml(coaches)}</div>
          </div>
          <div class="team-info-item">
            <div class="team-info-label">マネージャー</div>
            <div class="team-info-value">${escapeHtml(managers)}</div>
          </div>
          ${
            isAdmin
              ? `
          <div class="team-info-item">
            <div class="team-info-label">状態</div>
            <div class="team-info-value">${escapeHtml(team.status)}</div>
          </div>
          `
              : ""
          }
          <div class="team-info-item">
            <div class="team-info-label">所属人数</div>
            <div class="team-info-value team-info-value-strong">${escapeHtml(String(memberCount))}名</div>
          </div>
          <div class="team-info-item">
            <div class="team-info-label">選手人数</div>
            <div class="team-info-value team-info-value-strong">${escapeHtml(String(activePlayerCount))}名</div>
          </div>

          <div class="team-info-item team-info-item-wide">
            <div class="team-info-label">備考</div>
            <div class="team-info-value">${escapeHtml(team.note || "-")}</div>
          </div>
        </div>
      </div>
    `;

  const teamInfoEditInlineBtn = qs("#teamInfoEditInlineBtn");
  if (teamInfoEditInlineBtn) {
    teamInfoEditInlineBtn.onclick = function () {
      clearTeamActionStatus();
      fillTeamEditModal(team);
      openModal("teamEditModal");
    };
  }
}

function isMemberActiveInSeasonYear(teamCode, member, seasonYear) {
  if (!seasonYear) return true;
  if (member.type !== "選手") return true;
  if (!member.generation || member.generation === "-") return false;

  const year = Number(seasonYear);
  const targetSeasons = seasons.filter((item) => {
    return item.teamCode === teamCode && Number(item.year) === year;
  });

  if (!targetSeasons.length) return false;

  return targetSeasons.some((season) => {
    return (season.generationNames || []).includes(member.generation);
  });
}

function getEnabledSeasonYear(teamCode) {
  const enabledSeason = getTeamSeasons(teamCode).find((item) => {
    return item.status === "有効";
  });

  return enabledSeason ? String(enabledSeason.year) : "";
}

function findAccountByMember(teamCode, member) {
  return (
    WinXAuth.users.find((user) => {
      return (
        hasTeamMembership(user, teamCode) && user.fullName === member.fullName
      );
    }) || null
  );
}

function getAccountSeasonYearLabel(teamCode, generationName) {
  if (!generationName || generationName === "-") return "-";

  const enabledSeasonYear = getEnabledSeasonYear(teamCode);
  if (!enabledSeasonYear) return "-";

  const targetSeason = getTeamSeasons(teamCode).find((item) => {
    return (
      String(item.year) === String(enabledSeasonYear) &&
      (item.generationNames || []).includes(generationName)
    );
  });

  return targetSeason ? `${escapeHtml(String(enabledSeasonYear))}年度` : "-";
}

function getMemberRoleSortOrder(role) {
  if (role === "player") return 1;
  if (role === "staff") return 2;
  if (role === "manager") return 3;
  if (role === "coach") return 4;
  return 99;
}

function renderMembers(team) {
  if (!qs("#memberActionStatus")?.textContent) {
    clearMemberActionStatus();
  }

  if (state.memberSeasonYearInitializedTeamCode !== team.teamCode) {
    state.memberSeasonYear = getEnabledSeasonYear(team.teamCode);
    state.memberSeasonYearInitializedTeamCode = team.teamCode;
  }

  const currentMembership = getCurrentMembership();
  const currentUser = getCurrentUser();
  const isPlayer = isPlayerMembership(currentMembership);
  const isStaff = isWinXAuthRole(currentMembership?.role, "staff");

  const membersPageSubtitle = qs("#membersPageSubtitle");
  if (membersPageSubtitle) {
    membersPageSubtitle.innerHTML = isPlayer
      ? "チーム内のメンバー情報を確認できます。"
      : "選手・スタッフの一覧と状態を管理します。個別登録と CSV での一括登録が可能です。<br />この画面から登録したメンバーは、アカウントも自動で生成されます。";
  }

  const generationFilter = qs("#memberGenerationFilter");
  const seasonYearFilter = qs("#memberSeasonYearFilter");

  const seasonYearOptions = [
    ...new Set(getTeamSeasons(team.teamCode).map((item) => String(item.year))),
  ].sort((a, b) => Number(b) - Number(a));

  seasonYearFilter.innerHTML =
    `<option value="">年度：すべて</option>` +
    seasonYearOptions
      .map(
        (item) =>
          `<option value="${escapeHtml(item)}">${escapeHtml(item)}年度</option>`,
      )
      .join("");

  if (
    state.memberSeasonYear &&
    !seasonYearOptions.includes(state.memberSeasonYear)
  ) {
    state.memberSeasonYear = "";
  }
  seasonYearFilter.value = state.memberSeasonYear;

  const targetGenerationNames = state.memberSeasonYear
    ? [
        ...new Set(
          getTeamSeasons(team.teamCode)
            .filter((item) => {
              return String(item.year) === state.memberSeasonYear;
            })
            .flatMap((item) => item.generationNames || []),
        ),
      ]
    : null;

  const generationOptions = getTeamGenerations(team.teamCode)
    .filter((item) => {
      return (
        !targetGenerationNames ||
        targetGenerationNames.includes(item.generationName)
      );
    })
    .sort((a, b) => a.entranceYear - b.entranceYear)
    .map((item) => item.generationName);

  generationFilter.innerHTML =
    `<option value="">期生：すべて</option>` +
    generationOptions
      .map(
        (item) =>
          `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`,
      )
      .join("");

  if (
    state.memberGeneration &&
    !generationOptions.includes(state.memberGeneration)
  ) {
    state.memberGeneration = "";
  }
  generationFilter.value = state.memberGeneration;

  const registeredCount = members.filter((item) => {
    return (
      item.teamCode === team.teamCode &&
      ["player", "staff", "manager", "coach"].includes(item.role)
    );
  }).length;
  const displaySeasonYear =
    state.memberSeasonYear || getEnabledSeasonYear(team.teamCode) || "";

  qs("#memberTableSummary").textContent = `登録済み件数：${registeredCount}件`;
  qs("#memberTableSummary").classList.toggle("hidden", isPlayer);

  qs("#memberKeyword")?.classList.toggle("hidden", isPlayer);
  qs("#memberTypeFilter")?.classList.toggle("hidden", isPlayer);
  qs("#memberGenerationFilter")?.classList.toggle("hidden", isPlayer);
  qs("#memberSeasonYearFilter")?.classList.toggle("hidden", isPlayer);
  qs("#memberStatusFilter")?.classList.toggle("hidden", isPlayer);
  qs("#clearMemberFiltersBtn")?.classList.toggle("hidden", isPlayer);
  qs("#memberExportCsvBtn")?.classList.toggle("hidden", isPlayer);
  qs("#memberImportCsvBtn")?.classList.toggle("hidden", isPlayer);
  qs("#openMemberCreateBtn")?.classList.toggle("hidden", isPlayer);

  const createRowHtml =
    !isPlayer && state.memberCreateMode
      ? `
        <tr class="member-card-row member-card-row-create">
          <td data-label="年度"><span class="member-table-text">-</span></td>
          <td data-label="期生">
            <select id="memberCreateGenerationInline" class="select member-table-control">
              <option value="">選択してください</option>
              ${generationOptions
                .map(
                  (generationName) =>
                    `<option value="${escapeHtml(generationName)}">${escapeHtml(generationName)}</option>`,
                )
                .join("")}
            </select>
          </td>
          <td data-label="役割">
            <select id="memberCreateRoleInline" class="select member-table-control">
              ${
                isAdminMembership(currentMembership)
                  ? `<option value="admin">開発元</option>`
                  : ""
              }
              <option value="manager">監督</option>
              <option value="coach">コーチ</option>
              <option value="staff">マネージャー</option>
              <option value="player" selected>選手</option>
            </select>
          </td>
          <td data-label="ユーザー名"><input id="memberCreateFullNameInline" class="input member-table-control" type="text" /></td>
          <td data-label="背番号"><input id="memberCreateJerseyNumberInline" class="input member-table-control" type="text" /></td>
          <td data-label="利き腕">
            <select id="memberCreateThrowingHandInline" class="select member-table-control">
              <option value="">選択してください</option>
              <option value="右">右</option>
              <option value="左">左</option>
              <option value="両">両</option>
            </select>
          </td>
          <td data-label="利き打ち">
            <select id="memberCreateBattingSideInline" class="select member-table-control">
              <option value="">選択してください</option>
              <option value="右">右</option>
              <option value="左">左</option>
              <option value="両">両</option>
            </select>
          </td>
          <td data-label="ポジション">
            <select id="memberCreatePrimaryPositionInline" class="select member-table-control">
              <option value="">選択してください</option>
              <option value="投手">投手</option>
              <option value="捕手">捕手</option>
              <option value="一塁">一塁</option>
              <option value="二塁">二塁</option>
              <option value="三塁">三塁</option>
              <option value="遊撃">遊撃</option>
              <option value="左翼">左翼</option>
              <option value="中堅">中堅</option>
              <option value="右翼">右翼</option>
              <option value="DP">DP</option>
              <option value="FP">FP</option>
            </select>
          </td>
          <td data-label="在籍状態">
            <select id="memberCreateStatusInline" class="select member-table-control">
              <option value="在籍">在籍</option>
              <option value="休部">休部</option>
              <option value="退部">退部</option>
              <option value="引退">引退</option>
            </select>
          </td>
          <td data-label="アカウント"><span class="member-table-text">有効</span></td>
          <td data-label="編集" class="member-card-action-cell">
            <button type="button" class="btn btn-secondary js-member-create-cancel member-table-btn">
              キャンセル
            </button>
          </td>
          <td data-label="保存" class="member-card-action-cell">
            <button type="button" class="btn btn-primary js-member-create member-table-btn">
              追加
            </button>
          </td>
          <td data-label="削除" class="member-card-action-cell"><button type="button" class="btn btn-secondary member-table-btn" disabled>削除</button></td>
        </tr>
      `
      : "";

  const filtered = members
    .filter((item) => item.teamCode === team.teamCode)
    .filter((item) => !isWinXAuthRole(item.role, "admin"))
    .filter(
      (item) =>
        !state.memberKeyword || item.fullName.includes(state.memberKeyword),
    )
    .filter((item) => !state.memberType || item.type === state.memberType)
    .filter(
      (item) =>
        !state.memberGeneration || item.generation === state.memberGeneration,
    )
    .filter((item) =>
      isMemberActiveInSeasonYear(team.teamCode, item, state.memberSeasonYear),
    )
    .filter((item) => !state.memberStatus || item.status === state.memberStatus)
    .sort((a, b) => {
      const roleDiff =
        getMemberRoleSortOrder(a.role) - getMemberRoleSortOrder(b.role);

      if (roleDiff !== 0) return roleDiff;

      return String(a.fullName).localeCompare(String(b.fullName), "ja");
    });

  qs("#membersTableBody").innerHTML = `
      ${createRowHtml}
      ${filtered
        .map((item) => {
          const originalIndex = members.indexOf(item);
          const account = findAccountByMember(team.teamCode, item);
          const canEditRow =
            !isPlayer || item.fullName === currentUser?.fullName;
          const canEditStatusFields =
            isAdminMembership(currentMembership) ||
            isWinXAuthRole(currentMembership?.role, "manager") ||
            isWinXAuthRole(currentMembership?.role, "coach");
          const isEditing =
            canEditRow && state.memberEditingIndex === originalIndex;
          const generationSelectHtml =
            `<select id="memberGenerationInline-${originalIndex}" class="select member-table-control">` +
            `<option value="">選択してください</option>` +
            generationOptions
              .map((generationName) => {
                const selected =
                  generationName ===
                  (item.generation === "-" ? "" : item.generation)
                    ? " selected"
                    : "";
                return `<option value="${escapeHtml(generationName)}"${selected}>${escapeHtml(generationName)}</option>`;
              })
              .join("") +
            `</select>`;

          return `
            <tr class="member-card-row${isEditing ? " is-editing" : ""}">
              <td data-label="年度"><span class="member-table-text">${displaySeasonYear ? `${escapeHtml(displaySeasonYear)}年度` : "-"}</span></td>
              <td data-label="期生">
                ${
                  isEditing
                    ? generationSelectHtml
                    : `<span class="member-table-text">${item.generation && item.generation !== "-" ? `${escapeHtml(item.generation)}期生` : "-"}</span>`
                }
              </td>
              <td data-label="役割"><span class="member-table-text">${escapeHtml(getRoleNameLabel(team.teamCode, item.role))}</span></td>
              <td data-label="ユーザー名">
                ${
                  isEditing
                    ? `<input id="memberFullNameInline-${originalIndex}" class="input member-table-control" type="text" value="${escapeHtml(item.fullName)}" />`
                    : `<span class="member-table-text member-card-name">${escapeHtml(item.fullName)}</span>`
                }
              </td>
              <td data-label="背番号">
                ${
                  isEditing
                    ? `<input id="memberJerseyNumberInline-${originalIndex}" class="input member-table-control" type="text" value="${escapeHtml(item.jerseyNumber === "-" ? "" : item.jerseyNumber)}" />`
                    : `<span class="member-table-text">${escapeHtml(item.jerseyNumber)}</span>`
                }
              </td>
              <td data-label="利き腕">
                ${
                  isEditing
                    ? `
                <select id="memberThrowingHandInline-${originalIndex}" class="select member-table-control">
                  <option value="">選択してください</option>
                  <option value="右"${item.throwingHand === "右" ? " selected" : ""}>右</option>
                  <option value="左"${item.throwingHand === "左" ? " selected" : ""}>左</option>
                  <option value="両"${item.throwingHand === "両" ? " selected" : ""}>両</option>
                </select>
                `
                    : `<span class="member-table-text">${escapeHtml(item.throwingHand)}</span>`
                }
              </td>
              <td data-label="利き打ち">
                ${
                  isEditing
                    ? `
                <select id="memberBattingSideInline-${originalIndex}" class="select member-table-control">
                  <option value="">選択してください</option>
                  <option value="右"${item.battingSide === "右" ? " selected" : ""}>右</option>
                  <option value="左"${item.battingSide === "左" ? " selected" : ""}>左</option>
                  <option value="両"${item.battingSide === "両" ? " selected" : ""}>両</option>
                </select>
                `
                    : `<span class="member-table-text">${escapeHtml(item.battingSide)}</span>`
                }
              </td>
              <td data-label="ポジション">
                ${
                  isEditing
                    ? `
                <select id="memberPrimaryPositionInline-${originalIndex}" class="select member-table-control">
                  <option value="">選択してください</option>
                  <option value="投手"${item.primaryPosition === "投手" ? " selected" : ""}>投手</option>
                  <option value="捕手"${item.primaryPosition === "捕手" ? " selected" : ""}>捕手</option>
                  <option value="一塁"${item.primaryPosition === "一塁" ? " selected" : ""}>一塁</option>
                  <option value="二塁"${item.primaryPosition === "二塁" ? " selected" : ""}>二塁</option>
                  <option value="三塁"${item.primaryPosition === "三塁" ? " selected" : ""}>三塁</option>
                  <option value="遊撃"${item.primaryPosition === "遊撃" ? " selected" : ""}>遊撃</option>
                  <option value="左翼"${item.primaryPosition === "左翼" ? " selected" : ""}>左翼</option>
                  <option value="中堅"${item.primaryPosition === "中堅" ? " selected" : ""}>中堅</option>
                  <option value="右翼"${item.primaryPosition === "右翼" ? " selected" : ""}>右翼</option>
                  <option value="DP"${item.primaryPosition === "DP" ? " selected" : ""}>DP</option>
                  <option value="FP"${item.primaryPosition === "FP" ? " selected" : ""}>FP</option>
                </select>
                `
                    : `<span class="member-table-text">${escapeHtml(item.primaryPosition)}</span>`
                }
              </td>
              <td data-label="在籍状態">
                ${
                  isEditing && canEditStatusFields
                    ? `
                <select id="memberStatusInline-${originalIndex}" class="select member-table-control">
                  <option value="在籍"${item.status === "在籍" ? " selected" : ""}>在籍</option>
                  <option value="休部"${item.status === "休部" ? " selected" : ""}>休部</option>
                  <option value="退部"${item.status === "退部" ? " selected" : ""}>退部</option>
                  <option value="引退"${item.status === "引退" ? " selected" : ""}>引退</option>
                </select>
                `
                    : buildStatusBadgeHtml(item.status)
                }
              </td>
              <td data-label="アカウント">
                ${
                  isEditing && canEditStatusFields && account
                    ? `
                <select id="memberAccountStatusInline-${originalIndex}" class="select member-table-control">
                  <option value="有効"${account.accountStatus === "有効" ? " selected" : ""}>有効</option>
                  <option value="無効"${account.accountStatus === "無効" ? " selected" : ""}>無効</option>
                </select>
                `
                    : account
                      ? buildStatusBadgeHtml(account.accountStatus)
                      : buildStatusBadgeHtml("未発行")
                }
              </td>
              <td data-label="編集" class="member-card-action-cell">
                ${
                  canEditRow
                    ? `
                <button
                  type="button"
                  class="btn ${isEditing ? "btn-secondary js-member-cancel" : "btn-ghost js-member-edit"} member-table-btn"
                  data-member-index="${originalIndex}"
                >
                  ${isEditing ? "キャンセル" : "編集"}
                </button>
                `
                    : `<span class="member-table-text">-</span>`
                }
              </td>
              <td data-label="保存" class="member-card-action-cell">
                ${
                  isEditing
                    ? `
                <button
                  type="button"
                  class="btn btn-primary js-member-save member-table-btn"
                  data-member-index="${originalIndex}"
                >
                  保存
                </button>
                `
                    : `<span class="member-table-text">-</span>`
                }
              </td>
              <td data-label="削除" class="member-card-action-cell">
                ${
                  isPlayer || isStaff
                    ? `<span class="member-table-text">-</span>`
                    : `
                <button
                  type="button"
                  class="btn btn-secondary js-member-delete member-table-btn"
                  data-member-index="${originalIndex}"
                >
                  削除
                </button>
                `
                }
              </td>
            </tr>
          `;
        })
        .join("")}
    `;
}

function renderAccounts(team) {
  if (!qs("#accountActionStatus")?.textContent) {
    clearAccountActionStatus();
  }

  const currentUser = getCurrentUser();
  const currentMembership = getCurrentMembership();
  const isPlayer = isPlayerMembership(currentMembership);
  const isStaff = isWinXAuthRole(currentMembership?.role, "staff");

  const accountsPageSubtitle = qs("#accountsPageSubtitle");
  if (accountsPageSubtitle) {
    accountsPageSubtitle.innerHTML = isPlayer
      ? "チーム所属アカウント情報を確認できます。"
      : "チーム所属アカウントの一覧と状態を管理します。<br />メンバー情報で登録した時点でアカウントは発行済みのため、この画面での新規登録は不要です。";
  }

  const registeredCount = WinXAuth.users.filter((user) => {
    const membership = user.memberships.find(
      (item) => item.teamCode === team.teamCode,
    );

    return membership
      ? ["player", "staff", "manager", "coach"].includes(membership.role)
      : false;
  }).length;

  qs("#accountTableSummary").textContent = `登録済み件数：${registeredCount}件`;
  qs("#accountTableSummary").classList.toggle("hidden", isPlayer);

  qs("#accountKeyword")?.classList.toggle("hidden", isPlayer);
  qs("#accountGenerationFilter")?.classList.toggle("hidden", isPlayer);
  qs("#accountRoleFilter")?.classList.toggle("hidden", isPlayer);
  qs("#accountStatusFilter")?.classList.toggle("hidden", isPlayer);
  qs("#clearAccountFiltersBtn")?.classList.toggle("hidden", isPlayer);

  const generationOptions = [
    ...new Set(
      members
        .filter((member) => member.teamCode === team.teamCode)
        .map((member) => member.generation)
        .filter((generation) => generation && generation !== "-"),
    ),
  ].sort((a, b) => Number(a) - Number(b));

  const roleOptions = [
    ...new Set(
      WinXAuth.users
        .filter((user) => hasTeamMembership(user, team.teamCode))
        .map((user) => {
          const membership = user.memberships.find(
            (item) => item.teamCode === team.teamCode,
          );
          return membership?.role || "";
        })
        .filter(Boolean),
    ),
  ];

  const accountKeyword = qs("#accountKeyword");
  const accountGenerationFilter = qs("#accountGenerationFilter");
  const accountRoleFilter = qs("#accountRoleFilter");
  const accountStatusFilter = qs("#accountStatusFilter");

  if (accountGenerationFilter) {
    accountGenerationFilter.innerHTML =
      `<option value="">期生：すべて</option>` +
      generationOptions
        .map(
          (item) =>
            `<option value="${escapeHtml(item)}">${escapeHtml(item)}期生</option>`,
        )
        .join("");
    accountGenerationFilter.value = state.accountGeneration || "";
  }

  if (accountRoleFilter) {
    accountRoleFilter.innerHTML =
      `<option value="">役割：すべて</option>` +
      roleOptions
        .map(
          (item) =>
            `<option value="${escapeHtml(item)}">${escapeHtml(getRoleNameLabel(team.teamCode, item))}</option>`,
        )
        .join("");
    accountRoleFilter.value = state.accountRole || "";
  }

  const rows = WinXAuth.users
    .filter((user) => hasTeamMembership(user, team.teamCode))
    .filter((user) => {
      const membership = user.memberships.find(
        (item) => item.teamCode === team.teamCode,
      );
      if (!membership) return false;

      if (
        isAdminMembership(membership) &&
        !isAdminMembership(currentMembership)
      ) {
        return false;
      }

      return true;
    })
    .filter((user) => {
      return (
        !state.accountKeyword ||
        user.fullName.includes(state.accountKeyword) ||
        user.loginId.includes(state.accountKeyword)
      );
    })
    .filter((user) => {
      const membership = user.memberships.find(
        (item) => item.teamCode === team.teamCode,
      );
      return !state.accountRole || membership?.role === state.accountRole;
    })
    .filter((user) => {
      const linkedMember = members.find((member) => {
        return (
          member.teamCode === team.teamCode && member.fullName === user.fullName
        );
      });
      return (
        !state.accountGeneration ||
        linkedMember?.generation === state.accountGeneration
      );
    })
    .filter((user) => {
      return !state.accountStatus || user.accountStatus === state.accountStatus;
    })
    .filter((user) => !isPlayer || user.loginId === currentUser?.loginId)
    .sort((a, b) => {
      const membershipA = a.memberships.find(
        (item) => item.teamCode === team.teamCode,
      );
      const membershipB = b.memberships.find(
        (item) => item.teamCode === team.teamCode,
      );

      const roleDiff =
        getMemberRoleSortOrder(membershipA?.role || "") -
        getMemberRoleSortOrder(membershipB?.role || "");

      if (roleDiff !== 0) return roleDiff;

      return String(a.fullName).localeCompare(String(b.fullName), "ja");
    });

  if (accountKeyword) {
    accountKeyword.value = state.accountKeyword;
  }
  if (accountStatusFilter) {
    accountStatusFilter.value = state.accountStatus;
  }

  qs("#accountsTableBody").innerHTML = `
      ${rows
        .map((user) => {
          const originalIndex = WinXAuth.users.indexOf(user);
          const membership = user.memberships.find(
            (item) => item.teamCode === team.teamCode,
          );
          const roleValue = membership?.role || "player";
          const linkedMember = members.find((member) => {
            return (
              member.teamCode === team.teamCode &&
              member.fullName === user.fullName
            );
          });
          const accountGenerationName =
            linkedMember?.generation && linkedMember.generation !== "-"
              ? linkedMember.generation
              : ["manager", "coach"].includes(roleValue)
                ? "00"
                : "-";
          const seasonYearValue = getAccountSeasonYearLabel(
            team.teamCode,
            accountGenerationName,
          );
          const generationValue =
            accountGenerationName && accountGenerationName !== "-"
              ? `${escapeHtml(accountGenerationName)}期生`
              : "-";
          const canViewPassword = canViewAccountPassword(currentMembership);
          const isEditing = state.accountEditingIndex === originalIndex;

          return `
            <tr class="account-card-row${isEditing ? " is-editing" : ""}">
              <td data-label="年度"><span class="account-table-text">${seasonYearValue}</span></td>
              <td data-label="期生"><span class="account-table-text">${generationValue}</span></td>
              <td data-label="役割">
                <span class="account-table-text">${escapeHtml(getRoleNameLabel(team.teamCode, roleValue))}</span>
              </td>
              <td data-label="ユーザー名">
                ${
                  isEditing && !isPlayer
                    ? `<input id="accountFullName-${originalIndex}" class="input account-table-control" type="text" value="${escapeHtml(user.fullName)}" />`
                    : `<span class="account-table-text account-card-name">${escapeHtml(user.fullName)}</span>`
                }
              </td>
              <td data-label="ユーザーID"><span class="account-table-text">${escapeHtml(user.loginId)}</span></td>
              <td data-label="パスワード">
                ${
                  isEditing
                    ? `<input id="accountPassword-${originalIndex}" class="input account-table-control" type="password" value="${escapeHtml(user.password)}" />`
                    : `<span class="account-table-text">${canViewPassword ? escapeHtml(user.password) : escapeHtml(getMaskedPassword(user.password))}</span>`
                }
              </td>
              <td data-label="最終ログイン"><span class="account-table-text">${escapeHtml(user.lastLoginAt)}</span></td>
              <td data-label="状態">
                ${buildStatusBadgeHtml(user.accountStatus)}
              </td>
              <td data-label="編集" class="account-card-action-cell">
                <button
                  type="button"
                  class="btn ${isEditing ? "btn-secondary js-account-cancel" : "btn-ghost js-account-edit"} account-table-btn"
                  data-account-index="${originalIndex}"
                >
                  ${isEditing ? "キャンセル" : "編集"}
                </button>
              </td>
              <td data-label="保存" class="account-card-action-cell">
                ${
                  isEditing
                    ? `
                <button
                  type="button"
                  class="btn btn-primary js-account-save account-table-btn"
                  data-account-index="${originalIndex}"
                >
                  保存
                </button>
                `
                    : `<span class="account-table-text">-</span>`
                }
              </td>
              <td data-label="削除" class="account-card-action-cell">
                ${
                  isPlayer ||
                  isStaff ||
                  isAdminMembership(membership) ||
                  currentUser?.loginId === user.loginId
                    ? `<span class="account-table-text">-</span>`
                    : `
                <button
                  type="button"
                  class="btn btn-secondary js-account-delete account-table-btn"
                  data-account-index="${originalIndex}"
                >
                  削除
                </button>
                `
                }
              </td>
            </tr>
          `;
        })
        .join("")}
    `;
}

function renderRoles(team, membership) {
  if (!qs("#roleActionStatus")?.textContent) {
    clearRoleActionStatus();
  }

  const canEdit = canManageTeamSettings(membership);
  const roleDefinitions = getDefaultRoleDefinitions();
  const rolePermissions = getTeamRolePermissions(team.teamCode);

  qs("#rolesTableBody").innerHTML = roleDefinitions
    .map((definition) => {
      const item = rolePermissions[definition.roleCode];
      const memberCount = getTeamRoleMemberCount(team.teamCode, item.roleCode);
      return `
          <tr class="role-card-row">
            <td data-label="役割">
              <span class="role-table-text role-card-name">${escapeHtml(item.roleName)}</span>
            </td>
            <td data-label="種別">
              <span class="role-table-text">${escapeHtml(item.roleCode)}</span>
            </td>
            <td data-label="人数">
              <span class="role-table-text">${escapeHtml(String(memberCount))}人</span>
            </td>
            <td data-label="Scorebook">
              <span class="role-table-text">${escapeHtml(item.scorebook)}</span>
            </td>
            <td data-label="Learning">
              <span class="role-table-text">${escapeHtml(item.learning)}</span>
            </td>
            <td data-label="Mental">
              <span class="role-table-text">${escapeHtml(item.mental)}</span>
            </td>
            <td data-label="編集" class="role-card-action-cell">
              ${
                canEdit
                  ? `<button type="button" class="btn btn-ghost js-role-edit role-table-btn" data-role-code="${escapeHtml(item.roleCode)}">編集</button>`
                  : `<span class="role-table-text">-</span>`
              }
            </td>
          </tr>
        `;
    })
    .join("");
}

function renderGenerations(team, membership) {
  if (!qs("#generationActionStatus")?.textContent) {
    clearGenerationActionStatus();
  }

  const canEdit = canManageTeamSettings(membership);
  const rows = getTeamGenerations(team.teamCode);

  qs("#generationTableSummary").textContent = `登録済み件数：${rows.length}件`;

  qs("#openGenerationCreateBtn").classList.toggle("hidden", !canEdit);

  const createRowHtml =
    canEdit && state.generationCreateMode
      ? `
        <tr class="generation-card-row generation-card-row-create">
          <td data-label="期生">
            <div class="generation-input-wrap">
              <input
                id="generationCreateName"
                class="input generation-table-control"
                type="number"
                inputmode="numeric"
                min="1"
              />
              <span class="generation-input-unit">期生</span>
            </div>
          </td>
          <td data-label="入学年度">
            <input
              id="generationCreateEntranceYear"
              class="input generation-table-control"
              type="number"
              placeholder="YYYY"
            />
          </td>
          <td data-label="卒業年度">
            <input
              id="generationCreateGraduationYear"
              class="input generation-table-control"
              type="number"
              placeholder="YYYY"
            />
          </td>
          <td data-label="所属人数"><span class="generation-table-text">-</span></td>
          <td data-label="退部人数"><span class="generation-table-text">-</span></td>
          <td data-label="休部人数"><span class="generation-table-text">-</span></td>
          <td data-label="状態">
            <select id="generationCreateStatus" class="select generation-table-control">
              <option value="有効">有効</option>
              <option value="無効">無効</option>
            </select>
          </td>
          <td data-label="編集" class="generation-card-action-cell">
            <button
              type="button"
              class="btn btn-secondary js-generation-create-cancel generation-table-btn"
            >
              キャンセル
            </button>
          </td>
          <td data-label="保存" class="generation-card-action-cell">
            <button
              type="button"
              class="btn btn-primary js-generation-create generation-table-btn"
            >
              追加
            </button>
          </td>
          <td data-label="削除" class="generation-card-action-cell"><button type="button" class="btn btn-secondary generation-table-btn" disabled>削除</button></td>
        </tr>
      `
      : "";

  qs("#generationsTableBody").innerHTML = `
      ${createRowHtml}
      ${rows
        .map((item, index) => {
          const originalIndex = generations.indexOf(item);
          const counts = getGenerationMemberCounts(
            team.teamCode,
            item.generationName,
          );
          const isFixedGeneration = item.generationName === "00";
          const isEditing =
            state.generationEditingIndex === originalIndex &&
            !isFixedGeneration;

          return `
          <tr class="generation-card-row${isEditing ? " is-editing" : ""}">
            <td data-label="期生">
              ${
                isEditing
                  ? `
                <div class="generation-input-wrap">
                  <input
                    id="generationName-${originalIndex}"
                    class="input generation-table-control"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    value="${escapeHtml(item.generationName)}"
                  />
                  <span class="generation-input-unit">期生</span>
                </div>
                `
                  : `<span class="generation-table-text">${escapeHtml(item.generationName)}期生</span>`
              }
            </td>
            <td data-label="入学年度">
              ${
                isEditing
                  ? `<input id="generationEntranceYear-${originalIndex}" class="input generation-table-control" type="number" value="${escapeHtml(item.entranceYear)}" placeholder="YYYY" />`
                  : `<span class="generation-table-text">${item.entranceYear === "-" ? "-" : `${escapeHtml(item.entranceYear)}年`}</span>`
              }
            </td>
            <td data-label="卒業年度">
              ${
                isEditing
                  ? `<input id="generationGraduationYear-${originalIndex}" class="input generation-table-control" type="number" value="${escapeHtml(item.graduationYear)}" placeholder="YYYY" />`
                  : `<span class="generation-table-text">${item.graduationYear === "-" ? "-" : `${escapeHtml(item.graduationYear)}年`}</span>`
              }
            </td>
            <td data-label="所属人数"><span class="generation-table-text">${escapeHtml(String(counts.activeCount))}人</span></td>
            <td data-label="退部人数"><span class="generation-table-text">${escapeHtml(String(counts.withdrawnCount))}人</span></td>
            <td data-label="休部人数"><span class="generation-table-text">${escapeHtml(String(counts.suspendedCount))}人</span></td>
            <td data-label="状態">
              ${
                isEditing
                  ? `
                <select id="generationStatus-${originalIndex}" class="select generation-table-control">
                  <option value="有効"${item.status === "有効" ? " selected" : ""}>有効</option>
                  <option value="無効"${item.status === "無効" ? " selected" : ""}>無効</option>
                </select>
                `
                  : `<div id="generationStatusBadge-${index}"></div>`
              }
            </td>
            <td data-label="編集" class="generation-card-action-cell">
              ${
                canEdit && !isFixedGeneration
                  ? `
                <button
                  type="button"
                  class="btn ${isEditing ? "btn-secondary js-generation-cancel" : "btn-ghost js-generation-edit"} generation-table-btn"
                  data-generation-index="${originalIndex}"
                >
                  ${isEditing ? "キャンセル" : "編集"}
                </button>
                `
                  : "-"
              }
            </td>
            <td data-label="保存" class="generation-card-action-cell">
              ${
                canEdit && !isFixedGeneration
                  ? isEditing
                    ? `
                <button
                  type="button"
                  class="btn btn-primary js-generation-save generation-table-btn"
                  data-generation-index="${originalIndex}"
                >
                  保存
                </button>
                `
                    : `<span class="generation-table-text">-</span>`
                  : "-"
              }
            </td>
            <td data-label="削除" class="generation-card-action-cell">
              ${
                canEdit && !isFixedGeneration
                  ? `<button type="button" class="btn btn-secondary js-generation-delete generation-table-btn" data-generation-index="${originalIndex}">削除</button>`
                  : "-"
              }
            </td>
          </tr>
        `;
        })
        .join("")}
    `;

  rows.forEach((item, index) => {
    if (state.generationEditingIndex !== generations.indexOf(item)) {
      setStatusBadge(qs(`#generationStatusBadge-${index}`), item.status);
    }
  });
}

function renderSeasons(team, membership) {
  if (!qs("#seasonActionStatus")?.textContent) {
    clearSeasonActionStatus();
  }

  const canEdit = canManageTeamSettings(membership);
  const rows = getTeamSeasons(team.teamCode);

  qs("#seasonTableSummary").textContent = `登録済み件数：${rows.length}件`;
  qs("#openSeasonCreateBtn").classList.toggle("hidden", !canEdit);

  qs("#seasonsTableBody").innerHTML = rows
    .map((item, index) => {
      const originalIndex = seasons.indexOf(item);
      const counts = getSeasonMemberCounts(team.teamCode, item);
      const generationNamesHtml = (item.generationNames || [])
        .map((generationName) => {
          return `<span class="season-generation-text">${escapeHtml(generationName)}期生</span>`;
        })
        .join("");
      return `
          <tr class="season-card-row">
            <td data-label="シーズン名">${escapeHtml(item.seasonName)}</td>
            <td data-label="年度">${escapeHtml(String(item.year))}年</td>
            <td data-label="開始日">${escapeHtml(item.startDate)}</td>
            <td data-label="終了日">${escapeHtml(item.endDate)}</td>
            <td data-label="該当期生"><div class="season-generation-list">${generationNamesHtml}</div></td>
            <td data-label="所属人数">${escapeHtml(String(counts.activeCount))}人</td>
            <td data-label="退部人数">${escapeHtml(String(counts.withdrawnCount))}人</td>
            <td data-label="休部人数">${escapeHtml(String(counts.suspendedCount))}人</td>
            <td data-label="状態" id="seasonStatusBadge-${index}"></td>
            <td data-label="編集" class="season-card-action-cell">
              ${
                canEdit
                  ? `<button type="button" class="btn btn-ghost js-season-edit" data-season-index="${originalIndex}">編集</button>`
                  : "-"
              }
            </td>
            <td data-label="削除" class="season-card-action-cell">
              ${
                canEdit
                  ? `<button type="button" class="btn btn-secondary js-season-delete" data-season-index="${originalIndex}">削除</button>`
                  : "-"
              }
            </td>
          </tr>
        `;
    })
    .join("");

  rows.forEach((item, index) => {
    setStatusBadge(qs(`#seasonStatusBadge-${index}`), item.status);
  });
}

function renderApps(team, membership) {
  const canEdit = canManageTeamSettings(membership);
  const enabledApps = getNormalizedEnabledApps(team);

  if (!qs("#appsActionStatus")?.textContent) {
    clearAppsActionStatus();
  }

  qs("#appScorebook").checked = enabledApps.scorebook;
  qs("#appLearning").checked = enabledApps.learning;
  qs("#appMental").checked = enabledApps.mental;
  qs("#appPhysical").checked = enabledApps.physical;

  qs("#appScorebook").disabled = !canEdit;
  qs("#appLearning").disabled = !canEdit;
  qs("#appMental").disabled = !canEdit;
  qs("#appPhysical").disabled = !canEdit;
  qs("#saveAppsBtn").classList.toggle("hidden", !canEdit);

  qsa(".app-kpi-card").forEach((card) => {
    const targetKey = card.dataset.appKey;
    const isEnabled = !!enabledApps[targetKey];
    card.classList.toggle("app-kpi-card-enabled", isEnabled);
    card.classList.toggle("app-kpi-card-disabled", !isEnabled);
  });
}

function renderMyAccount(user, team, membership) {
  qs("#myAccountInfo").innerHTML = `
      <div class="info-row"><div class="info-label">氏名</div><div>${escapeHtml(user.fullName)}</div></div>
      <div class="info-row"><div class="info-label">ログインID</div><div>${escapeHtml(user.loginId)}</div></div>
      <div class="info-row"><div class="info-label">チーム</div><div>${escapeHtml(team.teamName)}</div></div>
      <div class="info-row"><div class="info-label">役割</div><div>${escapeHtml(getRoleNameLabel(team.teamCode, membership.role))}</div></div>
      <div class="info-row"><div class="info-label">最終ログイン</div><div>${escapeHtml(user.lastLoginAt)}</div></div>
      <div class="info-row"><div class="info-label">アカウント状態</div><div id="myAccountStatusBadge"></div></div>
    `;
  setStatusBadge(qs("#myAccountStatusBadge"), user.accountStatus);
}
