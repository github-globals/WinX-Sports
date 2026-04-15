const APP_STORAGE_KEY = "winxSportsAppData";

const defaultAppData = {
  teams: [
    {
      teamId: 1,
      teamCode: "01010001",
      teamName: "",
      sport: "",
      prefecture: "",
      city: "",
      category: "",
      status: "有効",
      foundedYear: "",
      note: "",
      enabledApps: {
        scorebook: true,
        learning: true,
        mental: true,
        physical: true,
      },
    },
  ],
  members: [],
  generations: [
    {
      teamCode: "01010001",
      generationName: "00",
      entranceYear: "-",
      graduationYear: "-",
      status: "有効",
    },
  ],
  seasons: [],
  operationalNotices: [],
};

function cloneAppData(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadAppData() {
  try {
    const stored = JSON.parse(localStorage.getItem(APP_STORAGE_KEY) || "null");

    if (!stored || typeof stored !== "object") {
      return cloneAppData(defaultAppData);
    }

    const teamsData = Array.isArray(stored.teams)
      ? stored.teams
      : cloneAppData(defaultAppData.teams);
    const membersData = Array.isArray(stored.members) ? stored.members : [];
    const generationsData = Array.isArray(stored.generations)
      ? stored.generations
      : [];
    const seasonsData = Array.isArray(stored.seasons) ? stored.seasons : [];
    const operationalNoticesData = Array.isArray(stored.operationalNotices)
      ? stored.operationalNotices
      : [];

    teamsData.forEach((team) => {
      team.enabledApps = {
        scorebook: team.enabledApps?.scorebook ?? true,
        learning: team.enabledApps?.learning ?? true,
        mental: team.enabledApps?.mental ?? true,
        physical: team.enabledApps?.physical ?? true,
      };

      const hasFixedGeneration = generationsData.some((item) => {
        return item.teamCode === team.teamCode && item.generationName === "00";
      });

      if (!hasFixedGeneration) {
        generationsData.push({
          teamCode: team.teamCode,
          generationName: "00",
          entranceYear: "-",
          graduationYear: "-",
          status: "有効",
        });
      }
    });

    return {
      teams: teamsData,
      members: membersData,
      generations: generationsData,
      seasons: seasonsData,
      operationalNotices: operationalNoticesData,
    };
  } catch (error) {
    return cloneAppData(defaultAppData);
  }
}

const persistedAppData = loadAppData();

function persistAppData() {
  localStorage.setItem(
    APP_STORAGE_KEY,
    JSON.stringify({
      teams,
      members,
      generations,
      seasons,
      operationalNotices,
    }),
  );
}

const teams = persistedAppData.teams;

const members = persistedAppData.members;

const generations = persistedAppData.generations;

const seasons = persistedAppData.seasons;

const operationalNotices = persistedAppData.operationalNotices;

const roleMenus = {
  admin: [
    "top",
    "team",
    "members",
    "accounts",
    "roles",
    "generations",
    "seasons",
    "apps",
    "notices",
  ],
  manager: [
    "top",
    "team",
    "members",
    "accounts",
    "roles",
    "generations",
    "seasons",
    "apps",
    "notices",
  ],
  coach: ["top", "team", "members", "generations", "seasons"],
  staff: ["top", "team"],
  player: ["top", "team", "my-account"],
};

const state = {
  session: WinXAuth.loadSession(),
  currentView: "top",
  memberKeyword: "",
  memberType: "",
  memberGeneration: "",
  memberSeasonYear: "",
  memberSeasonYearInitializedTeamCode: "",
  memberStatus: "",
  memberEditingIndex: null,
  memberCreateMode: false,
  accountKeyword: "",
  accountStatus: "",
  accountEditingIndex: null,
  teamActionStatusTimer: null,
};
