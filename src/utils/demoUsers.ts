import type { AuthUser, UserRole } from "@/types/account";

export const DEMO_USERS: Record<string, { password: string; user: AuthUser }> = {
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
  "bn-26-0089": {
    password: "Patient@1234",
    user: { id: "BN-26-0089", name: "Nguyễn Văn An", role: "patient" },
  },
};

/** Every role must clear the two-factor step before reaching its workspace. */
export const MFA_ROLES = new Set<UserRole>([
  "admin",
  "physician",
  "nurse",
  "paraclinical_tech",
  "receptionist",
  "patient",
]);
