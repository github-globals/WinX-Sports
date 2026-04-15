window.WinXAuth = (function () {
  "use strict";

  const STORAGE_KEY = "winxSportsSession";
  const USERS_STORAGE_KEY = "winxSportsUsers";

  function cloneUsers(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function loadUsers() {
    try {
      const stored = JSON.parse(
        localStorage.getItem(USERS_STORAGE_KEY) || "null",
      );
      return Array.isArray(stored) ? stored : cloneUsers(defaultUsers);
    } catch (error) {
      return cloneUsers(defaultUsers);
    }
  }

  function saveUsers() {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  }

  const defaultUsers = [
    {
      userId: 1,
      loginId: "admin01",
      password: "pa$$word",
      fullName: "開発管理者",
      displayName: "管理者",
      accountStatus: "有効",
      initialPassword: false,
      lastLoginAt: "2026/03/28 09:15",
      memberships: [
        { teamCode: "00009680", role: "admin", primary: true },
        { teamCode: "00001234", role: "admin", primary: false },
        { teamCode: "01010001", role: "admin", primary: false },
      ],
    },
  ];

  const users = loadUsers();

  function loadSession() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch (error) {
      return null;
    }
  }

  function saveSession(session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function findUserByLoginId(loginId) {
    return users.find((user) => user.loginId === loginId) || null;
  }

  function formatCurrentLoginAt() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    return `${year}/${month}/${day} ${hours}:${minutes}`;
  }

  function login(loginId, password) {
    const user = users.find(
      (item) => item.loginId === loginId && item.password === password,
    );

    if (!user) {
      return {
        ok: false,
        message: "ログインIDまたはパスワードが正しくありません。",
      };
    }

    user.lastLoginAt = formatCurrentLoginAt();
    saveUsers();

    const session = {
      loginId: user.loginId,
      teamCode:
        user.memberships.length === 1 ? user.memberships[0].teamCode : null,
    };

    saveSession(session);

    return { ok: true, user, session };
  }

  return {
    users,
    loadSession,
    saveSession,
    clearSession,
    findUserByLoginId,
    login,
    saveUsers,
  };
})();
