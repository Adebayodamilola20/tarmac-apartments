export type Role = "director" | "manager" | "housekeeper" | "security";

// Same menus as the prototype the MD approved.
export const NAVS: Record<Role, [href: string, label: string, icon: string][]> = {
  director: [
    ["/overview", "Overview", "today"], ["/approvals", "Approvals", "ok"], ["/today", "Today", "today"],
    ["/reservations", "Reservations", "res"], ["/apartments", "Apartments", "apt"], ["/guests", "Guests", "guests"],
    ["/housekeeping", "Housekeeping", "hk"], ["/payments", "Payments", "pay"], ["/expenses", "Expenses", "exp"],
    ["/reports", "Reports", "rep"], ["/settings", "Staff & settings", "staff"],
  ],
  manager: [
    ["/today", "Today", "today"], ["/reservations", "Reservations", "res"], ["/apartments", "Apartments", "apt"],
    ["/guests", "Guests", "guests"], ["/housekeeping", "Housekeeping", "hk"], ["/payments", "Payments", "pay"],
    ["/expenses", "Expenses", "exp"], ["/reports", "Reports", "rep"], ["/settings", "Staff & settings", "staff"],
  ],
  housekeeper: [["/jobs", "My jobs", "hk"]],
  security: [["/gate", "Gate", "shield"], ["/log", "Full log", "log"]],
};

export const ROLE_SUB: Record<Role, string> = {
  director: "Director",
  manager: "Management portal",
  housekeeper: "Housekeeping",
  security: "Security",
};
