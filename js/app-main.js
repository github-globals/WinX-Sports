function renderApp() {
  const user = getCurrentUser();
  if (!user) {
    WinXAuth.clearSession();
    state.session = null;
    showScreen("screen-login");
    return;
  }

  const availableMemberships = (user.memberships || []).filter((item) =>
    getTeamByCode(item.teamCode),
  );
  const primaryMembership = availableMemberships[0] || null;

  if (!primaryMembership) {
    WinXAuth.clearSession();
    state.session = null;
    showScreen("screen-login");
    return;
  }

  if (state.session?.teamCode !== primaryMembership.teamCode) {
    state.session.teamCode = primaryMembership.teamCode;
    state.memberSeasonYearInitializedTeamCode = "";
    WinXAuth.saveSession(state.session);
  }

  const team = getCurrentTeam();
  const membership = getCurrentMembership();

  if (!team || !membership) {
    state.session.teamCode = primaryMembership.teamCode;
    state.memberSeasonYearInitializedTeamCode = "";
    WinXAuth.saveSession(state.session);
  }

  const currentTeam = getCurrentTeam();
  const currentMembership = getCurrentMembership();

  if (!currentTeam || !currentMembership) {
    WinXAuth.clearSession();
    state.session = null;
    showScreen("screen-login");
    return;
  }

  const allowedMenus = getAllowedMenus();
  if (!allowedMenus.includes(state.currentView)) {
    state.currentView = allowedMenus[0] || "top";
  }

  showScreen("screen-app");
  renderHeader(currentTeam, currentMembership);
  showView(state.currentView);

  renderTop(user, currentTeam, currentMembership);
  renderTeamInfo(currentTeam, currentMembership);
  renderMembers(currentTeam);
  renderAccounts(currentTeam);
  renderRoles(currentTeam, currentMembership);
  renderGenerations(currentTeam, currentMembership);
  renderSeasons(currentTeam, currentMembership);
  renderApps(currentTeam, currentMembership);
  renderNoticeManagement(currentTeam, currentMembership);
  renderMyAccount(user, currentTeam, currentMembership);

  bindAppEvents();
}

function init() {
  bindLoginEvents();

  if (state.session?.loginId) {
    renderApp();
  } else {
    showScreen("screen-login");
  }
}

init();
