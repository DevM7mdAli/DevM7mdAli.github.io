import type { IconType } from "react-icons";
import { LuBriefcase, LuFolderKanban, LuLayers, LuLayoutDashboard, LuTags, LuUserRound } from "react-icons/lu";

export type NavItem = {
  to: string;
  /** Key in the `cms` namespace. */
  labelKey: string;
  icon: IconType;
  /** Exact match only (the overview). */
  end?: boolean;
};

export type NavGroup = { labelKey?: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { items: [{ to: "/manage", labelKey: "common.nav.overview", icon: LuLayoutDashboard, end: true }] },
  {
    labelKey: "common.nav.groupContent",
    items: [
      { to: "/manage/projects", labelKey: "common.nav.projects", icon: LuFolderKanban },
      { to: "/manage/experience", labelKey: "common.nav.experience", icon: LuBriefcase },
      { to: "/manage/skills", labelKey: "common.nav.skills", icon: LuLayers },
      { to: "/manage/categories", labelKey: "common.nav.categories", icon: LuTags },
    ],
  },
  {
    labelKey: "common.nav.groupSite",
    items: [{ to: "/manage/profile", labelKey: "common.nav.profile", icon: LuUserRound }],
  },
];

export const NAV_ITEMS = NAV.flatMap((g) => g.items);
