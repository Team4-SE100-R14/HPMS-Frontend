import type { AuthUser, HospitalRole, UserRole } from "@/types/account";

export type { AuthUser, HospitalRole, UserRole };

export interface DemoUserEntry {
  password: string;
  user: AuthUser;
}

export const DEMO_USERS: Record<string, DemoUserEntry> = {
  admin: {
    password: "Admin@12345",
    user: {
      id: "AD001",
      name: "Trần Thị Quản Lý",
      role: "admin",
      department: "KHTH & Operations",
    },
  },
  "dat.nguyen": {
    password: "Doctor@12345",
    user: {
      id: "NV-26-004",
      name: "BS. Trần Minh Khoa",
      role: "physician",
      department: "Khoa Nội tổng quát",
    },
  },
  "mai.le": {
    password: "Nurse@12345",
    user: {
      id: "NV-26-012",
      name: "ĐD. Phạm Thị Lan",
      role: "nurse",
      department: "Khoa Nội tổng quát",
    },
  },
  "tuan.cls": {
    password: "Tech@12345",
    user: {
      id: "NV-26-025",
      name: "KTV. Lê Quang Minh",
      role: "paraclinical_tech",
      department: "Xét nghiệm & CĐHA",
    },
  },
  "lan.tiepdon": {
    password: "Reception@123",
    user: {
      id: "NV-26-030",
      name: "Phạm Thị Lan Anh",
      role: "receptionist",
      department: "Khoa Khám ngoại trú",
    },
  },
  "bn-26-0001": {
    password: "Patient@1234",
    user: { id: "BN-26-0001", name: "Nguyễn Văn An", role: "patient" },
  },
  "bn-26-0089": {
    password: "Patient@1234",
    user: { id: "BN-26-0001", name: "Nguyễn Văn An", role: "patient" },
  },
};

export const STAFF_ROLE_OPTIONS: {
  username: string;
  role: HospitalRole;
  label: string;
}[] = [
  { username: "admin", role: "admin", label: "Quản trị viên" },
  { username: "dat.nguyen", role: "physician", label: "Bác sĩ" },
  { username: "mai.le", role: "nurse", label: "Điều dưỡng" },
  {
    username: "tuan.cls",
    role: "paraclinical_tech",
    label: "KTV Cận lâm sàng",
  },
  { username: "lan.tiepdon", role: "receptionist", label: "Tiếp đón" },
];

export const PATIENT_DEMO_ALIASES = new Set([
  "bn-26-0001",
  "bn-26-0089",
  "0901234567",
  "079123456789",
  "079026000089",
]);

/** Every role must clear the two-factor step before reaching its workspace. */
export const MFA_ROLES = new Set<UserRole>([
  "admin",
  "physician",
  "nurse",
  "paraclinical_tech",
  "receptionist",
  "patient",
]);

export const PATIENT_DEMO_USER: AuthUser = {
  id: "BN-26-0001",
  name: "Nguyễn Văn An",
  role: "patient",
};

export const PARACLINICAL_DEMO_USER: AuthUser = {
  id: "NV-26-025",
  name: "KTV. Lê Quang Minh",
  role: "paraclinical_tech",
  department: "Xét nghiệm & CĐHA",
};

export function resolveDemoAccount(
  identifier: string,
): { accountKey: string; entry: DemoUserEntry } | undefined {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return undefined;

  if (PATIENT_DEMO_ALIASES.has(normalized)) {
    const key = normalized === "bn-26-0089" ? "bn-26-0089" : "bn-26-0001";
    return { accountKey: key, entry: DEMO_USERS[key] };
  }

  const matchedKey = Object.keys(DEMO_USERS).find((key) => {
    const entry = DEMO_USERS[key];
    return (
      key === normalized ||
      entry.user.id.toLowerCase() === normalized ||
      `${entry.user.role === "patient" ? "bn" : "nv"}-${entry.user.id.toLowerCase()}` ===
        normalized
    );
  });

  if (!matchedKey) return undefined;
  return { accountKey: matchedKey, entry: DEMO_USERS[matchedKey] };
}

export function getDemoUser(key: string): AuthUser | undefined {
  const normalized = key.trim().toLowerCase();
  return DEMO_USERS[normalized]?.user;
}

export function findDemoUserById(id: string): AuthUser | undefined {
  const normalized = id.trim().toLowerCase();
  return Object.values(DEMO_USERS).find(
    (entry) => entry.user.id.toLowerCase() === normalized,
  )?.user;
}
