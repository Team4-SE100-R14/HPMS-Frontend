import type { SecurityProfile } from "@/types/security";

// Synthetic presentation fixtures only. No authentication or persistence.
export const securityProfile: SecurityProfile = {
  displayName: "Bác sĩ Minh An (mẫu)",
  username: "doctor.demo",
  department: "Phòng khám Ngoại trú",
  initials: "MA",
};

export const recoveryCodes = [
  "DEMO-AAAAAA",
  "DEMO-BBBBBB",
  "DEMO-CCCCCC",
  "DEMO-DDDDDD",
  "DEMO-EEEEEE",
  "DEMO-FFFFFF",
  "DEMO-GGGGGG",
  "DEMO-HHHHHH",
];
