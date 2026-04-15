function bindLoginEvents() {
  qs("#loginForm").addEventListener("submit", function (event) {
    event.preventDefault();

    const result = WinXAuth.login(
      qs("#loginId").value.trim(),
      qs("#loginPassword").value,
    );

    if (!result.ok) {
      const loginError = qs("#loginError");
      loginError.textContent = result.message;
      loginError.classList.remove("hidden");
      return;
    }

    state.session = result.session;
    state.currentView = "top";
    qs("#loginError").classList.add("hidden");
    renderApp();
  });
}

function persistAllLocalData() {
  persistAppData();
  WinXAuth.saveUsers();
}

function resetMemberCreateMode(currentTeam) {
  if (!state.memberCreateMode || !currentTeam) return;
  state.memberCreateMode = false;
  state.memberEditingIndex = null;
  renderMembers(currentTeam);
}

function bindAppEvents() {
  qsa(".nav-btn").forEach((button) => {
    button.onclick = function () {
      const currentTeam = getCurrentTeam();

      resetMemberCreateMode(currentTeam);

      state.currentView = this.dataset.view;
      showView(state.currentView);
    };
  });

  qsa(".mobile-nav-btn").forEach((button) => {
    button.onclick = function () {
      const currentTeam = getCurrentTeam();

      resetMemberCreateMode(currentTeam);

      state.currentView = this.dataset.view;
      showView(state.currentView);

      const mobileNavPanel = qs("#mobileNavPanel");
      const mobileMenuBtn = qs("#mobileMenuBtn");
      mobileNavPanel?.classList.add("hidden");
      mobileMenuBtn?.setAttribute("aria-expanded", "false");
    };
  });

  const mobileMenuBtn = qs("#mobileMenuBtn");
  if (mobileMenuBtn) {
    mobileMenuBtn.onclick = function (event) {
      event.stopPropagation();

      const mobileNavPanel = qs("#mobileNavPanel");
      const isHidden = mobileNavPanel?.classList.contains("hidden");

      mobileNavPanel?.classList.toggle("hidden");
      this.setAttribute("aria-expanded", isHidden ? "true" : "false");
    };
  }

  document.addEventListener("click", function (event) {
    const mobileNavPanel = qs("#mobileNavPanel");
    const mobileMenuBtn = qs("#mobileMenuBtn");
    const headerUserMenuPanel = qs("#headerUserMenuPanel");
    const headerUserMenuBtn = qs("#headerUserMenuBtn");

    if (
      mobileNavPanel &&
      !mobileNavPanel.classList.contains("hidden") &&
      !mobileNavPanel.contains(event.target) &&
      !mobileMenuBtn?.contains(event.target)
    ) {
      mobileNavPanel.classList.add("hidden");
      mobileMenuBtn?.setAttribute("aria-expanded", "false");
    }

    if (
      headerUserMenuPanel &&
      !headerUserMenuPanel.classList.contains("hidden") &&
      !headerUserMenuPanel.contains(event.target) &&
      !headerUserMenuBtn?.contains(event.target)
    ) {
      headerUserMenuPanel.classList.add("hidden");
      headerUserMenuBtn?.setAttribute("aria-expanded", "false");
    }
  });

  const headerUserMenuBtn = qs("#headerUserMenuBtn");
  if (headerUserMenuBtn) {
    headerUserMenuBtn.onclick = function (event) {
      event.stopPropagation();

      const headerUserMenuPanel = qs("#headerUserMenuPanel");
      const isHidden = headerUserMenuPanel?.classList.contains("hidden");

      headerUserMenuPanel?.classList.toggle("hidden");
      this.setAttribute("aria-expanded", isHidden ? "true" : "false");
    };
  }

  const headerLogoutBtn = qs("#headerLogoutBtn");
  if (headerLogoutBtn) {
    headerLogoutBtn.onclick = function () {
      qs("#headerUserMenuPanel")?.classList.add("hidden");
      qs("#headerUserMenuBtn")?.setAttribute("aria-expanded", "false");
      WinXAuth.clearSession();
      state.session = null;
      showScreen("screen-login");
    };
  }

  qsa("[data-close-modal]").forEach((button) => {
    button.onclick = function () {
      closeModal(this.dataset.closeModal);
    };
  });

  const openMemberCreateBtn = qs("#openMemberCreateBtn");
  if (openMemberCreateBtn) {
    openMemberCreateBtn.onclick = function () {
      clearMemberActionStatus();
      state.memberCreateMode = true;
      state.memberEditingIndex = null;
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
      bindAppEvents();
    };
  }

  const memberExportCsvBtn = qs("#memberExportCsvBtn");
  if (memberExportCsvBtn) {
    memberExportCsvBtn.onclick = function () {
      const team = getCurrentTeam();
      if (!team) return;

      const rows = [
        [
          "区分",
          "氏名",
          "背番号",
          "期生",
          "ロール",
          "利き腕",
          "利き打ち",
          "主ポジション",
          "副ポジション",
          "状態",
          "備考",
        ],
      ];

      members
        .filter((item) => item.teamCode === team.teamCode)
        .forEach((item) => {
          rows.push([
            item.type || "",
            item.fullName || "",
            item.jerseyNumber === "-" ? "" : item.jerseyNumber || "",
            item.generation === "-" ? "" : item.generation || "",
            item.role || "",
            item.throwingHand === "-" ? "" : item.throwingHand || "",
            item.battingSide === "-" ? "" : item.battingSide || "",
            item.primaryPosition === "-" ? "" : item.primaryPosition || "",
            item.secondaryPosition === "-" ? "" : item.secondaryPosition || "",
            item.status || "",
            item.note || "",
          ]);
        });

      downloadCsvFile(`members_${team.teamCode}.csv`, rows);
      setMemberActionStatus("メンバーCSVをエクスポートしました。", "success");
      scheduleMemberActionStatusClear();
    };
  }

  const memberImportCsvBtn = qs("#memberImportCsvBtn");
  const memberImportCsvInput = qs("#memberImportCsvInput");

  if (memberImportCsvBtn && memberImportCsvInput) {
    memberImportCsvBtn.onclick = function () {
      memberImportCsvInput.click();
    };

    memberImportCsvInput.onchange = function () {
      const file = this.files?.[0];
      const team = getCurrentTeam();

      if (!file || !team) return;

      const reader = new FileReader();
      reader.onload = function () {
        try {
          const rows = parseCsvText(reader.result);
          if (!rows.length) {
            setMemberActionStatus("CSVにデータがありません。", "error");
            return;
          }

          const bodyRows = rows.slice(1);
          const importedMembers = bodyRows
            .map((row) => buildMemberFromCsvRow(team.teamCode, row))
            .filter(Boolean);

          if (!importedMembers.length) {
            setMemberActionStatus(
              "有効なメンバーデータを取り込めませんでした。",
              "error",
            );
            return;
          }

          const existingTeamMembers = members.filter(
            (item) => item.teamCode === team.teamCode,
          );

          let overwriteCount = 0;

          if (existingTeamMembers.length) {
            const isOverwrite = confirm(
              "既存のメンバー情報があります。CSV内容で上書きしますか？",
            );
            if (!isOverwrite) return;

            overwriteCount = existingTeamMembers.length;

            for (let i = members.length - 1; i >= 0; i -= 1) {
              if (members[i].teamCode === team.teamCode) {
                members.splice(i, 1);
              }
            }

            for (let i = WinXAuth.users.length - 1; i >= 0; i -= 1) {
              const user = WinXAuth.users[i];
              if (
                user.memberships.some(
                  (membership) => membership.teamCode === team.teamCode,
                )
              ) {
                WinXAuth.users.splice(i, 1);
              }
            }
          }

          importedMembers.forEach((item) => {
            members.push(item);
            createAccountForMember(item);
          });

          persistAllLocalData();
          renderMembers(team);
          renderAccounts(team);
          renderGenerations(team, getCurrentMembership());
          renderTeamInfo(team, getCurrentMembership());
          setMemberActionStatus(
            `CSVインポート完了（新規:${importedMembers.length}件 / 上書き:${overwriteCount}件）`,
            "success",
          );
          scheduleMemberActionStatusClear();
          bindAppEvents();
        } catch (error) {
          setMemberActionStatus(
            "CSVインポートに失敗しました。形式を確認してください。",
            "error",
          );
        } finally {
          memberImportCsvInput.value = "";
        }
      };

      reader.readAsText(file, "utf-8");
    };
  }

  const openGenerationCreateBtn = qs("#openGenerationCreateBtn");
  if (openGenerationCreateBtn) {
    openGenerationCreateBtn.onclick = function () {
      clearGenerationActionStatus();
      state.generationCreateMode = true;
      state.generationEditingIndex = null;
      renderGenerations(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  }

  const openSeasonCreateBtn = qs("#openSeasonCreateBtn");
  if (openSeasonCreateBtn) {
    openSeasonCreateBtn.onclick = function () {
      clearSeasonActionStatus();
      clearSeasonEditModal();
      openModal("seasonEditModal");
    };
  }

  const openNoticeCreateBtn = qs("#openNoticeCreateBtn");
  if (openNoticeCreateBtn) {
    openNoticeCreateBtn.onclick = function () {
      clearNoticeActionStatus();
      state.noticeCreateMode = true;
      state.noticeEditingIndex = null;
      renderNoticeManagement(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  }

  const memberEditType = qs("#memberEditType");
  if (memberEditType) {
    memberEditType.onchange = function () {
      applyMemberTypeUi("memberEdit");
    };
  }

  const memberKeyword = qs("#memberKeyword");
  if (memberKeyword) {
    memberKeyword.oninput = function () {
      state.memberKeyword = this.value.trim();
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
    };
  }

  const memberTypeFilter = qs("#memberTypeFilter");
  if (memberTypeFilter) {
    memberTypeFilter.onchange = function () {
      state.memberType = this.value;
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
    };
  }

  const memberGenerationFilter = qs("#memberGenerationFilter");
  if (memberGenerationFilter) {
    memberGenerationFilter.onchange = function () {
      state.memberGeneration = this.value;
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
    };
  }

  const memberSeasonYearFilter = qs("#memberSeasonYearFilter");
  if (memberSeasonYearFilter) {
    memberSeasonYearFilter.onchange = function () {
      state.memberSeasonYear = this.value;
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
    };
  }

  const memberStatusFilter = qs("#memberStatusFilter");
  if (memberStatusFilter) {
    memberStatusFilter.onchange = function () {
      state.memberStatus = this.value;
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
    };
  }

  const clearMemberFiltersBtn = qs("#clearMemberFiltersBtn");
  if (clearMemberFiltersBtn) {
    clearMemberFiltersBtn.onclick = function () {
      state.memberKeyword = "";
      state.memberType = "";
      state.memberGeneration = "";
      state.memberSeasonYear = "";
      state.memberStatus = "";
      state.memberEditingIndex = null;
      state.memberCreateMode = false;
      qs("#memberKeyword").value = "";
      qs("#memberTypeFilter").value = "";
      qs("#memberGenerationFilter").value = "";
      qs("#memberSeasonYearFilter").value = "";
      qs("#memberStatusFilter").value = "";
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
    };
  }

  const accountKeyword = qs("#accountKeyword");
  if (accountKeyword) {
    accountKeyword.oninput = function () {
      state.accountKeyword = this.value.trim();
      const team = getCurrentTeam();
      if (!team) return;
      renderAccounts(team);
    };
  }

  const accountGenerationFilter = qs("#accountGenerationFilter");
  if (accountGenerationFilter) {
    accountGenerationFilter.onchange = function () {
      state.accountGeneration = this.value;
      const team = getCurrentTeam();
      if (!team) return;
      renderAccounts(team);
    };
  }

  const accountRoleFilter = qs("#accountRoleFilter");
  if (accountRoleFilter) {
    accountRoleFilter.onchange = function () {
      state.accountRole = this.value;
      const team = getCurrentTeam();
      if (!team) return;
      renderAccounts(team);
    };
  }

  const accountStatusFilter = qs("#accountStatusFilter");
  if (accountStatusFilter) {
    accountStatusFilter.onchange = function () {
      state.accountStatus = this.value;
      const team = getCurrentTeam();
      if (!team) return;
      renderAccounts(team);
    };
  }

  const clearAccountFiltersBtn = qs("#clearAccountFiltersBtn");
  if (clearAccountFiltersBtn) {
    clearAccountFiltersBtn.onclick = function () {
      state.accountKeyword = "";
      state.accountGeneration = "";
      state.accountRole = "";
      state.accountStatus = "";
      state.accountEditingIndex = null;
      qs("#accountKeyword").value = "";
      qs("#accountGenerationFilter").value = "";
      qs("#accountRoleFilter").value = "";
      qs("#accountStatusFilter").value = "";
      const team = getCurrentTeam();
      if (!team) return;
      renderAccounts(team);
      bindAppEvents();
    };
  }

  qsa(".js-member-edit").forEach((button) => {
    button.onclick = function () {
      clearMemberActionStatus();
      state.memberCreateMode = false;
      state.memberEditingIndex = Number(this.dataset.memberIndex);
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
      bindAppEvents();
    };
  });

  qsa(".js-member-cancel").forEach((button) => {
    button.onclick = function () {
      clearMemberActionStatus();
      state.memberEditingIndex = null;
      state.memberCreateMode = false;
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
      bindAppEvents();
    };
  });

  qsa(".js-member-create-cancel").forEach((button) => {
    button.onclick = function () {
      clearMemberActionStatus();
      state.memberCreateMode = false;
      state.memberEditingIndex = null;
      const team = getCurrentTeam();
      if (!team) return;
      renderMembers(team);
      bindAppEvents();
    };
  });

  qsa(".js-member-create").forEach((button) => {
    button.onclick = function () {
      const currentTeam = getCurrentTeam();
      const currentMembership = getCurrentMembership();
      const role = qs("#memberCreateRoleInline").value;
      const fullName = qs("#memberCreateFullNameInline").value.trim();
      const generation =
        qs("#memberCreateGenerationInline").value.trim() || "-";
      const jerseyNumber =
        qs("#memberCreateJerseyNumberInline").value.trim() || "-";
      const throwingHand = qs("#memberCreateThrowingHandInline").value || "-";
      const battingSide = qs("#memberCreateBattingSideInline").value || "-";
      const primaryPosition =
        qs("#memberCreatePrimaryPositionInline").value || "-";
      const status = qs("#memberCreateStatusInline").value;
      const loginId = generateNextLoginId(role);
      const initialPassword = generateInitialPassword(loginId);

      clearMemberActionStatus();

      if (
        isWinXAuthRole(role, "admin") &&
        !isAdminMembership(currentMembership)
      ) {
        setMemberActionStatus(
          "開発元権限のメンバーは開発元のみ作成できます。",
          "error",
        );
        return;
      }

      if (!fullName) {
        setMemberActionStatus("ユーザー名を入力してください。", "error");
        return;
      }

      const duplicateMember = members.some((item) => {
        return (
          item.teamCode === currentTeam.teamCode && item.fullName === fullName
        );
      });

      if (duplicateMember) {
        setMemberActionStatus(
          "同じユーザー名のメンバーがすでに存在します。",
          "error",
        );
        return;
      }

      const duplicateAccountName = WinXAuth.users.some((user) => {
        return (
          user.memberships.some(
            (membership) => membership.teamCode === currentTeam.teamCode,
          ) && user.fullName === fullName
        );
      });

      if (duplicateAccountName) {
        setMemberActionStatus(
          "同じユーザー名のアカウントがすでに存在します。",
          "error",
        );
        return;
      }

      members.push({
        teamCode: currentTeam.teamCode,
        type: getMemberTypeByRole(role),
        fullName,
        jerseyNumber: isWinXAuthRole(role, "player") ? jerseyNumber : "-",
        generation,
        role,
        throwingHand: isWinXAuthRole(role, "player") ? throwingHand : "-",
        battingSide: isWinXAuthRole(role, "player") ? battingSide : "-",
        primaryPosition: isWinXAuthRole(role, "player") ? primaryPosition : "-",
        secondaryPosition: "-",
        status,
        note: "",
      });

      WinXAuth.users.push({
        userId: Date.now(),
        loginId,
        password: initialPassword,
        fullName,
        accountStatus: "有効",
        lastLoginAt: "-",
        memberships: [
          {
            teamCode: currentTeam.teamCode,
            role,
            primary: true,
          },
        ],
      });

      persistAllLocalData();
      state.memberCreateMode = false;
      state.memberEditingIndex = null;
      renderMembers(currentTeam);
      renderAccounts(currentTeam);
      renderGenerations(currentTeam, getCurrentMembership());
      renderTop(currentTeam, getCurrentMembership());
      renderTeamInfo(currentTeam, getCurrentMembership());
      setMemberActionStatus(
        `「${fullName}」のメンバーを追加しました。`,
        "success",
      );
      scheduleMemberActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-member-save").forEach((button) => {
    button.onclick = function () {
      const memberIndex = Number(this.dataset.memberIndex);
      const member = members[memberIndex];
      const currentTeam = getCurrentTeam();
      const currentMembership = getCurrentMembership();
      const linkedAccount = findAccountByMember(currentTeam.teamCode, member);
      const canEditStatusFields =
        isAdminMembership(currentMembership) ||
        isWinXAuthRole(currentMembership?.role, "manager") ||
        isWinXAuthRole(currentMembership?.role, "coach");

      const fullName = qs(`#memberFullNameInline-${memberIndex}`).value.trim();
      const generation =
        qs(`#memberGenerationInline-${memberIndex}`).value.trim() || "-";
      const jerseyNumber =
        qs(`#memberJerseyNumberInline-${memberIndex}`).value.trim() || "-";
      const throwingHand =
        qs(`#memberThrowingHandInline-${memberIndex}`).value || "-";
      const battingSide =
        qs(`#memberBattingSideInline-${memberIndex}`).value || "-";
      const primaryPosition =
        qs(`#memberPrimaryPositionInline-${memberIndex}`).value || "-";
      const status = canEditStatusFields
        ? qs(`#memberStatusInline-${memberIndex}`)?.value || member.status
        : member.status;
      const accountStatus =
        canEditStatusFields && linkedAccount
          ? qs(`#memberAccountStatusInline-${memberIndex}`)?.value ||
            linkedAccount.accountStatus
          : linkedAccount?.accountStatus;

      clearMemberActionStatus();

      if (!fullName) {
        setMemberActionStatus("ユーザー名を入力してください。", "error");
        return;
      }

      const duplicateMember = members.some((item, index) => {
        return (
          item.teamCode === currentTeam.teamCode &&
          item.fullName === fullName &&
          index !== memberIndex
        );
      });

      if (duplicateMember) {
        setMemberActionStatus(
          "同じユーザー名のメンバーがすでに存在します。",
          "error",
        );
        return;
      }

      if (linkedAccount) {
        const duplicateAccountName = WinXAuth.users.some((user) => {
          return (
            user !== linkedAccount &&
            user.memberships.some(
              (membership) => membership.teamCode === currentTeam.teamCode,
            ) &&
            user.fullName === fullName
          );
        });

        if (duplicateAccountName) {
          setMemberActionStatus(
            "同じユーザー名のアカウントがすでに存在します。",
            "error",
          );
          return;
        }
      }

      const oldFullName = member.fullName;

      member.fullName = fullName;
      member.generation = generation;
      member.jerseyNumber = member.type === "選手" ? jerseyNumber : "-";
      member.throwingHand = member.type === "選手" ? throwingHand : "-";
      member.battingSide = member.type === "選手" ? battingSide : "-";
      member.primaryPosition = member.type === "選手" ? primaryPosition : "-";
      member.status = status;

      if (linkedAccount) {
        linkedAccount.fullName = fullName;
        if (canEditStatusFields && accountStatus) {
          linkedAccount.accountStatus = accountStatus;
        }
      }

      persistAllLocalData();
      state.memberEditingIndex = null;
      renderMembers(currentTeam);
      renderAccounts(currentTeam);
      renderGenerations(currentTeam, getCurrentMembership());
      renderTop(currentTeam, getCurrentMembership());
      renderTeamInfo(currentTeam, getCurrentMembership());
      setMemberActionStatus(
        `「${oldFullName}」のメンバー情報を更新しました。`,
        "success",
      );
      scheduleMemberActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-member-delete").forEach((button) => {
    button.onclick = function () {
      const memberIndex = Number(this.dataset.memberIndex);
      const member = members[memberIndex];
      const currentTeam = getCurrentTeam();
      const confirmed = confirm(
        `「${member.fullName}」のメンバー情報を削除しますか？\n\n連動するアカウント情報も削除します。`,
      );
      if (!confirmed) return;

      members.splice(memberIndex, 1);

      for (let i = WinXAuth.users.length - 1; i >= 0; i -= 1) {
        const user = WinXAuth.users[i];
        if (
          user.fullName === member.fullName &&
          user.memberships.some(
            (membership) => membership.teamCode === currentTeam.teamCode,
          )
        ) {
          WinXAuth.users.splice(i, 1);
        }
      }

      persistAllLocalData();
      state.memberEditingIndex = null;
      state.memberCreateMode = false;
      renderMembers(currentTeam);
      renderAccounts(currentTeam);
      renderGenerations(currentTeam, getCurrentMembership());
      renderTop(currentTeam, getCurrentMembership());
      renderTeamInfo(currentTeam, getCurrentMembership());
      setMemberActionStatus(
        `「${member.fullName}」のメンバー情報を削除しました。`,
        "success",
      );
      scheduleMemberActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-account-edit").forEach((button) => {
    button.onclick = function () {
      clearAccountActionStatus();
      state.accountEditingIndex = Number(this.dataset.accountIndex);
      const team = getCurrentTeam();
      if (!team) return;
      renderAccounts(team);
      bindAppEvents();
    };
  });

  qsa(".js-account-cancel").forEach((button) => {
    button.onclick = function () {
      clearAccountActionStatus();
      state.accountEditingIndex = null;
      const team = getCurrentTeam();
      if (!team) return;
      renderAccounts(team);
      bindAppEvents();
    };
  });

  qsa(".js-account-save").forEach((button) => {
    button.onclick = function () {
      const accountIndex = Number(this.dataset.accountIndex);
      const account = WinXAuth.users[accountIndex];
      const currentTeam = getCurrentTeam();
      const currentMembership = getCurrentMembership();
      const isPlayer = isPlayerMembership(currentMembership);

      const fullName = isPlayer
        ? account.fullName
        : qs(`#accountFullName-${accountIndex}`).value.trim();
      const password = qs(`#accountPassword-${accountIndex}`).value.trim();

      clearAccountActionStatus();

      if (!fullName) {
        setAccountActionStatus("ユーザー名を入力してください。", "error");
        return;
      }

      if (!password) {
        setAccountActionStatus("パスワードを入力してください。", "error");
        return;
      }

      const oldFullName = account.fullName;

      account.fullName = fullName;
      account.password = password;

      members.forEach((member) => {
        if (
          member.teamCode === currentTeam.teamCode &&
          member.fullName === oldFullName
        ) {
          member.fullName = fullName;
        }
      });

      persistAllLocalData();
      state.accountEditingIndex = null;
      renderAccounts(currentTeam);
      renderMembers(currentTeam);
      renderTop(currentTeam, getCurrentMembership());
      renderTeamInfo(currentTeam, getCurrentMembership());
      setAccountActionStatus(
        `「${fullName}」のアカウントを更新しました。`,
        "success",
      );
      scheduleAccountActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-account-delete").forEach((button) => {
    button.onclick = function () {
      const accountIndex = Number(this.dataset.accountIndex);
      const account = WinXAuth.users[accountIndex];
      const currentTeam = getCurrentTeam();
      const currentUser = getCurrentUser();
      const targetMembership = account.memberships.find(
        (item) => item.teamCode === currentTeam.teamCode,
      );

      if (currentUser?.loginId === account.loginId) {
        setAccountActionStatus(
          "ログイン中の自分のアカウントは削除できません。",
          "error",
        );
        return;
      }

      if (isAdminMembership(targetMembership)) {
        setAccountActionStatus("admin アカウントは削除できません。", "error");
        return;
      }

      const adminCount = WinXAuth.users.filter((user) =>
        user.memberships.some(
          (item) =>
            item.teamCode === currentTeam.teamCode && isAdminMembership(item),
        ),
      ).length;

      if (adminCount <= 0) {
        setAccountActionStatus("admin は最低1人必要です。", "error");
        return;
      }

      const confirmed = confirm(
        `「${account.fullName}」のアカウントを削除しますか？\n\n連動しているメンバー管理の情報も削除します。`,
      );
      if (!confirmed) return;

      const targetTeamCodes = account.memberships.map((item) => item.teamCode);

      for (let i = members.length - 1; i >= 0; i -= 1) {
        const member = members[i];
        if (
          targetTeamCodes.includes(member.teamCode) &&
          member.fullName === account.fullName
        ) {
          members.splice(i, 1);
        }
      }

      WinXAuth.users.splice(accountIndex, 1);
      persistAllLocalData();

      state.accountEditingIndex = null;

      const currentMembership = getCurrentMembership();

      renderAccounts(currentTeam);
      renderMembers(currentTeam);
      renderGenerations(currentTeam, currentMembership);
      renderTop(currentTeam, currentMembership);
      renderTeamInfo(currentTeam, currentMembership);
      setAccountActionStatus(
        `「${account.fullName}」のアカウントを削除しました。`,
        "success",
      );
      scheduleAccountActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-role-edit").forEach((button) => {
    button.onclick = function () {
      clearRoleActionStatus();
      fillRoleEditModal(this.dataset.roleCode);
      openModal("roleEditModal");
    };
  });

  qsa(".js-generation-edit").forEach((button) => {
    button.onclick = function () {
      const generationIndex = Number(this.dataset.generationIndex);
      const generation = generations[generationIndex];

      if (generation?.generationName === "00") {
        setGenerationActionStatus("00期生は編集できません。", "error");
        return;
      }

      clearGenerationActionStatus();
      state.generationCreateMode = false;
      state.generationEditingIndex = generationIndex;
      renderGenerations(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  });

  qsa(".js-generation-cancel").forEach((button) => {
    button.onclick = function () {
      clearGenerationActionStatus();
      state.generationEditingIndex = null;
      state.generationCreateMode = false;
      renderGenerations(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  });

  qsa(".js-generation-create-cancel").forEach((button) => {
    button.onclick = function () {
      clearGenerationActionStatus();
      state.generationCreateMode = false;
      state.generationEditingIndex = null;
      renderGenerations(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  });

  qsa(".js-generation-create").forEach((button) => {
    button.onclick = function () {
      const generationData = {
        generationName: qs("#generationCreateName").value.trim(),
        entranceYear: qs("#generationCreateEntranceYear").value.trim(),
        graduationYear: qs("#generationCreateGraduationYear").value.trim(),
        status: qs("#generationCreateStatus").value,
      };

      clearGenerationActionStatus();

      if (!generationData.generationName) {
        setGenerationActionStatus("期生を入力してください。", "error");
        return;
      }

      if (!/^\d+$/.test(generationData.generationName)) {
        setGenerationActionStatus(
          "期生は数字のみで入力してください。",
          "error",
        );
        return;
      }

      if (!generationData.entranceYear) {
        setGenerationActionStatus("入学年度を入力してください。", "error");
        return;
      }

      if (!isFourDigitYear(generationData.entranceYear)) {
        setGenerationActionStatus(
          "入学年度は4桁の西暦で入力してください。",
          "error",
        );
        return;
      }

      if (!generationData.graduationYear) {
        setGenerationActionStatus("卒業年度を入力してください。", "error");
        return;
      }

      if (!isFourDigitYear(generationData.graduationYear)) {
        setGenerationActionStatus(
          "卒業年度は4桁の西暦で入力してください。",
          "error",
        );
        return;
      }

      if (
        Number(generationData.entranceYear) >
        Number(generationData.graduationYear)
      ) {
        setGenerationActionStatus(
          "入学年度は卒業年度以下で入力してください。",
          "error",
        );
        return;
      }

      const currentTeam = getCurrentTeam();

      const duplicateGeneration = generations.some((item) => {
        return (
          item.teamCode === currentTeam.teamCode &&
          item.generationName === generationData.generationName
        );
      });

      if (duplicateGeneration) {
        setGenerationActionStatus("同じ期生名がすでに存在します。", "error");
        return;
      }

      generations.push({
        teamCode: currentTeam.teamCode,
        generationName: generationData.generationName,
        entranceYear: Number(generationData.entranceYear),
        graduationYear: Number(generationData.graduationYear),
        status: generationData.status,
      });

      persistAllLocalData();
      state.generationCreateMode = false;
      state.generationEditingIndex = null;
      renderGenerations(currentTeam, getCurrentMembership());
      renderMembers(currentTeam);
      setGenerationActionStatus(
        `「${generationData.generationName}」の期生を追加しました。`,
        "success",
      );
      scheduleGenerationActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-generation-save").forEach((button) => {
    button.onclick = function () {
      const generationIndex = Number(this.dataset.generationIndex);
      const generation = generations[generationIndex];
      const generationData = {
        generationName: qs(`#generationName-${generationIndex}`).value.trim(),
        entranceYear: qs(
          `#generationEntranceYear-${generationIndex}`,
        ).value.trim(),
        graduationYear: qs(
          `#generationGraduationYear-${generationIndex}`,
        ).value.trim(),
        status: qs(`#generationStatus-${generationIndex}`).value,
      };

      clearGenerationActionStatus();

      if (generation?.generationName === "00") {
        setGenerationActionStatus("00期生は更新できません。", "error");
        return;
      }

      if (!generationData.generationName) {
        setGenerationActionStatus("期生を入力してください。", "error");
        return;
      }

      if (!/^\d+$/.test(generationData.generationName)) {
        setGenerationActionStatus(
          "期生は数字のみで入力してください。",
          "error",
        );
        return;
      }

      if (!generationData.entranceYear) {
        setGenerationActionStatus("入学年度を入力してください。", "error");
        return;
      }

      if (!isFourDigitYear(generationData.entranceYear)) {
        setGenerationActionStatus(
          "入学年度は4桁の西暦で入力してください。",
          "error",
        );
        return;
      }

      if (!generationData.graduationYear) {
        setGenerationActionStatus("卒業年度を入力してください。", "error");
        return;
      }

      if (!isFourDigitYear(generationData.graduationYear)) {
        setGenerationActionStatus(
          "卒業年度は4桁の西暦で入力してください。",
          "error",
        );
        return;
      }

      if (
        Number(generationData.entranceYear) >
        Number(generationData.graduationYear)
      ) {
        setGenerationActionStatus(
          "入学年度は卒業年度以下で入力してください。",
          "error",
        );
        return;
      }

      const currentTeam = getCurrentTeam();

      const duplicateGeneration = generations.some((item, index) => {
        return (
          item.teamCode === currentTeam.teamCode &&
          item.generationName === generationData.generationName &&
          index !== generationIndex
        );
      });

      if (duplicateGeneration) {
        setGenerationActionStatus("同じ期生名がすでに存在します。", "error");
        return;
      }

      const oldGenerationName = generation.generationName;

      generation.generationName = generationData.generationName;
      generation.entranceYear = Number(generationData.entranceYear);
      generation.graduationYear = Number(generationData.graduationYear);
      generation.status = generationData.status;

      members.forEach((item) => {
        if (
          item.teamCode === currentTeam.teamCode &&
          item.generation === oldGenerationName
        ) {
          item.generation = generationData.generationName;
        }
      });

      if (state.memberGeneration === oldGenerationName) {
        state.memberGeneration = generationData.generationName;
      }

      persistAllLocalData();
      state.generationEditingIndex = null;
      renderGenerations(currentTeam, getCurrentMembership());
      renderMembers(currentTeam);
      setGenerationActionStatus(
        `「${generationData.generationName}」の期生情報を更新しました。`,
        "success",
      );
      scheduleGenerationActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-season-edit").forEach((button) => {
    button.onclick = function () {
      clearSeasonActionStatus();
      clearSeasonEditModal();
      fillSeasonEditModal(Number(this.dataset.seasonIndex));
      openModal("seasonEditModal");
    };
  });

  qsa(".js-notice-edit").forEach((button) => {
    button.onclick = function () {
      clearNoticeActionStatus();
      state.noticeCreateMode = false;
      state.noticeEditingIndex = Number(this.dataset.noticeIndex);
      renderNoticeManagement(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  });

  qsa(".js-notice-cancel").forEach((button) => {
    button.onclick = function () {
      clearNoticeActionStatus();
      state.noticeEditingIndex = null;
      state.noticeCreateMode = false;
      renderNoticeManagement(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  });

  qsa(".js-notice-create-cancel").forEach((button) => {
    button.onclick = function () {
      clearNoticeActionStatus();
      state.noticeCreateMode = false;
      state.noticeEditingIndex = null;
      renderNoticeManagement(getCurrentTeam(), getCurrentMembership());
      bindAppEvents();
    };
  });

  qsa(".js-notice-create").forEach((button) => {
    button.onclick = function () {
      const noticeData = {
        postedAt: qs("#noticeCreatePostedAt").value.trim(),
        title: qs("#noticeCreateTitle").value.trim(),
        body: qs("#noticeCreateBody").value.trim(),
        level: qs("#noticeCreateLevel").value,
        target: qs("#noticeCreateTarget").value,
        status: qs("#noticeCreateStatus").value,
      };

      clearNoticeActionStatus();

      if (!noticeData.postedAt) {
        setNoticeActionStatus("投稿日を入力してください。", "error");
        return;
      }

      if (!noticeData.title) {
        setNoticeActionStatus("タイトルを入力してください。", "error");
        return;
      }

      operationalNotices.push({
        noticeId: Date.now(),
        teamCode: getCurrentTeam().teamCode,
        title: noticeData.title,
        body: noticeData.body,
        level: noticeData.level,
        target: noticeData.target,
        postedAt: normalizeSlashDate(noticeData.postedAt),
        status: noticeData.status,
      });

      persistAllLocalData();
      state.noticeCreateMode = false;
      state.noticeEditingIndex = null;
      renderNoticeManagement(getCurrentTeam(), getCurrentMembership());
      renderTop(getCurrentTeam(), getCurrentMembership());
      setNoticeActionStatus(
        `「${noticeData.title}」を追加しました。`,
        "success",
      );
      scheduleNoticeActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-notice-save").forEach((button) => {
    button.onclick = function () {
      const noticeIndex = Number(this.dataset.noticeIndex);
      const notice = operationalNotices[noticeIndex];
      const noticeData = {
        postedAt: qs(`#noticePostedAt-${noticeIndex}`).value.trim(),
        title: qs(`#noticeTitle-${noticeIndex}`).value.trim(),
        body: qs(`#noticeBody-${noticeIndex}`).value.trim(),
        level: qs(`#noticeLevel-${noticeIndex}`).value,
        target: qs(`#noticeTarget-${noticeIndex}`).value,
        status: qs(`#noticeStatus-${noticeIndex}`).value,
      };

      clearNoticeActionStatus();

      if (!noticeData.postedAt) {
        setNoticeActionStatus("投稿日を入力してください。", "error");
        return;
      }

      if (!noticeData.title) {
        setNoticeActionStatus("タイトルを入力してください。", "error");
        return;
      }

      notice.postedAt = normalizeSlashDate(noticeData.postedAt);
      notice.title = noticeData.title;
      notice.body = noticeData.body;
      notice.level = noticeData.level;
      notice.target = noticeData.target;
      notice.status = noticeData.status;

      persistAllLocalData();
      state.noticeEditingIndex = null;
      renderNoticeManagement(getCurrentTeam(), getCurrentMembership());
      renderTop(getCurrentTeam(), getCurrentMembership());
      setNoticeActionStatus(
        `「${noticeData.title}」を更新しました。`,
        "success",
      );
      scheduleNoticeActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-open-app").forEach((button) => {
    button.onclick = function () {
      alert(
        `ここから WinX-${this.dataset.app.charAt(0).toUpperCase() + this.dataset.app.slice(1)} へ遷移する想定です。`,
      );
    };
  });

  qsa(".js-generation-delete").forEach((button) => {
    button.onclick = function () {
      const generationIndex = Number(this.dataset.generationIndex);
      const generation = generations[generationIndex];
      const currentTeam = getCurrentTeam();

      if (generation?.generationName === "00") {
        setGenerationActionStatus("00期生は削除できません。", "error");
        return;
      }

      const linkedMembers = members.filter((item) => {
        return (
          item.teamCode === currentTeam.teamCode &&
          item.generation === generation.generationName
        );
      });

      if (linkedMembers.length) {
        setGenerationActionStatus(
          `「${generation.generationName}」に紐づくメンバーがいるため削除できません。先にメンバーの期生を変更してください。`,
          "error",
        );
        return;
      }

      const confirmed = confirm(
        `「${generation.generationName}」を削除しますか？`,
      );
      if (!confirmed) return;

      generations.splice(generationIndex, 1);

      if (state.memberGeneration === generation.generationName) {
        state.memberGeneration = "";
      }

      persistAllLocalData();
      renderGenerations(currentTeam, getCurrentMembership());
      renderMembers(currentTeam);
      setGenerationActionStatus(
        `「${generation.generationName}」を削除しました。`,
        "success",
      );
      scheduleGenerationActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-season-delete").forEach((button) => {
    button.onclick = function () {
      const seasonIndex = Number(this.dataset.seasonIndex);
      const season = seasons[seasonIndex];
      const currentTeam = getCurrentTeam();

      const teamSeasons = seasons.filter(
        (item) => item.teamCode === currentTeam.teamCode,
      );
      const enabledSeasonCount = teamSeasons.filter(
        (item) => item.status === "有効",
      ).length;

      if (season.status === "有効" && enabledSeasonCount <= 1) {
        setSeasonActionStatus(
          "有効シーズンが0件になるため削除できません。別のシーズンを有効に変更してください。",
          "error",
        );
        return;
      }

      const confirmed = confirm(`「${season.seasonName}」を削除しますか？`);
      if (!confirmed) return;

      seasons.splice(seasonIndex, 1);

      if (state.memberSeasonYear === String(season.year)) {
        state.memberSeasonYear = "";
      }

      persistAllLocalData();
      renderSeasons(currentTeam, getCurrentMembership());
      renderMembers(currentTeam);
      renderAccounts(currentTeam);
      setSeasonActionStatus(
        `「${season.seasonName}」を削除しました。`,
        "success",
      );
      scheduleSeasonActionStatusClear();
      bindAppEvents();
    };
  });

  qsa(".js-notice-delete").forEach((button) => {
    button.onclick = function () {
      const noticeIndex = Number(this.dataset.noticeIndex);
      const notice = operationalNotices[noticeIndex];
      const confirmed = confirm(
        `「${notice.title}」を削除しますか？\n\n削除するとトップ画面のお知らせ一覧からも除外されます。`,
      );
      if (!confirmed) return;

      operationalNotices.splice(noticeIndex, 1);
      persistAllLocalData();
      renderNoticeManagement(getCurrentTeam(), getCurrentMembership());
      renderTop(getCurrentTeam(), getCurrentMembership());
      setNoticeActionStatus(`「${notice.title}」を削除しました。`, "success");
      scheduleNoticeActionStatusClear();
      bindAppEvents();
    };
  });

  qs("#saveAppsBtn").onclick = function () {
    const team = getCurrentTeam();

    clearAppsActionStatus();

    team.enabledApps = getNormalizedEnabledApps(team);
    team.enabledApps.scorebook = qs("#appScorebook").checked;
    team.enabledApps.learning = qs("#appLearning").checked;
    team.enabledApps.mental = qs("#appMental").checked;
    team.enabledApps.physical = qs("#appPhysical").checked;

    persistAllLocalData();
    renderTop(team, getCurrentMembership());
    setAppsActionStatus("利用アプリ設定を保存しました。", "success");
    scheduleAppsActionStatusClear();
    bindAppEvents();
  };

  qs("#saveMemberEditBtn").onclick = function () {
    const index = Number(qs("#memberEditIndex").value);
    const item = members[index];

    clearMemberActionStatus();

    const formData = getMemberFormData("memberEdit");
    if (!formData) return;

    item.type = formData.type;
    item.role = formData.role;
    item.fullName = formData.fullName;
    item.jerseyNumber = formData.jerseyNumber;
    item.generation = formData.generation;
    item.throwingHand = formData.throwingHand;
    item.battingSide = formData.battingSide;
    item.primaryPosition = formData.primaryPosition;
    item.secondaryPosition = formData.secondaryPosition;
    item.status = formData.status;
    item.note = formData.note;

    persistAllLocalData();
    renderMembers(getCurrentTeam());
    renderAccounts(getCurrentTeam());
    renderGenerations(getCurrentTeam(), getCurrentMembership());
    renderTop(getCurrentTeam(), getCurrentMembership());
    renderTeamInfo(getCurrentTeam(), getCurrentMembership());
    setMemberActionStatus(
      `「${formData.fullName}」のメンバー情報を更新しました。`,
      "success",
    );
    scheduleMemberActionStatusClear();
    closeModal("memberEditModal");
    bindAppEvents();
  };

  qs("#saveRoleEditBtn").onclick = function () {
    const team = getCurrentTeam();
    if (!team) return;

    const roleCode = qs("#roleEditRoleCode").value.trim();
    const rolePermissions = getTeamRolePermissions(team.teamCode);
    const item = rolePermissions[roleCode];

    clearRoleActionStatus();

    if (!item) {
      setRoleActionStatus("編集対象の権限を取得できませんでした。", "error");
      return;
    }

    item.scorebook = qs("#roleEditScorebook").value;
    item.learning = qs("#roleEditLearning").value;
    item.mental = qs("#roleEditMental").value;

    saveTeamRolePermissions(team.teamCode, rolePermissions);
    renderRoles(team, getCurrentMembership());
    setRoleActionStatus(
      `「${item.roleName}」の権限を更新しました。`,
      "success",
    );
    scheduleRoleActionStatusClear();
    closeModal("roleEditModal");
    bindAppEvents();
  };

  qs("#saveTeamEditBtn").onclick = function () {
    const team = getCurrentTeam();
    const currentMembership = getCurrentMembership();
    const isAdmin = isAdminMembership(currentMembership);
    const teamData = {
      teamName: qs("#teamEditName").value.trim(),
      sport: qs("#teamEditSport").value.trim(),
      prefecture: qs("#teamEditPrefecture").value.trim(),
      city: qs("#teamEditCity").value.trim(),
      category: qs("#teamEditCategory").value.trim(),
      status: isAdmin ? qs("#teamEditStatus").value : team.status,
      foundedYear: qs("#teamEditFoundedYear").value.trim(),
      note: qs("#teamEditNote").value.trim(),
    };

    clearTeamActionStatus();

    if (!teamData.teamName) {
      setTeamActionStatus("チーム名を入力してください。", "error");
      return;
    }

    if (!teamData.sport) {
      setTeamActionStatus("競技を入力してください。", "error");
      return;
    }

    if (!teamData.prefecture) {
      setTeamActionStatus("都道府県を入力してください。", "error");
      return;
    }

    if (!teamData.category) {
      setTeamActionStatus("カテゴリを入力してください。", "error");
      return;
    }

    if (teamData.foundedYear && !isFourDigitYear(teamData.foundedYear)) {
      setTeamActionStatus("創設年は4桁の西暦で入力してください。", "error");
      return;
    }

    team.teamName = teamData.teamName;
    team.sport = teamData.sport;
    team.prefecture = teamData.prefecture;
    team.city = teamData.city;
    team.category = teamData.category;
    team.status = teamData.status;
    team.foundedYear = teamData.foundedYear
      ? Number(teamData.foundedYear)
      : "-";
    team.note = teamData.note;

    persistAllLocalData();

    const currentUser = getCurrentUser();

    renderHeader(team, currentMembership);
    renderTop(team, currentMembership);
    renderTeamInfo(team, currentMembership);
    renderMyAccount(currentUser, team, currentMembership);

    setTeamActionStatus(
      `「${team.teamName}」のチーム情報を更新しました。`,
      "success",
    );
    scheduleTeamActionStatusClear();
    closeModal("teamEditModal");
    bindAppEvents();
  };

  qs("#saveSeasonEditBtn").onclick = function () {
    const indexValue = qs("#seasonEditIndex").value.trim();
    const seasonData = {
      seasonName: qs("#seasonEditName").value.trim(),
      year: qs("#seasonEditYear").value.trim(),
      startDate: qs("#seasonEditStartDate").value.trim(),
      endDate: qs("#seasonEditEndDate").value.trim(),
      generationNames: Array.from(
        new Set([
          ...qsa('input[name="seasonEditGenerationNames"]:checked').map(
            (input) => input.value,
          ),
          "00",
        ]),
      ),
      status: qs("#seasonEditStatus").value,
    };

    clearSeasonActionStatus();

    if (!seasonData.seasonName) {
      setSeasonActionStatus("シーズン名を入力してください。", "error");
      return;
    }

    if (!seasonData.year) {
      setSeasonActionStatus("年度を入力してください。", "error");
      return;
    }

    if (!isFourDigitYear(seasonData.year)) {
      setSeasonActionStatus("年度は4桁の西暦で入力してください。", "error");
      return;
    }

    if (!seasonData.startDate) {
      setSeasonActionStatus("開始日を入力してください。", "error");
      return;
    }

    if (!isValidSlashDate(seasonData.startDate)) {
      setSeasonActionStatus(
        "開始日は YYYY/MM/DD 形式で入力してください。",
        "error",
      );
      return;
    }

    if (!seasonData.endDate) {
      setSeasonActionStatus("終了日を入力してください。", "error");
      return;
    }

    if (!isValidSlashDate(seasonData.endDate)) {
      setSeasonActionStatus(
        "終了日は YYYY/MM/DD 形式で入力してください。",
        "error",
      );
      return;
    }

    if (!seasonData.generationNames.length) {
      setSeasonActionStatus("該当期生を1件以上選択してください。", "error");
      return;
    }

    if (compareSlashDates(seasonData.startDate, seasonData.endDate) > 0) {
      setSeasonActionStatus("開始日は終了日以下で入力してください。", "error");
      return;
    }

    const normalizedStartDate = normalizeSlashDate(seasonData.startDate);
    const normalizedEndDate = normalizeSlashDate(seasonData.endDate);
    const currentTeam = getCurrentTeam();

    const duplicateSeason = seasons.some((item, index) => {
      return (
        item.teamCode === currentTeam.teamCode &&
        item.seasonName === seasonData.seasonName &&
        String(index) !== indexValue
      );
    });

    if (duplicateSeason) {
      setSeasonActionStatus("同じシーズン名がすでに存在します。", "error");
      return;
    }

    if (seasonData.status === "有効") {
      seasons.forEach((item) => {
        if (item.teamCode === currentTeam.teamCode) {
          item.status = "無効";
        }
      });
    }

    if (indexValue === "") {
      seasons.push({
        teamCode: currentTeam.teamCode,
        seasonName: seasonData.seasonName,
        year: Number(seasonData.year),
        startDate: normalizedStartDate,
        endDate: normalizedEndDate,
        generationNames: seasonData.generationNames,
        status: seasonData.status,
      });

      state.memberSeasonYear = getEnabledSeasonYear(currentTeam.teamCode);
      state.memberSeasonYearInitializedTeamCode = currentTeam.teamCode;
      state.memberGeneration = "";

      persistAllLocalData();
      renderSeasons(currentTeam, getCurrentMembership());
      renderMembers(currentTeam);
      renderAccounts(currentTeam);
      setSeasonActionStatus(
        `「${seasonData.seasonName}」のシーズンを追加しました。`,
        "success",
      );
      scheduleSeasonActionStatusClear();
      closeModal("seasonEditModal");
      bindAppEvents();
      return;
    }

    const season = seasons[Number(indexValue)];

    season.seasonName = seasonData.seasonName;
    season.year = Number(seasonData.year);
    season.startDate = normalizedStartDate;
    season.endDate = normalizedEndDate;
    season.generationNames = seasonData.generationNames;
    season.status = seasonData.status;

    state.memberSeasonYear = getEnabledSeasonYear(currentTeam.teamCode);
    state.memberSeasonYearInitializedTeamCode = currentTeam.teamCode;
    state.memberGeneration = "";

    persistAllLocalData();
    renderSeasons(currentTeam, getCurrentMembership());
    renderMembers(currentTeam);
    renderAccounts(currentTeam);
    setSeasonActionStatus(
      `「${seasonData.seasonName}」のシーズン情報を更新しました。`,
      "success",
    );
    scheduleSeasonActionStatusClear();
    closeModal("seasonEditModal");
    bindAppEvents();
  };
}
